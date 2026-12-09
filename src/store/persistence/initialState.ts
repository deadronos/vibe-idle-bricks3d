import {
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  DEFAULT_CLICK_DAMAGE,
  DEFAULT_WAVE,
} from '../constants';
import { createInitialBall, createInitialBricks } from '../createInitials';
import { createDefaultPrestigePerks } from '../prestigePerks';
import { computeGraphicsSettings, type GraphicsQuality } from '../slices/ui';
import type { GameDataState, GameEntitiesState, GameSettings, UpgradeState } from '../types';

export const DEFAULT_GRAPHICS_QUALITY: GraphicsQuality = 'auto';

/**
 * Pure non-action state slices initialized at store startup and reset.
 */
export type InitialGameState = GameDataState & GameEntitiesState & UpgradeState;

/**
 * Environment and timing inputs for constructing an initial game state purely.
 */
export interface InitialStateOptions {
  hasExistingSave?: boolean;
  compactHudEnabled?: boolean;
  now?: number;
}

/**
 * Detects if the current browser viewport should default to compact HUD mode.
 */
export const detectCompactHud = (): boolean => {
  if (typeof window === 'undefined' || typeof window.innerWidth !== 'number') {
    return false;
  }
  return window.innerWidth <= 768;
};

/**
 * Creates default settings from graphics preset flags and compact HUD preference.
 */
export const createDefaultSettings = (compactHudEnabled = false): GameSettings => {
  const defaultSettingsFlags = computeGraphicsSettings(DEFAULT_GRAPHICS_QUALITY);

  return {
    ...defaultSettingsFlags,
    enableSound: true,
    soundVolume: 1,
    effectsIntensity: 1,
    enableFullRigidPhysics: defaultSettingsFlags.enableFullRigidPhysics,
    graphicsQuality: DEFAULT_GRAPHICS_QUALITY,
    compactHudEnabled,
    enableSABPhysics: false,
    debugMode: false,
  };
};

/**
 * Purely constructs initial game state without reading storage or browser globals.
 */
export const createPureInitialState = (options: InitialStateOptions = {}): InitialGameState => {
  const hasExistingSave = options.hasExistingSave ?? false;
  const compactHudEnabled = options.compactHudEnabled ?? false;
  const now = options.now ?? 0;
  const settings = createDefaultSettings(compactHudEnabled);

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
    bricks: hasExistingSave ? [] : createInitialBricks(DEFAULT_WAVE),
    balls: hasExistingSave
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
    lastSaveTime: now,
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
