import { describe, expect, it, vi } from 'vitest';
import {
  BALL_TYPE_COLORS,
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_SPEED,
  DEFAULT_WAVE,
} from '../store/constants';
import {
  createInitialBall,
  createInitialBricks,
  getBallTypeForIndex,
  getUnlockedBallTypes,
  getWaveFormation,
} from '../store/createInitials';
import { getBallCritChance, getCritMultiplier } from '../engine/physics/utils';
import {
  createDefaultPrestigePerks,
  getPrestigePerkCost,
  getStartingBallCount,
  normalizePrestigePerks,
} from '../store/prestigePerks';
import { createHitsSlice } from '../store/slices/progression/hits';
import {
  calculateClickDamageCost,
  createUpgradesSlice,
} from '../store/slices/progression/upgrades';
import { createPrestigeSlice } from '../store/slices/progression/prestige';
import type { GameState } from '../store/types';

vi.mock('../systems/EffectEventBus', () => ({
  effectBus: { emit: vi.fn() },
}));

describe('issue 121 — click damage', () => {
  it('uses the upgraded click damage when a brick is clicked', () => {
    const applyHits = vi.fn();
    const slice = createHitsSlice(
      vi.fn() as never,
      (() => ({ clickDamage: 7, applyHits })) as never,
      {} as never
    );

    slice.clickBrick('brick-1');

    expect(applyHits).toHaveBeenCalledWith([{ brickId: 'brick-1', damage: 7 }]);
  });

  it('scales click upgrade cost and damage', () => {
    const state = {
      score: 100,
      clickDamage: 1,
      clickDamageLevel: 1,
      buyMultiplier: 1,
    } as unknown as GameState;
    const set = vi.fn((update: (s: GameState) => GameState) => {
      Object.assign(state, update(state));
    });
    const slice = createUpgradesSlice(set as never, (() => state) as never, {} as never);

    expect(calculateClickDamageCost(1)).toBe(30);
    expect(calculateClickDamageCost(2)).toBe(42);

    slice.upgradeClickDamage();

    expect(state.clickDamage).toBe(2);
    expect(state.clickDamageLevel).toBe(2);
    expect(state.score).toBe(70);
  });
});

describe('issue 121 — wave formations and bosses', () => {
  it('rotates formations instead of always using a box', () => {
    const formations = [1, 2, 4, 6].map(getWaveFormation);

    expect(new Set(formations).size).toBe(4);
    expect(getWaveFormation(3)).toBe('box');
  });

  it('spawns a single boss brick every fifth wave', () => {
    const bossWave = createInitialBricks(5);
    const bosses = bossWave.filter((brick) => brick.type === 'boss');

    expect(bosses).toHaveLength(1);
    expect(bosses[0].health).toBeGreaterThan(150);
    expect(createInitialBricks(4).some((brick) => brick.type === 'boss')).toBe(false);
  });

  it('keeps wave 3 a box so early balancing stays stable', () => {
    expect(createInitialBricks(3)).toHaveLength(createInitialBricks(1).length);
    expect(createInitialBricks(2).length).toBeLessThan(createInitialBricks(1).length);
  });
});

describe('issue 121 — ball types', () => {
  it('unlocks ball types at waves 3, 6 and 9', () => {
    expect(getUnlockedBallTypes(2)).toEqual(['normal']);
    expect(getUnlockedBallTypes(3)).toEqual(expect.arrayContaining(['normal', 'piercing']));
    expect(getUnlockedBallTypes(6)).toEqual(
      expect.arrayContaining(['normal', 'piercing', 'splash'])
    );
    expect(getUnlockedBallTypes(9)).toEqual(
      expect.arrayContaining(['normal', 'piercing', 'splash', 'sniper'])
    );
  });

  it('rotates spawn types and colors balls by type', () => {
    expect(getBallTypeForIndex(['normal', 'piercing'], 3)).toBe('piercing');
    expect(getBallTypeForIndex(undefined, 0)).toBe('normal');

    const ball = createInitialBall(DEFAULT_BALL_SPEED, 1, 'splash');
    expect(ball.type).toBe('splash');
    expect(ball.color).toBe(BALL_TYPE_COLORS.splash);
  });

  it('makes piercing ignore armor and splash damage nearby bricks', () => {
    const brick = (id: string, position: [number, number, number], armorMultiplier?: number) => ({
      id,
      position,
      health: 100,
      maxHealth: 100,
      color: 'red',
      value: 10,
      type: armorMultiplier ? ('armor' as const) : ('normal' as const),
      armorMultiplier,
    });

    const makeState = (bricks: ReturnType<typeof brick>[]) =>
      ({
        bricks,
        score: 0,
        bricksDestroyed: 0,
        comboCount: 0,
        comboMultiplier: 1,
        prestigeMultiplier: 1,
        lastHitTime: 0,
        unlockedAchievements: [],
      }) as unknown as GameState;

    const runHit = (state: GameState, ballType: 'normal' | 'piercing' | 'splash') => {
      const set = vi.fn((update: (s: GameState) => GameState) => {
        Object.assign(state, update(state));
      });
      const slice = createHitsSlice(set as never, (() => state) as never, {} as never);
      slice.applyHits([{ brickId: 'target', damage: 20, ballType }]);
      return state;
    };

    const armored = runHit(makeState([brick('target', [0, 0, 0], 0.5)]), 'normal');
    expect(armored.bricks[0].health).toBe(90);

    const pierced = runHit(makeState([brick('target', [0, 0, 0], 0.5)]), 'piercing');
    expect(pierced.bricks[0].health).toBe(80);

    const splashed = runHit(
      makeState([brick('target', [0, 0, 0]), brick('nearby', [1, 0, 0])]),
      'splash'
    );
    expect(splashed.bricks.find((b) => b.id === 'target')?.health).toBe(80);
    expect(splashed.bricks.find((b) => b.id === 'nearby')?.health).toBe(90);
  });

  it('gives snipers a higher critical chance', () => {
    expect(getBallCritChance(0.1, 'sniper')).toBeCloseTo(0.25);
    expect(getBallCritChance(0.1, 'normal')).toBe(0.1);
    expect(getCritMultiplier({ ...createDefaultPrestigePerks(), critMultiplier: 2 })).toBe(1.5);
  });
});

describe('issue 121 — prestige perks', () => {
  it('buys perks with vibe crystals and caps them', () => {
    const state = {
      vibeCrystals: 10,
      prestigePerks: createDefaultPrestigePerks(),
      prestigeMultiplier: 1.5,
      latestAnnouncement: null,
    } as unknown as GameState;
    const set = vi.fn((update: (s: GameState) => GameState) => {
      Object.assign(state, update(state));
    });
    const get = () => state;
    const slice = createPrestigeSlice(set as never, get as never, {} as never);

    expect(getPrestigePerkCost(0)).toBe(3);

    slice.purchasePrestigePerk('startingBalls');
    expect(state.vibeCrystals).toBe(7);
    expect(state.prestigePerks.startingBalls).toBe(1);
    expect(slice.getPrestigePerkCost('startingBalls')).toBe(6);
  });

  it('normalizes malformed perk levels and grants starting balls', () => {
    expect(normalizePrestigePerks({ startingBalls: 99, critMultiplier: -4 })).toEqual({
      startingBalls: 5,
      offlineEfficiency: 0,
      critMultiplier: 0,
      autoUpgrade: 0,
    });
    expect(getStartingBallCount({ ...createDefaultPrestigePerks(), startingBalls: 2 })).toBe(
      DEFAULT_BALL_COUNT + 2
    );
  });

  it('keeps default wave and ball count sane', () => {
    expect(DEFAULT_WAVE).toBe(1);
    expect(DEFAULT_BALL_COUNT).toBe(1);
    expect(createInitialBall().type).toBe('normal');
  });
});
