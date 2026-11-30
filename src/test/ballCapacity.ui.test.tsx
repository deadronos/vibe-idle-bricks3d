import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { buildInitialState, useGameStore } from '../store/gameStore';
import { MAX_BALL_COUNT } from '../store/constants';
import { MobileUpgrades } from '../components/ui/MobileUpgrades';
import { UpgradesList } from '../components/ui/UpgradesList';
import { createInitialBall } from '../store/createInitials';

describe('ball capacity UI', () => {
  beforeEach(() => {
    useGameStore.persist?.clearStorage?.();
    useGameStore.setState(buildInitialState());
    useGameStore.setState({ score: 1_000_000, ballCount: MAX_BALL_COUNT });
  });

  it('disables and labels the desktop ball upgrade at the cap', () => {
    render(<UpgradesList />);

    const button = screen.getByRole('button', { name: /Add Ball/ });
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent('MAX');
  });

  it('disables the mobile quick ball upgrade at the cap', () => {
    render(<MobileUpgrades />);

    expect(screen.getByRole('button', { name: /Add Ball/ })).toBeDisabled();
  });

  it('treats queued spawns as reserved capacity in the UI', () => {
    useGameStore.setState({
      score: Number.MAX_SAFE_INTEGER,
      ballCount: MAX_BALL_COUNT - 1,
      balls: Array.from({ length: MAX_BALL_COUNT - 1 }, (_, index) => ({
        ...createInitialBall(),
        id: `reserved-ball-${index}`,
      })),
      ballSpawnQueue: 1,
    });

    render(<UpgradesList />);

    expect(screen.getByRole('button', { name: /Add Ball/ })).toBeDisabled();
  });
});
