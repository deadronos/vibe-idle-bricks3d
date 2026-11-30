import type { GameStoreSlice } from '../types';
import { effectBus } from '../../../systems/EffectEventBus';
import {
  checkAndUnlockAchievements,
  getLegacyBallDamageLevel,
  getBallSpeedLevel,
} from '../../achievements';
import {
  CLICK_DAMAGE_UPGRADE_MULTIPLIER,
  DAMAGE_UPGRADE_MULTIPLIER,
  DEFAULT_CLICK_DAMAGE,
  getRemainingBallCapacity,
  MAX_BALL_COUNT,
  MAX_BALL_SPEED,
  MAX_CRIT_CHANCE,
} from '../../constants';
import { createInitialBall, getBallTypeForIndex } from '../../createInitials';
import { updateBallDamages, updateBallSpeeds } from '../balls';
import type { GameState } from '../../types';

/**
 * Calculates the cost for a specific level of an upgrade.
 */
const getLevelCost = (base: number, rate: number, level: number): number => {
  return Math.floor(base * Math.pow(rate, level));
};

/**
 * Calculates total cost for multiple levels of an upgrade.
 */
const getTotalCost = (base: number, rate: number, currentLevel: number, count: number): number => {
  let total = 0;
  for (let i = 0; i < count; i++) {
    total += getLevelCost(base, rate, currentLevel + i);
  }
  return total;
};

/**
 * Calculates how many levels can be bought with a given budget.
 */
const getMaxLevels = (
  base: number,
  rate: number,
  currentLevel: number,
  budget: number,
  maxLevelsAllowed: number = Infinity
): number => {
  let total = 0;
  let count = 0;
  while (count < maxLevelsAllowed) {
    const cost = getLevelCost(base, rate, currentLevel + count);
    if (total + cost > budget) break;
    total += cost;
    count++;
  }
  return count;
};

const getDamageLevel = (state: GameState) =>
  state.ballDamageLevel ?? getLegacyBallDamageLevel(state.ballDamage);

export const calculateBallDamageCost = (ballDamage: number, level?: number): number => {
  return getLevelCost(40, 1.35, (level ?? getLegacyBallDamageLevel(ballDamage)) - 1);
};

export const calculateBallSpeedCost = (ballSpeed: number): number => {
  const level = getBallSpeedLevel(ballSpeed) - 1;
  return getLevelCost(25, 1.2, level);
};

export const calculateBallCountCost = (ballCount: number): number => {
  return getLevelCost(75, 1.8, ballCount - 1);
};

export const calculateCritChanceCost = (critChance: number): number => {
  const level = Math.round(critChance * 100);
  return getLevelCost(150, 1.25, level);
};

export const calculateClickDamageCost = (clickDamageLevel = 1): number =>
  getLevelCost(30, 1.4, Math.max(0, clickDamageLevel - 1));

const getPurchaseCount = (
  state: GameState,
  base: number,
  rate: number,
  currentLevel: number,
  maxLevelsAllowed: number = Infinity
): number => {
  const mult = state.buyMultiplier || 1;
  if (mult === 'max') {
    return getMaxLevels(base, rate, currentLevel, state.score, maxLevelsAllowed);
  }
  return Math.min(mult, maxLevelsAllowed);
};

export const createUpgradesSlice: GameStoreSlice<
  Pick<
    GameState,
    | 'getBallDamageCost'
    | 'getBallSpeedCost'
    | 'getBallCountCost'
    | 'getCritChanceCost'
    | 'getClickDamageCost'
    | 'upgradeBallDamage'
    | 'upgradeBallSpeed'
    | 'upgradeBallCount'
    | 'upgradeCritChance'
    | 'upgradeClickDamage'
  >
> = (set, get) => ({
  getBallDamageCost: () => {
    const state = get();
    const level = getDamageLevel(state) - 1;
    const count = getPurchaseCount(state, 40, 1.35, level);
    return getTotalCost(40, 1.35, level, Math.max(1, count));
  },

  getBallSpeedCost: () => {
    const state = get();
    const level = getBallSpeedLevel(state.ballSpeed) - 1;
    const maxLevelsAllowed = Math.round((MAX_BALL_SPEED - state.ballSpeed) / 0.02);
    const count = getPurchaseCount(state, 25, 1.2, level, maxLevelsAllowed);
    return getTotalCost(25, 1.2, level, Math.max(1, count));
  },

  getBallCountCost: () => {
    const state = get();
    const count = getPurchaseCount(
      state,
      75,
      1.8,
      state.ballCount - 1,
      Math.min(
        MAX_BALL_COUNT - state.ballCount,
        getRemainingBallCapacity(state.balls.length, state.ballSpawnQueue ?? 0)
      )
    );
    return getTotalCost(75, 1.8, state.ballCount - 1, Math.max(1, count));
  },

  getCritChanceCost: () => {
    const state = get();
    const level = Math.round((state.critChance || 0) * 100);
    const maxLevelsAllowed = Math.round((MAX_CRIT_CHANCE - (state.critChance || 0)) * 100);
    const count = getPurchaseCount(state, 150, 1.25, level, maxLevelsAllowed);
    return getTotalCost(150, 1.25, level, Math.max(1, count));
  },

  getClickDamageCost: () => {
    const state = get();
    const level = (state.clickDamageLevel ?? 1) - 1;
    const count = getPurchaseCount(state, 30, 1.4, level);
    return getTotalCost(30, 1.4, level, Math.max(1, count));
  },

  upgradeBallDamage: () =>
    set((state) => {
      const level = getDamageLevel(state) - 1;
      const count = getPurchaseCount(state, 40, 1.35, level);
      if (count <= 0) return state;
      const cost = getTotalCost(40, 1.35, level, count);
      if (state.score >= cost) {
        let ballDamage = state.ballDamage;
        for (let i = 0; i < count; i++) {
          ballDamage = Math.max(ballDamage + 1, Math.round(ballDamage * DAMAGE_UPGRADE_MULTIPLIER));
        }
        const ballDamageLevel = getDamageLevel(state) + count;
        const score = state.score - cost;
        const unlockedAchievements = checkAndUnlockAchievements(state, {
          score,
          ballDamage,
          ballDamageLevel,
        });
        effectBus.emit({ type: 'upgrade_purchase' });
        return {
          score,
          ballDamage,
          ballDamageLevel,
          balls: updateBallDamages(state.balls, ballDamage),
          unlockedAchievements,
        };
      }
      return state;
    }),

  upgradeBallSpeed: () =>
    set((state) => {
      const level = getBallSpeedLevel(state.ballSpeed) - 1;
      const maxLevelsAllowed = Math.round((MAX_BALL_SPEED - state.ballSpeed) / 0.02);
      const count = getPurchaseCount(state, 25, 1.2, level, maxLevelsAllowed);
      if (count <= 0) return state;
      const cost = getTotalCost(25, 1.2, level, count);
      if (state.score >= cost) {
        const ballSpeed = Math.min(MAX_BALL_SPEED, state.ballSpeed + 0.02 * count);
        const score = state.score - cost;
        const unlockedAchievements = checkAndUnlockAchievements(state, { score, ballSpeed });
        effectBus.emit({ type: 'upgrade_purchase' });
        return {
          score,
          ballSpeed,
          balls: updateBallSpeeds(state.balls, ballSpeed),
          unlockedAchievements,
        };
      }
      return state;
    }),

  upgradeBallCount: () =>
    set((state) => {
      const count = getPurchaseCount(
        state,
        75,
        1.8,
        state.ballCount - 1,
        Math.min(
          MAX_BALL_COUNT - state.ballCount,
          getRemainingBallCapacity(state.balls.length, state.ballSpawnQueue ?? 0)
        )
      );
      if (count <= 0) return state;
      const cost = getTotalCost(75, 1.8, state.ballCount - 1, count);
      if (state.score >= cost) {
        const ballCount = state.ballCount + count;
        const score = state.score - cost;
        const newBalls = [];
        for (let i = 0; i < count; i++) {
          newBalls.push(
            createInitialBall(
              state.ballSpeed,
              state.ballDamage,
              getBallTypeForIndex(state.unlockedBallTypes, state.balls.length + i)
            )
          );
        }
        const unlockedAchievements = checkAndUnlockAchievements(state, { score, ballCount });
        effectBus.emit({ type: 'upgrade_purchase' });
        return {
          score,
          ballCount,
          balls: [...state.balls, ...newBalls],
          unlockedAchievements,
        };
      }
      return state;
    }),

  upgradeCritChance: () =>
    set((state) => {
      const currentCrit = state.critChance || 0;
      const level = Math.round(currentCrit * 100);
      const maxLevelsAllowed = Math.round((MAX_CRIT_CHANCE - currentCrit) * 100);
      const count = getPurchaseCount(state, 150, 1.25, level, maxLevelsAllowed);
      if (count <= 0) return state;
      const cost = getTotalCost(150, 1.25, level, count);
      if (state.score >= cost) {
        const critChance = currentCrit + 0.01 * count;
        const score = state.score - cost;
        const unlockedAchievements = checkAndUnlockAchievements(state, { score, critChance });
        effectBus.emit({ type: 'upgrade_purchase' });
        return {
          score,
          critChance,
          unlockedAchievements,
        };
      }
      return state;
    }),

  upgradeClickDamage: () =>
    set((state) => {
      const level = (state.clickDamageLevel ?? 1) - 1;
      const count = getPurchaseCount(state, 30, 1.4, level);
      if (count <= 0) return state;
      const cost = getTotalCost(30, 1.4, level, count);
      if (state.score >= cost) {
        let clickDamage = state.clickDamage ?? DEFAULT_CLICK_DAMAGE;
        for (let i = 0; i < count; i++) {
          clickDamage = Math.max(
            clickDamage + 1,
            Math.round(clickDamage * CLICK_DAMAGE_UPGRADE_MULTIPLIER)
          );
        }
        effectBus.emit({ type: 'upgrade_purchase' });
        return {
          score: state.score - cost,
          clickDamage,
          clickDamageLevel: level + 1 + count,
        };
      }
      return state;
    }),
});
