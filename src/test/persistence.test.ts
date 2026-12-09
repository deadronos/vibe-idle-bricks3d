import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  calculateOfflineIncome,
  createPersistOptions,
  createPureInitialState,
  extractPersistedSnapshot,
  partializeGameState,
} from '../store/slices/persistence';
import {
  MAX_OFFLINE_SECONDS,
  formatOfflineEarningsAnnouncement,
} from '../store/persistence/offlineIncome';
import { createDefaultPrestigePerks } from '../store/prestigePerks';
import type { GameState } from '../store/types';

describe('persistence slice and helpers', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should persist the current timestamp for offline progress calculations', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-23T12:00:00Z'));

    const options = createPersistOptions(() => ({ getState: () => ({}) as GameState }) as never);

    const partialize = options.partialize;
    expect(partialize).toBeDefined();

    const partial = partialize!({ lastSaveTime: 123 } as GameState);

    expect(partial.lastSaveTime).toBe(Date.now());
  });

  it('persists click damage, ball types and prestige perks', () => {
    const options = createPersistOptions(() => ({ getState: () => ({}) as GameState }) as never);
    const partial = options.partialize!({
      clickDamage: 8,
      clickDamageLevel: 4,
      unlockedBallTypes: ['normal', 'piercing'],
      prestigePerks: { startingBalls: 2, offlineEfficiency: 0, critMultiplier: 1, autoUpgrade: 0 },
    } as GameState);

    expect(partial).toMatchObject({
      clickDamage: 8,
      clickDamageLevel: 4,
      unlockedBallTypes: ['normal', 'piercing'],
      prestigePerks: { startingBalls: 2, critMultiplier: 1 },
    });
  });

  describe('createPureInitialState', () => {
    it('creates deterministic initial entities without reading localStorage when options are passed', () => {
      const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');

      const fresh = createPureInitialState({
        hasExistingSave: false,
        compactHudEnabled: true,
        now: 12345,
      });

      expect(getItemSpy).not.toHaveBeenCalled();
      expect(fresh.lastSaveTime).toBe(12345);
      expect(fresh.settings.compactHudEnabled).toBe(true);
      expect(fresh.bricks.length).toBeGreaterThan(0);
      expect(fresh.balls).toHaveLength(1);

      const saved = createPureInitialState({
        hasExistingSave: true,
        compactHudEnabled: false,
        now: 67890,
      });

      expect(getItemSpy).not.toHaveBeenCalled();
      expect(saved.lastSaveTime).toBe(67890);
      expect(saved.settings.compactHudEnabled).toBe(false);
      expect(saved.bricks).toEqual([]);
      expect(saved.balls).toEqual([]);
    });
  });

  describe('calculateOfflineIncome', () => {
    const baseState = {
      score: 100,
      lastSaveTime: 1_000_000,
      critChance: 0,
      prestigePerks: createDefaultPrestigePerks(),
      ballCount: 2,
      ballDamage: 5,
      ballSpeed: 0.2,
      prestigeMultiplier: 1,
    };

    it('returns zero earnings at or below the 60-second threshold and clamps negative deltas', () => {
      expect(calculateOfflineIncome(baseState, 1_000_000 + 60_000)).toEqual({
        secondsOffline: 60,
        offlineEarnings: 0,
      });
      expect(calculateOfflineIncome(baseState, 900_000)).toEqual({
        secondsOffline: 0,
        offlineEarnings: 0,
      });
    });

    it('scales earnings by dps, critChance, offlineEfficiency perk, and prestigeMultiplier', () => {
      // dps = 2 * 5 * 0.2 * (1 + 0.1 * 2) * (0.4 * (1 + 2 * 0.1)) = 2 * 1.2 * 0.48 = 1.152
      // earnings = floor(1.152 * 1000 * 2) = 2304
      const result = calculateOfflineIncome(
        {
          ...baseState,
          critChance: 0.1,
          prestigePerks: { ...createDefaultPrestigePerks(), offlineEfficiency: 2 },
          prestigeMultiplier: 2,
        },
        1_000_000 + 1_000_000
      );

      expect(result).toEqual({
        secondsOffline: 1000,
        offlineEarnings: 2304,
      });
      expect(formatOfflineEarningsAnnouncement(result.offlineEarnings)).toBe(
        'Welcome back! You earned 2,304 points while away.'
      );
    });

    it('caps elapsed offline time at 24 hours and avoids exceeding MAX_SAFE_INTEGER', () => {
      const result = calculateOfflineIncome(
        {
          ...baseState,
          score: Number.MAX_SAFE_INTEGER - 50,
          ballCount: 100,
          ballDamage: 1_000_000,
        },
        1_000_000 + 500_000_000
      );

      expect(result.secondsOffline).toBe(MAX_OFFLINE_SECONDS);
      expect(result.offlineEarnings).toBe(50);
    });
  });

  describe('schema helpers and persist options orchestration', () => {
    it('extracts persisted snapshots safely and partializes with explicit timestamps', () => {
      expect(extractPersistedSnapshot(null)).toBeUndefined();
      expect(extractPersistedSnapshot([])).toBeUndefined();
      expect(extractPersistedSnapshot('bad')).toBeUndefined();
      expect(extractPersistedSnapshot({ score: 42 })).toEqual({ score: 42 });

      const partial = partializeGameState({ score: 99, wave: 3 } as GameState, 777);
      expect(partial.score).toBe(99);
      expect(partial.wave).toBe(3);
      expect(partial.lastSaveTime).toBe(777);
    });

    it('computes offline income and invokes store.announce during rehydration', () => {
      vi.useFakeTimers();
      vi.setSystemTime(2_000_000);

      const announce = vi.fn();
      const setState = vi.fn();
      const currentState = {
        ...createPureInitialState({ hasExistingSave: false, now: 1_000_000 }),
        announce,
      } as unknown as GameState;

      const store = {
        getState: () => currentState,
        setState,
      };
      const options = createPersistOptions(() => store as never);

      const afterRehydrate = options.onRehydrateStorage?.(currentState);
      options.merge?.(
        {
          score: 100,
          ballCount: 2,
          ballDamage: 5,
          ballSpeed: 0.2,
          lastSaveTime: 1_000_000,
        },
        currentState
      );
      afterRehydrate?.(currentState, undefined);

      // dps = 2 * 5 * 0.2 * 0.4 = 0.8; 1000s => 800 points; total score = 900
      expect(setState).toHaveBeenCalledWith(
        expect.objectContaining({
          score: 900,
          isRehydrated: true,
        })
      );
      expect(announce).toHaveBeenCalledWith('Welcome back! You earned 800 points while away.');
    });
  });
});
