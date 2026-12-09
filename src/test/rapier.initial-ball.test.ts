import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld } from '../engine/rapier/rapierWorld';
import { createInitialBall, createInitialBricks } from '../store/createInitials';
import { ARENA_SIZE, DEFAULT_BALL_SPEED } from '../store/constants';

const RAPIER_VELOCITY_SCALE = 60;

let rapier: unknown;

beforeAll(async () => {
  const module = await import('@dimforge/rapier3d-compat');
  await module.init();
  rapier = module;
});

describe('Rapier initial ball movement and speed stability', () => {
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

  it('maintains constant target speed through brick collisions and responds to speed upgrades', () => {
    const world = createWorld(rapier, { x: 0, y: 0, z: 0 });
    try {
      const bricks = createInitialBricks(1);
      for (const brick of bricks) {
        world.addBrick(brick);
      }

      const initialSpeed = DEFAULT_BALL_SPEED * RAPIER_VELOCITY_SCALE;
      const storeBall = createInitialBall(DEFAULT_BALL_SPEED, 1, 'normal');
      const targetBrick = bricks[0];
      expect(
        world.addBall({
          ...storeBall,
          position: [targetBrick.position[0], -3, targetBrick.position[2]],
          velocity: [0, initialSpeed, 0],
        })
      ).toBe(true);

      let totalContacts = 0;
      for (let i = 0; i < 180; i += 1) {
        world.step(1 / 60);
        world.normalizeBallSpeeds?.(initialSpeed);
        totalContacts += world.drainContactEvents().length;
      }

      expect(totalContacts).toBeGreaterThan(0);

      const [afterCollisions] = world.getBallStates();
      const speedAfter = Math.hypot(
        afterCollisions.velocity[0],
        afterCollisions.velocity[1],
        afterCollisions.velocity[2]
      );
      expect(speedAfter).toBeCloseTo(initialSpeed, 2);
      expect(Math.abs(afterCollisions.position[0])).toBeLessThanOrEqual(ARENA_SIZE.width / 2);
      expect(Math.abs(afterCollisions.position[1])).toBeLessThanOrEqual(ARENA_SIZE.height / 2);
      expect(Math.abs(afterCollisions.position[2])).toBeLessThanOrEqual(ARENA_SIZE.depth / 2);

      // Upgrading ball speed immediately scales live Rapier ball velocity.
      const upgradedSpeed = 0.2 * RAPIER_VELOCITY_SCALE;
      world.normalizeBallSpeeds?.(upgradedSpeed);
      const [afterUpgrade] = world.getBallStates();
      const speedUpgraded = Math.hypot(
        afterUpgrade.velocity[0],
        afterUpgrade.velocity[1],
        afterUpgrade.velocity[2]
      );
      expect(speedUpgraded).toBeCloseTo(upgradedSpeed, 2);
    } finally {
      world.destroy();
    }
  });
});
