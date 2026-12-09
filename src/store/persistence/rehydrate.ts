import { getLegacyBallDamageLevel } from '../achievements';
import {
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  DEFAULT_CLICK_DAMAGE,
  DEFAULT_WAVE,
  MAX_BALL_COUNT,
  MAX_BALL_SPEED,
  MAX_CRIT_CHANCE,
  PRESTIGE_CRYSTAL_BONUS,
} from '../constants';
import { getUnlockedBallTypes } from '../createInitials';
import {
  calculatePrestigeMultiplier,
  createDefaultPrestigePerks,
  getTotalPrestigePerkCost,
  normalizePrestigePerks,
  type PrestigePerkLevels,
} from '../prestigePerks';
import type { Ball, BallType, Brick, GameSettings, GameState } from '../types';

export type RehydrateDeps = {
  useGameStore: {
    getState: () => GameState;
    setState: (nextState: Partial<GameState>) => void;
  };
  createInitialBall: (speed: number, damage: number, type?: BallType) => Ball;
  createInitialBricks: (wave: number) => Brick[];
  getBallTypeForIndex: (unlockedBallTypes: BallType[] | undefined, index: number) => BallType;
  checkAndUnlockAchievements: (
    state: GameState,
    overrides?: Partial<GameState>
  ) => GameState['unlockedAchievements'];
};

type RehydrateFields =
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
  | 'lastSaveTime';

export type RehydrateState = Partial<Pick<GameState, RehydrateFields>>;

export type NormalizedRehydrateState = Required<
  Pick<GameState, Exclude<RehydrateFields, 'ballDamageLevel' | 'lastSaveTime'>>
> &
  Pick<GameState, 'ballDamageLevel' | 'lastSaveTime'>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const finiteNumber = (value: unknown, fallback: number, min: number, max: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min) return fallback;
  return Math.min(max, value);
};

/**
 * Counter domains restored from storage:
 * - score, bricks destroyed, crystal, and prestige values: whole numbers from 0 to MAX_SAFE_INTEGER
 * - waves and upgrade levels: whole numbers from 1 to MAX_SAFE_INTEGER
 * - ball count: whole numbers from 1 to MAX_BALL_COUNT
 */
const integer = (value: unknown, fallback: number, min: number, max: number): number =>
  Math.floor(finiteNumber(value, fallback, min, max));

const normalizeSettings = (value: unknown, fallback: GameSettings): GameSettings => {
  const settings = isRecord(value) ? value : {};
  const booleanValue = (key: keyof GameSettings, defaultValue: boolean): boolean =>
    typeof settings[key] === 'boolean' ? settings[key] : defaultValue;
  const booleanOptional = (
    key: keyof GameSettings,
    defaultValue: boolean | undefined
  ): boolean | undefined => {
    const candidate = settings[key];
    return typeof candidate === 'boolean' ? candidate : defaultValue;
  };
  const graphicsQuality =
    settings.graphicsQuality === 'auto' ||
    settings.graphicsQuality === 'low' ||
    settings.graphicsQuality === 'medium' ||
    settings.graphicsQuality === 'high'
      ? settings.graphicsQuality
      : fallback.graphicsQuality;

  return {
    enableBloom: booleanValue('enableBloom', fallback.enableBloom),
    enableShadows: booleanValue('enableShadows', fallback.enableShadows),
    enableSound: booleanValue('enableSound', fallback.enableSound),
    soundVolume: finiteNumber(settings.soundVolume, fallback.soundVolume ?? 1, 0, 1),
    enableParticles: booleanValue('enableParticles', fallback.enableParticles),
    effectsIntensity: finiteNumber(settings.effectsIntensity, fallback.effectsIntensity ?? 1, 0, 1),
    enableFullRigidPhysics: booleanOptional(
      'enableFullRigidPhysics',
      fallback.enableFullRigidPhysics
    ),
    graphicsQuality,
    compactHudEnabled: booleanOptional('compactHudEnabled', fallback.compactHudEnabled),
    enableSABPhysics: booleanOptional('enableSABPhysics', fallback.enableSABPhysics),
    debugMode: booleanOptional('debugMode', fallback.debugMode),
  };
};

const currentSettings = (current: Partial<GameState>): GameSettings => ({
  enableBloom: current.settings?.enableBloom ?? true,
  enableShadows: current.settings?.enableShadows ?? true,
  enableSound: current.settings?.enableSound ?? true,
  soundVolume: current.settings?.soundVolume ?? 1,
  enableParticles: current.settings?.enableParticles ?? true,
  effectsIntensity: current.settings?.effectsIntensity ?? 1,
  enableFullRigidPhysics: current.settings?.enableFullRigidPhysics,
  graphicsQuality: current.settings?.graphicsQuality ?? 'auto',
  compactHudEnabled: current.settings?.compactHudEnabled,
  enableSABPhysics: current.settings?.enableSABPhysics,
  debugMode: current.settings?.debugMode,
});

const persistedRecord = (state: unknown): RehydrateState =>
  isRecord(state) ? (state as RehydrateState) : {};

export const normalizeRehydrateState = (
  state: unknown,
  currentState: GameState
): NormalizedRehydrateState => {
  const persisted = persistedRecord(state);
  const fallbackScore = integer(currentState.score, 0, 0, Number.MAX_SAFE_INTEGER);
  const score = integer(persisted.score, fallbackScore, 0, Number.MAX_SAFE_INTEGER);
  const fallbackBricksDestroyed = integer(
    currentState.bricksDestroyed,
    0,
    0,
    Number.MAX_SAFE_INTEGER
  );
  const bricksDestroyed = integer(
    persisted.bricksDestroyed,
    fallbackBricksDestroyed,
    0,
    Number.MAX_SAFE_INTEGER
  );
  const fallbackWave = integer(currentState.wave, DEFAULT_WAVE, 1, Number.MAX_SAFE_INTEGER);
  const wave = integer(persisted.wave, fallbackWave, 1, Number.MAX_SAFE_INTEGER);
  const maxWaveReached = Math.max(
    wave,
    integer(
      persisted.maxWaveReached,
      Math.max(wave, integer(currentState.maxWaveReached, wave, 1, Number.MAX_SAFE_INTEGER)),
      1,
      Number.MAX_SAFE_INTEGER
    )
  );
  const fallbackBallDamage = finiteNumber(
    currentState.ballDamage,
    DEFAULT_BALL_DAMAGE,
    1,
    Number.MAX_SAFE_INTEGER
  );
  const ballDamage = finiteNumber(
    persisted.ballDamage,
    fallbackBallDamage,
    1,
    Number.MAX_SAFE_INTEGER
  );
  const ballDamageLevel =
    persisted.ballDamageLevel === undefined
      ? persisted.ballDamage === undefined
        ? integer(
            currentState.ballDamageLevel,
            getLegacyBallDamageLevel(ballDamage),
            1,
            Number.MAX_SAFE_INTEGER
          )
        : getLegacyBallDamageLevel(ballDamage)
      : integer(persisted.ballDamageLevel, 1, 1, Number.MAX_SAFE_INTEGER);
  const ballSpeed = finiteNumber(
    persisted.ballSpeed,
    finiteNumber(currentState.ballSpeed, DEFAULT_BALL_SPEED, 0.02, MAX_BALL_SPEED),
    0.02,
    MAX_BALL_SPEED
  );
  const ballCount = integer(
    persisted.ballCount,
    integer(currentState.ballCount, DEFAULT_BALL_COUNT, 1, MAX_BALL_COUNT),
    1,
    MAX_BALL_COUNT
  );
  const critChance = finiteNumber(
    persisted.critChance,
    finiteNumber(currentState.critChance, 0, 0, MAX_CRIT_CHANCE),
    0,
    MAX_CRIT_CHANCE
  );
  const clickDamage = finiteNumber(
    persisted.clickDamage,
    finiteNumber(currentState.clickDamage, DEFAULT_CLICK_DAMAGE, 1, Number.MAX_SAFE_INTEGER),
    1,
    Number.MAX_SAFE_INTEGER
  );
  const clickDamageLevel = integer(
    persisted.clickDamageLevel,
    integer(currentState.clickDamageLevel, 1, 1, Number.MAX_SAFE_INTEGER),
    1,
    Number.MAX_SAFE_INTEGER
  );
  const currentPerks = normalizePrestigePerks(
    currentState.prestigePerks ?? createDefaultPrestigePerks()
  );
  const prestigePerks: PrestigePerkLevels =
    persisted.prestigePerks === undefined
      ? currentPerks
      : normalizePrestigePerks(persisted.prestigePerks);
  const unlockedAchievements = Array.isArray(persisted.unlockedAchievements)
    ? persisted.unlockedAchievements.filter((id): id is string => typeof id === 'string')
    : Array.isArray(currentState.unlockedAchievements)
      ? currentState.unlockedAchievements.filter((id): id is string => typeof id === 'string')
      : [];
  const validBallTypes: BallType[] = ['normal', 'piercing', 'splash', 'sniper'];
  const persistedBallTypes = Array.isArray(persisted.unlockedBallTypes)
    ? persisted.unlockedBallTypes.filter((type): type is BallType =>
        validBallTypes.includes(type as BallType)
      )
    : [];
  const fallbackBallTypes = Array.isArray(currentState.unlockedBallTypes)
    ? currentState.unlockedBallTypes.filter((type): type is BallType =>
        validBallTypes.includes(type as BallType)
      )
    : [];
  const unlockedBallTypes = getUnlockedBallTypes(
    Math.max(wave, maxWaveReached),
    persisted.unlockedBallTypes === undefined ? fallbackBallTypes : persistedBallTypes
  );
  const vibeCrystals = integer(
    persisted.vibeCrystals,
    integer(currentState.vibeCrystals, 0, 0, Number.MAX_SAFE_INTEGER),
    0,
    Number.MAX_SAFE_INTEGER
  );
  const prestigeLevel = integer(
    persisted.prestigeLevel,
    integer(currentState.prestigeLevel, 0, 0, Number.MAX_SAFE_INTEGER),
    0,
    Number.MAX_SAFE_INTEGER
  );
  const persistedMultiplier = finiteNumber(
    persisted.prestigeMultiplier,
    finiteNumber(currentState.prestigeMultiplier, 1, 1, Number.MAX_SAFE_INTEGER),
    1,
    Number.MAX_SAFE_INTEGER
  );
  // Migrate legacy saves that only stored remaining vibeCrystals by adding crystals spent on perks.
  const spentOnPerks = getTotalPrestigePerkCost(prestigePerks);
  const impliedFromMultiplier = Math.round(
    Math.max(0, (persistedMultiplier - 1) / PRESTIGE_CRYSTAL_BONUS)
  );
  const fallbackTotalEarned = Math.max(
    integer(currentState.totalVibeCrystalsEarned, 0, 0, Number.MAX_SAFE_INTEGER),
    vibeCrystals + spentOnPerks,
    impliedFromMultiplier
  );
  const totalVibeCrystalsEarned =
    persisted.totalVibeCrystalsEarned !== undefined
      ? Math.max(
          integer(
            persisted.totalVibeCrystalsEarned,
            fallbackTotalEarned,
            0,
            Number.MAX_SAFE_INTEGER
          ),
          vibeCrystals
        )
      : fallbackTotalEarned;
  const prestigeMultiplier =
    totalVibeCrystalsEarned > 0
      ? Math.max(persistedMultiplier, calculatePrestigeMultiplier(totalVibeCrystalsEarned))
      : persistedMultiplier;
  const lastSaveTime = finiteNumber(
    persisted.lastSaveTime,
    finiteNumber(currentState.lastSaveTime, 0, 0, Number.MAX_SAFE_INTEGER),
    0,
    Number.MAX_SAFE_INTEGER
  );

  return {
    score,
    bricksDestroyed,
    wave,
    maxWaveReached,
    ballDamage,
    ballDamageLevel,
    ballSpeed,
    ballCount,
    critChance,
    clickDamage,
    clickDamageLevel,
    unlockedBallTypes,
    prestigePerks,
    unlockedAchievements,
    settings: normalizeSettings(persisted.settings, currentSettings(currentState)),
    vibeCrystals,
    totalVibeCrystalsEarned,
    prestigeLevel,
    prestigeMultiplier,
    lastSaveTime,
  };
};

export const handleRehydrate = (state: unknown, deps: RehydrateDeps): void => {
  const {
    checkAndUnlockAchievements,
    createInitialBall,
    createInitialBricks,
    getBallTypeForIndex,
    useGameStore,
  } = deps;
  const currentState = useGameStore.getState();
  const restored = normalizeRehydrateState(state, currentState);
  const achievementSafeState = { ...currentState, ...restored } as GameState;
  const unlockedAchievements = checkAndUnlockAchievements(achievementSafeState, {
    unlockedAchievements: restored.unlockedAchievements,
    score: restored.score,
    bricksDestroyed: restored.bricksDestroyed,
    wave: restored.wave,
    maxWaveReached: restored.maxWaveReached,
    ballDamage: restored.ballDamage,
    ballDamageLevel: restored.ballDamageLevel,
    ballSpeed: restored.ballSpeed,
    ballCount: restored.ballCount,
  });
  const initialBall = createInitialBall(
    restored.ballSpeed,
    restored.ballDamage,
    getBallTypeForIndex(
      restored.unlockedBallTypes,
      Math.max(0, restored.unlockedBallTypes.length - 1)
    )
  );

  useGameStore.setState({
    ...restored,
    unlockedAchievements,
    bricks: createInitialBricks(restored.wave),
    balls: [initialBall],
    ballSpawnQueue: Math.max(0, restored.ballCount - 1),
    lastBallSpawnTime: 0,
    useRapierPhysics: Boolean(restored.settings.enableFullRigidPhysics),
    rapierLoading: false,
    isRehydrated: true,
  });
};
