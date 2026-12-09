import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

describe('UI announcement timers', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetToKnownState();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('retains a single announcement for its full 4000ms duration', () => {
    useGameStore.getState().announce?.('First announcement');

    expect(useGameStore.getState().latestAnnouncement).toBe('First announcement');

    vi.advanceTimersByTime(3999);
    expect(useGameStore.getState().latestAnnouncement).toBe('First announcement');

    vi.advanceTimersByTime(1);
    expect(useGameStore.getState().latestAnnouncement).toBeNull();
  });

  it('prevents an earlier announcement timer from clearing a newer announcement', () => {
    useGameStore.getState().announce?.('First announcement');

    vi.advanceTimersByTime(2500);
    useGameStore.getState().announce?.('Second announcement');

    expect(useGameStore.getState().latestAnnouncement).toBe('Second announcement');

    // Past the first announcement's 4000ms deadline, the second must still be active.
    vi.advanceTimersByTime(1500);
    expect(useGameStore.getState().latestAnnouncement).toBe('Second announcement');

    // Still active 1ms before the second announcement's full 4000ms duration.
    vi.advanceTimersByTime(2499);
    expect(useGameStore.getState().latestAnnouncement).toBe('Second announcement');

    // Cleared once the second announcement's full 4000ms duration elapses.
    vi.advanceTimersByTime(1);
    expect(useGameStore.getState().latestAnnouncement).toBeNull();
  });

  it('resets the full 4000ms duration when the same message is announced again', () => {
    useGameStore.getState().announce?.('Repeated announcement');

    vi.advanceTimersByTime(2000);
    useGameStore.getState().announce?.('Repeated announcement');

    vi.advanceTimersByTime(2000);
    expect(useGameStore.getState().latestAnnouncement).toBe('Repeated announcement');

    vi.advanceTimersByTime(1999);
    expect(useGameStore.getState().latestAnnouncement).toBe('Repeated announcement');

    vi.advanceTimersByTime(1);
    expect(useGameStore.getState().latestAnnouncement).toBeNull();
  });

  it('retains only the latest message across rapid sequential announcements', () => {
    useGameStore.getState().announce?.('Announcement 1');
    vi.advanceTimersByTime(100);
    useGameStore.getState().announce?.('Announcement 2');
    vi.advanceTimersByTime(100);
    useGameStore.getState().announce?.('Announcement 3');

    expect(useGameStore.getState().latestAnnouncement).toBe('Announcement 3');

    vi.advanceTimersByTime(3999);
    expect(useGameStore.getState().latestAnnouncement).toBe('Announcement 3');

    vi.advanceTimersByTime(1);
    expect(useGameStore.getState().latestAnnouncement).toBeNull();
  });

  it('does not clear a different announcement set outside announce()', () => {
    useGameStore.getState().announce?.('First announcement');

    vi.advanceTimersByTime(1000);
    useGameStore.setState({ latestAnnouncement: 'External announcement' });

    vi.advanceTimersByTime(3000);
    expect(useGameStore.getState().latestAnnouncement).toBe('External announcement');
  });
});
