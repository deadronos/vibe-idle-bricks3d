import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MobileUpgrades } from '../components/ui/MobileUpgrades';
import { UpgradesPanel } from '../components/ui/UpgradesPanel';
import { MAX_BALL_COUNT, MAX_BALL_SPEED } from '../store/constants';
import { createInitialBall } from '../store/createInitials';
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

  it('shows exact clamped quantity, resulting stat, and aria-label when fixed bulk hits cap', () => {
    useGameStore.setState({
      score: 999999,
      ballSpeed: 0.26,
      buyMultiplier: 10,
    });
    render(<UpgradesPanel />);

    const speedButton = screen.getByRole('button', { name: /Upgrade Ball Speed/i });
    expect(speedButton).not.toBeDisabled();
    expect(speedButton).toHaveTextContent('+2');
    expect(speedButton).toHaveTextContent('26% → 30%');
    expect(speedButton).toHaveTextContent('Reaches cap');
    expect(speedButton.getAttribute('aria-label')).toContain('+2 (26% → 30%)');
    expect(speedButton.getAttribute('aria-label')).toContain('reaches cap');
  });

  it('shows exact affordable MAX quantity and resulting stat when switching to MAX', () => {
    useGameStore.setState({
      score: 60, // buys 2 speed levels (25 + 30 = 55)
      ballSpeed: 0.1,
      buyMultiplier: 1,
    });
    render(<UpgradesPanel />);

    fireEvent.click(screen.getByRole('button', { name: /Buy maximum affordable upgrades/i }));

    const speedButton = screen.getByRole('button', { name: /Upgrade Ball Speed/i });
    expect(speedButton).not.toBeDisabled();
    expect(speedButton).toHaveTextContent('+2');
    expect(speedButton).toHaveTextContent('10% → 14%');
    expect(speedButton).toHaveTextContent('55 pts');
    expect(speedButton.getAttribute('aria-label')).toContain('costs 55 points for +2 (10% → 14%)');
  });

  it('distinguishes insufficient score from maxed and capacity-capped disabled states', () => {
    useGameStore.setState({
      score: 0,
      ballSpeed: MAX_BALL_SPEED,
      ballCount: MAX_BALL_COUNT - 1,
      balls: Array.from({ length: MAX_BALL_COUNT - 1 }, (_, i) => ({
        ...createInitialBall(),
        id: `cap-ball-${i}`,
      })),
      ballSpawnQueue: 1,
      buyMultiplier: 'max',
    });
    render(<UpgradesPanel />);

    const damageButton = screen.getByRole('button', { name: /Upgrade Ball Damage/i });
    expect(damageButton).toBeDisabled();
    expect(damageButton.getAttribute('data-disabled-reason')).toBe('insufficient-score');
    expect(damageButton).toHaveTextContent('Insufficient score');
    expect(damageButton.getAttribute('aria-label')).toContain('insufficient score');

    const speedButton = screen.getByRole('button', { name: /Upgrade Ball Speed/i });
    expect(speedButton).toBeDisabled();
    expect(speedButton.getAttribute('data-disabled-reason')).toBe('maxed');
    expect(speedButton).toHaveTextContent('Maxed');
    expect(speedButton.getAttribute('aria-label')).toContain('maxed at 30%, quantity 0');

    const ballButton = screen.getByRole('button', { name: /Add Ball/i });
    expect(ballButton).toBeDisabled();
    expect(ballButton.getAttribute('data-disabled-reason')).toBe('capacity');
    expect(ballButton).toHaveTextContent('Capacity full');
    expect(ballButton.getAttribute('aria-label')).toContain('capped at ball capacity');
  });

  it('includes quantity, cost, and cap state in mobile quick-upgrade controls', () => {
    useGameStore.setState({
      score: 60,
      ballSpeed: 0.1,
      ballDamage: 1,
      ballCount: MAX_BALL_COUNT,
      buyMultiplier: 'max',
    });
    render(<MobileUpgrades />);

    const quickSpeed = screen.getByRole('button', { name: /Upgrade Ball Speed/i });
    expect(quickSpeed).toHaveTextContent('+2');
    expect(quickSpeed.getAttribute('aria-label')).toContain('costs 55 points for +2 (10% → 14%)');

    const quickBall = screen.getByRole('button', { name: /Add Ball/i });
    expect(quickBall).toBeDisabled();
    expect(quickBall).toHaveTextContent('MAX');
    expect(quickBall.getAttribute('data-disabled-reason')).toBe('maxed');
    expect(quickBall.getAttribute('aria-label')).toContain('maxed at 20 / 20, quantity 0');
  });
});
