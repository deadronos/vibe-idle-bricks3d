import { OFFLINE_EFFICIENCY_PER_LEVEL } from '../constants';
import { getPerkLevel } from '../prestigePerks';
import type { NormalizedRehydrateState } from './rehydrate';

export const MIN_OFFLINE_SECONDS = 60;
export const MAX_OFFLINE_SECONDS = 86400;
export const BASE_OFFLINE_EFFICIENCY = 0.4;

/**
 * Subset of normalized rehydrated state required to calculate offline progress.
 */
export type OfflineIncomeInput = Pick<
  NormalizedRehydrateState,
  | 'score'
  | 'lastSaveTime'
  | 'critChance'
  | 'prestigePerks'
  | 'ballCount'
  | 'ballDamage'
  | 'ballSpeed'
  | 'prestigeMultiplier'
>;

/**
 * Result of calculating offline progress between saves.
 */
export interface OfflineIncomeResult {
  secondsOffline: number;
  offlineEarnings: number;
}

/**
 * Purely computes elapsed offline duration and score earned while away.
 */
export const calculateOfflineIncome = (
  state: OfflineIncomeInput,
  now = Date.now()
): OfflineIncomeResult => {
  const secondsOffline = Math.min(
    Math.max(0, (now - (state.lastSaveTime ?? now)) / 1000),
    MAX_OFFLINE_SECONDS
  );

  if (secondsOffline <= MIN_OFFLINE_SECONDS) {
    return { secondsOffline, offlineEarnings: 0 };
  }

  const critMultiplier = 1 + state.critChance * 2;
  const offlinePerk = getPerkLevel(state.prestigePerks, 'offlineEfficiency');
  const efficiency = BASE_OFFLINE_EFFICIENCY * (1 + offlinePerk * OFFLINE_EFFICIENCY_PER_LEVEL);
  const dps = state.ballCount * state.ballDamage * state.ballSpeed * critMultiplier * efficiency;

  const offlineEarnings = Math.min(
    Number.MAX_SAFE_INTEGER - state.score,
    Math.floor(dps * secondsOffline * state.prestigeMultiplier)
  );

  return {
    secondsOffline,
    offlineEarnings: Math.max(0, offlineEarnings),
  };
};

/**
 * Formats the player-facing announcement for offline earnings.
 */
export const formatOfflineEarningsAnnouncement = (offlineEarnings: number): string =>
  `Welcome back! You earned ${offlineEarnings.toLocaleString()} points while away.`;
