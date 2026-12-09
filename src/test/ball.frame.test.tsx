import { act } from 'react';
import * as THREE from 'three';
import { advance, createRoot, extend } from '@react-three/fiber';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BallsLayer } from '../components/GameScene/BallsLayer';
import { useGameStore } from '../store/gameStore';
import type { Ball as BallType } from '../store/types';

describe('Legacy instanced ball frame updates', () => {
  let root: ReturnType<typeof createRoot>;
  let scene: THREE.Scene;
  let mesh: THREE.InstancedMesh;
  const ball: BallType = {
    id: 'ball-1',
    position: [0, 0, 0],
    velocity: [1, 1, 1],
    radius: 0.25,
    damage: 1,
    color: '#ff0000',
  };

  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    extend({
      InstancedMesh: THREE.InstancedMesh,
      SphereGeometry: THREE.SphereGeometry,
      MeshStandardMaterial: THREE.MeshStandardMaterial,
    });
  });

  beforeEach(async () => {
    useGameStore.setState({ balls: [ball] });
    scene = new THREE.Scene();
    const gl = {
      render: vi.fn(),
      setPixelRatio: vi.fn(),
      setSize: vi.fn(),
      shadowMap: {},
      info: { render: {}, memory: {} },
    } as unknown as THREE.WebGLRenderer;

    root = createRoot(document.createElement('canvas'));
    await act(async () => {
      await root.configure({
        gl,
        scene,
        camera: new THREE.PerspectiveCamera(),
        frameloop: 'never',
        size: { width: 800, height: 600, top: 0, left: 0 },
      });
      root.render(<BallsLayer rapierActive={false} computedQuality="high" />);
    });

    mesh = scene.children[0] as THREE.InstancedMesh;
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    useGameStore.setState({ balls: [] });
  });

  it('moves the instanced ball from current store state without a React re-render', () => {
    act(() => {
      useGameStore.setState({
        balls: [{ ...ball, position: [4, 5, 6], velocity: [7, 8, 9] }],
      });
      advance(1000);
    });

    expect(mesh.count).toBe(1);

    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    mesh.getMatrixAt(0, matrix);
    matrix.decompose(position, new THREE.Quaternion(), scale);

    expect(position.toArray()).toEqual([4, 5, 6]);
    expect(scale.x).toBeCloseTo(0.25);

    const color = new THREE.Color();
    mesh.getColorAt(0, color);
    expect(color.getHexString()).toBe('ff0000');
  });

  it('sets instance count to zero when all balls are removed', () => {
    act(() => {
      useGameStore.setState({ balls: [{ ...ball, position: [1, 2, 3] }] });
      advance(1000);
      useGameStore.setState({ balls: [] });
      advance(2000);
    });

    expect(mesh.count).toBe(0);
  });
});
