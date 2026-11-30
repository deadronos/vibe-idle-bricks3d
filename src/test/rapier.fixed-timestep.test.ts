import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld } from '../engine/rapier/rapierWorld';
import type { RapierWorld } from '../engine/rapier/rapierWorld';
import { ARENA_SIZE } from '../store/constants';
import type { Ball } from '../store/types';

const FIXED_TIMESTEP = 1 / 120;
const MAX_SUBSTEPS = 8;
const FRAME_RATES = [30, 60, 120] as const;

const BALL: Ball = {
  id: 'trajectory-ball',
  position: [0, 0, 0],
  velocity: [1, 0, 0],
  radius: 0.25,
  damage: 1,
  color: '#fff',
};

let rapier: unknown;

beforeAll(async () => {
  const module = await import('@dimforge/rapier3d-compat');
  await module.init();
  rapier = module;
});

function createBallWorld(): RapierWorld {
  const world = createWorld(rapier, { x: 0, y: 0, z: 0 });
  world.addBall(BALL);
  return world;
}

function simulateFrames(world: RapierWorld, frameRate: number, seconds: number) {
  for (let frame = 0; frame < frameRate * seconds; frame += 1) {
    world.step(1 / frameRate);
  }
}

function readX(world: RapierWorld) {
  const state = world.getBallStates().find((ball) => ball.id === BALL.id);
  expect(state).toBeDefined();
  return state?.position[0] ?? 0;
}

describe('Rapier fixed timestep integration', () => {
  it.each([1, 5, 10])(
    'preserves the same trajectory after %i simulated seconds at 30/60/120 Hz',
    (seconds) => {
      const finalPositions = FRAME_RATES.map((frameRate) => {
        const world = createBallWorld();
        try {
          simulateFrames(world, frameRate, seconds);
          return readX(world);
        } finally {
          world.destroy();
        }
      });

      const xLimit = ARENA_SIZE.width / 2 - BALL.radius;
      const expectedPosition = seconds <= xLimit ? seconds : xLimit - (seconds - xLimit);
      for (const position of finalPositions) {
        expect(position).toBeCloseTo(expectedPosition, 3);
      }
      expect(Math.max(...finalPositions) - Math.min(...finalPositions)).toBeLessThan(1e-3);
    }
  );

  it('caps work from a long frame and discards unsimulated excess time', () => {
    const world = createBallWorld();
    try {
      world.step(1);
      expect(readX(world)).toBeCloseTo(FIXED_TIMESTEP * MAX_SUBSTEPS, 6);

      world.step(FIXED_TIMESTEP);
      expect(readX(world)).toBeCloseTo(FIXED_TIMESTEP * (MAX_SUBSTEPS + 1), 6);
    } finally {
      world.destroy();
    }
  });

  it('discards fractional accumulated time when reset', () => {
    const world = createBallWorld();
    try {
      world.step(FIXED_TIMESTEP / 2);
      world.resetAccumulator?.();
      world.step(FIXED_TIMESTEP / 2);

      expect(readX(world)).toBe(0);
    } finally {
      world.destroy();
    }
  });
});
