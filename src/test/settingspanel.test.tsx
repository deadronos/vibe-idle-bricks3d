import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPanel } from '../components/ui/SettingsPanel';
import { STORAGE_KEY } from '../store/constants';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

const sab = vi.hoisted(() => ({
  available: vi.fn<() => boolean>(),
  isInitialized: vi.fn<() => boolean>(),
  ensureSABRuntime: vi.fn<(capacity?: number) => boolean>(),
  destroySABRuntime: vi.fn<() => void>(),
}));

vi.mock('../engine/multithread/runtime', () => ({
  default: {
    supportsSharedArrayBuffer: true,
    ensureSABRuntime: sab.ensureSABRuntime,
    destroySABRuntime: sab.destroySABRuntime,
  },
}));

vi.mock('../engine/multithread/sabRuntime', () => ({
  default: {
    available: sab.available,
    isInitialized: sab.isInitialized,
  },
}));

function renderPanel(overrides: Partial<ComponentProps<typeof SettingsPanel>> = {}) {
  return render(
    <SettingsPanel
      onClose={() => {}}
      showPerfOverlay={false}
      onTogglePerfOverlay={() => {}}
      {...overrides}
    />
  );
}

describe('SettingsPanel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.history.replaceState({}, '', '/');
    sab.available.mockReturnValue(true);
    sab.isInitialized.mockReturnValue(false);
    sab.ensureSABRuntime.mockReturnValue(true);
    resetToKnownState();
  });

  it('toggles enableSABPhysics via checkbox', () => {
    renderPanel();

    const checkbox = screen.getByLabelText(
      'SharedArrayBuffer Physics (Experimental)'
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);

    fireEvent.click(checkbox);

    expect(useGameStore.getState().settings.enableSABPhysics).toBe(true);
  });

  it('reflects and updates the performance overlay toggle', () => {
    const onTogglePerfOverlay = vi.fn();
    renderPanel({ showPerfOverlay: true, onTogglePerfOverlay });

    const checkbox = screen.getByLabelText('Show FPS / Performance Overlay') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    fireEvent.click(checkbox);

    expect(onTogglePerfOverlay).toHaveBeenCalledOnce();
  });

  it('requires confirmation before resetting saved progress and keeps Cancel non-destructive', () => {
    const onClose = vi.fn();
    useGameStore.setState({
      score: 4321,
      bricksDestroyed: 12,
      unlockedAchievements: ['score-1k'],
      prestigeLevel: 2,
      prestigeMultiplier: 1.5,
    });
    renderPanel({ onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Reset Save' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Reset Save?' });
    expect(useGameStore.getState().score).toBe(4321);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(useGameStore.getState().score).toBe(4321);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes only the confirmation on Escape', () => {
    const onClose = vi.fn();
    renderPanel({ onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Reset Save' }));
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('clears saved progress and closes Settings after confirmed reset', () => {
    const onClose = vi.fn();
    useGameStore.setState({
      score: 4321,
      bricksDestroyed: 12,
      ballDamage: 8,
      unlockedAchievements: ['score-1k'],
      vibeCrystals: 3,
      prestigeLevel: 2,
      prestigeMultiplier: 1.5,
    });
    expect(localStorage.getItem(`${STORAGE_KEY}:meta`)).not.toBeNull();
    renderPanel({ onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Reset Save' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Reset Save?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Yes, Reset Save' }));

    expect(useGameStore.getState()).toMatchObject({
      score: 0,
      bricksDestroyed: 0,
      ballDamage: 1,
      unlockedAchievements: [],
      vibeCrystals: 0,
      prestigeLevel: 0,
      prestigeMultiplier: 1,
    });
    expect(localStorage.getItem(`${STORAGE_KEY}:meta`)).toBeNull();
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.state.score).toBe(0);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('shows successful SAB initialization and synchronizes controls with runtime state', async () => {
    sab.ensureSABRuntime.mockImplementation(() => {
      sab.isInitialized.mockReturnValue(true);
      return true;
    });
    renderPanel();
    await screen.findByText('Supported: Yes');

    fireEvent.click(screen.getByRole('button', { name: 'Initialize SAB' }));

    expect(await screen.findByText('SAB initialized successfully.')).toHaveAttribute(
      'role',
      'status'
    );
    expect(sab.ensureSABRuntime).toHaveBeenCalledWith(128);
    expect(screen.getByText('Initialized: Yes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Initialize SAB' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Shutdown SAB' })).toBeEnabled();
  });

  it('shows an explicit error when SAB initialization returns false', async () => {
    sab.ensureSABRuntime.mockReturnValue(false);
    renderPanel();
    await screen.findByText('Supported: Yes');

    fireEvent.click(screen.getByRole('button', { name: 'Initialize SAB' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/SAB initialization failed/);
    expect(screen.getByText('Initialized: No')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Initialize SAB' })).toBeEnabled();
  });

  it('surfaces SAB initialization exceptions instead of only logging them', async () => {
    sab.ensureSABRuntime.mockImplementation(() => {
      throw new Error('Worker blocked');
    });
    renderPanel();
    await screen.findByText('Supported: Yes');

    fireEvent.click(screen.getByRole('button', { name: 'Initialize SAB' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to initialize SAB: Worker blocked'
    );
  });

  it('shows successful SAB shutdown and updates button availability', async () => {
    sab.isInitialized.mockReturnValue(true);
    sab.destroySABRuntime.mockImplementation(() => {
      sab.isInitialized.mockReturnValue(false);
    });
    renderPanel();
    await screen.findByText('Initialized: Yes');

    fireEvent.click(screen.getByRole('button', { name: 'Shutdown SAB' }));

    expect(await screen.findByText('SAB shut down successfully.')).toHaveAttribute(
      'role',
      'status'
    );
    expect(screen.getByText('Initialized: No')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Initialize SAB' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Shutdown SAB' })).toBeDisabled();
  });

  it('shows an error when shutdown throws or leaves the runtime initialized', async () => {
    sab.isInitialized.mockReturnValue(true);
    sab.destroySABRuntime.mockImplementation(() => {
      throw new Error('Termination failed');
    });
    const { unmount } = renderPanel();
    await screen.findByText('Initialized: Yes');

    fireEvent.click(screen.getByRole('button', { name: 'Shutdown SAB' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Failed to shut down SAB: Termination failed'
    );
    unmount();

    sab.destroySABRuntime.mockImplementation(() => {});
    renderPanel();
    await screen.findByText('Initialized: Yes');
    fireEvent.click(screen.getByRole('button', { name: 'Shutdown SAB' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/runtime is still initialized/);
  });

  it('shows an error when SAB status cannot be checked', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    sab.available.mockImplementation(() => {
      throw new Error('Status probe failed');
    });
    renderPanel();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to check SAB runtime: Status probe failed'
    );
    expect(screen.queryByRole('button', { name: 'Initialize SAB' })).not.toBeInTheDocument();
  });

  it('hides SAB actions when SharedArrayBuffer is unavailable', async () => {
    sab.available.mockReturnValue(false);
    renderPanel();

    await act(async () => {});

    expect(screen.getByText('Supported: No (cross-origin isolation required)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Initialize SAB' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Shutdown SAB' })).not.toBeInTheDocument();
  });

  it('updates and persists soundVolume and effectsIntensity via accessible sliders', () => {
    renderPanel();

    const volumeSlider = screen.getByLabelText(/Sound Volume/i) as HTMLInputElement;
    const intensitySlider = screen.getByLabelText(/Effects Intensity/i) as HTMLInputElement;

    expect(volumeSlider).toHaveAttribute('type', 'range');
    expect(volumeSlider.value).toBe('1');
    expect(intensitySlider.value).toBe('1');

    fireEvent.change(volumeSlider, { target: { value: '0.35' } });
    fireEvent.change(intensitySlider, { target: { value: '0.5' } });

    expect(useGameStore.getState().settings.soundVolume).toBe(0.35);
    expect(useGameStore.getState().settings.effectsIntensity).toBe(0.5);

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(saved.state.settings.soundVolume).toBe(0.35);
    expect(saved.state.settings.effectsIntensity).toBe(0.5);

    const soundCheckbox = screen.getByLabelText('Sound') as HTMLInputElement;
    fireEvent.click(soundCheckbox);
    expect(volumeSlider).toBeDisabled();
  });
});
