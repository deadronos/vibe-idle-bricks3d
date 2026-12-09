import type { StoreApi, UseBoundStore } from 'zustand';
import type { PersistOptions } from 'zustand/middleware';
import { checkAndUnlockAchievements } from '../achievements';
import { STORAGE_KEY } from '../constants';
import { createInitialBall, createInitialBricks, getBallTypeForIndex } from '../createInitials';
import type { GameState } from '../types';
import { createMetaStorage } from './metaStorage';
import { calculateOfflineIncome, formatOfflineEarningsAnnouncement } from './offlineIncome';
import { handleRehydrate, normalizeRehydrateState } from './rehydrate';
import {
  PERSIST_VERSION,
  extractPersistedSnapshot,
  partializeGameState,
  type PersistedState,
} from './schema';

/**
 * Configures the Zustand persistence middleware options and rehydration lifecycle.
 */
export const createPersistOptions = (
  getStore: () => UseBoundStore<StoreApi<GameState>>
): PersistOptions<GameState, PersistedState> => {
  let pendingPersistedState: Partial<PersistedState> | undefined;

  return {
    name: STORAGE_KEY,
    version: PERSIST_VERSION,
    skipHydration: true,
    partialize: (state) => partializeGameState(state),
    storage: createMetaStorage<PersistedState>(),
    merge: (persistedState, currentState) => {
      pendingPersistedState = extractPersistedSnapshot(persistedState);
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
          const { secondsOffline, offlineEarnings } = calculateOfflineIncome(restored, now);

          handleRehydrate(
            {
              ...restored,
              score: restored.score + offlineEarnings,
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
            store.getState().announce(formatOfflineEarningsAnnouncement(offlineEarnings));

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
