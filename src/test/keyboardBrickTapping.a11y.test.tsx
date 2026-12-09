import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { Controls } from '../components/ui/Controls';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

describe('keyboard-accessible brick tapping (a11y)', () => {
  beforeEach(() => {
    resetToKnownState({
      isPaused: false,
      score: 0,
      clickDamage: 5,
      bricks: [
        {
          id: 'brick-1',
          position: [0, 0, 0],
          health: 10,
          maxHealth: 10,
          color: '#ff0000',
          type: 'normal',
          value: 10,
        },
        {
          id: 'brick-2',
          position: [1, 0, 0],
          health: 5,
          maxHealth: 5,
          color: '#ffd700',
          type: 'golden',
          value: 20,
        },
      ],
    });
  });

  it('exposes accessible names, roles, and live status for brick tapping controls', () => {
    render(<Controls />);

    const group = screen.getByRole('group', { name: 'Brick tapping controls' });
    expect(group).toBeInTheDocument();

    const prevButton = screen.getByRole('button', { name: 'Previous brick target' });
    const tapButton = screen.getByRole('button', {
      name: 'Tap normal brick (10 of 10 HP) for 5 damage',
    });
    const nextButton = screen.getByRole('button', { name: 'Next brick target' });

    expect(prevButton).toBeEnabled();
    expect(tapButton).toBeEnabled();
    expect(nextButton).toBeEnabled();

    const liveRegion = screen.getByRole('status');
    expect(liveRegion).toHaveAttribute('aria-live', 'polite');

    const buttons = screen.getAllByRole('button');
    for (const button of buttons) {
      expect(button).toHaveAccessibleName();
      expect(button).toHaveAttribute('type', 'button');
      expect(button).not.toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('sets initial target on focus, cycles targets, taps bricks, and announces destruction', () => {
    render(<Controls />);

    const tapButton = screen.getByRole('button', {
      name: 'Tap normal brick (10 of 10 HP) for 5 damage',
    });
    fireEvent.focus(tapButton);
    expect(useGameStore.getState().targetedBrickId).toBe('brick-1');

    const nextButton = screen.getByRole('button', { name: 'Next brick target' });
    fireEvent.click(nextButton);
    expect(useGameStore.getState().targetedBrickId).toBe('brick-2');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Targeted golden brick, 5 of 5 HP (2 of 2).'
    );

    const updatedTapButton = screen.getByRole('button', {
      name: 'Tap golden brick (5 of 5 HP) for 5 damage',
    });
    fireEvent.click(updatedTapButton);

    expect(useGameStore.getState().bricks).toHaveLength(1);
    expect(useGameStore.getState().targetedBrickId).toBe('brick-1');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Destroyed golden brick for 5 damage. Next target: normal brick, 10 of 10 HP.'
    );
  });

  it('disables brick tapping and target cycling when paused', () => {
    resetToKnownState({ isPaused: true });
    render(<Controls />);

    expect(screen.getByRole('button', { name: 'Previous brick target' })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Tap brick (disabled while paused)' })
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next brick target' })).toBeDisabled();
  });

  it('disables brick tapping and target cycling when no bricks exist', () => {
    resetToKnownState({ isPaused: false, bricks: [] });
    render(<Controls />);

    expect(screen.getByRole('button', { name: 'Previous brick target' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tap brick (no bricks available)' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next brick target' })).toBeDisabled();
  });
});
