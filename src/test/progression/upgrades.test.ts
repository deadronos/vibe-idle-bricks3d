import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  calculateBallDamageCost,
  calculateBallSpeedCost,
  calculateBallCountCost,
  calculateCritChanceCost,
  createUpgradesSlice,
  getUpgradePreview,
} from '../../store/slices/progression/upgrades';
import { MAX_BALL_COUNT, MAX_BALL_SPEED, MAX_CRIT_CHANCE } from '../../store/constants';
import * as createInitials from '../../store/createInitials';
import * as balls from '../../store/slices/balls';
import type { Ball } from '../../store/types';
import { effectBus } from '../../systems/EffectEventBus';

vi.mock('../../systems/EffectEventBus', () => ({
  effectBus: { emit: vi.fn() },
}));

vi.mock('../../store/achievements', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store/achievements')>();
  return {
    ...actual,
    checkAndUnlockAchievements: vi.fn(() => ['mock-achievement']),
    getBallSpeedLevel: (speed: number) => Math.round((speed - 0.1) / 0.02) + 1,
  };
});

vi.mock('../../store/createInitials', () => ({
  createInitialBall: vi.fn(() => ({ id: 'new-ball' })),
  getBallTypeForIndex: () => 'normal',
}));

vi.mock('../../store/slices/balls', () => ({
  updateBallDamages: vi.fn((balls: Ball[], damage: number) =>
    balls.map((ball) => ({ ...ball, damage }))
  ),
  updateBallSpeeds: vi.fn((balls: Ball[], speed: number) =>
    balls.map((ball) => ({ ...ball, velocity: [speed, speed, speed] as Ball['velocity'] }))
  ),
}));

describe('upgrades slice', () => {
  const mockSet = vi.fn();
  const mockGet = vi.fn();
  const buildSlice = () => createUpgradesSlice(mockSet, mockGet, {} as never);

  describe('calculations', () => {
    it('calculateBallDamageCost', () => {
      expect(calculateBallDamageCost(1, 1)).toBe(40);
      expect(calculateBallDamageCost(2, 2)).toBe(54);
    });

    it('calculateBallSpeedCost', () => {
      // level 1 (speed 0.1) -> 25
      expect(calculateBallSpeedCost(0.1)).toBe(25);
    });

    it('calculateBallCountCost', () => {
      expect(calculateBallCountCost(1)).toBe(75);
      expect(calculateBallCountCost(2)).toBe(135);
    });

    it('calculateCritChanceCost', () => {
      // level 0 (chance 0) -> 150
      expect(calculateCritChanceCost(0)).toBe(150);
      // level 1 (chance 0.01) -> 150 * 1.25 = 187
      expect(calculateCritChanceCost(0.01)).toBe(187);
    });
  });

  describe('actions', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('upgradeBallDamage should upgrade if score is sufficient', () => {
      const slice = buildSlice();
      const state = {
        score: 100,
        ballDamage: 1,
        ballDamageLevel: 1,
        balls: [{ id: 'ball1', damage: 1 }],
        buyMultiplier: 1,
      };

      mockGet.mockReturnValue(state);
      slice.upgradeBallDamage();
      const updater = mockSet.mock.calls[0][0];
      const result = updater(state);

      expect(result.score).toBe(60); // 100 - 40
      expect(result.ballDamage).toBe(2);
      expect(result.ballDamageLevel).toBe(2);
      expect(balls.updateBallDamages).toHaveBeenCalled();
      expect(effectBus.emit).toHaveBeenCalledWith({ type: 'upgrade_purchase' });
    });

    it('upgradeBallSpeed should upgrade if score is sufficient', () => {
      mockSet.mockClear();
      const slice = buildSlice();
      const state = {
        score: 100,
        ballSpeed: 0.1,
        balls: [{ id: 'ball1', speed: 0.1 }],
        buyMultiplier: 1,
      };

      mockGet.mockReturnValue(state);
      slice.upgradeBallSpeed();
      const updater = mockSet.mock.calls[0][0];
      const result = updater(state);

      expect(result.score).toBe(75); // 100 - 25
      expect(result.ballSpeed).toBeCloseTo(0.12);
      expect(balls.updateBallSpeeds).toHaveBeenCalled();
      expect(effectBus.emit).toHaveBeenCalledWith({ type: 'upgrade_purchase' });
    });

    it('upgradeBallCount should upgrade if score is sufficient and below max', () => {
      mockSet.mockClear();
      const slice = buildSlice();
      const state = {
        score: 200,
        ballCount: 1,
        ballSpeed: 0.1,
        ballDamage: 1,
        balls: [{ id: 'ball1' }],
        buyMultiplier: 1,
      };

      mockGet.mockReturnValue(state);
      slice.upgradeBallCount();
      const updater = mockSet.mock.calls[0][0];
      const result = updater(state);

      expect(result.score).toBe(125); // 200 - 75
      expect(result.ballCount).toBe(2);
      expect(result.balls.length).toBe(2);
      expect(createInitials.createInitialBall).toHaveBeenCalled();
      expect(effectBus.emit).toHaveBeenCalledWith({ type: 'upgrade_purchase' });
    });

    it('should not upgrade if score is insufficient', () => {
      mockSet.mockClear();
      const slice = buildSlice();
      const state = {
        score: 0,
        ballDamage: 1,
        balls: [],
        buyMultiplier: 1,
      };

      mockGet.mockReturnValue(state);
      slice.upgradeBallDamage();
      const updater = mockSet.mock.calls[0][0];
      const result = updater(state);

      expect(result).toEqual(state);
      expect(effectBus.emit).not.toHaveBeenCalled();
    });

    it('upgradeCritChance should upgrade if score is sufficient', () => {
      mockSet.mockClear();
      const slice = buildSlice();
      const state = {
        score: 300,
        critChance: 0,
        buyMultiplier: 1,
      };

      mockGet.mockReturnValue(state);
      slice.upgradeCritChance();
      const updater = mockSet.mock.calls[0][0];
      const result = updater(state);

      expect(result.score).toBe(150); // 300 - 150
      expect(result.critChance).toBeCloseTo(0.01);
      expect(effectBus.emit).toHaveBeenCalledWith({ type: 'upgrade_purchase' });
    });

    it('upgradeCritChance should not upgrade if score insufficient', () => {
      mockSet.mockClear();
      const slice = buildSlice();
      const state = {
        score: 0,
        critChance: 0,
        buyMultiplier: 1,
      };
      mockGet.mockReturnValue(state);
      slice.upgradeCritChance();
      const updater = mockSet.mock.calls[0][0];
      const result = updater(state);
      expect(result).toEqual(state);
    });

    it('upgradeBallSpeed should stop at MAX_BALL_SPEED', () => {
      mockSet.mockClear();
      const slice = buildSlice();
      const state = {
        score: 100000,
        ballSpeed: MAX_BALL_SPEED - 0.02,
        balls: [],
        buyMultiplier: 10 as const,
      };

      mockGet.mockReturnValue(state);
      slice.upgradeBallSpeed();
      const result = mockSet.mock.calls[0][0](state);
      expect(result.ballSpeed).toBe(MAX_BALL_SPEED);

      const maxedState = { ...state, ballSpeed: MAX_BALL_SPEED };
      mockGet.mockReturnValue(maxedState);
      slice.upgradeBallSpeed();
      expect(mockSet.mock.calls[1][0](maxedState)).toBe(maxedState);
    });

    it('upgradeCritChance should not upgrade if maxed out', () => {
      mockSet.mockClear();
      const slice = buildSlice();
      const state = {
        score: 10000,
        critChance: MAX_CRIT_CHANCE,
        buyMultiplier: 1,
      };
      mockGet.mockReturnValue(state);
      slice.upgradeCritChance();
      const updater = mockSet.mock.calls[0][0];
      const result = updater(state);
      expect(result).toEqual(state);
    });
  });

  describe('getUpgradePreview', () => {
    const basePreviewState = {
      score: 100_000,
      buyMultiplier: 1 as const,
      clickDamage: 1,
      clickDamageLevel: 1,
      ballDamage: 1,
      ballDamageLevel: 1,
      ballSpeed: 0.1,
      ballCount: 1,
      balls: [],
      ballSpawnQueue: 0,
      critChance: 0,
    };

    it('clamps fixed bulk multiplier to remaining cap levels and marks reachesCap', () => {
      const preview = getUpgradePreview('ballSpeed', {
        ...basePreviewState,
        ballSpeed: 0.26,
        buyMultiplier: 10,
      });

      expect(preview.quantity).toBe(2);
      expect(preview.nextStat).toBeCloseTo(MAX_BALL_SPEED);
      expect(preview.reachesCap).toBe(true);
      expect(preview.isCapped).toBe(false);
      expect(preview.disabled).toBe(false);
      expect(preview.disabledReason).toBeNull();
    });

    it('reports exact affordable quantity for MAX when score buys fewer than cap', () => {
      const preview = getUpgradePreview('ballSpeed', {
        ...basePreviewState,
        score: 60, // level 0 = 25, level 1 = 30 (total 55), level 2 = 36 (total 91 > 60)
        buyMultiplier: 'max',
      });

      expect(preview.quantity).toBe(2);
      expect(preview.cost).toBe(55);
      expect(preview.nextStat).toBeCloseTo(0.14);
      expect(preview.reachesCap).toBe(false);
      expect(preview.disabled).toBe(false);
    });

    it('distinguishes insufficient-score from maxed and capacity caps', () => {
      const unaffordableMax = getUpgradePreview('ballSpeed', {
        ...basePreviewState,
        score: 10,
        buyMultiplier: 'max',
      });
      expect(unaffordableMax.quantity).toBe(0);
      expect(unaffordableMax.cost).toBe(25);
      expect(unaffordableMax.disabled).toBe(true);
      expect(unaffordableMax.disabledReason).toBe('insufficient-score');

      const maxedAtZeroScore = getUpgradePreview('ballSpeed', {
        ...basePreviewState,
        score: 0,
        ballSpeed: MAX_BALL_SPEED,
        buyMultiplier: 'max',
      });
      expect(maxedAtZeroScore.isCapped).toBe(true);
      expect(maxedAtZeroScore.disabled).toBe(true);
      expect(maxedAtZeroScore.disabledReason).toBe('maxed');

      const capacityCapped = getUpgradePreview('ballCount', {
        ...basePreviewState,
        ballCount: MAX_BALL_COUNT - 1,
        balls: Array.from({ length: MAX_BALL_COUNT - 1 }),
        ballSpawnQueue: 1,
      });
      expect(capacityCapped.isCapped).toBe(true);
      expect(capacityCapped.disabled).toBe(true);
      expect(capacityCapped.disabledReason).toBe('capacity');
    });
  });
});
