import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHitsSlice } from '../../store/slices/progression/hits';
import { effectBus } from '../../systems/EffectEventBus';
import type { GameState } from '../../store/types';
import type { StoreApi } from 'zustand';

vi.mock('../../systems/EffectEventBus', () => ({
  effectBus: { emit: vi.fn() },
}));

const mockCheckAchievements = vi.fn(() => []);
vi.mock('../../store/achievements', () => ({
  checkAndUnlockAchievements: () => mockCheckAchievements(),
}));

vi.mock('../../store/createInitials', () => ({
  createInitialBricks: () => [{ id: 'new-brick' }],
  getUnlockedBallTypes: () => ['normal'],
}));

const createBrick = (id: string) => ({
  id,
  health: 100,
  maxHealth: 100,
  position: [0, 0, 0] as [number, number, number],
  color: 'red',
  value: 10,
  type: 'normal' as const,
});

const createState = (overrides: Partial<GameState> = {}): GameState =>
  ({
    bricks: [createBrick('b1')],
    score: 0,
    bricksDestroyed: 0,
    comboCount: 0,
    comboMultiplier: 1,
    lastHitTime: 0,
    prestigeMultiplier: 1,
    unlockedAchievements: [],
    ...overrides,
  }) as unknown as GameState;

describe('hits slice', () => {
  let mockSet: ReturnType<typeof vi.fn>;
  let mockGet: ReturnType<typeof vi.fn>;
  let slice: ReturnType<typeof createHitsSlice>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    mockSet = vi.fn();
    mockGet = vi.fn();
    slice = createHitsSlice(mockSet as never, mockGet as never, {} as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const applyHits = (state: GameState, hits: Parameters<GameState['applyHits']>[0]) => {
    mockSet.mockImplementation((fn: Parameters<StoreApi<GameState>['setState']>[0]) => {
      if (typeof fn === 'function') Object.assign(state, fn(state));
    });
    slice.applyHits(hits);
    return state;
  };

  describe('damageBrick', () => {
    it('should delegate to applyHits', () => {
      const applyHitsMock = vi.fn();
      mockGet.mockReturnValue({ applyHits: applyHitsMock } as unknown as GameState);

      slice.damageBrick('brick1', 10);
      expect(applyHitsMock).toHaveBeenCalledWith([{ brickId: 'brick1', damage: 10 }]);
    });
  });

  describe('applyHits', () => {
    it('should decrease brick health and emit hit effect', () => {
      const state = {
        bricks: [{ id: 'brick1', health: 10, position: [0, 0, 0], color: 'red', value: 10 }],
        score: 0,
        bricksDestroyed: 0,
        comboMultiplier: 1,
        prestigeMultiplier: 1,
        unlockedAchievements: [],
      } as unknown as GameState;

      mockSet.mockImplementation((fn: Parameters<StoreApi<GameState>['setState']>[0]) => {
        if (typeof fn !== 'function') return;
        const result = fn(state);
        expect(result.bricks[0].health).toBe(5);
      });

      slice.applyHits([{ brickId: 'brick1', damage: 5 }]);
      expect(effectBus.emit).toHaveBeenCalledWith({
        type: 'brick_hit',
        position: [0, 0, 0],
        color: 'red',
        amount: 5,
        critical: false,
        combo: 1,
      });
    });

    it('should forward critical hits to the damage number effect', () => {
      const state = {
        bricks: [{ id: 'brick1', health: 100, position: [0, 0, 0], color: 'red', value: 10 }],
        score: 0,
        bricksDestroyed: 0,
        comboMultiplier: 1,
        prestigeMultiplier: 1,
        unlockedAchievements: [],
      } as unknown as GameState;

      mockSet.mockImplementation((fn: Parameters<StoreApi<GameState>['setState']>[0]) => {
        if (typeof fn === 'function') fn(state);
      });

      slice.applyHits([{ brickId: 'brick1', damage: 30, critical: true }]);

      expect(effectBus.emit).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'brick_hit', amount: 30, critical: true, combo: 1 })
      );
    });

    it('should destroy brick when health <= 0', () => {
      const state = {
        bricks: [{ id: 'brick1', health: 10, position: [0, 0, 0], color: 'red', value: 10 }],
        score: 0,
        bricksDestroyed: 0,
        comboMultiplier: 1,
        prestigeMultiplier: 1,
        unlockedAchievements: [],
      } as unknown as GameState;

      mockSet.mockImplementation((fn: Parameters<StoreApi<GameState>['setState']>[0]) => {
        if (typeof fn !== 'function') return;
        const result = fn(state);
        expect(result.bricks.length).toBe(0);
        expect(result.score).toBe(10);
        expect(result.bricksDestroyed).toBe(1);
        expect(result.comboCount).toBe(1);
      });

      slice.applyHits([{ brickId: 'brick1', damage: 10 }]);
    });

    it('should start a combo on a single brick hit', () => {
      const state = applyHits(createState(), [{ brickId: 'b1', damage: 5 }]);

      expect(state.bricks[0].health).toBe(95);
      expect(state.comboCount).toBe(1);
      expect(state.comboMultiplier).toBe(1.05);
      expect(state.lastHitTime).toBe(1000);
    });

    it('should build a combo from single hits on consecutive frames', () => {
      const state = applyHits(createState(), [{ brickId: 'b1', damage: 1 }]);

      vi.advanceTimersByTime(2000);
      applyHits(state, [{ brickId: 'b1', damage: 1 }]);

      expect(state.comboCount).toBe(2);
      expect(state.comboMultiplier).toBe(1.1);
      expect(state.lastHitTime).toBe(3000);
      expect(effectBus.emit).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: 'brick_hit', combo: 2 })
      );
    });

    it('should continue a combo at the three-second boundary', () => {
      const state = applyHits(createState(), [{ brickId: 'b1', damage: 1 }]);

      vi.advanceTimersByTime(3000);
      applyHits(state, [{ brickId: 'b1', damage: 1 }]);

      expect(state.comboCount).toBe(2);
      expect(state.comboMultiplier).toBe(1.1);
      expect(state.lastHitTime).toBe(4000);
    });

    it('should start a new combo after the three-second window', () => {
      const state = applyHits(createState(), [{ brickId: 'b1', damage: 1 }]);

      vi.advanceTimersByTime(3001);
      applyHits(state, [{ brickId: 'b1', damage: 1 }]);

      expect(state.comboCount).toBe(1);
      expect(state.comboMultiplier).toBe(1.05);
      expect(state.lastHitTime).toBe(4001);
    });

    it('should count each valid hit in the same frame', () => {
      const state = applyHits(createState({ bricks: [createBrick('b1'), createBrick('b2')] }), [
        { brickId: 'b1', damage: 1 },
        { brickId: 'b2', damage: 1 },
      ]);

      expect(state.comboCount).toBe(2);
      expect(state.comboMultiplier).toBe(1.1);
    });

    it('should not start or extend a combo for a missing brick', () => {
      const state = createState({ comboCount: 3, comboMultiplier: 1.15, lastHitTime: 500 });

      applyHits(state, [{ brickId: 'missing', damage: 1 }]);

      expect(state.comboCount).toBe(3);
      expect(state.comboMultiplier).toBe(1.15);
      expect(state.lastHitTime).toBe(500);
    });

    it('emits a wave-clear event when regenerating the next wave', () => {
      const state = createState({ wave: 1, maxWaveReached: 1, score: 100 });
      mockSet.mockImplementation((fn: Parameters<StoreApi<GameState>['setState']>[0]) => {
        if (typeof fn === 'function') Object.assign(state, fn(state));
      });

      slice.regenerateBricks();

      expect(effectBus.emit).toHaveBeenCalledWith({ type: 'wave_clear', amount: 2 });
      expect(state.wave).toBe(2);
      expect(state.score).toBe(140); // 100 + floor(20 * 2 * 1)
    });

    it('applies prestigeMultiplier to wave-clear score rewards', () => {
      const state = createState({
        wave: 1,
        maxWaveReached: 1,
        score: 100,
        prestigeMultiplier: 2.25,
      });
      mockSet.mockImplementation((fn: Parameters<StoreApi<GameState>['setState']>[0]) => {
        if (typeof fn === 'function') Object.assign(state, fn(state));
      });

      slice.regenerateBricks();

      expect(state.wave).toBe(2);
      expect(state.score).toBe(190); // 100 + floor(20 * 2 * 2.25)
    });
  });
});
