import { beforeEach, describe, expect, it } from 'vitest';
import {
  BALL_TYPE_COLORS,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  STORAGE_KEY,
} from '../store/constants';
import { createInitialBall, reassignBallsForUnlocks } from '../store/createInitials';
import { buildInitialState, useGameStore } from '../store/gameStore';

describe('issue 157 — apply newly unlocked ball types to the active roster', () => {
  beforeEach(() => {
    localStorage.clear();
    useGameStore.persist?.clearStorage?.();
    useGameStore.setState(buildInitialState());
  });

  it('upgrades a 1-ball roster through wave 3, wave 6, and wave 9 unlocks', () => {
    // Wave 1 -> 2: still normal
    useGameStore.setState({ wave: 1, maxWaveReached: 1 });
    useGameStore.getState().regenerateBricks();
    expect(useGameStore.getState().unlockedBallTypes).toEqual(['normal']);
    expect(useGameStore.getState().balls).toHaveLength(1);
    expect(useGameStore.getState().balls[0].type).toBe('normal');

    // Wave 2 -> 3: unlocks piercing and immediately reassigns the single live ball
    useGameStore.getState().regenerateBricks();
    expect(useGameStore.getState().wave).toBe(3);
    expect(useGameStore.getState().unlockedBallTypes).toEqual(['normal', 'piercing']);
    expect(useGameStore.getState().balls).toHaveLength(1);
    expect(useGameStore.getState().balls[0].type).toBe('piercing');
    expect(useGameStore.getState().balls[0].color).toBe(BALL_TYPE_COLORS.piercing);

    // Wave 5 -> 6: unlocks splash and reassigns the single live ball
    useGameStore.setState({ wave: 5, maxWaveReached: 5 });
    useGameStore.getState().regenerateBricks();
    expect(useGameStore.getState().wave).toBe(6);
    expect(useGameStore.getState().unlockedBallTypes).toEqual(['normal', 'piercing', 'splash']);
    expect(useGameStore.getState().balls).toHaveLength(1);
    expect(useGameStore.getState().balls[0].type).toBe('splash');
    expect(useGameStore.getState().balls[0].color).toBe(BALL_TYPE_COLORS.splash);

    // Wave 8 -> 9: unlocks sniper and reassigns the single live ball
    useGameStore.setState({ wave: 8, maxWaveReached: 8 });
    useGameStore.getState().regenerateBricks();
    expect(useGameStore.getState().wave).toBe(9);
    expect(useGameStore.getState().unlockedBallTypes).toEqual([
      'normal',
      'piercing',
      'splash',
      'sniper',
    ]);
    expect(useGameStore.getState().balls).toHaveLength(1);
    expect(useGameStore.getState().balls[0].type).toBe('sniper');
    expect(useGameStore.getState().balls[0].color).toBe(BALL_TYPE_COLORS.sniper);
  });

  it('prioritizes duplicated and normal balls on multi-ball rosters', () => {
    const fourNormals = Array.from({ length: 4 }, () =>
      createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'normal')
    );
    useGameStore.setState({
      wave: 2,
      maxWaveReached: 2,
      ballCount: 4,
      balls: fourNormals,
      unlockedBallTypes: ['normal'],
    });

    // Wave 3: one normal becomes piercing
    useGameStore.getState().regenerateBricks();
    let types = useGameStore.getState().balls.map((b) => b.type);
    expect(types).toContain('piercing');
    expect(types.filter((t) => t === 'normal')).toHaveLength(3);

    // Wave 6: another normal becomes splash
    useGameStore.setState({ wave: 5, maxWaveReached: 5 });
    useGameStore.getState().regenerateBricks();
    types = useGameStore.getState().balls.map((b) => b.type);
    expect(types).toContain('piercing');
    expect(types).toContain('splash');
    expect(types.filter((t) => t === 'normal')).toHaveLength(2);

    // Wave 9: another normal becomes sniper -> all 4 types active simultaneously
    useGameStore.setState({ wave: 8, maxWaveReached: 8 });
    useGameStore.getState().regenerateBricks();
    types = useGameStore.getState().balls.map((b) => b.type);
    expect(new Set(types)).toEqual(new Set(['normal', 'piercing', 'splash', 'sniper']));
  });

  it('prefers replacing a duplicated special ball over a unique normal ball', () => {
    const balls = [
      createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'normal'),
      createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'piercing'),
      createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'piercing'),
    ];
    const updated = reassignBallsForUnlocks(balls, ['normal', 'piercing', 'splash'], ['splash']);
    expect(new Set(updated.map((b) => b.type))).toEqual(new Set(['normal', 'piercing', 'splash']));
  });

  it('handles empty rosters, empty unlocks, and simultaneous unlocks', () => {
    expect(reassignBallsForUnlocks([], ['normal', 'piercing'], ['piercing'])).toEqual([]);

    const single = [createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'normal')];
    expect(reassignBallsForUnlocks(single, ['normal'], [])).toBe(single);

    const twoNormals = [
      createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'normal'),
      createInitialBall(DEFAULT_BALL_SPEED, DEFAULT_BALL_DAMAGE, 'normal'),
    ];
    const multiUnlock = reassignBallsForUnlocks(
      twoNormals,
      ['normal', 'piercing', 'splash'],
      ['piercing', 'splash']
    );
    expect(new Set(multiUnlock.map((b) => b.type))).toEqual(new Set(['piercing', 'splash']));
  });

  it('preserves unlocked active ball types across save and reload for 1-ball and multi-ball rosters', async () => {
    // 1-ball roster at wave 3 (piercing)
    useGameStore.setState({ wave: 2, maxWaveReached: 2 });
    useGameStore.getState().regenerateBricks();
    expect(useGameStore.getState().balls[0].type).toBe('piercing');

    const savedWave3 = localStorage.getItem(STORAGE_KEY);
    expect(savedWave3).toBeTruthy();

    useGameStore.setState(buildInitialState());
    localStorage.setItem(STORAGE_KEY, savedWave3!);
    await useGameStore.persist?.rehydrate();

    expect(useGameStore.getState().balls).toHaveLength(1);
    expect(useGameStore.getState().balls[0].type).toBe('piercing');
    expect(useGameStore.getState().balls[0].color).toBe(BALL_TYPE_COLORS.piercing);

    // 1-ball roster at wave 9 (sniper)
    useGameStore.setState({ wave: 8, maxWaveReached: 8 });
    useGameStore.getState().regenerateBricks();
    expect(useGameStore.getState().balls[0].type).toBe('sniper');

    const savedWave9 = localStorage.getItem(STORAGE_KEY);
    useGameStore.setState(buildInitialState());
    localStorage.setItem(STORAGE_KEY, savedWave9!);
    await useGameStore.persist?.rehydrate();

    expect(useGameStore.getState().balls).toHaveLength(1);
    expect(useGameStore.getState().balls[0].type).toBe('sniper');

    // 4-ball roster at wave 9: save/reload + queued spawns restore all 4 types
    useGameStore.setState({
      wave: 9,
      maxWaveReached: 9,
      ballCount: 4,
      unlockedBallTypes: ['normal', 'piercing', 'splash', 'sniper'],
    });
    const savedMulti = localStorage.getItem(STORAGE_KEY);
    useGameStore.setState(buildInitialState());
    localStorage.setItem(STORAGE_KEY, savedMulti!);
    await useGameStore.persist?.rehydrate();

    useGameStore.getState().forceProcessAllQueuedBalls();
    const restoredTypes = useGameStore.getState().balls.map((b) => b.type);
    expect(restoredTypes).toHaveLength(4);
    expect(new Set(restoredTypes)).toEqual(new Set(['normal', 'piercing', 'splash', 'sniper']));
  });
});
