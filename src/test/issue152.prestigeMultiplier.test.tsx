import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { StatsPanel } from '../components/ui/StatsPanel';
import { STORAGE_KEY } from '../store/constants';
import { buildInitialState, useGameStore } from '../store/gameStore';

describe('issue 152 — consistent prestige multiplier policy', () => {
  beforeEach(() => {
    localStorage.clear();
    useGameStore.persist?.clearStorage?.();
    useGameStore.setState(buildInitialState());
  });

  it('preserves prestigeMultiplier across perk purchase, applies it to all score sources, displays it, and persists across reload', async () => {
    // Reach wave 6 so prestiging grants 10 Vibe Crystals (multiplier = 1 + 10 * 0.25 = 3.5x)
    useGameStore.setState({ maxWaveReached: 6 });
    useGameStore.getState().performPrestige();

    expect(useGameStore.getState().vibeCrystals).toBe(10);
    expect(useGameStore.getState().totalVibeCrystalsEarned).toBe(10);
    expect(useGameStore.getState().prestigeMultiplier).toBe(3.5);

    // Purchase a perk (cost: 3 crystals)
    useGameStore.getState().purchasePrestigePerk('startingBalls');

    expect(useGameStore.getState().vibeCrystals).toBe(7);
    expect(useGameStore.getState().totalVibeCrystalsEarned).toBe(10);
    expect(useGameStore.getState().prestigeMultiplier).toBe(3.5);

    // Displayed multiplier in StatsPanel remains 3.50x
    const { rerender } = render(<StatsPanel />);
    expect(screen.getByText('3.50x')).toBeDefined();

    // Brick reward uses 3.5x multiplier
    useGameStore.setState({
      score: 0,
      bricks: [
        {
          id: 'brick-1',
          health: 1,
          maxHealth: 1,
          position: [0, 0, 0],
          color: '#fff',
          value: 10,
          type: 'normal',
        },
      ],
    });
    useGameStore.getState().applyHits([{ brickId: 'brick-1', damage: 5 }]);
    expect(useGameStore.getState().score).toBe(35); // floor(10 * 3.5)

    // addScore uses 3.5x multiplier
    useGameStore.getState().addScore(10);
    expect(useGameStore.getState().score).toBe(70); // 35 + floor(10 * 3.5)

    // Wave-clear reward uses 3.5x multiplier (wave 1 -> wave 2: base 20 * 2 = 40 -> 140)
    useGameStore.getState().regenerateBricks();
    expect(useGameStore.getState().wave).toBe(2);
    expect(useGameStore.getState().score).toBe(210); // 70 + floor(40 * 3.5)

    // Save/reload round-trip preserves totalVibeCrystalsEarned and prestigeMultiplier
    const savedRaw = localStorage.getItem(STORAGE_KEY);
    expect(savedRaw).toBeTruthy();

    useGameStore.setState(buildInitialState());
    expect(useGameStore.getState().prestigeMultiplier).toBe(1);

    await useGameStore.persist?.rehydrate();

    expect(useGameStore.getState().vibeCrystals).toBe(7);
    expect(useGameStore.getState().totalVibeCrystalsEarned).toBe(10);
    expect(useGameStore.getState().prestigeMultiplier).toBe(3.5);

    rerender(<StatsPanel />);
    expect(screen.getByText('3.50x')).toBeDefined();

    // Subsequent prestige accumulates onto totalVibeCrystalsEarned
    useGameStore.setState({ maxWaveReached: 5 });
    useGameStore.getState().performPrestige();

    expect(useGameStore.getState().vibeCrystals).toBe(12); // 7 + 5
    expect(useGameStore.getState().totalVibeCrystalsEarned).toBe(15); // 10 + 5
    expect(useGameStore.getState().prestigeMultiplier).toBe(4.75); // 1 + 15 * 0.25
  });
});
