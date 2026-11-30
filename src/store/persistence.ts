/**
 * Exports persistence-related utilities.
 * Includes storage creation, existing storage checks, and rehydration logic.
 */
export { createMetaStorage, hasExistingStorage } from './persistence/metaStorage';
export { handleRehydrate, normalizeRehydrateState } from './persistence/rehydrate';
export type {
  NormalizedRehydrateState,
  RehydrateDeps,
  RehydrateState,
} from './persistence/rehydrate';
