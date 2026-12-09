import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { ReactElement } from 'react';
import type { BallState, RapierWorld } from '../engine/rapier/rapierWorld';
import type { Ball } from '../store/types';
import { BallsInstanced } from '../components/BallsInstanced';
import { MAX_BALL_COUNT } from '../store/constants';

const frame = vi.hoisted(() => ({
  current: undefined as (() => void) | undefined,
}));

let mesh: THREE.InstancedMesh;

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useRef: () => ({ current: mesh }),
    useMemo: <T,>(factory: () => T) => factory(),
  };
});

vi.mock('@react-three/fiber', () => ({
  useFrame: (callback: () => void) => {
    frame.current = callback;
  },
}));

const storeState = vi.hoisted(() => ({
  settings: { graphicsQuality: 'medium' as const },
  balls: [] as Ball[],
}));

vi.mock('../store/gameStore', () => ({
  useGameStore: Object.assign(
    (selector: (state: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState }
  ),
}));

const initialStates: BallState[] = [
  { id: 'blue', position: [4, 5, 6], velocity: [0, 0, 0], radius: 0.1 },
  { id: 'red', position: [1, 2, 3], velocity: [0, 0, 0], radius: 1 },
];
const states = [...initialStates];

const balls: Ball[] = [
  {
    id: 'red',
    position: [1, 2, 3],
    velocity: [0, 0, 0],
    radius: 0.25,
    damage: 1,
    color: '#ff0000',
  },
  {
    id: 'blue',
    position: [4, 5, 6],
    velocity: [0, 0, 0],
    radius: 0.5,
    damage: 1,
    color: '#00ff00',
  },
];

const world = { getBallStates: () => states } as unknown as RapierWorld;

function renderBalls(maxInstances?: number) {
  const element = BallsInstanced({ world, balls, geometrySegments: 12, maxInstances });
  expect(frame.current).toBeTypeOf('function');
  frame.current!();
  return element;
}

describe('BallsInstanced', () => {
  beforeEach(() => {
    frame.current = undefined;
    states.splice(0, states.length, ...initialStates);
    mesh = new THREE.InstancedMesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial(),
      MAX_BALL_COUNT
    );
  });

  afterEach(() => {
    mesh.dispose();
  });

  it('uses a unit sphere and scales each instance to its corresponding state radius', () => {
    const element = renderBalls();
    const geometry = element.props.children[0] as ReactElement<{
      args: [number, number, number];
    }>;

    expect(geometry.props.args).toEqual([1, 12, 12]);

    for (const [index, radius] of [0.1, 1].entries()) {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(index, matrix);
      const scale = new THREE.Vector3();
      matrix.decompose(new THREE.Vector3(), new THREE.Quaternion(), scale);

      expect(scale.x).toBeCloseTo(radius);
      expect(scale.y).toBeCloseTo(radius);
      expect(scale.z).toBeCloseTo(radius);
    }
  });

  it('applies each ball color to its instance by ball id without vertexColors', () => {
    const element = renderBalls();
    const material = element.props.children[1] as ReactElement<{
      color?: string;
      vertexColors?: boolean;
    }>;

    expect(element.props.frustumCulled).toBe(false);
    expect(material.props.color).toBe('#ffffff');
    expect(material.props.vertexColors).toBeUndefined();
    expect(mesh.instanceColor).not.toBeNull();
    expect(mesh.instanceColor?.version).toBe(1);

    const color = new THREE.Color();
    mesh.getColorAt(0, color);
    expect(color.getHexString()).toBe('00ff00');
    mesh.getColorAt(1, color);
    expect(color.getHexString()).toBe('ff0000');
  });

  it.each([0, 1, MAX_BALL_COUNT])(
    'sets mesh.count to every active state for a mixed count of %i',
    (activeCount) => {
      states.splice(
        0,
        states.length,
        ...Array.from({ length: activeCount }, (_, index) => ({
          id: `active-${index}`,
          position: [index, 0, 0] as [number, number, number],
          velocity: [0, 0, 0] as [number, number, number],
          radius: index === 0 ? 0.1 : 0.25,
        }))
      );

      renderBalls();

      expect(mesh.count).toBe(activeCount);
      expect(states).toHaveLength(activeCount);
    }
  );

  it('reserves the shared cap even when a caller requests fewer instances', () => {
    states.splice(0, states.length, {
      id: 'only-active',
      position: [0, 0, 0],
      velocity: [0, 0, 0],
      radius: 0.25,
    });

    const element = renderBalls(1);

    expect(element.props.args[2]).toBe(MAX_BALL_COUNT);
    expect(mesh.count).toBe(1);
  });

  it('reads indexed positions, radii, and colors directly from store when source is store', () => {
    storeState.balls = [
      {
        id: 'store-0',
        position: [2, 3, 4],
        velocity: [0, 0, 0],
        radius: 0.4,
        damage: 1,
        color: '#00ff00',
      },
      {
        id: 'store-1',
        position: [5, 6, 7],
        velocity: [0, 0, 0],
        radius: 0.8,
        damage: 1,
        color: '#0000ff',
      },
    ];
    const findSpy = vi.spyOn(storeState.balls, 'find');

    BallsInstanced({ source: 'store', balls: storeState.balls, geometrySegments: 12 });
    expect(frame.current).toBeTypeOf('function');
    frame.current!();

    expect(findSpy).not.toHaveBeenCalled();
    expect(mesh.count).toBe(2);

    const matrix = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    mesh.getMatrixAt(1, matrix);
    matrix.decompose(pos, new THREE.Quaternion(), scale);
    expect(pos.toArray()).toEqual([5, 6, 7]);
    expect(scale.x).toBeCloseTo(0.8);

    const color = new THREE.Color();
    mesh.getColorAt(1, color);
    expect(color.getHexString()).toBe('0000ff');
  });
});
