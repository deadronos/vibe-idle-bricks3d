import { afterEach, describe, expect, it } from 'vitest';
import { initRapier, resetRapier } from '../engine/rapier/rapierInit';
import { createWorld } from '../engine/rapier/rapierWorld';
import { MAX_BALL_COUNT } from '../store/constants';
import { createInitialBall } from '../store/createInitials';

afterEach(() => {
  resetRapier();
});

describe('Rapier ball capacity', () => {
  it('does not register more physical bodies than the shared capacity', async () => {
    const rapier = await initRapier();
    const world = createWorld(rapier, { x: 0, y: 0, z: 0 });

    try {
      for (let index = 0; index < MAX_BALL_COUNT + 1; index++) {
        world.addBall({ ...createInitialBall(), id: `capacity-ball-${index}` });
      }

      expect(world.getBallStates()).toHaveLength(MAX_BALL_COUNT);
    } finally {
      world.destroy();
    }
  });

  it('updates an existing body while the shared capacity is full', async () => {
    const rapier = await initRapier();
    const world = createWorld(rapier, { x: 0, y: 0, z: 0 });

    try {
      for (let index = 0; index < MAX_BALL_COUNT; index++) {
        world.addBall({ ...createInitialBall(), id: `existing-ball-${index}` });
      }

      world.addBall({
        ...createInitialBall(),
        id: 'existing-ball-0',
        position: [3, 4, 5],
        velocity: [1, 2, 3],
      });

      const updated = world.getBallStates().find((state) => state.id === 'existing-ball-0');
      expect(world.getBallStates()).toHaveLength(MAX_BALL_COUNT);
      expect(updated?.position).toEqual([3, 4, 5]);
      expect(updated?.velocity).toEqual([1, 2, 3]);
    } finally {
      world.destroy();
    }
  });
});
