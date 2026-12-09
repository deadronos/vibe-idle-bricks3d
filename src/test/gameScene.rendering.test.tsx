import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ball } from '../store/types';
import { useGameStore } from '../store/gameStore';
import { GameScene } from '../components/GameScene';

const renders = vi.hoisted(() => ({
  arena: vi.fn(),
  balls: vi.fn(),
  bricks: vi.fn(),
  bloom: vi.fn(),
}));

vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useFrame: vi.fn(),
}));

vi.mock('@react-three/postprocessing', () => ({
  EffectComposer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Bloom: (props: { luminanceThreshold: number }) => {
    renders.bloom(props);
    return null;
  },
}));

vi.mock('../components/GameScene/ArenaLayer', () => ({
  ArenaLayer: () => {
    renders.arena();
    return null;
  },
}));

vi.mock('../components/GameScene/BallsLayer', () => ({
  BallsLayer: () => {
    renders.balls();
    return null;
  },
}));

vi.mock('../components/GameScene/BricksLayer', () => ({
  BricksLayer: () => {
    renders.bricks();
    return null;
  },
}));

vi.mock('../components/GameScene/Lighting', () => ({ Lighting: () => null }));
vi.mock('../components/GameScene/SceneSetup', () => ({
  SceneSetup: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('../components/effects/ParticleSystem', () => ({ ParticleSystem: () => null }));
vi.mock('../components/effects/FloatingText', () => ({ FloatingText: () => null }));

describe('GameScene rendering', () => {
  const ball: Ball = {
    id: 'ball-1',
    position: [0, 0, 0],
    velocity: [1, 1, 1],
    radius: 0.25,
    damage: 1,
    color: '#fff',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    useGameStore.setState({ balls: [ball] });
    useGameStore.setState((state) => ({
      settings: { ...state.settings, enableBloom: false },
    }));
  });

  it('reserves bloom for bright neon and emissive highlights', async () => {
    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, enableBloom: true },
    });

    render(<GameScene />);

    await waitFor(() =>
      expect(renders.bloom).toHaveBeenCalledWith(
        expect.objectContaining({ luminanceThreshold: 0.85 })
      )
    );
  });

  it('does not re-render the scene or arena during steady-state ball movement', () => {
    render(<GameScene />);
    expect(renders.arena).toHaveBeenCalledTimes(1);
    expect(renders.balls).toHaveBeenCalledTimes(1);
    expect(renders.bricks).toHaveBeenCalledTimes(1);

    for (let frame = 1; frame <= 60; frame++) {
      act(() => {
        useGameStore.setState({
          balls: [{ ...ball, position: [frame, frame / 2, frame / 3], velocity: [1, 2, 3] }],
        });
      });
    }

    expect(renders.arena).toHaveBeenCalledTimes(1);
    expect(renders.balls).toHaveBeenCalledTimes(1);
    expect(renders.bricks).toHaveBeenCalledTimes(1);
  });

  it('loads the deferred bloom effects when enabled', async () => {
    useGameStore.setState((state) => ({
      settings: { ...state.settings, enableBloom: true },
    }));

    render(<GameScene />);

    await waitFor(() => expect(renders.bloom).toHaveBeenCalledTimes(1));

    act(() => {
      useGameStore.setState((state) => ({
        settings: { ...state.settings, enableBloom: false },
      }));
    });

    expect(renders.bloom).toHaveBeenCalledTimes(1);
  });
});
