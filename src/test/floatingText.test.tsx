import { act, cleanup, render } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FloatingText, getFloatingTextCapacity } from '../components/effects/FloatingText';
import { useGameStore } from '../store/gameStore';
import { effectBus, type SpatialEffectEvent } from '../systems/EffectEventBus';

interface MockTextMesh extends THREE.Mesh {
  text: string;
  color: THREE.Color;
  fontSize: number;
  fillOpacity: number;
  outlineOpacity: number;
  sync: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn<() => void>>;
}

type FrameCallback = (state: { camera: THREE.Camera }, delta: number) => void;

const mocks = vi.hoisted(() => ({
  frame: undefined as FrameCallback | undefined,
  frameRegistrations: 0,
  camera: undefined as THREE.Camera | undefined,
  labels: [] as MockTextMesh[],
  mounted: new Set<MockTextMesh>(),
  disposedCount: 0,
  renders: 0,
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: (callback: FrameCallback) => {
    mocks.frame = callback;
    mocks.frameRegistrations += 1;
  },
}));

vi.mock('@react-three/drei', async () => {
  const React = await import('react');
  const THREE = await import('three');

  class MockText extends THREE.Mesh {
    text = '';
    color = new THREE.Color();
    fontSize = 1;
    fillOpacity = 1;
    outlineOpacity = 1;
    sync = vi.fn();
    dispose = vi.fn(() => {
      mocks.disposedCount += 1;
    });
  }

  return {
    Text: React.forwardRef<
      MockTextMesh,
      {
        visible?: boolean;
        color?: string;
        fontSize?: number;
        fillOpacity?: number;
        outlineOpacity?: number;
        children?: React.ReactNode;
      }
    >((props, ref) => {
      mocks.renders += 1;
      const [mesh] = React.useState(() => {
        const label = new MockText();
        label.visible = props.visible ?? true;
        label.color.set(props.color ?? '#ffffff');
        label.fontSize = props.fontSize ?? 1;
        label.fillOpacity = props.fillOpacity ?? 1;
        label.outlineOpacity = props.outlineOpacity ?? 1;
        mocks.labels.push(label);
        return label;
      });

      React.useEffect(() => {
        mocks.mounted.add(mesh);
        return () => {
          mocks.mounted.delete(mesh);
        };
      }, [mesh]);

      React.useImperativeHandle(ref, () => mesh, [mesh]);
      return null;
    }),
  };
});

function emitEffect(overrides: Partial<SpatialEffectEvent> = {}) {
  act(() => {
    effectBus.emit({
      type: 'brick_hit',
      position: [0, 0, 0],
      color: '#111111',
      amount: 10,
      ...overrides,
    });
  });
}

function advanceFrame(delta: number) {
  expect(mocks.frame).toBeTypeOf('function');
  act(() => mocks.frame!({ camera: mocks.camera! }, delta));
}

describe('FloatingText', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.frame = undefined;
    mocks.frameRegistrations = 0;
    mocks.camera = new THREE.PerspectiveCamera();
    mocks.camera.position.set(0, 0, 5);
    mocks.labels.length = 0;
    mocks.mounted.clear();
    mocks.disposedCount = 0;
    mocks.renders = 0;
    useGameStore.setState((state) => ({
      settings: { ...state.settings, graphicsQuality: 'medium', enableShadows: true },
    }));
  });

  afterEach(() => {
    cleanup();
  });

  it('mounts zero labels upfront, animates active labels without re-rendering, and releases on expiration', () => {
    render(<FloatingText />);

    expect(mocks.frameRegistrations).toBe(1);
    expect(mocks.mounted.size).toBe(0);
    expect(mocks.labels).toHaveLength(0);

    emitEffect({ amount: 12.4, position: [1, 2, 3] });
    expect(mocks.mounted.size).toBe(1);
    const label = mocks.labels[0];
    const renderCountAfterSpawn = mocks.renders;

    expect(label.visible).toBe(true);
    expect(label.text).toBe('12');
    expect(label.position.toArray()).toEqual([1, 3, 3]);

    advanceFrame(0.4);
    expect(label.position.toArray()).toEqual([1, 3.8, 3]);
    expect(label.fillOpacity).toBeCloseTo(0.5);
    expect(label.outlineOpacity).toBeCloseTo(0.5);
    expect(mocks.renders).toBe(renderCountAfterSpawn);

    advanceFrame(0.5);
    expect(label.visible).toBe(false);
    expect(label.text).toBe('');
    expect(label.dispose).toHaveBeenCalledTimes(1);
    expect(mocks.mounted.size).toBe(0);
  });

  it('uses white/cyan normal labels and larger gold critical labels', () => {
    render(<FloatingText />);

    emitEffect({ amount: 10 });
    emitEffect({ amount: 11 });
    emitEffect({ amount: 30, critical: true });

    expect(mocks.labels.slice(0, 3).map((label) => label.color.getHexString())).toEqual([
      'ffffff',
      '67e8f9',
      'ffd700',
    ]);
    expect(mocks.labels.slice(0, 3).map((label) => label.scale.x)).toEqual([1, 1, 1.4]);
  });

  it('rotates labels toward the camera around the Y axis', () => {
    render(<FloatingText />);
    mocks.camera!.position.set(3, 4, 0);
    emitEffect();

    advanceFrame(0.1);

    const label = mocks.labels[0];
    const target = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    expect(label.quaternion.x).toBeCloseTo(0);
    expect(label.quaternion.z).toBeCloseTo(0);
    expect(label.quaternion.angleTo(target)).toBeCloseTo(Math.exp(-8 * 0.1) * (Math.PI / 2));
  });

  it('scales capacity by graphics quality and reuses the oldest active label at capacity', () => {
    expect(getFloatingTextCapacity('low')).toBe(12);
    expect(getFloatingTextCapacity('medium')).toBe(24);
    expect(getFloatingTextCapacity('high')).toBe(48);

    useGameStore.setState((state) => ({
      settings: { ...state.settings, graphicsQuality: 'low' },
    }));

    render(<FloatingText />);
    const capacity = getFloatingTextCapacity('low');

    for (let amount = 1; amount <= capacity; amount += 1) {
      emitEffect({ amount });
    }
    const renderCountAtCap = mocks.renders;
    const firstLabel = mocks.labels[0];

    expect(mocks.mounted.size).toBe(capacity);

    emitEffect({ amount: capacity + 1 });

    expect(mocks.mounted.size).toBe(capacity);
    expect(mocks.labels).toHaveLength(capacity);
    expect(firstLabel.text).toBe(String(capacity + 1));
    expect(mocks.renders).toBe(renderCountAtCap);
  });

  it('ignores missing and non-positive damage amounts', () => {
    render(<FloatingText />);

    emitEffect({ amount: undefined });
    emitEffect({ amount: 0 });
    emitEffect({ amount: -1 });

    expect(mocks.mounted.size).toBe(0);
    expect(mocks.labels).toHaveLength(0);
  });

  it('keeps mounted and text resource counts stable across a spawn/expiration soak', () => {
    const capacity = 8;
    render(<FloatingText maxLabels={capacity} />);

    let peakMounted = 0;
    for (let tick = 0; tick < 120; tick += 1) {
      // Alternate bursty damage waves and quiet frames so labels both recycle and expire.
      const spawns = tick % 20 < 10 ? 5 : 0;
      for (let s = 0; s < spawns; s += 1) {
        emitEffect({ amount: tick * 10 + s + 1, position: [s, tick % 5, 0] });
      }
      peakMounted = Math.max(peakMounted, mocks.mounted.size);
      advanceFrame(0.1);
      peakMounted = Math.max(peakMounted, mocks.mounted.size);
    }

    // Drain remaining active labels.
    for (let i = 0; i < 10; i += 1) {
      advanceFrame(0.1);
    }

    expect(peakMounted).toBeLessThanOrEqual(capacity);
    expect(mocks.mounted.size).toBe(0);
    expect(mocks.disposedCount).toBe(mocks.labels.length);
  });
});
