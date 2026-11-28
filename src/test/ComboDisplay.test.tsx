import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ComboDisplay } from '../components/ui/ComboDisplay';
import { useGameStore } from '../store/gameStore';
import { resetToKnownState } from './test-utils';

describe('ComboDisplay', () => {
  beforeEach(() => {
    resetToKnownState({ comboCount: 0, comboMultiplier: 1, lastHitTime: 0 });
  });

  it('stays hidden until a hit starts a combo', () => {
    const { container } = render(<ComboDisplay />);

    expect(container).toBeEmptyDOMElement();
  });

  it('updates the count without replaying the entrance animation', () => {
    const { container } = render(<ComboDisplay />);

    act(() => {
      useGameStore.setState({ comboCount: 1, comboMultiplier: 1.05 });
    });

    const display = container.querySelector('.combo-display');
    const firstCount = screen.getByText('1x Combo!');
    expect(screen.getByText('+5% Damage')).toBeInTheDocument();

    act(() => {
      useGameStore.setState({ comboCount: 2, comboMultiplier: 1.1 });
    });

    const secondCount = screen.getByText('2x Combo!');
    expect(screen.getByText('+10% Damage')).toBeInTheDocument();
    expect(container.querySelector('.combo-display')).toBe(display);
    expect(secondCount).not.toBe(firstCount);
  });
});
