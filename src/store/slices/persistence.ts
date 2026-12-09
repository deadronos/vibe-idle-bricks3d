import type { StoreApi, UseBoundStore } from 'zustand';
import type { PersistOptions } from 'zustand/middleware';
import {
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  DEFAULT_CLICK_DAMAGE,
  DEFAULT_WAVE,
  OFFLINE_EFFICIENCY_PER_LEVEL,
  STORAGE_KEY,
} from '../constants';
import { checkAndUnlockAchievements } from '../achievements';
import { createInitialBall, createInitialBricks, getBallTypeForIndex } from '../createInitials';
import {
  createMetaStorage,
  handleRehydrate,
  hasExistingStorage,
  normalizeRehydrateState,
} from '../persistence';
import { createDefaultPrestigePerks, getPerkLevel } from '../prestigePerks';
import type {
  GameActions,
  GameDataState,
  GameEntitiesState,
  GameSettings,
  GameState,
  UpgradeState,
} from '../types';
import { computeGraphicsSettings, type GraphicsQuality } from './ui';
import type { GameStoreSlice } from './types';

const defaultGraphicsQuality: GraphicsQuality = 'auto';

/**
 * State properties that are persisted to local storage.
 */
type PersistedState = Pick<
  GameState,
  | 'score'
  | 'bricksDestroyed'
  | 'wave'
  | 'maxWaveReached'
  | 'ballDamage'
  | 'ballDamageLevel'
  | 'ballSpeed'
  | 'ballCount'
  | 'critChance'
  | 'clickDamage'
  | 'clickDamageLevel'
  | 'unlockedBallTypes'
  | 'prestigePerks'
  | 'unlockedAchievements'
  | 'settings'
  | 'vibeCrystals'
  | 'totalVibeCrystalsEarned'
  | 'prestigeLevel'
  | 'prestigeMultiplier'
  | 'lastSaveTime'
>;

/**
 * Detects if the device screen is small (compact HUD).
 */
const detectCompactHud = () => {
  const isBrowser = typeof window !== 'undefined';
  if (!isBrowser) return false;
  return window.innerWidth <= 768;
};

/**
 * Builds the initial game state with default values.
 */
export const buildInitialState = (): GameDataState & GameEntitiesState & UpgradeState => {
  const storageExists = hasExistingStorage();
  const defaultSettingsFlags = computeGraphicsSettings(defaultGraphicsQuality);

  const settings: GameSettings = {
    ...defaultSettingsFlags,
    enableSound: true,
    soundVolume: 1,
    effectsIntensity: 1,
    enableFullRigidPhysics: defaultSettingsFlags.enableFullRigidPhysics,
    graphicsQuality: defaultGraphicsQuality,
    compactHudEnabled: detectCompactHud(),
    enableSABPhysics: false,
    debugMode: false,
  };

  return {
    score: 0,
    bricksDestroyed: 0,
    wave: DEFAULT_WAVE,
    maxWaveReached: DEFAULT_WAVE,
    unlockedAchievements: [],
    settings,
    vibeCrystals: 0,
    totalVibeCrystalsEarned: 0,
    isRehydrated: false,
    prestigeLevel: 0,
    prestigeMultiplier: 1,
    prestigePerks: createDefaultPrestigePerks(),
    unlockedBallTypes: ['normal'],
    comboCount: 0,
    comboMultiplier: 1,
    lastHitTime: 0,
    bricks: storageExists ? [] : createInitialBricks(DEFAULT_WAVE),
    balls: storageExists
      ? []
      : [createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'normal')],
    isPaused: false,
    ballDamage: DEFAULT_BALL_DAMAGE,
    ballDamageLevel: 1,
    ballSpeed: DEFAULT_BALL_SPEED,
    ballCount: DEFAULT_BALL_COUNT,
    critChance: 0,
    clickDamage: DEFAULT_CLICK_DAMAGE,
    clickDamageLevel: 1,
    ballSpawnQueue: 0,
    lastBallSpawnTime: 0,
    lastSaveTime: Date.now(),
    buyMultiplier: 1,
    targetedBrickId: null,
    tapAnnouncement: null,
    useRapierPhysics: Boolean(settings.enableFullRigidPhysics),
    rapierActive: false,
    rapierLoading: false,
    rapierInitError: null,
    latestAnnouncement: null,
  };
};

/**
 * Creates the persistence slice of the game store.
 */
export const createPersistenceSlice: GameStoreSlice<Pick<GameActions, 'resetGame'>> = (
  set,
  _get,
  store
) => ({
  resetGame: () => {
    store.persist?.clearStorage?.();
    set(buildInitialState());
  },
});

/**
 * Configures the persistence middleware options.
 */
export const createPersistOptions = (
  getStore: () => UseBoundStore<StoreApi<GameState>>
): PersistOptions<GameState, PersistedState> => {
  let pendingPersistedState: Partial<PersistedState> | undefined;

  return {
    name: STORAGE_KEY,
    version: 1,
    skipHydration: true,
    partialize: (state) => ({
      score: state.score,
      bricksDestroyed: state.bricksDestroyed,
      wave: state.wave,
      maxWaveReached: state.maxWaveReached,
      ballDamage: state.ballDamage,
      ballDamageLevel: state.ballDamageLevel,
      ballSpeed: state.ballSpeed,
      ballCount: state.ballCount,
      critChance: state.critChance,
      clickDamage: state.clickDamage,
      clickDamageLevel: state.clickDamageLevel,
      unlockedBallTypes: state.unlockedBallTypes,
      prestigePerks: state.prestigePerks,
      unlockedAchievements: state.unlockedAchievements,
      settings: state.settings,
      vibeCrystals: state.vibeCrystals,
      totalVibeCrystalsEarned: state.totalVibeCrystalsEarned,
      prestigeLevel: state.prestigeLevel,
      prestigeMultiplier: state.prestigeMultiplier,
      lastSaveTime: Date.now(),
    }),
    storage: createMetaStorage<PersistedState>(),
    merge: (persistedState, currentState) => {
      pendingPersistedState =
        persistedState && typeof persistedState === 'object'
          ? (persistedState as Partial<PersistedState>)
          : undefined;
      return currentState;
    },
    onRehydrateStorage: () => {
      pendingPersistedState = undefined;

      return (_state, error) => {
        const store = getStore();
        if (error) {
          console.error('[GameStore] Storage rehydration error:', error);
        }

        try {
          const now = Date.now();
          const restored = normalizeRehydrateState(pendingPersistedState, store.getState());
          const secondsOffline = Math.min(
            Math.max(0, (now - (restored.lastSaveTime ?? now)) / 1000),
            86400
          );
          let offlineEarnings = 0;

          if (secondsOffline > 60) {
            const critMultiplier = 1 + restored.critChance * 2;
            const offlinePerk = getPerkLevel(restored.prestigePerks, 'offlineEfficiency');
            const efficiency = 0.4 * (1 + offlinePerk * OFFLINE_EFFICIENCY_PER_LEVEL);
            const dps =
              restored.ballCount *
              restored.ballDamage *
              restored.ballSpeed *
              critMultiplier *
              efficiency;
            offlineEarnings = Math.min(
              Number.MAX_SAFE_INTEGER - restored.score,
              Math.floor(dps * secondsOffline * restored.prestigeMultiplier)
            );
          }

          handleRehydrate(
            {
              ...restored,
              score: restored.score + Math.max(0, offlineEarnings),
              lastSaveTime: now,
            },
            {
              checkAndUnlockAchievements,
              createInitialBall,
              createInitialBricks,
              getBallTypeForIndex,
              useGameStore: store,
            }
          );

          if (offlineEarnings > 0) {
            store
              .getState()
              .announce?.(
                `Welcome back! You earned ${offlineEarnings.toLocaleString()} points while away.`
              );

            if (restored.settings.debugMode) {
              console.log(
                `[Offline Progress] Earned ${offlineEarnings} score over ${secondsOffline.toFixed(0)}s`
              );
            }
          }
        } catch (rehydrationError) {
          console.error('[GameStore] handleRehydrate error:', rehydrationError);
          store.setState({ isRehydrated: true });
        }
      };
    },
  };
};
