import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameManager } from '../engine/FrameManager';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

const mocks = vi.hoisted(() => ({
  useFrame: vi.fn(),
  runtime: {
    ensureRuntime: vi.fn(),
    isRuntimeUsable: vi.fn(() => false),
    tickSimulation: vi.fn(),
    takePendingResult: vi.fn(() => null),
    destroyRuntime: vi.fn(),
    destroySABRuntime: vi.fn(),
    supportsSharedArrayBuffer: false,
  },
}));

vi.mock('@react-three/fiber', () => ({ useFrame: mocks.useFrame }));
vi.mock('../engine/multithread/runtime', () => ({ __esModule: true, default: mocks.runtime }));

describe('FrameManager multithread fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.runtime.isRuntimeUsable.mockReturnValue(false);
    resetToKnownState({
      balls: [
        {
          id: 'ball-1',
          position: [0, 0, 0],
          velocity: [1, 0, 0],
          radius: 0.25,
          damage: 1,
          color: '#fff',
        },
      ],
      bricks: [],
      useRapierPhysics: false,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('runs single-threaded physics without allocating worker buffers after runtime failure', async () => {
    const loadedRuntime = await import('../engine/multithread/runtime');
    expect(loadedRuntime.default).toBe(mocks.runtime);
    await act(async () => {
      render(<FrameManager />);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const callback = mocks.useFrame.mock.calls[0][0] as (_state: unknown, delta: number) => void;
    expect(useGameStore.getState().balls).toHaveLength(1);
    callback(undefined, 1 / 60);
    await waitFor(() => expect(mocks.runtime.ensureRuntime).toHaveBeenCalledOnce());
    resetToKnownState({
      balls: [
        {
          id: 'ball-1',
          position: [0, 0, 0],
          velocity: [1, 0, 0],
          radius: 0.25,
          damage: 1,
          color: '#fff',
        },
      ],
      bricks: [],
      useRapierPhysics: false,
    });

    const OriginalFloat32Array = globalThis.Float32Array;
    const allocations = vi.fn(function (length: number) {
      return new OriginalFloat32Array(length);
    });
    vi.stubGlobal('Float32Array', allocations);

    callback(undefined, 1 / 60);

    expect(mocks.runtime.tickSimulation).not.toHaveBeenCalled();
    expect(allocations).not.toHaveBeenCalled();
    expect(useGameStore.getState().balls[0].position).toEqual([0.3, 0, 0]);
  });

  it('leaves paused-world state unchanged while frames advance', () => {
    vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const balls = [
      {
        id: 'ball-1',
        position: [0, 0, 0] as [number, number, number],
        velocity: [1, 0, 0] as [number, number, number],
        radius: 0.25,
        damage: 1,
        color: '#fff',
      },
    ];
    resetToKnownState({
      balls,
      bricks: [],
      isPaused: true,
      useRapierPhysics: false,
      ballSpawnQueue: 2,
      lastBallSpawnTime: 0,
      score: 42,
      comboCount: 4,
      comboMultiplier: 1.2,
      lastHitTime: 1_000,
    });
    const initialState = {
      balls,
      ballSpawnQueue: 2,
      lastBallSpawnTime: 0,
      score: 42,
      comboCount: 4,
      comboMultiplier: 1.2,
      lastHitTime: 1_000,
    };

    render(<FrameManager />);
    const callback = mocks.useFrame.mock.calls.at(-1)![0] as (
      state: unknown,
      delta: number
    ) => void;

    act(() => {
      callback(undefined, 1 / 60);
      callback(undefined, 1 / 60);
      callback(undefined, 1 / 60);
    });

    const state = useGameStore.getState();
    expect({
      balls: state.balls,
      ballSpawnQueue: state.ballSpawnQueue,
      lastBallSpawnTime: state.lastBallSpawnTime,
      score: state.score,
      comboCount: state.comboCount,
      comboMultiplier: state.comboMultiplier,
      lastHitTime: state.lastHitTime,
    }).toEqual(initialState);
    expect(state.balls).toBe(balls);
  });
});
