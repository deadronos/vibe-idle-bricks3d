import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld } from '../engine/rapier/rapierWorld';
import { ARENA_SIZE } from '../store/constants';
import type { Ball } from '../store/types';

const FRAME_RATES = [30, 60, 120] as const;
const AXIS_LIMITS = [ARENA_SIZE.width / 2, ARENA_SIZE.height / 2, ARENA_SIZE.depth / 2] as const;
const DIRECTIONS = [
  { name: 'positive x', axis: 0, sign: 1 },
  { name: 'negative x', axis: 0, sign: -1 },
  { name: 'positive y', axis: 1, sign: 1 },
  { name: 'negative y', axis: 1, sign: -1 },
  { name: 'positive z', axis: 2, sign: 1 },
  { name: 'negative z', axis: 2, sign: -1 },
] as const;

let rapier: unknown;

beforeAll(async () => {
  const module = await import('@dimforge/rapier3d-compat');
  await module.init();
  rapier = module;
});

function makeBoundaryBall(axis: 0 | 1 | 2, sign: -1 | 1): Ball {
  const position: [number, number, number] = [0, 0, 0];
  const velocity: [number, number, number] = [0, 0, 0];
  const radius = 0.25;

  position[axis] = sign * (AXIS_LIMITS[axis] - radius - 0.05);
  velocity[axis] = sign * 2;

  return {
    id: `boundary-${axis}-${sign}`,
    position,
    velocity,
    radius,
    damage: 1,
    color: '#fff',
  };
}

describe('Rapier arena boundaries', () => {
  it.each(
    FRAME_RATES.flatMap((frameRate) => DIRECTIONS.map((direction) => ({ ...direction, frameRate })))
  )('keeps and reflects a ball at the $name wall at $frameRate Hz', ({ axis, sign, frameRate }) => {
    const ball = makeBoundaryBall(axis, sign);
    const world = createWorld(rapier, { x: 0, y: 0, z: 0 });

    try {
      world.addBall(ball);

      let reflected = false;
      for (let frame = 0; frame < frameRate / 2; frame += 1) {
        world.step(1 / frameRate);
        const state = world.getBallStates()[0];

        expect(state).toBeDefined();
        for (let currentAxis = 0; currentAxis < 3; currentAxis += 1) {
          expect(Math.abs(state.position[currentAxis])).toBeLessThanOrEqual(
            AXIS_LIMITS[currentAxis] - ball.radius + 0.02
          );
        }

        if (sign * state.velocity[axis] < 0) reflected = true;
      }

      expect(reflected).toBe(true);
      expect(world.drainContactEvents()).toEqual([]);
    } finally {
      world.destroy();
    }
  });
});

type ColliderDescriptor = {
  halfExtents: [number, number, number];
  translation: [number, number, number];
  restitution: number;
  friction: number;
};

type ColliderRecord = {
  handle: number;
  descriptor: ColliderDescriptor;
};

function createRecordingRapierModule() {
  let nextHandle = 1;
  const colliderRecords: ColliderRecord[] = [];
  const removedColliders: ColliderRecord[] = [];
  const contactEvents: Array<{ colliderA: unknown; colliderB: unknown }> = [];

  const colliderBuilder = (halfExtents: [number, number, number]) => {
    const descriptor: ColliderDescriptor = {
      halfExtents,
      translation: [0, 0, 0],
      restitution: 0,
      friction: 0,
    };
    return {
      descriptor,
      setTranslation(x: number, y: number, z: number) {
        descriptor.translation = [x, y, z];
        return this;
      },
      setRestitution(value: number) {
        descriptor.restitution = value;
        return this;
      },
      setFriction(value: number) {
        descriptor.friction = value;
        return this;
      },
    };
  };

  const bodyBuilder = () => ({
    setTranslation() {
      return this;
    },
    setLinvel() {
      return this;
    },
  });

  class RecordingWorld {
    timestep = 0;
    contactEvents = contactEvents;

    createRigidBody() {
      return { handle: nextHandle++ };
    }

    createCollider(builder: ReturnType<typeof colliderBuilder>) {
      const record = { handle: nextHandle++, descriptor: builder.descriptor };
      colliderRecords.push(record);
      return record;
    }

    removeCollider(collider: ColliderRecord) {
      removedColliders.push(collider);
    }

    step() {}
    free() {}
  }

  return {
    rapier: {
      World: RecordingWorld,
      RigidBodyDesc: {
        dynamic: bodyBuilder,
        fixed: bodyBuilder,
      },
      ColliderDesc: {
        ball: () => colliderBuilder([0, 0, 0]),
        cuboid: (x: number, y: number, z: number) => colliderBuilder([x, y, z]),
      },
    },
    colliderRecords,
    removedColliders,
    contactEvents,
  };
}

describe('Rapier arena collider lifecycle', () => {
  it('creates and removes exactly six elastic static planes', () => {
    const recording = createRecordingRapierModule();
    const world = createWorld(recording.rapier, { x: 0, y: 0, z: 0 });

    expect(recording.colliderRecords).toHaveLength(6);
    for (let axis = 0; axis < 3; axis += 1) {
      const walls = recording.colliderRecords.filter(
        ({ descriptor }) => descriptor.translation[axis] !== 0
      );
      expect(walls).toHaveLength(2);
      expect(
        walls.map(
          ({ descriptor }) => Math.abs(descriptor.translation[axis]) - descriptor.halfExtents[axis]
        )
      ).toEqual([AXIS_LIMITS[axis], AXIS_LIMITS[axis]]);
      expect(walls.map(({ descriptor }) => Math.sign(descriptor.translation[axis]))).toEqual([
        -1, 1,
      ]);
    }
    for (const { descriptor } of recording.colliderRecords) {
      expect(descriptor.restitution).toBe(1);
      expect(descriptor.friction).toBe(0);
    }

    world.destroy();

    expect(recording.removedColliders).toEqual(recording.colliderRecords);
  });

  it('does not classify a boundary handle as a brick when reporting contact events', () => {
    const recording = createRecordingRapierModule();
    const world = createWorld(recording.rapier, { x: 0, y: 0, z: 0 });
    const boundaryCollider = recording.colliderRecords[0];

    world.addBall({
      id: 'wall-ball',
      position: [0, 0, 0],
      velocity: [1, 0, 0],
      radius: 0.25,
      damage: 1,
      color: '#fff',
    });
    const ballCollider = recording.colliderRecords.at(-1);

    expect(boundaryCollider).toBeDefined();
    expect(ballCollider).toBeDefined();
    if (!boundaryCollider || !ballCollider) {
      throw new Error('Expected boundary and ball colliders to be registered');
    }
    recording.contactEvents.push({
      colliderA: boundaryCollider.handle,
      colliderB: ballCollider.handle,
    });
    expect(world.drainContactEvents()).toEqual([]);
    world.destroy();
  });
});
