import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ball, Brick } from '../store/types';
import type { RapierWorld } from '../engine/rapier/rapierWorld';
import { FrameManager } from '../engine/FrameManager';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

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
    currentWorld: null as typeof world | null,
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

const stepFrame = async () => {
  const callback = mocks.useFrame.mock.calls.at(-1)![0] as (state: unknown, delta: number) => void;
  await act(async () => callback(undefined, 1 / 60));
};

describe('FrameManager Rapier lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
    expect(mocks.destroy).toHaveBeenCalledOnce();
    act(() => useGameStore.setState({ useRapierPhysics: true }));

    await stepFrame();
    await waitFor(() => expect(mocks.world.addBrick).toHaveBeenCalledWith(makeBrick('brick-1')));
    await stepFrame();

    expect(mocks.init).toHaveBeenCalledOnce();
    expect(mocks.world.addBrick).toHaveBeenCalledOnce();
    expect(mocks.world.addBall).toHaveBeenCalledOnce();

    act(() => useGameStore.setState({ useRapierPhysics: false }));
    expect(mocks.destroy).toHaveBeenCalledTimes(2);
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

  it('destroys a world whose initialization finishes after physics is disabled', async () => {
    let resolveInit!: (world: RapierWorld) => void;
    const pendingInit = new Promise<RapierWorld>((resolve) => {
      resolveInit = resolve;
    });
    mocks.init.mockReturnValueOnce(pendingInit);
    render(<FrameManager />);
    expect(mocks.destroy).toHaveBeenCalledOnce();
    act(() => useGameStore.setState({ useRapierPhysics: true }));

    await stepFrame();
    await stepFrame();
    expect(mocks.init).toHaveBeenCalledOnce();

    act(() => useGameStore.setState({ useRapierPhysics: false }));
    expect(mocks.destroy).toHaveBeenCalledTimes(2);

    await act(async () => {
      mocks.currentWorld = mocks.world;
      resolveInit(mocks.world);
      await pendingInit;
    });
    await waitFor(() => expect(mocks.destroy).toHaveBeenCalledTimes(3));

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
});
