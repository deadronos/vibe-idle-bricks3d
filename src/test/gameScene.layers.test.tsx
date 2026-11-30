import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useGameStore } from '../store/gameStore';
import type { Ball as BallType, Brick } from '../store/types';
import { BricksLayer } from '../components/GameScene/BricksLayer';
import { BallsLayer } from '../components/GameScene/BallsLayer';
import { MAX_BALL_COUNT } from '../store/constants';

vi.mock('../components/bricks/BricksInstanced', () => ({
  BricksInstanced: ({ bricks }: { bricks: Brick[] }) => (
    <div data-testid="bricks-instanced" data-count={bricks.length} />
  ),
}));

const { renderBall } = vi.hoisted(() => ({ renderBall: vi.fn() }));

vi.mock('../components/Ball', () => ({
  Ball: ({ ball }: { ball: BallType }) => {
    renderBall(ball);
    return <div data-testid="ball" data-id={ball.id} />;
  },
}));

vi.mock('../components/BallsInstanced', () => ({
  __esModule: true,
  default: ({ maxInstances }: { maxInstances: number }) => (
    <div data-testid="balls-instanced" data-max={maxInstances} />
  ),
}));

describe('BricksLayer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('triggers regenerate when all bricks are gone after delay', () => {
    vi.useFakeTimers();
    const onRegenerate = vi.fn();

    render(<BricksLayer bricks={[]} onRegenerate={onRegenerate} />);

    expect(onRegenerate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(499);
    expect(onRegenerate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });
});

describe('BallsLayer', () => {
  const balls: BallType[] = [
    {
      id: 'b1',
      position: [0, 0, 0],
      velocity: [0, 0, 0],
      radius: 0.25,
      color: '#fff',
      damage: 1,
    },
    {
      id: 'b2',
      position: [1, 0, 0],
      velocity: [0, 0, 0],
      radius: 0.25,
      color: '#fff',
      damage: 1,
    },
  ];
  beforeEach(() => {
    vi.clearAllMocks();
    useGameStore.setState({ balls: [] });
  });

  afterEach(() => {
    useGameStore.setState({ balls: [] });
  });

  it('uses instanced rendering when Rapier is active', () => {
    render(<BallsLayer rapierActive computedQuality="medium" />);

    expect(screen.getByTestId('balls-instanced')).toHaveAttribute('data-max', '128');
  });

  it.each([
    ['low', 64],
    ['medium', 128],
    ['high', 256],
  ] as const)('keeps the %s quality capacity at or above the shared ball cap', (quality, max) => {
    render(<BallsLayer rapierActive computedQuality={quality} />);

    expect(max).toBeGreaterThanOrEqual(MAX_BALL_COUNT);
    expect(screen.getByTestId('balls-instanced')).toHaveAttribute('data-max', String(max));
  });

  it('renders individual balls when Rapier is inactive', () => {
    useGameStore.setState({ balls });

    render(<BallsLayer rapierActive={false} computedQuality="high" />);

    const rendered = screen.getAllByTestId('ball');
    expect(rendered).toHaveLength(2);
    expect(rendered[0]).toHaveAttribute('data-id', 'b1');
    expect(rendered[1]).toHaveAttribute('data-id', 'b2');
  });

  it('does not re-render balls for frame position or velocity updates', () => {
    useGameStore.setState({ balls });
    render(<BallsLayer rapierActive={false} computedQuality="high" />);
    expect(renderBall).toHaveBeenCalledTimes(2);

    act(() => {
      useGameStore.setState({
        balls: balls.map((ball, index) => ({
          ...ball,
          position: [index + 1, 2, 3],
          velocity: [4, 5, 6],
        })),
      });
    });

    expect(renderBall).toHaveBeenCalledTimes(2);
  });

  it('re-renders when ball identity or appearance changes', () => {
    useGameStore.setState({ balls });
    render(<BallsLayer rapierActive={false} computedQuality="high" />);

    act(() => {
      useGameStore.setState({ balls: [...balls, { ...balls[0], id: 'b3' }] });
    });
    expect(screen.getAllByTestId('ball')).toHaveLength(3);

    act(() => {
      useGameStore.setState({
        balls: useGameStore
          .getState()
          .balls.map((ball) => (ball.id === 'b1' ? { ...ball, color: '#f00' } : ball)),
      });
    });
    expect(renderBall).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1', color: '#f00' }));
  });
});
