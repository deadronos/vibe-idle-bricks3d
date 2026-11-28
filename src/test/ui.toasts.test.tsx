import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StatsPanel } from '../components/ui/StatsPanel';
import { UI } from '../components/ui/UI';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

// Keep the wiring test focused on Settings -> PerfOverlay props without rAF timing noise.
vi.mock('../components/PerfOverlay', () => ({
  PerfOverlay: ({ enabled }: { enabled: boolean }) =>
    enabled ? <div>Perf overlay enabled</div> : null,
}));

function toastRegion() {
  return document.querySelector<HTMLElement>('.toast-region') as HTMLElement;
}

function openSettings() {
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  return screen.getByRole('dialog', { name: 'Settings' });
}

describe('performance overlay setting', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    resetToKnownState();
  });

  it('is hidden by default and shown through the Settings checkbox', () => {
    render(<UI />);
    expect(screen.queryByText('Perf overlay enabled')).not.toBeInTheDocument();

    openSettings();
    const checkbox = screen.getByLabelText('Show FPS / Performance Overlay');
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);

    expect(screen.getByText('Perf overlay enabled')).toBeInTheDocument();
  });

  it('hides the overlay again when toggled off', () => {
    render(<UI />);
    openSettings();
    const checkbox = screen.getByLabelText('Show FPS / Performance Overlay');

    fireEvent.click(checkbox);
    expect(screen.getByText('Perf overlay enabled')).toBeInTheDocument();
    fireEvent.click(checkbox);
    expect(screen.queryByText('Perf overlay enabled')).not.toBeInTheDocument();
  });

  it('honors ?perf=1 as the initial state', () => {
    window.history.replaceState({}, '', '/?perf=1');
    render(<UI />);

    expect(screen.getByText('Perf overlay enabled')).toBeInTheDocument();
  });
});

describe('StatsPanel', () => {
  beforeEach(() => {
    resetToKnownState();
  });

  it('shows crit chance as a percentage and prestige multiplier with two decimals', () => {
    useGameStore.setState({ critChance: 0.175, prestigeMultiplier: 1.5 });
    render(<StatsPanel />);

    expect(screen.getByText('Crit Chance:')).toBeInTheDocument();
    expect(screen.getByText('18%')).toBeInTheDocument();
    expect(screen.getByText('Prestige Multiplier:')).toBeInTheDocument();
    expect(screen.getByText('1.50x')).toBeInTheDocument();
  });
});

describe('toast notifications', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/');
    resetToKnownState();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows an achievement toast and auto-dismisses it without blocking interaction', () => {
    render(<UI />);

    act(() => {
      useGameStore.setState({ unlockedAchievements: ['score-1k'] });
    });

    const toast = within(toastRegion()).getByText('Achievement unlocked: Rising Star');
    expect(toast).toHaveClass('toast');
    expect(toastRegion()).toHaveAttribute('aria-hidden', 'true');

    act(() => {
      vi.advanceTimersByTime(4000);
    });

    expect(within(toastRegion()).queryByText('Achievement unlocked: Rising Star')).toBeNull();
  });

  it('does not replay achievements that were already unlocked at mount', () => {
    useGameStore.setState({ unlockedAchievements: ['score-1k', 'score-10k'] });
    render(<UI />);

    expect(within(toastRegion()).queryByText(/Achievement unlocked:/)).toBeNull();
  });

  it('shows offline earnings from the latest announcement', () => {
    render(<UI />);
    const message = 'Welcome back! You earned 1,234 points while away.';

    act(() => {
      useGameStore.getState().announce?.(message);
    });

    expect(within(toastRegion()).getByText(message)).toBeInTheDocument();
  });

  it('does not duplicate the same announcement while it is active', () => {
    render(<UI />);
    const message = 'Welcome back! You earned 50 points while away.';

    act(() => {
      useGameStore.getState().announce?.(message);
      useGameStore.getState().announce?.(message);
    });

    expect(within(toastRegion()).getAllByText(message)).toHaveLength(1);
  });
});
