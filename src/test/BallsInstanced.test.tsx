import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { ReactElement } from 'react';
import type { BallState, RapierWorld } from '../engine/rapier/rapierWorld';
import type { Ball } from '../store/types';
import { BallsInstanced } from '../components/BallsInstanced';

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

vi.mock('../store/gameStore', () => ({
  useGameStore: (selector: (state: { settings: { graphicsQuality: 'medium' } }) => unknown) =>
    selector({ settings: { graphicsQuality: 'medium' } }),
}));

const states: BallState[] = [
  { id: 'blue', position: [4, 5, 6], velocity: [0, 0, 0], radius: 0.1 },
  { id: 'red', position: [1, 2, 3], velocity: [0, 0, 0], radius: 1 },
];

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

function renderBalls() {
  const element = BallsInstanced({ world, balls, geometrySegments: 12 });
  expect(frame.current).toBeTypeOf('function');
  frame.current!();
  return element;
}

describe('BallsInstanced', () => {
  beforeEach(() => {
    frame.current = undefined;
    mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), 4);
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
});
