import type { GameStoreSlice } from '../types';
import {
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  DEFAULT_WAVE,
  PRESTIGE_MIN_WAVE,
} from '../../constants';
import { createInitialBall, createInitialBricks } from '../../createInitials';
import {
  PRESTIGE_PERKS,
  calculatePrestigeMultiplier,
  createDefaultPrestigePerks,
  getPerkLevel,
  getPrestigePerkCost,
  getStartingBallCount,
} from '../../prestigePerks';
import { buildInitialState } from '../persistence';

/**
 * Calculates the prestige reward based on the maximum wave reached.
 *
 * @param {number} maxWaveReached - The highest wave number reached.
 * @returns {number} The amount of vibe crystals to reward.
 */
export const calculatePrestigeReward = (maxWaveReached: number): number => {
  if (maxWaveReached < PRESTIGE_MIN_WAVE) return 0;
  return 5 * (maxWaveReached - PRESTIGE_MIN_WAVE + 1);
};

/**
 * Creates the prestige slice of the game store.
 * Manages the prestige mechanic, resetting progress for rewards.
 *
 * @param {Function} set - The Zustand set function.
 * @param {Function} get - The Zustand get function.
 * @param {Object} store - The Zustand store API.
 * @returns {Object} The prestige slice actions.
 */
export const createPrestigeSlice: GameStoreSlice<{
  getPrestigeReward: () => number;
  performPrestige: () => void;
  purchasePrestigePerk: (perkId: import('../../prestigePerks').PrestigePerkId) => void;
  getPrestigePerkCost: (perkId: import('../../prestigePerks').PrestigePerkId) => number;
}> = (set, get) => ({
  getPrestigeReward: () => {
    const { maxWaveReached } = get();
    return calculatePrestigeReward(maxWaveReached);
  },

  performPrestige: () =>
    set((state) => {
      const reward = calculatePrestigeReward(state.maxWaveReached);
      if (reward <= 0) return state;

      const vibeCrystals = state.vibeCrystals + reward;
      const totalVibeCrystalsEarned =
        Math.max(state.totalVibeCrystalsEarned ?? 0, state.vibeCrystals) + reward;
      const prestigeLevel = state.prestigeLevel + 1;
      const prestigeMultiplier = calculatePrestigeMultiplier(totalVibeCrystalsEarned);
      const prestigePerks = state.prestigePerks ?? createDefaultPrestigePerks();
      const startingBalls = getStartingBallCount(prestigePerks);

      return {
        ...buildInitialState(),
        unlockedAchievements: state.unlockedAchievements,
        settings: state.settings,
        vibeCrystals,
        totalVibeCrystalsEarned,
        prestigeLevel,
        prestigeMultiplier,
        prestigePerks,
        ballCount: startingBalls,
        balls: Array.from({ length: startingBalls }, () =>
          createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'normal')
        ),
        bricks: createInitialBricks(DEFAULT_WAVE),
        latestAnnouncement: `Prestiged: +${reward} Vibe Crystal${reward !== 1 ? 's' : ''} (+${Math.round((prestigeMultiplier - 1) * 100)}% score)`,
      };
    }),

  getPrestigePerkCost: (perkId) => getPrestigePerkCost(getPerkLevel(get().prestigePerks, perkId)),

  purchasePrestigePerk: (perkId) =>
    set((state) => {
      const definition = PRESTIGE_PERKS.find((perk) => perk.id === perkId);
      if (!definition) return state;

      const perks = state.prestigePerks ?? createDefaultPrestigePerks();
      const level = getPerkLevel(perks, perkId);
      if (level >= definition.maxLevel) return state;

      const cost = getPrestigePerkCost(level);
      if (state.vibeCrystals < cost) return state;

      const vibeCrystals = state.vibeCrystals - cost;
      return {
        vibeCrystals,
        prestigePerks: { ...perks, [perkId]: level + 1 },
        latestAnnouncement: `Perk unlocked: ${definition.name} Lv.${level + 1}`,
      };
    }),
});
