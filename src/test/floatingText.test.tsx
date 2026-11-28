import { act, cleanup, render } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FloatingText } from '../components/effects/FloatingText';
import { effectBus, type SpatialEffectEvent } from '../systems/EffectEventBus';

interface MockTextMesh extends THREE.Mesh {
  text: string;
  color: THREE.Color;
  fontSize: number;
  fillOpacity: number;
  outlineOpacity: number;
  sync: ReturnType<typeof vi.fn>;
}

type FrameCallback = (state: { camera: THREE.Camera }, delta: number) => void;

const mocks = vi.hoisted(() => ({
  frame: undefined as FrameCallback | undefined,
  frameRegistrations: 0,
  camera: undefined as THREE.Camera | undefined,
  labels: [] as MockTextMesh[],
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
    mocks.renders = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it('updates position and opacity in one frame loop without re-rendering', () => {
    render(<FloatingText />);
    const renderCount = mocks.renders;
    const label = mocks.labels[0];

    expect(mocks.frameRegistrations).toBe(1);
    expect(label.visible).toBe(false);

    emitEffect({ amount: 12.4, position: [1, 2, 3] });
    expect(label.visible).toBe(true);
    expect(label.text).toBe('12');
    expect(label.position.toArray()).toEqual([1, 3, 3]);

    advanceFrame(0.4);
    expect(label.position.toArray()).toEqual([1, 3.8, 3]);
    expect(label.fillOpacity).toBeCloseTo(0.5);
    expect(label.outlineOpacity).toBeCloseTo(0.5);

    advanceFrame(0.5);
    expect(label.visible).toBe(false);
    expect(mocks.renders).toBe(renderCount);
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

  it('reuses the oldest pooled label when all slots are occupied', () => {
    render(<FloatingText />);
    const renderCount = mocks.renders;
    const poolSize = mocks.labels.length;
    const firstLabel = mocks.labels[0];

    for (let amount = 1; amount <= poolSize + 1; amount += 1) {
      emitEffect({ amount });
    }

    expect(mocks.labels.filter((label) => label.visible)).toHaveLength(poolSize);
    expect(mocks.labels[0]).toBe(firstLabel);
    expect(firstLabel.text).toBe(String(poolSize + 1));
    expect(mocks.renders).toBe(renderCount);
  });

  it('ignores missing and non-positive damage amounts', () => {
    render(<FloatingText />);

    emitEffect({ amount: undefined });
    emitEffect({ amount: 0 });
    emitEffect({ amount: -1 });

    expect(mocks.labels.every((label) => !label.visible)).toBe(true);
  });
});
