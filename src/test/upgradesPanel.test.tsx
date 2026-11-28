import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { UpgradesPanel } from '../components/ui/UpgradesPanel';
import { MAX_BALL_SPEED } from '../store/constants';
import { buildInitialState, useGameStore } from '../store/gameStore';

describe('UpgradesPanel', () => {
  beforeEach(() => {
    useGameStore.persist?.clearStorage?.();
    useGameStore.setState(buildInitialState());
    useGameStore.setState({
      score: 999999,
      bricks: [],
      balls: [],
    });
  });

  it('renders the shared upgrade list in the desktop panel', () => {
    render(<UpgradesPanel />);

    expect(screen.getByRole('heading', { name: 'Upgrades' })).toBeDefined();
    expect(screen.getByRole('button', { name: /Upgrade Ball Damage — costs/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Upgrade Ball Speed — costs/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Add Ball — costs/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Upgrade Crit Chance — costs/i })).toBeDefined();
  });

  it('shows MAX and disables speed upgrades at the cap', () => {
    useGameStore.setState({ ballSpeed: MAX_BALL_SPEED });
    render(<UpgradesPanel />);

    const speedButton = screen.getByRole('button', { name: /Upgrade Ball Speed/i });
    expect(speedButton.hasAttribute('disabled')).toBe(true);
    expect(speedButton.textContent).toContain('MAX');
  });

  it('marks prestige as available only from Wave 5', () => {
    useGameStore.setState({ maxWaveReached: 4 });
    const { unmount } = render(<UpgradesPanel />);
    expect(screen.getByRole('button', { name: /Prestige/i }).className).not.toContain('available');

    unmount();
    useGameStore.setState({ maxWaveReached: 5 });
    render(<UpgradesPanel />);
    expect(screen.getByRole('button', { name: /Prestige/i }).className).toContain('available');
  });
});
