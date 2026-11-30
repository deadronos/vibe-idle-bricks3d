import { beforeEach, describe, expect, it } from 'vitest';
import { buildInitialState, useGameStore } from '../store/gameStore';
import { MAX_BALL_COUNT } from '../store/constants';
import { createInitialBall } from '../store/createInitials';

const makeBalls = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...createInitialBall(),
    id: `ball-${index}`,
  }));

describe('ball capacity', () => {
  beforeEach(() => {
    useGameStore.persist?.clearStorage?.();
    useGameStore.setState(buildInitialState());
  });

  it('does not spawn past the shared capacity through the direct action', () => {
    useGameStore.setState({ balls: makeBalls(MAX_BALL_COUNT), ballCount: MAX_BALL_COUNT });

    useGameStore.getState().spawnBall();

    expect(useGameStore.getState().balls).toHaveLength(MAX_BALL_COUNT);
  });

  it('does not direct-spawn into a slot reserved by the queue', () => {
    useGameStore.setState({
      balls: makeBalls(MAX_BALL_COUNT - 1),
      ballCount: MAX_BALL_COUNT,
      ballSpawnQueue: 1,
    });

    useGameStore.getState().spawnBall();

    expect(useGameStore.getState().balls).toHaveLength(MAX_BALL_COUNT - 1);
    expect(useGameStore.getState().ballSpawnQueue).toBe(1);
  });

  it('only queues balls while there is remaining capacity', () => {
    useGameStore.setState({
      balls: makeBalls(MAX_BALL_COUNT - 2),
      ballCount: MAX_BALL_COUNT,
      ballSpawnQueue: 2,
    });

    useGameStore.getState().queueBallSpawns(10);

    expect(useGameStore.getState().ballSpawnQueue).toBe(2);
  });

  it('normalizes an oversized existing queue to remaining capacity', () => {
    useGameStore.setState({
      balls: makeBalls(MAX_BALL_COUNT - 1),
      ballSpawnQueue: 10,
    });

    useGameStore.getState().queueBallSpawns(1);

    expect(useGameStore.getState().ballSpawnQueue).toBe(1);
  });

  it('drops stale queued work instead of spawning beyond capacity', () => {
    useGameStore.setState({
      balls: makeBalls(MAX_BALL_COUNT),
      ballCount: MAX_BALL_COUNT,
      ballSpawnQueue: 1,
      lastBallSpawnTime: 0,
    });

    useGameStore.getState().tryProcessBallSpawnQueue();

    expect(useGameStore.getState().balls).toHaveLength(MAX_BALL_COUNT);
    expect(useGameStore.getState().ballSpawnQueue).toBe(0);
  });

  it('clamps an oversized queue to the capacity remaining after a timed spawn', () => {
    useGameStore.setState({
      balls: makeBalls(MAX_BALL_COUNT - 2),
      ballCount: MAX_BALL_COUNT,
      ballSpawnQueue: 10,
      lastBallSpawnTime: 0,
    });

    useGameStore.getState().tryProcessBallSpawnQueue();

    expect(useGameStore.getState().balls).toHaveLength(MAX_BALL_COUNT - 1);
    expect(useGameStore.getState().ballSpawnQueue).toBe(1);
  });

  it('force processing fills only the remaining capacity', () => {
    useGameStore.setState({
      balls: makeBalls(MAX_BALL_COUNT - 1),
      ballCount: MAX_BALL_COUNT,
      ballSpawnQueue: 10,
    });

    useGameStore.getState().forceProcessAllQueuedBalls();

    expect(useGameStore.getState().balls).toHaveLength(MAX_BALL_COUNT);
    expect(useGameStore.getState().ballSpawnQueue).toBe(0);
  });

  it('does not let a count upgrade add a ball when physical capacity is full', () => {
    useGameStore.setState({
      score: Number.MAX_SAFE_INTEGER,
      balls: makeBalls(MAX_BALL_COUNT),
      ballCount: MAX_BALL_COUNT - 1,
      buyMultiplier: 1,
    });

    useGameStore.getState().upgradeBallCount();

    expect(useGameStore.getState().balls).toHaveLength(MAX_BALL_COUNT);
  });
});
