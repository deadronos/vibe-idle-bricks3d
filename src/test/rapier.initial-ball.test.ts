import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld } from '../engine/rapier/rapierWorld';
import { createInitialBall } from '../store/createInitials';
import { DEFAULT_BALL_SPEED } from '../store/constants';

const RAPIER_VELOCITY_SCALE = 60;

let rapier: unknown;

beforeAll(async () => {
  const module = await import('@dimforge/rapier3d-compat');
  await module.init();
  rapier = module;
});

describe('Rapier initial ball movement and non-sleeping', () => {
  it('keeps a default-speed initial ball awake and moving across 3 seconds', () => {
    const world = createWorld(rapier, { x: 0, y: 0, z: 0 });
    try {
      const storeBall = createInitialBall(DEFAULT_BALL_SPEED, 1, 'normal');
      const rapierBall = {
        ...storeBall,
        velocity: [
          storeBall.velocity[0] * RAPIER_VELOCITY_SCALE,
          storeBall.velocity[1] * RAPIER_VELOCITY_SCALE,
          storeBall.velocity[2] * RAPIER_VELOCITY_SCALE,
        ] as [number, number, number],
      };

      expect(world.addBall(rapierBall)).toBe(true);

      const initialPos = [...storeBall.position];
      // Simulate 3 seconds at 60 Hz
      for (let i = 0; i < 180; i += 1) {
        world.step(1 / 60);
      }

      const [state] = world.getBallStates();
      expect(state).toBeDefined();

      const speed = Math.hypot(state.velocity[0], state.velocity[1], state.velocity[2]);
      expect(speed).toBeGreaterThan(DEFAULT_BALL_SPEED * RAPIER_VELOCITY_SCALE * 0.9);

      const displacement = Math.hypot(
        state.position[0] - initialPos[0],
        state.position[1] - initialPos[1],
        state.position[2] - initialPos[2]
      );
      expect(displacement).toBeGreaterThan(0.5);
    } finally {
      world.destroy();
    }
  });
});
