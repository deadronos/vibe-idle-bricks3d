import { createElement } from 'react';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameManager } from '../engine/FrameManager';
import {
  BALL_TYPE_COLORS,
  PRESTIGE_CRYSTAL_BONUS,
  PRESTIGE_MIN_WAVE,
  STORAGE_KEY,
} from '../store/constants';
import { buildInitialState, useGameStore } from '../store/gameStore';
import { calculatePrestigeMultiplier, getPrestigePerkCost } from '../store/prestigePerks';
import { calculateScoreAmount } from '../store/slices/progression/score';
import type { BallType } from '../store/types';

const mocks = vi.hoisted(() => ({
  useFrame: vi.fn(),
  runtime: {
    ensureRuntime: vi.fn(),
    isRuntimeUsable: vi.fn(() => false),
    destroyRuntime: vi.fn(),
    destroySABRuntime: vi.fn(),
  },
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: mocks.useFrame,
}));

vi.mock('../engine/multithread/runtime', () => ({
  __esModule: true,
  default: mocks.runtime,
}));

const FIXED_NOW = 1_700_000_000_000;

/**
 * Destroys all remaining bricks in the current wave via `applyHits`
 * and returns the number of bricks destroyed in this wave.
 */
function clearAllBricksInWave(): number {
  let destroyed = 0;
  while (useGameStore.getState().bricks.length > 0) {
    const beforeCount = useGameStore.getState().bricks.length;
    const target = useGameStore.getState().bricks[0];
    // Account for armor (0.5x damage reduction) so one hit always destroys the brick.
    const lethalDamage = target.health * 4 + 10;
    useGameStore.getState().applyHits([
      {
        brickId: target.id,
        damage: lethalDamage,
        ballType: 'normal',
      },
    ]);
    const afterCount = useGameStore.getState().bricks.length;
    destroyed += beforeCount - afterCount;
  }
  return destroyed;
}

describe('E2E: progression, pause invariants, and persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOW);
    localStorage.clear();
    useGameStore.persist?.clearStorage?.();
    useGameStore.setState(buildInitialState());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('completes full progression loop (hits -> destruction -> wave clear -> unlocks -> prestige -> perk -> save/reload)', async () => {
    // 1. Initial state check
    const initial = useGameStore.getState();
    expect(initial.wave).toBe(1);
    expect(initial.score).toBe(0);
    expect(initial.comboCount).toBe(0);
    expect(initial.comboMultiplier).toBe(1);
    expect(initial.unlockedBallTypes).toEqual(['normal']);
    expect(initial.balls).toHaveLength(1);
    expect(initial.balls[0].type).toBe('normal');
    expect(initial.prestigeLevel).toBe(0);
    expect(initial.prestigeMultiplier).toBe(1);

    // 2. Brick hits -> brick destruction -> score & combo updates
    // bricks[0] is guaranteed to be a 'normal' brick (health = 3, value = 10 on wave 1).
    const firstBrick = useGameStore.getState().bricks[0];
    const initialBrickCount = useGameStore.getState().bricks.length;
    expect(firstBrick.type).toBe('normal');
    expect(firstBrick.health).toBeGreaterThan(1);

    // Non-lethal hit: reduces health, increments combo, does not award score yet
    useGameStore.getState().applyHits([{ brickId: firstBrick.id, damage: 1, ballType: 'normal' }]);
    let state = useGameStore.getState();
    expect(state.bricks[0].health).toBe(firstBrick.health - 1);
    expect(state.comboCount).toBe(1);
    expect(state.comboMultiplier).toBeCloseTo(1.05, 5);
    expect(state.score).toBe(0);
    expect(state.bricksDestroyed).toBe(0);

    // Lethal hit: destroys bricks[0], increments combo & score
    useGameStore.getState().applyHits([
      {
        brickId: firstBrick.id,
        damage: firstBrick.health + 5,
        ballType: 'normal',
      },
    ]);
    state = useGameStore.getState();
    expect(state.bricks).toHaveLength(initialBrickCount - 1);
    expect(state.comboCount).toBe(2);
    expect(state.comboMultiplier).toBeCloseTo(1.1, 5);
    expect(state.bricksDestroyed).toBe(1);
    expect(state.score).toBe(Math.floor(firstBrick.value * state.prestigeMultiplier));

    // Clear remaining wave 1 bricks
    clearAllBricksInWave();
    expect(useGameStore.getState().bricks).toHaveLength(0);

    // 3. Wave clear -> wave 2 -> clear -> wave 3 ball-type unlock + active roster reassignment
    const scoreBeforeWave2Clear = useGameStore.getState().score;
    useGameStore.getState().regenerateBricks();
    state = useGameStore.getState();
    expect(state.wave).toBe(2);
    expect(state.score).toBe(
      scoreBeforeWave2Clear + calculateScoreAmount(20 * 2, state.prestigeMultiplier)
    );
    expect(state.unlockedBallTypes).toEqual(['normal']);

    clearAllBricksInWave();
    useGameStore.getState().regenerateBricks();
    state = useGameStore.getState();
    expect(state.wave).toBe(3);
    expect(state.unlockedBallTypes).toEqual(['normal', 'piercing']);
    expect(state.balls).toHaveLength(1);
    expect(state.balls[0].type).toBe('piercing');
    expect(state.balls[0].color).toBe(BALL_TYPE_COLORS.piercing);

    // 4. Advance to prestige threshold (PRESTIGE_MIN_WAVE = 5)
    clearAllBricksInWave();
    useGameStore.getState().regenerateBricks(); // wave 4
    expect(useGameStore.getState().wave).toBe(4);

    clearAllBricksInWave();
    useGameStore.getState().regenerateBricks(); // wave 5
    state = useGameStore.getState();
    expect(state.wave).toBe(PRESTIGE_MIN_WAVE);
    expect(state.maxWaveReached).toBe(PRESTIGE_MIN_WAVE);
    expect(state.getPrestigeReward()).toBe(5);

    // 5. Perform prestige
    useGameStore.getState().performPrestige();
    state = useGameStore.getState();
    const expectedMultiplier = 1 + 5 * PRESTIGE_CRYSTAL_BONUS; // 2.25
    expect(state.prestigeLevel).toBe(1);
    expect(state.vibeCrystals).toBe(5);
    expect(state.totalVibeCrystalsEarned).toBe(5);
    expect(state.prestigeMultiplier).toBe(expectedMultiplier);
    expect(calculatePrestigeMultiplier(state.totalVibeCrystalsEarned)).toBe(expectedMultiplier);
    expect(state.wave).toBe(1);
    expect(state.score).toBe(0);
    expect(state.unlockedBallTypes).toEqual(['normal']);

    // 6. Purchase prestige perk WITHOUT lowering prestigeMultiplier
    const perkCost = getPrestigePerkCost(0); // 3 crystals
    useGameStore.getState().purchasePrestigePerk('startingBalls');
    state = useGameStore.getState();
    expect(state.vibeCrystals).toBe(5 - perkCost);
    expect(state.totalVibeCrystalsEarned).toBe(5);
    expect(state.prestigeMultiplier).toBe(expectedMultiplier);
    expect(state.prestigePerks.startingBalls).toBe(1);

    // 7. Post-prestige run: verify prestigeMultiplier applies to brick destruction & wave clear,
    // and upgrade ballCount so we have a multi-ball roster across wave 3 unlock.
    const prestigedFirstBrick = useGameStore.getState().bricks[0];
    expect(prestigedFirstBrick.type).toBe('normal');
    useGameStore.getState().applyHits([
      {
        brickId: prestigedFirstBrick.id,
        damage: prestigedFirstBrick.health + 5,
        ballType: 'normal',
      },
    ]);
    expect(useGameStore.getState().score).toBe(
      Math.floor(prestigedFirstBrick.value * expectedMultiplier)
    );

    clearAllBricksInWave();
    const scoreBeforePrestigedWave2 = useGameStore.getState().score;
    useGameStore.getState().regenerateBricks(); // wave 2 with 2.25x multiplier
    state = useGameStore.getState();
    expect(state.wave).toBe(2);
    expect(state.score).toBe(
      scoreBeforePrestigedWave2 + calculateScoreAmount(20 * 2, expectedMultiplier)
    );

    // Buy a second ball so the active roster has 2 balls before wave 3 unlock
    useGameStore.getState().upgradeBallCount();
    expect(useGameStore.getState().ballCount).toBe(2);
    expect(useGameStore.getState().balls).toHaveLength(2);

    clearAllBricksInWave();
    useGameStore.getState().regenerateBricks(); // wave 3: unlocks piercing on 2-ball roster
    state = useGameStore.getState();
    expect(state.wave).toBe(3);
    expect(state.unlockedBallTypes).toEqual(['normal', 'piercing']);
    expect(new Set(state.balls.map((b) => b.type))).toEqual(new Set(['normal', 'piercing']));

    // Capture expected state before full store reset & reload
    const expectedScore = state.score;
    const expectedWave = state.wave;
    const expectedUnlockedBallTypes: BallType[] = [...state.unlockedBallTypes];
    const expectedActiveBallTypes: BallType[] = state.balls.map((b) => b.type ?? 'normal');
    const expectedPrestigeLevel = state.prestigeLevel;
    const expectedTotalVibeCrystalsEarned = state.totalVibeCrystalsEarned;
    const expectedVibeCrystals = state.vibeCrystals;
    const expectedPrestigeMultiplier = state.prestigeMultiplier;
    const expectedPerks = { ...state.prestigePerks };

    // Verify both primary localStorage and companion metaStorage were written
    expect(localStorage.getItem(STORAGE_KEY)).toBeTruthy();
    expect(localStorage.getItem(`${STORAGE_KEY}:meta`)).toBeTruthy();

    // 8. Full store reset in memory, then rehydrate from persistence
    useGameStore.setState(buildInitialState());
    expect(useGameStore.getState().score).toBe(0);
    expect(useGameStore.getState().prestigeLevel).toBe(0);
    expect(useGameStore.getState().prestigeMultiplier).toBe(1);
    expect(useGameStore.getState().wave).toBe(1);

    await useGameStore.persist?.rehydrate();
    // Spawn any queued balls (rehydrate spawns 1 immediately and queues ballCount - 1)
    useGameStore.getState().forceProcessAllQueuedBalls();

    const reloaded = useGameStore.getState();
    expect(reloaded.isRehydrated).toBe(true);
    expect(reloaded.score).toBe(expectedScore);
    expect(reloaded.wave).toBe(expectedWave);
    expect(reloaded.unlockedBallTypes).toEqual(expectedUnlockedBallTypes);
    expect(reloaded.balls.map((b) => b.type ?? 'normal').sort()).toEqual(
      [...expectedActiveBallTypes].sort()
    );
    expect(reloaded.prestigeLevel).toBe(expectedPrestigeLevel);
    expect(reloaded.totalVibeCrystalsEarned).toBe(expectedTotalVibeCrystalsEarned);
    expect(reloaded.vibeCrystals).toBe(expectedVibeCrystals);
    expect(reloaded.prestigeMultiplier).toBe(expectedPrestigeMultiplier);
    expect(reloaded.prestigePerks).toEqual(expectedPerks);
  });

  it('enforces paused-world invariants across many FrameManager frames', () => {
    // Seed an active world with moving balls, bricks, queued spawns, combo, score, and wave.
    useGameStore.setState({
      isPaused: true,
      useRapierPhysics: false,
      wave: 3,
      score: 420,
      comboCount: 4,
      comboMultiplier: 1.2,
      // Intentionally older than 3000ms so combo timeout would fire if FrameManager were unpaused.
      lastHitTime: FIXED_NOW - 10_000,
      ballSpawnQueue: 3,
      balls: [
        {
          id: 'paused-ball-1',
          position: [1.5, 2.0, -0.5],
          velocity: [0.15, -0.1, 0.08],
          radius: 0.25,
          damage: 2,
          color: BALL_TYPE_COLORS.normal,
          type: 'normal',
        },
        {
          id: 'paused-ball-2',
          position: [-2.0, 1.0, 1.0],
          velocity: [-0.12, 0.14, -0.05],
          radius: 0.25,
          damage: 2,
          color: BALL_TYPE_COLORS.piercing,
          type: 'piercing',
        },
      ],
      bricks: [
        {
          id: 'paused-brick-1',
          position: [0, 2, 0],
          health: 12,
          maxHealth: 12,
          color: '#FF6B6B',
          value: 25,
          type: 'normal',
        },
        {
          id: 'paused-brick-2',
          position: [1.8, 2, 0],
          health: 7,
          maxHealth: 10,
          color: '#4ECDC4',
          value: 30,
          type: 'normal',
        },
      ],
    });

    render(createElement(FrameManager));
    expect(mocks.useFrame).toHaveBeenCalled();

    const frameCallback = mocks.useFrame.mock.calls.at(-1)?.[0] as
      | ((state: unknown, delta: number) => void)
      | undefined;
    expect(frameCallback).toBeTypeOf('function');

    const snapshot = {
      balls: useGameStore.getState().balls.map((b) => ({
        id: b.id,
        position: [...b.position],
        velocity: [...b.velocity],
      })),
      bricks: useGameStore.getState().bricks.map((b) => ({
        id: b.id,
        health: b.health,
      })),
      ballSpawnQueue: useGameStore.getState().ballSpawnQueue,
      comboCount: useGameStore.getState().comboCount,
      comboMultiplier: useGameStore.getState().comboMultiplier,
      score: useGameStore.getState().score,
      wave: useGameStore.getState().wave,
    };

    // Advance 120 frames (~2 seconds at 60fps) while paused
    act(() => {
      for (let i = 0; i < 120; i++) {
        frameCallback?.({}, 1 / 60);
      }
    });

    const afterPaused = useGameStore.getState();
    expect(
      afterPaused.balls.map((b) => ({ id: b.id, position: b.position, velocity: b.velocity }))
    ).toEqual(snapshot.balls);
    expect(afterPaused.bricks.map((b) => ({ id: b.id, health: b.health }))).toEqual(
      snapshot.bricks
    );
    expect(afterPaused.bricks).toHaveLength(snapshot.bricks.length);
    expect(afterPaused.ballSpawnQueue).toBe(snapshot.ballSpawnQueue);
    expect(afterPaused.comboCount).toBe(snapshot.comboCount);
    expect(afterPaused.comboMultiplier).toBe(snapshot.comboMultiplier);
    expect(afterPaused.score).toBe(snapshot.score);
    expect(afterPaused.wave).toBe(snapshot.wave);

    // Sanity check: unpausing and stepping 1 frame advances simulation state
    act(() => {
      useGameStore.setState({ isPaused: false });
    });
    const unpausedCallback = mocks.useFrame.mock.calls.at(-1)?.[0] as
      | ((state: unknown, delta: number) => void)
      | undefined;
    act(() => {
      unpausedCallback?.({}, 1 / 60);
    });

    const afterUnpaused = useGameStore.getState();
    expect(afterUnpaused.balls[0].position).not.toEqual(snapshot.balls[0].position);
    expect(afterUnpaused.comboCount).toBeLessThan(snapshot.comboCount);
    expect(afterUnpaused.ballSpawnQueue).toBeLessThan(snapshot.ballSpawnQueue);
  });

  it('recovers full progression and prestige state from both localStorage and metaStorage', async () => {
    // Build meaningful progression + prestige state
    useGameStore.setState({ maxWaveReached: 6 });
    useGameStore.getState().performPrestige(); // +10 crystals, multiplier = 3.5x
    useGameStore.getState().purchasePrestigePerk('critMultiplier'); // -3 crystals -> 7 left
    useGameStore.setState({ wave: 3, maxWaveReached: 6 });
    useGameStore.getState().regenerateBricks(); // wave 4, adds wave bonus with 3.5x

    const savedSnapshot = useGameStore.getState();
    const rawJson = localStorage.getItem(STORAGE_KEY);
    const metaJson = localStorage.getItem(`${STORAGE_KEY}:meta`);
    expect(rawJson).toBeTruthy();
    expect(metaJson).toBeTruthy();

    // Backend 1: Primary localStorage recovery (remove :meta and restore rawJson after in-memory reset)
    localStorage.removeItem(`${STORAGE_KEY}:meta`);
    useGameStore.setState(buildInitialState());
    localStorage.setItem(STORAGE_KEY, rawJson!);
    await useGameStore.persist?.rehydrate();

    let restored = useGameStore.getState();
    expect(restored.score).toBe(savedSnapshot.score);
    expect(restored.wave).toBe(savedSnapshot.wave);
    expect(restored.prestigeLevel).toBe(savedSnapshot.prestigeLevel);
    expect(restored.totalVibeCrystalsEarned).toBe(savedSnapshot.totalVibeCrystalsEarned);
    expect(restored.vibeCrystals).toBe(savedSnapshot.vibeCrystals);
    expect(restored.prestigeMultiplier).toBe(savedSnapshot.prestigeMultiplier);
    expect(restored.prestigePerks).toEqual(savedSnapshot.prestigePerks);

    // Backend 2: metaStorage recovery when primary localStorage key is overwritten with default state
    localStorage.setItem(`${STORAGE_KEY}:meta`, metaJson!);
    const defaultOnlyPayload = JSON.stringify({
      state: {
        score: 0,
        bricksDestroyed: 0,
        wave: 1,
        maxWaveReached: 1,
        ballDamage: 1,
        ballSpeed: 0.1,
        ballCount: 1,
        unlockedAchievements: [],
      },
      version: 1,
    });
    localStorage.setItem(STORAGE_KEY, defaultOnlyPayload);
    useGameStore.setState(buildInitialState());
    await useGameStore.persist?.rehydrate();

    restored = useGameStore.getState();
    expect(restored.score).toBe(savedSnapshot.score);
    expect(restored.wave).toBe(savedSnapshot.wave);
    expect(restored.prestigeLevel).toBe(savedSnapshot.prestigeLevel);
    expect(restored.totalVibeCrystalsEarned).toBe(savedSnapshot.totalVibeCrystalsEarned);
    expect(restored.vibeCrystals).toBe(savedSnapshot.vibeCrystals);
    expect(restored.prestigeMultiplier).toBe(savedSnapshot.prestigeMultiplier);
    expect(restored.prestigePerks).toEqual(savedSnapshot.prestigePerks);

    // Backend 2b: metaStorage recovery when primary localStorage key is corrupted
    localStorage.setItem(STORAGE_KEY, '{corrupt-json');
    useGameStore.setState(buildInitialState());
    await useGameStore.persist?.rehydrate();

    restored = useGameStore.getState();
    expect(restored.score).toBe(savedSnapshot.score);
    expect(restored.prestigeMultiplier).toBe(savedSnapshot.prestigeMultiplier);
    expect(restored.prestigePerks).toEqual(savedSnapshot.prestigePerks);
  });
});
