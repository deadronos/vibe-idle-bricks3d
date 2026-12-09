import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ball, Brick } from '../store/types';
import type { RapierWorld } from '../engine/rapier/rapierWorld';
import { createWorld } from '../engine/rapier/rapierWorld';
import { FrameManager } from '../engine/FrameManager';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';
import { MAX_BALL_COUNT } from '../store/constants';

const mocks = vi.hoisted(() => {
  const world = {
    addBall: vi.fn(),
    removeBall: vi.fn(),
    addBrick: vi.fn(),
    removeBrick: vi.fn(),
    step: vi.fn(),
    resetAccumulator: vi.fn(),
    drainContactEvents: vi.fn(() => []),
    getBallStates: vi.fn(() => []),
    applyImpulseToBall: vi.fn(),
    applyTorqueToBall: vi.fn(),
    destroy: vi.fn(),
  };
  return {
    useFrame: vi.fn(),
    world,
    currentWorld: null as RapierWorld | null,
    init: vi.fn(),
    destroy: vi.fn(),
    getWorld: vi.fn(),
    runtime: {
      ensureRuntime: vi.fn(),
      isRuntimeUsable: vi.fn(() => false),
      destroyRuntime: vi.fn(),
      destroySABRuntime: vi.fn(),
    },
  };
});

vi.mock('@react-three/fiber', () => ({ useFrame: mocks.useFrame }));
vi.mock('../engine/multithread/runtime', () => ({ __esModule: true, default: mocks.runtime }));
vi.mock('../engine/rapier/RapierPhysicsSystem', () => ({
  RapierPhysicsSystem: {
    init: mocks.init,
    destroy: mocks.destroy,
    getWorld: mocks.getWorld,
    applyImpulse: vi.fn(),
  },
}));

const makeBall = (id: string): Ball => ({
  id,
  position: [0, 0, 0],
  velocity: [1, 0, 0],
  radius: 0.25,
  damage: 1,
  color: '#fff',
});

const makeBrick = (id: string): Brick => ({
  id,
  position: [0, 0, 0],
  health: 10,
  maxHealth: 10,
  color: '#123456',
  type: 'normal',
  value: 10,
});

const stepFrame = async (delta = 1 / 60) => {
  const callback = mocks.useFrame.mock.calls.at(-1)![0] as (state: unknown, delta: number) => void;
  await act(async () => callback(undefined, delta));
};

type TransientBodyDescriptor = {
  fixed: boolean;
  position: [number, number, number];
  velocity: [number, number, number];
};

function createTransientRapierModule() {
  const bodyBuilder = (fixed: boolean) => ({
    descriptor: { fixed, position: [0, 0, 0], velocity: [0, 0, 0] } as TransientBodyDescriptor,
    setTranslation(x: number, y: number, z: number) {
      this.descriptor.position = [x, y, z];
      return this;
    },
    setLinvel(x: number, y: number, z: number) {
      this.descriptor.velocity = [x, y, z];
      return this;
    },
  });

  class TransientWorld {
    timestep = 1 / 60;
    private nextHandle = 1;
    private bodies: Array<{
      handle: number;
      descriptor: TransientBodyDescriptor;
      translation: () => [number, number, number];
      linvel: () => [number, number, number];
      setTranslation: (x: number, y: number, z: number) => void;
      setLinvel: (x: number, y: number, z: number) => void;
    }> = [];

    createRigidBody(builder: { descriptor: TransientBodyDescriptor }) {
      const { descriptor } = builder;
      const body = {
        handle: this.nextHandle++,
        descriptor,
        translation: () => descriptor.position,
        linvel: () => descriptor.velocity,
        setTranslation: (x: number, y: number, z: number) => {
          descriptor.position = [x, y, z];
        },
        setLinvel: (x: number, y: number, z: number) => {
          descriptor.velocity = [x, y, z];
        },
      };
      this.bodies.push(body);
      return body;
    }

    createCollider() {
      return this.nextHandle++;
    }

    step() {
      for (const body of this.bodies) {
        if (body.descriptor.fixed) continue;
        body.descriptor.position = [
          body.descriptor.position[0] + body.descriptor.velocity[0] * this.timestep,
          body.descriptor.position[1] + body.descriptor.velocity[1] * this.timestep,
          body.descriptor.position[2] + body.descriptor.velocity[2] * this.timestep,
        ];
      }
    }

    free() {}
  }

  const colliderBuilder = () => ({
    setTranslation() {
      return this;
    },
    setRestitution() {
      return this;
    },
    setFriction() {
      return this;
    },
  });

  return {
    World: TransientWorld,
    RigidBodyDesc: {
      dynamic: () => bodyBuilder(false),
      fixed: () => bodyBuilder(true),
    },
    ColliderDesc: {
      ball: colliderBuilder,
      cuboid: colliderBuilder,
    },
  };
}

describe('FrameManager Rapier lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.world.addBall.mockImplementation(() => true);
    mocks.world.removeBall.mockImplementation(() => {});
    mocks.currentWorld = null;
    mocks.world.drainContactEvents.mockReturnValue([]);
    mocks.world.getBallStates.mockReturnValue([]);
    mocks.init.mockImplementation(async () => {
      mocks.currentWorld = mocks.world;
      return mocks.world;
    });
    mocks.getWorld.mockImplementation(() => mocks.currentWorld);
    mocks.destroy.mockImplementation(() => {
      mocks.currentWorld = null;
      useGameStore.setState({ rapierActive: false });
    });
    resetToKnownState({
      balls: [makeBall('ball-1')],
      bricks: [makeBrick('brick-1')],
      useRapierPhysics: false,
      rapierActive: false,
    });
  });

  afterEach(() => {
    resetToKnownState({ useRapierPhysics: false, rapierActive: false });
  });

  it('owns brick sync and clears registrations across runtime toggles', async () => {
    render(<FrameManager />);
    expect(mocks.destroy).not.toHaveBeenCalled();
    act(() => useGameStore.setState({ useRapierPhysics: true }));

    await stepFrame();
    await waitFor(() => expect(mocks.world.addBrick).toHaveBeenCalledWith(makeBrick('brick-1')));
    await stepFrame();

    expect(mocks.init).toHaveBeenCalledOnce();
    expect(mocks.world.addBrick).toHaveBeenCalledOnce();
    expect(mocks.world.addBall).toHaveBeenCalledOnce();

    act(() => useGameStore.setState({ useRapierPhysics: false }));
    expect(mocks.destroy).toHaveBeenCalledTimes(1);
    expect(mocks.currentWorld).toBeNull();
    expect(useGameStore.getState().rapierActive).toBe(false);

    act(() =>
      useGameStore.setState({
        useRapierPhysics: true,
        balls: [makeBall('ball-2')],
        bricks: [makeBrick('brick-2')],
      })
    );
    await stepFrame();
    await waitFor(() => expect(mocks.world.addBrick).toHaveBeenCalledWith(makeBrick('brick-2')));
    await stepFrame();

    expect(mocks.init).toHaveBeenCalledTimes(2);
    expect(mocks.world.addBrick).toHaveBeenCalledTimes(2);
    expect(mocks.world.addBall).toHaveBeenCalledTimes(2);
    expect(mocks.world.removeBrick).not.toHaveBeenCalled();
    expect(mocks.world.removeBall).not.toHaveBeenCalled();
  });

  it('replaces a full ball roster after removing stale bodies', async () => {
    const oldBalls = Array.from({ length: MAX_BALL_COUNT }, (_, index) =>
      makeBall(`old-ball-${index}`)
    );
    const newBalls = Array.from({ length: MAX_BALL_COUNT }, (_, index) =>
      makeBall(`new-ball-${index}`)
    );
    const activeIds = new Set(oldBalls.map((ball) => ball.id));

    mocks.world.addBall.mockImplementation((ball: Ball) => {
      if (!activeIds.has(ball.id) && activeIds.size >= MAX_BALL_COUNT) return false;
      activeIds.add(ball.id);
      return true;
    });
    mocks.world.removeBall.mockImplementation((id: string) => {
      activeIds.delete(id);
    });
    resetToKnownState({
      balls: oldBalls,
      bricks: [],
      useRapierPhysics: true,
      rapierActive: false,
    });
    render(<FrameManager />);

    await stepFrame();
    await waitFor(() => expect(mocks.world.addBall).toHaveBeenCalledTimes(MAX_BALL_COUNT));

    act(() => useGameStore.setState({ balls: newBalls }));
    await stepFrame();

    expect([...activeIds].sort()).toEqual(newBalls.map((ball) => ball.id).sort());
  });

  it('destroys a world whose initialization finishes after physics is disabled', async () => {
    let resolveInit!: (world: RapierWorld) => void;
    const pendingInit = new Promise<RapierWorld>((resolve) => {
      resolveInit = resolve;
    });
    mocks.init.mockReturnValueOnce(pendingInit);
    render(<FrameManager />);
    expect(mocks.destroy).not.toHaveBeenCalled();
    act(() => useGameStore.setState({ useRapierPhysics: true }));

    await stepFrame();
    await stepFrame();
    expect(mocks.init).toHaveBeenCalledOnce();

    act(() => useGameStore.setState({ useRapierPhysics: false }));
    expect(mocks.destroy).toHaveBeenCalledTimes(1);

    await act(async () => {
      mocks.currentWorld = mocks.world;
      resolveInit(mocks.world);
      await pendingInit;
    });
    await waitFor(() => expect(mocks.destroy).toHaveBeenCalledTimes(2));

    expect(mocks.currentWorld).toBeNull();
    expect(mocks.world.addBrick).not.toHaveBeenCalled();
    expect(mocks.world.addBall).not.toHaveBeenCalled();

    act(() => useGameStore.setState({ useRapierPhysics: true }));
    await stepFrame();
    await waitFor(() => expect(mocks.world.addBrick).toHaveBeenCalledOnce());
    expect(mocks.init).toHaveBeenCalledTimes(2);
  });

  it('does not step Rapier while paused and discards fractional accumulated time', async () => {
    resetToKnownState({
      balls: [makeBall('ball-1')],
      bricks: [makeBrick('brick-1')],
      useRapierPhysics: true,
      rapierActive: false,
      isPaused: false,
    });
    render(<FrameManager />);

    await stepFrame();
    await waitFor(() => expect(mocks.world.addBall).toHaveBeenCalledOnce());
    await stepFrame();
    await waitFor(() => expect(mocks.world.step).toHaveBeenCalledOnce());
    mocks.world.resetAccumulator.mockClear();
    mocks.world.step.mockClear();

    act(() => useGameStore.setState({ isPaused: true }));
    await stepFrame();
    await stepFrame();

    expect(mocks.world.resetAccumulator).toHaveBeenCalledOnce();
    expect(mocks.world.step).not.toHaveBeenCalled();
  });

  it.each([30, 60, 120])(
    'preserves transient ball-brick damage semantics at %i Hz',
    async (frameRate) => {
      const world = createWorld(createTransientRapierModule(), { x: 0, y: 0, z: 0 });
      mocks.currentWorld = world;
      mocks.init.mockResolvedValue(world);
      resetToKnownState({
        balls: [
          {
            ...makeBall('transient-ball'),
            position: [-1, 0, 0],
            // Store velocity is in units per 60 Hz frame; 2 * 60 = 120 units/sec (1 unit per 1/120s substep).
            velocity: [2, 0, 0],
            radius: 0.5,
          },
        ],
        bricks: [makeBrick('transient-brick')],
        useRapierPhysics: true,
        rapierActive: false,
      });

      const rendered = render(<FrameManager />);
      try {
        await stepFrame(1 / frameRate);
        await waitFor(() => expect(world.getBallStates()).toHaveLength(1));
        await stepFrame(1 / frameRate);

        expect(useGameStore.getState().bricks[0].health).toBe(9);
      } finally {
        rendered.unmount();
        world.destroy();
      }
    }
  );
});
