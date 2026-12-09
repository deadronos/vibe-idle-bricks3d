import { useStoreWithEqualityFn } from 'zustand/traditional';
import { useGameStore } from '../../store/gameStore';
import BallsInstanced from '../BallsInstanced';

type BallsLayerProps = {
  rapierActive: boolean;
  computedQuality: 'low' | 'medium' | 'high';
};

/**
 * Manages the rendering of balls in the scene.
 * Uses instanced rendering for both Rapier and legacy physics modes.
 *
 * @param {BallsLayerProps} props - Component props.
 * @returns {JSX.Element} The balls layer.
 */
export function BallsLayer({ rapierActive, computedQuality }: BallsLayerProps) {
  // Position and velocity change every frame; only entity changes need React work.
  const balls = useStoreWithEqualityFn(
    useGameStore,
    (state) => state.balls,
    (current, previous) =>
      current.length === previous.length &&
      current.every(
        (ball, index) =>
          ball.id === previous[index].id &&
          ball.radius === previous[index].radius &&
          ball.color === previous[index].color
      )
  );

  const maxInstances = computedQuality === 'high' ? 256 : computedQuality === 'medium' ? 128 : 64;
  return (
    <BallsInstanced
      maxInstances={maxInstances}
      balls={balls}
      source={rapierActive ? 'rapier' : 'store'}
    />
  );
}
