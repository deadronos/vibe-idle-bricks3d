import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UI } from '../components/ui/UI';
import { SettingsPanel } from '../components/ui/SettingsPanel';
import { FrameManager } from '../engine/FrameManager';
import { useGameStore } from '../store/gameStore';
import { handleRehydrate } from '../store/persistence';
import {
  createInitialBall,
  createInitialBricks,
  getBallTypeForIndex,
} from '../store/createInitials';
import { checkAndUnlockAchievements } from '../store/achievements';
import { resetToKnownState } from './test-utils';

const mocks = vi.hoisted(() => ({
  useFrame: vi.fn(),
  init: vi.fn(),
  destroy: vi.fn(),
  getWorld: vi.fn(() => null),
  runtime: {
    ensureRuntime: vi.fn(),
    isRuntimeUsable: vi.fn(() => false),
    destroyRuntime: vi.fn(),
    destroySABRuntime: vi.fn(),
  },
}));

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

describe('Rapier lazy loading & UI status states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetToKnownState({
      useRapierPhysics: false,
      rapierActive: false,
      rapierLoading: false,
      rapierInitError: null,
    });
  });

  afterEach(() => {
    resetToKnownState({
      useRapierPhysics: false,
      rapierActive: false,
      rapierLoading: false,
      rapierInitError: null,
    });
  });

  it('syncs useRapierPhysics to false on rehydrate when enableFullRigidPhysics is disabled', () => {
    useGameStore.setState({ useRapierPhysics: true });

    handleRehydrate(
      {
        settings: {
          enableFullRigidPhysics: false,
          graphicsQuality: 'low',
        },
      },
      {
        checkAndUnlockAchievements,
        createInitialBall,
        createInitialBricks,
        getBallTypeForIndex,
        useGameStore,
      }
    );

    const state = useGameStore.getState();
    expect(state.settings.enableFullRigidPhysics).toBe(false);
    expect(state.useRapierPhysics).toBe(false);
    expect(state.rapierLoading).toBe(false);
  });

  it('shows explicit loading and failure states in SettingsPanel', () => {
    const { rerender } = render(
      <SettingsPanel onClose={vi.fn()} showPerfOverlay={false} onTogglePerfOverlay={vi.fn()} />
    );

    expect(screen.getByText(/Standard physics active \(Rapier disabled\)/i)).toBeInTheDocument();

    act(() => {
      useGameStore.setState({ useRapierPhysics: true, rapierLoading: true, rapierInitError: null });
    });
    rerender(
      <SettingsPanel onClose={vi.fn()} showPerfOverlay={false} onTogglePerfOverlay={vi.fn()} />
    );
    expect(screen.getByRole('status')).toHaveTextContent(/Loading Rapier physics engine/i);

    act(() => {
      useGameStore.setState({
        useRapierPhysics: false,
        rapierActive: false,
        rapierLoading: false,
        rapierInitError: 'WASM compile failed',
      });
    });
    rerender(
      <SettingsPanel onClose={vi.fn()} showPerfOverlay={false} onTogglePerfOverlay={vi.fn()} />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Rapier physics failed to load: WASM compile failed\. Using fallback physics\./i
    );

    act(() => {
      useGameStore.setState({
        useRapierPhysics: true,
        rapierActive: true,
        rapierLoading: false,
        rapierInitError: null,
      });
    });
    rerender(
      <SettingsPanel onClose={vi.fn()} showPerfOverlay={false} onTogglePerfOverlay={vi.fn()} />
    );
    expect(screen.getByRole('status')).toHaveTextContent(/Rapier 3D physics active/i);
  });

  it('shows loading and dismissible failure banners in UI', () => {
    render(<UI />);

    act(() => {
      useGameStore.setState({ useRapierPhysics: true, rapierLoading: true, rapierInitError: null });
    });
    expect(screen.getByText(/Loading Rapier physics/i).closest('[role="status"]')).not.toBeNull();

    act(() => {
      useGameStore.setState({
        useRapierPhysics: false,
        rapierLoading: false,
        rapierInitError: 'Network error',
      });
    });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Rapier physics failed to load \(Network error\)/i);

    fireEvent.click(screen.getByRole('button', { name: /Dismiss physics error/i }));
    expect(useGameStore.getState().rapierInitError).toBeNull();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('falls back to legacy physics and records rapierInitError when init fails', async () => {
    mocks.init.mockRejectedValueOnce(new Error('WASM init boom'));
    resetToKnownState({
      useRapierPhysics: true,
      rapierActive: false,
      rapierLoading: false,
      rapierInitError: null,
      balls: [
        {
          id: 'b1',
          position: [0, 0, 0],
          velocity: [1, 0, 0],
          radius: 0.25,
          damage: 1,
          color: '#fff',
        },
      ],
      bricks: [],
    });

    render(<FrameManager />);
    const callback = mocks.useFrame.mock.calls.at(-1)![0] as (
      state: unknown,
      delta: number
    ) => void;

    await act(async () => {
      callback(undefined, 1 / 60);
    });

    await waitFor(() => {
      expect(useGameStore.getState().rapierInitError).toBe('WASM init boom');
    });

    const afterError = useGameStore.getState();
    expect(afterError.useRapierPhysics).toBe(false);
    expect(afterError.rapierActive).toBe(false);
    expect(afterError.rapierLoading).toBe(false);

    // Subsequent frame runs legacy fallback cleanly
    await act(async () => {
      callback(undefined, 1 / 60);
    });
    expect(useGameStore.getState().balls[0].position[0]).toBeGreaterThan(0);
  });
});
