import { act } from 'react';
import * as THREE from 'three';
import { advance, createRoot, extend } from '@react-three/fiber';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BallsLayer } from '../components/GameScene/BallsLayer';
import { useGameStore } from '../store/gameStore';
import type { Ball as BallType } from '../store/types';

const BALL_COUNT = 256;
const FRAMES = 60;
const MAX_AVG_FRAME_CPU_MS = 16.6;
const MAX_DRAW_CALLS = 1;

function createBalls(count: number, offset = 0): BallType[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `bench-ball-${index}`,
    position: [index * 0.1 + offset, (index % 16) * 0.2, -offset],
    velocity: [0.1, -0.1, 0.05],
    radius: 0.25,
    damage: 1,
    color: index % 2 === 0 ? '#ffffff' : '#4ecdc4',
  }));
}

describe('Legacy 256-ball instanced rendering benchmark', () => {
  let root: ReturnType<typeof createRoot>;
  let scene: THREE.Scene;

  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    extend({
      InstancedMesh: THREE.InstancedMesh,
      SphereGeometry: THREE.SphereGeometry,
      MeshStandardMaterial: THREE.MeshStandardMaterial,
    });
  });

  beforeEach(async () => {
    useGameStore.setState({ balls: createBalls(BALL_COUNT) });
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
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    useGameStore.setState({ balls: [] });
  });

  it('meets draw-call and CPU budgets for 256 legacy balls without O(N^2) scans', () => {
    const instancedMeshes = scene.children.filter(
      (child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh
    );

    // Draw-call budget: 1 instanced mesh for all 256 balls (instead of 256 separate meshes).
    expect(scene.children).toHaveLength(1);
    expect(instancedMeshes).toHaveLength(MAX_DRAW_CALLS);

    const mesh = instancedMeshes[0];
    const startMs = performance.now();

    for (let frame = 1; frame <= FRAMES; frame++) {
      const nextBalls = createBalls(BALL_COUNT, frame * 0.5);
      const findSpy = vi.spyOn(nextBalls, 'find');

      act(() => {
        useGameStore.setState({ balls: nextBalls });
        advance(frame * 16);
      });

      expect(findSpy).not.toHaveBeenCalled();
    }

    const totalCpuMs = performance.now() - startMs;
    const avgFrameCpuMs = totalCpuMs / FRAMES;

    expect(mesh.count).toBe(BALL_COUNT);
    expect(avgFrameCpuMs).toBeLessThan(MAX_AVG_FRAME_CPU_MS);

    // Verify first and last instance matrices reflect the final frame's positions.
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const expectedOffset = FRAMES * 0.5;

    mesh.getMatrixAt(0, matrix);
    matrix.decompose(position, new THREE.Quaternion(), scale);
    expect(position.x).toBeCloseTo(expectedOffset);
    expect(position.z).toBeCloseTo(-expectedOffset);
    expect(scale.x).toBeCloseTo(0.25);

    mesh.getMatrixAt(BALL_COUNT - 1, matrix);
    matrix.decompose(position, new THREE.Quaternion(), scale);
    expect(position.x).toBeCloseTo((BALL_COUNT - 1) * 0.1 + expectedOffset);
    expect(position.z).toBeCloseTo(-expectedOffset);
    expect(scale.x).toBeCloseTo(0.25);
  });
});
