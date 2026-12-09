import type { GameState } from '../types';

export const PERSIST_VERSION = 1;

/**
 * State properties that are persisted to storage.
 */
export type PersistedState = Pick<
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
 * Extracts the persisted subset of game state with a timestamp.
 */
export const partializeGameState = (state: GameState, now = Date.now()): PersistedState => ({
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
  lastSaveTime: now,
});

/**
 * Validates that an unknown persisted payload is a plain object snapshot.
 */
export const extractPersistedSnapshot = (
  persistedState: unknown
): Partial<PersistedState> | undefined => {
  if (!persistedState || typeof persistedState !== 'object' || Array.isArray(persistedState)) {
    return undefined;
  }
  return persistedState as Partial<PersistedState>;
};
