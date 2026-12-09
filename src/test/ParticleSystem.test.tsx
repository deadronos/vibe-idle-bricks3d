import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { ReactElement } from 'react';
import {
  PARTICLE_BUDGET_PER_WINDOW,
  PARTICLE_BUDGET_WINDOW_MS,
  ParticleSystem,
} from '../components/effects/ParticleSystem';
import { buildInitialState, useGameStore } from '../store';
import { effectBus, type EffectEvent } from '../systems/EffectEventBus';

const hooks = vi.hoisted(() => ({
  frame: undefined as ((state: unknown, delta: number) => void) | undefined,
  cleanups: [] as Array<() => void>,
  mesh: undefined as THREE.InstancedMesh | undefined,
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useRef: <T,>(initial: T) => ({ current: initial === null ? hooks.mesh : initial }),
    useMemo: <T,>(factory: () => T) => factory(),
    useEffect: (effect: () => void | (() => void)) => {
      const cleanup = effect();
      if (typeof cleanup === 'function') hooks.cleanups.push(cleanup);
    },
  };
});

vi.mock('@react-three/fiber', () => ({
  useFrame: (callback: (state: unknown, delta: number) => void) => {
    hooks.frame = callback;
  },
}));

function renderSystem(maxParticles = 1000) {
  hooks.mesh = new THREE.InstancedMesh(
    new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial(),
    maxParticles
  );
  return ParticleSystem({ maxParticles });
}

function step(delta: number) {
  expect(hooks.frame).toBeTypeOf('function');
  hooks.frame!({}, delta);
}

describe('ParticleSystem', () => {
  beforeEach(() => {
    hooks.frame = undefined;
    hooks.cleanups.length = 0;
    hooks.mesh = undefined;
    useGameStore.setState(buildInitialState());
  });

  afterEach(() => {
    hooks.cleanups.forEach((cleanup) => cleanup());
    hooks.mesh?.dispose();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('hides the pool once and skips matrix work and uploads while idle', () => {
    renderSystem(10);
    const mesh = hooks.mesh!;
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    expect(new THREE.Vector3().setFromMatrixPosition(matrix).y).toBe(-1000);

    const setMatrixAt = vi.spyOn(mesh, 'setMatrixAt');
    const setColorAt = vi.spyOn(mesh, 'setColorAt');
    const initialVersion = mesh.instanceMatrix.version;

    step(1 / 60);
    expect(setMatrixAt).not.toHaveBeenCalled();
    expect(setColorAt).not.toHaveBeenCalled();
    expect(mesh.instanceMatrix.version).toBe(initialVersion);

    effectBus.emit({ type: 'brick_hit', position: [1, 2, 3], color: '#00ffff' });
    step(0);
    expect(setMatrixAt).toHaveBeenCalledTimes(3);
    expect(setColorAt).toHaveBeenCalledTimes(3);
    expect(mesh.instanceMatrix.version).toBeGreaterThan(initialVersion);
    expect(mesh.instanceColor).not.toBeNull();

    step(1);
    const expiredVersion = mesh.instanceMatrix.version;
    setMatrixAt.mockClear();
    setColorAt.mockClear();

    step(1 / 60);
    expect(setMatrixAt).not.toHaveBeenCalled();
    expect(setColorAt).not.toHaveBeenCalled();
    expect(mesh.instanceMatrix.version).toBe(expiredVersion);
  });

  it('spawns without searching the pool and reuses slots when the pool is full', () => {
    renderSystem(2);
    const mesh = hooks.mesh!;
    const setMatrixAt = vi.spyOn(mesh, 'setMatrixAt');
    const setColorAt = vi.spyOn(mesh, 'setColorAt');
    const find = vi.spyOn(Array.prototype, 'find');
    const event: EffectEvent = { type: 'brick_destroy', position: [0, 1, 0], color: '#ff00ff' };

    effectBus.emit(event);
    effectBus.emit(event);
    expect(find).not.toHaveBeenCalled();
    find.mockRestore();

    step(0);
    expect(setMatrixAt).toHaveBeenCalledTimes(2);
    expect(setColorAt).toHaveBeenCalledTimes(2);

    step(1);
    effectBus.emit({ type: 'brick_hit', position: [2, 3, 4], color: '#ffff00' });
    step(0);
    expect(setMatrixAt).toHaveBeenCalledTimes(6);
    expect(setColorAt).toHaveBeenCalledTimes(4);
  });

  it('uses an explicit emissive color for the particle glow', () => {
    const element = renderSystem();
    const material = element.props.children[1] as ReactElement<{
      vertexColors: boolean;
      toneMapped: boolean;
      emissive: string;
      emissiveIntensity: number;
    }>;

    expect(material.props).toMatchObject({
      color: '#ffffff',
      toneMapped: false,
      emissive: '#ffffff',
      emissiveIntensity: 2,
    });
  });

  it('caps rapid hit bursts to the per-window particle budget and resets after the window', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    renderSystem(500);
    const mesh = hooks.mesh!;
    const setColorAt = vi.spyOn(mesh, 'setColorAt');

    for (let i = 0; i < 40; i++) {
      effectBus.emit({ type: 'brick_hit', position: [0, 0, 0], color: '#00ffff' });
    }
    step(0);
    expect(setColorAt).toHaveBeenCalledTimes(PARTICLE_BUDGET_PER_WINDOW);

    // Additional hits in the same window are dropped.
    effectBus.emit({ type: 'brick_destroy', position: [0, 0, 0], color: '#ff00ff' });
    step(0);
    expect(setColorAt).toHaveBeenCalledTimes(PARTICLE_BUDGET_PER_WINDOW * 2);

    // Advancing past the window restores the budget.
    vi.advanceTimersByTime(PARTICLE_BUDGET_WINDOW_MS + 1);
    setColorAt.mockClear();
    effectBus.emit({ type: 'brick_hit', position: [0, 0, 0], color: '#00ffff' });
    step(0);
    expect(setColorAt).toHaveBeenCalledTimes(PARTICLE_BUDGET_PER_WINDOW + 3);
  });

  it('scales spawned particles by effectsIntensity and caps collateral counts', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    renderSystem(500);
    const mesh = hooks.mesh!;
    const setColorAt = vi.spyOn(mesh, 'setColorAt');

    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, effectsIntensity: 0 },
    });
    effectBus.emit({ type: 'brick_destroy', position: [0, 0, 0], color: '#ffffff' });
    step(0);
    expect(setColorAt).not.toHaveBeenCalled();

    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, effectsIntensity: 0.5 },
    });
    effectBus.emit({
      type: 'brick_hit',
      position: [0, 0, 0],
      color: '#ffaa00',
      source: 'splash',
      collateralCount: 20,
    });
    step(0);
    // Collateral brick_hit rawCount is capped at 6; at 0.5 intensity -> 3 particles.
    expect(setColorAt).toHaveBeenCalledTimes(3);
  });
});
