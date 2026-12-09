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
import type { Ball, BuyMultiplier, GameState } from '../../types';

export type UpgradeId = 'clickDamage' | 'ballDamage' | 'ballSpeed' | 'ballCount' | 'critChance';

export type UpgradeDisabledReason = 'maxed' | 'capacity' | 'insufficient-score' | null;

export interface UpgradePreview {
  id: UpgradeId;
  requestedMultiplier: BuyMultiplier;
  quantity: number;
  cost: number;
  isCapped: boolean;
  reachesCap: boolean;
  disabled: boolean;
  disabledReason: UpgradeDisabledReason;
  currentStat: number;
  nextStat: number;
  currentLevel: number;
  nextLevel: number;
  remainingLevels: number;
}

type UpgradePreviewState = Pick<
  GameState,
  | 'score'
  | 'buyMultiplier'
  | 'clickDamage'
  | 'clickDamageLevel'
  | 'ballDamage'
  | 'ballDamageLevel'
  | 'ballSpeed'
  | 'ballCount'
  | 'ballSpawnQueue'
  | 'critChance'
> & {
  balls: { length: number };
};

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

const getDamageLevel = (state: Pick<UpgradePreviewState, 'ballDamage' | 'ballDamageLevel'>) =>
  state.ballDamageLevel ?? getLegacyBallDamageLevel(state.ballDamage);

const applyDamageSteps = (initialDamage: number, multiplier: number, count: number): number => {
  let damage = initialDamage;
  for (let i = 0; i < count; i++) {
    damage = Math.max(damage + 1, Math.round(damage * multiplier));
  }
  return damage;
};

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
  state: Pick<UpgradePreviewState, 'score' | 'buyMultiplier'>,
  base: number,
  rate: number,
  currentLevel: number,
  maxLevelsAllowed: number = Infinity
): number => {
  const clampedMax = Math.max(0, maxLevelsAllowed);
  const mult = state.buyMultiplier || 1;
  if (mult === 'max') {
    return getMaxLevels(base, rate, currentLevel, state.score, clampedMax);
  }
  return Math.min(mult, clampedMax);
};

/**
 * Computes the exact purchasable quantity, cost, resulting stat/level,
 * and cap/affordability disabled reason for an upgrade.
 */
export const getUpgradePreview = (id: UpgradeId, state: UpgradePreviewState): UpgradePreview => {
  const requestedMultiplier = state.buyMultiplier || 1;

  switch (id) {
    case 'clickDamage': {
      const currentLevel = state.clickDamageLevel ?? 1;
      const levelIndex = currentLevel - 1;
      const quantity = getPurchaseCount(state, 30, 1.4, levelIndex);
      const cost = getTotalCost(30, 1.4, levelIndex, Math.max(1, quantity));
      const currentStat = state.clickDamage ?? DEFAULT_CLICK_DAMAGE;
      const nextStat = applyDamageSteps(currentStat, CLICK_DAMAGE_UPGRADE_MULTIPLIER, quantity);
      const disabled = quantity === 0 || state.score < cost;
      return {
        id,
        requestedMultiplier,
        quantity,
        cost,
        isCapped: false,
        reachesCap: false,
        disabled,
        disabledReason: disabled ? 'insufficient-score' : null,
        currentStat,
        nextStat,
        currentLevel,
        nextLevel: currentLevel + quantity,
        remainingLevels: Infinity,
      };
    }

    case 'ballDamage': {
      const currentLevel = getDamageLevel(state);
      const levelIndex = currentLevel - 1;
      const quantity = getPurchaseCount(state, 40, 1.35, levelIndex);
      const cost = getTotalCost(40, 1.35, levelIndex, Math.max(1, quantity));
      const currentStat = state.ballDamage;
      const nextStat = applyDamageSteps(currentStat, DAMAGE_UPGRADE_MULTIPLIER, quantity);
      const disabled = quantity === 0 || state.score < cost;
      return {
        id,
        requestedMultiplier,
        quantity,
        cost,
        isCapped: false,
        reachesCap: false,
        disabled,
        disabledReason: disabled ? 'insufficient-score' : null,
        currentStat,
        nextStat,
        currentLevel,
        nextLevel: currentLevel + quantity,
        remainingLevels: Infinity,
      };
    }

    case 'ballSpeed': {
      const currentLevel = getBallSpeedLevel(state.ballSpeed);
      const levelIndex = currentLevel - 1;
      const remainingLevels = Math.max(0, Math.round((MAX_BALL_SPEED - state.ballSpeed) / 0.02));
      const isCapped = state.ballSpeed >= MAX_BALL_SPEED || remainingLevels === 0;
      const quantity = isCapped ? 0 : getPurchaseCount(state, 25, 1.2, levelIndex, remainingLevels);
      const cost = getTotalCost(25, 1.2, levelIndex, Math.max(1, quantity));
      const currentStat = state.ballSpeed;
      const nextStat = Math.min(MAX_BALL_SPEED, currentStat + 0.02 * quantity);
      const reachesCap = !isCapped && quantity > 0 && quantity === remainingLevels;
      const disabled = isCapped || quantity === 0 || state.score < cost;
      const disabledReason: UpgradeDisabledReason = isCapped
        ? 'maxed'
        : disabled
          ? 'insufficient-score'
          : null;
      return {
        id,
        requestedMultiplier,
        quantity,
        cost,
        isCapped,
        reachesCap,
        disabled,
        disabledReason,
        currentStat,
        nextStat,
        currentLevel,
        nextLevel: currentLevel + quantity,
        remainingLevels,
      };
    }

    case 'ballCount': {
      const currentLevel = state.ballCount;
      const levelIndex = currentLevel - 1;
      const statRemaining = Math.max(0, MAX_BALL_COUNT - state.ballCount);
      const capacityRemaining = getRemainingBallCapacity(
        state.balls.length,
        state.ballSpawnQueue ?? 0
      );
      const remainingLevels = Math.min(statRemaining, capacityRemaining);
      const isStatMaxed = state.ballCount >= MAX_BALL_COUNT || statRemaining === 0;
      const isCapacityCapped = !isStatMaxed && capacityRemaining === 0;
      const isCapped = isStatMaxed || isCapacityCapped;
      const quantity = isCapped ? 0 : getPurchaseCount(state, 75, 1.8, levelIndex, remainingLevels);
      const cost = getTotalCost(75, 1.8, levelIndex, Math.max(1, quantity));
      const currentStat = state.ballCount;
      const nextStat = currentStat + quantity;
      const reachesCap = !isCapped && quantity > 0 && quantity === remainingLevels;
      const disabled = isCapped || quantity === 0 || state.score < cost;
      const disabledReason: UpgradeDisabledReason = isStatMaxed
        ? 'maxed'
        : isCapacityCapped
          ? 'capacity'
          : disabled
            ? 'insufficient-score'
            : null;
      return {
        id,
        requestedMultiplier,
        quantity,
        cost,
        isCapped,
        reachesCap,
        disabled,
        disabledReason,
        currentStat,
        nextStat,
        currentLevel,
        nextLevel: currentLevel + quantity,
        remainingLevels,
      };
    }

    case 'critChance': {
      const currentCrit = state.critChance || 0;
      const currentLevel = Math.round(currentCrit * 100);
      const remainingLevels = Math.max(0, Math.round((MAX_CRIT_CHANCE - currentCrit) * 100));
      const isCapped = currentCrit >= MAX_CRIT_CHANCE || remainingLevels === 0;
      const quantity = isCapped
        ? 0
        : getPurchaseCount(state, 150, 1.25, currentLevel, remainingLevels);
      const cost = getTotalCost(150, 1.25, currentLevel, Math.max(1, quantity));
      const nextStat = Math.min(MAX_CRIT_CHANCE, currentCrit + 0.01 * quantity);
      const reachesCap = !isCapped && quantity > 0 && quantity === remainingLevels;
      const disabled = isCapped || quantity === 0 || state.score < cost;
      const disabledReason: UpgradeDisabledReason = isCapped
        ? 'maxed'
        : disabled
          ? 'insufficient-score'
          : null;
      return {
        id,
        requestedMultiplier,
        quantity,
        cost,
        isCapped,
        reachesCap,
        disabled,
        disabledReason,
        currentStat: currentCrit,
        nextStat,
        currentLevel,
        nextLevel: currentLevel + quantity,
        remainingLevels,
      };
    }
  }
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
  getBallDamageCost: () => getUpgradePreview('ballDamage', get()).cost,

  getBallSpeedCost: () => getUpgradePreview('ballSpeed', get()).cost,

  getBallCountCost: () => getUpgradePreview('ballCount', get()).cost,

  getCritChanceCost: () => getUpgradePreview('critChance', get()).cost,

  getClickDamageCost: () => getUpgradePreview('clickDamage', get()).cost,

  upgradeBallDamage: () =>
    set((state) => {
      const preview = getUpgradePreview('ballDamage', state);
      if (preview.disabled || preview.quantity <= 0) return state;
      const ballDamage = preview.nextStat;
      const ballDamageLevel = preview.nextLevel;
      const score = state.score - preview.cost;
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
    }),

  upgradeBallSpeed: () =>
    set((state) => {
      const preview = getUpgradePreview('ballSpeed', state);
      if (preview.disabled || preview.quantity <= 0) return state;
      const ballSpeed = preview.nextStat;
      const score = state.score - preview.cost;
      const unlockedAchievements = checkAndUnlockAchievements(state, { score, ballSpeed });
      effectBus.emit({ type: 'upgrade_purchase' });
      return {
        score,
        ballSpeed,
        balls: updateBallSpeeds(state.balls, ballSpeed),
        unlockedAchievements,
      };
    }),

  upgradeBallCount: () =>
    set((state) => {
      const preview = getUpgradePreview('ballCount', state);
      if (preview.disabled || preview.quantity <= 0) return state;
      const ballCount = preview.nextStat;
      const score = state.score - preview.cost;
      const newBalls: Ball[] = [];
      for (let i = 0; i < preview.quantity; i++) {
        newBalls.push(
          createInitialBall(
            state.ballSpeed,
            state.ballDamage,
            getBallTypeForIndex(state.unlockedBallTypes, state.balls.length + i, [
              ...state.balls,
              ...newBalls,
            ])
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
    }),

  upgradeCritChance: () =>
    set((state) => {
      const preview = getUpgradePreview('critChance', state);
      if (preview.disabled || preview.quantity <= 0) return state;
      const critChance = preview.nextStat;
      const score = state.score - preview.cost;
      const unlockedAchievements = checkAndUnlockAchievements(state, { score, critChance });
      effectBus.emit({ type: 'upgrade_purchase' });
      return {
        score,
        critChance,
        unlockedAchievements,
      };
    }),

  upgradeClickDamage: () =>
    set((state) => {
      const preview = getUpgradePreview('clickDamage', state);
      if (preview.disabled || preview.quantity <= 0) return state;
      effectBus.emit({ type: 'upgrade_purchase' });
      return {
        score: state.score - preview.cost,
        clickDamage: preview.nextStat,
        clickDamageLevel: preview.nextLevel,
      };
    }),
});
