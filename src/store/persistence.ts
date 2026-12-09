/**
 * Exports persistence-related utilities.
 * Includes initial state builders, offline income, schema helpers, storage, and rehydration logic.
 */
export {
  DEFAULT_GRAPHICS_QUALITY,
  createDefaultSettings,
  createPureInitialState,
  detectCompactHud,
} from './persistence/initialState';
export type { InitialGameState, InitialStateOptions } from './persistence/initialState';
export { createMetaStorage, hasExistingStorage } from './persistence/metaStorage';
export {
  BASE_OFFLINE_EFFICIENCY,
  MAX_OFFLINE_SECONDS,
  MIN_OFFLINE_SECONDS,
  calculateOfflineIncome,
  formatOfflineEarningsAnnouncement,
} from './persistence/offlineIncome';
export type { OfflineIncomeInput, OfflineIncomeResult } from './persistence/offlineIncome';
export { createPersistOptions } from './persistence/persistOptions';
export { handleRehydrate, normalizeRehydrateState } from './persistence/rehydrate';
export type {
  NormalizedRehydrateState,
  RehydrateDeps,
  RehydrateState,
} from './persistence/rehydrate';
export {
  PERSIST_VERSION,
  extractPersistedSnapshot,
  partializeGameState,
} from './persistence/schema';
export type { PersistedState } from './persistence/schema';
