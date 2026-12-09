import {
  createPureInitialState,
  detectCompactHud,
  hasExistingStorage,
  type InitialGameState,
  type InitialStateOptions,
} from '../persistence';
import type { GameActions } from '../types';
import type { GameStoreSlice } from './types';

export {
  calculateOfflineIncome,
  createPersistOptions,
  createPureInitialState,
  extractPersistedSnapshot,
  partializeGameState,
  type InitialGameState,
  type InitialStateOptions,
  type PersistedState,
} from '../persistence';

/**
 * Builds the initial game state using current browser/storage defaults,
 * while permitting explicit overrides for deterministic tests.
 */
export const buildInitialState = (options: InitialStateOptions = {}): InitialGameState =>
  createPureInitialState({
    hasExistingSave: options.hasExistingSave ?? hasExistingStorage(),
    compactHudEnabled: options.compactHudEnabled ?? detectCompactHud(),
    now: options.now ?? Date.now(),
  });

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
