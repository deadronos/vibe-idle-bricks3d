import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEY } from '../../store/constants';

describe('startup hydration', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  it('hydrates a saved game during real middleware initialization', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        state: {
          score: 321,
          wave: 2,
          ballDamage: 2,
          ballSpeed: 0.12,
          ballCount: 3,
          lastSaveTime: Date.now(),
        },
      })
    );

    const { useGameStore } = await import('../../store/gameStore');
    const state = useGameStore.getState();

    expect(state.isRehydrated).toBe(true);
    expect(state.score).toBe(321);
    expect(state.ballCount).toBe(3);
    expect(state.balls).toHaveLength(1);
    expect(state.ballSpawnQueue).toBe(2);
  });
});
