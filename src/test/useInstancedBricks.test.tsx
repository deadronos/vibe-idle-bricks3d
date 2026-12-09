import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
  BufferGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { Brick, BrickType } from '../store/types';
import { setWorld, resetAll } from '../engine/rapier/rapierRuntime';
import * as instancedBricksHook from '../components/bricks/useInstancedBricks';
import { BRICK_TYPES, useInstancedBricks } from '../components/bricks/useInstancedBricks';
import { BricksInstanced } from '../components/bricks/BricksInstanced';
import { getDamageColor } from '../components/bricks/utils';

const frame = vi.hoisted(() => ({
  current: undefined as ((state: { clock: { getElapsedTime: () => number } }) => void) | undefined,
}));
const graphics = vi.hoisted(() => ({
  quality: 'medium' as 'low' | 'medium',
  targetedBrickId: null as string | null,
}));

vi.mock('@react-three/fiber', () => ({
  useFrame: (callback: (state: { clock: { getElapsedTime: () => number } }) => void) => {
    frame.current = callback;
  },
}));

vi.mock('../store/gameStore', () => ({
  useGameStore: (
    selector: (state: {
      settings: { graphicsQuality: 'low' | 'medium'; enableShadows: boolean };
      targetedBrickId: string | null;
    }) => unknown
  ) =>
    selector({
      settings: { graphicsQuality: graphics.quality, enableShadows: true },
      targetedBrickId: graphics.targetedBrickId,
    }),
}));

const TYPE_COLORS: Record<BrickType, string> = {
  normal: '#123456',
  golden: '#FFD700',
  armor: '#B0C4DE',
  explosive: '#FF4500',
  boss: '#8A2BE2',
};

const makeBrick = (id: string, type: BrickType, overrides: Partial<Brick> = {}): Brick => ({
  id,
  position: [0, 0, 0],
  health: 10,
  maxHealth: 10,
  color: TYPE_COLORS[type],
  type,
  value: 10,
  ...overrides,
});

const meshes: InstancedMesh[] = [];

const createMeshes = (refs: ReturnType<typeof useInstancedBricks>['meshRefs']) => {
  BRICK_TYPES.forEach((type) => {
    const mesh = new InstancedMesh(new BufferGeometry(), new MeshStandardMaterial(), 8);
    refs.current[type] = mesh;
    meshes.push(mesh);
  });
};

const renderBrickHook = (bricks: Brick[]) => {
  const hook = renderHook(({ currentBricks }) => useInstancedBricks(currentBricks), {
    initialProps: { currentBricks: bricks },
  });
  createMeshes(hook.result.current.meshRefs);
  hook.rerender({ currentBricks: [...bricks] });
  return hook;
};

const getColor = (mesh: InstancedMesh, index: number) => {
  const color = new Color();
  mesh.getColorAt(index, color);
  return color;
};

const getScale = (mesh: InstancedMesh, index: number) => {
  const scale = new Vector3();
  mesh.getMatrixAt(index, new Matrix4()).decompose(new Vector3(), new Quaternion(), scale);
  return scale.x;
};

beforeEach(() => {
  frame.current = undefined;
  graphics.quality = 'medium';
  graphics.targetedBrickId = null;
});

afterEach(() => {
  vi.restoreAllMocks();
  resetAll();
  meshes.forEach((mesh) => {
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => material.dispose());
    mesh.dispose();
  });
  meshes.length = 0;
});

describe('useInstancedBricks', () => {
  it('leaves Rapier brick synchronization to FrameManager', () => {
    const add = vi.fn();
    const remove = vi.fn();
    setWorld({
      addBrick: add,
      removeBrick: remove,
    } as unknown as import('../engine/rapier/rapierWorld').RapierWorld);
    const bricks = [makeBrick('b1', 'normal'), makeBrick('b2', 'normal')];

    const { rerender, unmount } = renderHook(
      ({ currentBricks }) => useInstancedBricks(currentBricks),
      { initialProps: { currentBricks: bricks } }
    );
    rerender({ currentBricks: [bricks[0]] });
    rerender({ currentBricks: [makeBrick('b3', 'normal')] });
    unmount();

    expect(add).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('groups instances by type and applies each brick damage color within its group', () => {
    const bricks = [
      makeBrick('explosive-1', 'explosive', { health: 2.5, position: [1, 0, 0] }),
      makeBrick('normal-1', 'normal', { position: [2, 0, 0] }),
      makeBrick('golden-1', 'golden', { health: 2.5, position: [3, 0, 0] }),
      makeBrick('armor-1', 'armor', { health: 2.5, position: [4, 0, 0] }),
      makeBrick('explosive-2', 'explosive', { position: [5, 0, 0] }),
    ];
    const { result } = renderBrickHook(bricks);

    BRICK_TYPES.forEach((type) => {
      const mesh = result.current.meshRefs.current[type]!;
      const expected = bricks.filter((brick) => brick.type === type);
      expect(mesh.count).toBe(expected.length);
      expect(mesh.userData.brickType).toBe(type);
      expected.forEach((brick, index) => {
        expect(getColor(mesh, index).getHexString()).toBe(
          new Color(getDamageColor(brick, false)).getHexString()
        );
      });
    });
    expect(getColor(result.current.meshRefs.current.normal!, 0).getHexString()).toBe('123456');
  });

  it('hovers and restores the correct brick in its type-local instance group', () => {
    const bricks = [
      makeBrick('normal-1', 'normal'),
      makeBrick('explosive-1', 'explosive', { health: 2.5 }),
      makeBrick('golden-1', 'golden', { health: 2.5 }),
    ];
    const { result } = renderBrickHook(bricks);
    const explosive = result.current.meshRefs.current.explosive!;
    const golden = result.current.meshRefs.current.golden!;

    act(() => {
      result.current.handlePointerMove({
        instanceId: 0,
        object: explosive,
      } as unknown as ThreeEvent<PointerEvent>);
    });
    expect(getColor(explosive, 0).getHexString()).toBe('ffffff');

    act(() => {
      result.current.handlePointerMove({
        instanceId: 0,
        object: golden,
      } as unknown as ThreeEvent<PointerEvent>);
    });
    expect(getColor(explosive, 0).getHexString()).toBe(
      new Color(getDamageColor(bricks[1], false)).getHexString()
    );
    expect(getColor(golden, 0).getHexString()).toBe('ffffff');

    act(() => result.current.handlePointerOut());
    expect(getColor(golden, 0).getHexString()).toBe(
      new Color(getDamageColor(bricks[2], false)).getHexString()
    );
  });

  it('keeps hover attached to the same brick when the brick order changes', () => {
    const bricks = [
      makeBrick('normal-1', 'normal'),
      makeBrick('golden-1', 'golden', { health: 2.5 }),
    ];
    const hook = renderBrickHook(bricks);
    const golden = hook.result.current.meshRefs.current.golden!;

    act(() => {
      hook.result.current.handlePointerMove({
        instanceId: 0,
        object: golden,
      } as unknown as ThreeEvent<PointerEvent>);
    });
    hook.rerender({ currentBricks: [...bricks].reverse() });
    expect(getColor(golden, 0).getHexString()).toBe('ffffff');

    act(() => hook.result.current.handlePointerOut());
    expect(getColor(golden, 0).getHexString()).toBe(
      new Color(getDamageColor(bricks[1], false)).getHexString()
    );
  });

  it('shimmers golden bricks and pulses explosive bricks without moving armor or normal bricks', () => {
    const bricks = [
      makeBrick('normal-1', 'normal'),
      makeBrick('golden-1', 'golden'),
      makeBrick('armor-1', 'armor'),
      makeBrick('explosive-1', 'explosive'),
    ];
    const { result } = renderBrickHook(bricks);
    expect(frame.current).toBeTypeOf('function');

    frame.current!({ clock: { getElapsedTime: () => Math.PI / 20 } });

    expect(getScale(result.current.meshRefs.current.golden!, 0)).toBeCloseTo(
      1 + Math.sin(Math.PI / 10) * 0.015
    );
    expect(getScale(result.current.meshRefs.current.explosive!, 0)).toBeCloseTo(1.05);
    expect(getScale(result.current.meshRefs.current.armor!, 0)).toBe(1);
    expect(getScale(result.current.meshRefs.current.normal!, 0)).toBe(1);
  });
});

describe('BricksInstanced', () => {
  const mockHook = () =>
    vi.spyOn(instancedBricksHook, 'useInstancedBricks').mockReturnValue({
      meshRefs: {
        current: { normal: null, golden: null, armor: null, explosive: null, boss: null },
      },
      setMeshRef: vi.fn(),
      handlePointerMove: vi.fn(),
      handlePointerOut: vi.fn(),
      handleClick: vi.fn(),
    });

  it('uses a separate instanced mesh and distinct material for every brick type', () => {
    const hook = mockHook();
    const element = BricksInstanced({ bricks: [makeBrick('brick-1', 'golden')] });
    const instances = element.props.children as ReactElement<{
      children: ReactElement<Record<string, unknown>>[];
      ref: (mesh: InstancedMesh | null) => void;
    }>[];

    expect(instances).toHaveLength(5);
    expect(instances.map((mesh) => mesh.key)).toEqual(BRICK_TYPES);
    expect(instances.map((mesh) => mesh.props.children[1].type)).toEqual([
      'meshStandardMaterial',
      'meshStandardMaterial',
      'meshStandardMaterial',
      'meshStandardMaterial',
      'meshStandardMaterial',
    ]);
    instances.forEach((mesh) => {
      expect(mesh.props.children[1].props).toMatchObject({
        transparent: false,
        depthWrite: true,
      });
    });
    expect(instances[1].props.children[1].props).toMatchObject({
      emissive: '#FFD700',
      emissiveIntensity: 0.25,
      metalness: 0.9,
      roughness: 0.2,
    });
    expect(instances[2].props.children[1].props).toMatchObject({
      metalness: 0.8,
      roughness: 0.35,
    });
    expect(instances[3].props.children[1].props).toMatchObject({
      emissive: '#FF4500',
      emissiveIntensity: 0.8,
    });
    expect(hook.mock.results[0].value.setMeshRef).toHaveBeenCalledTimes(0);
    instances.forEach((mesh) => mesh.props.ref(null));
    expect(hook.mock.results[0].value.setMeshRef.mock.calls).toEqual(
      BRICK_TYPES.map((type) => [type, null])
    );
  });

  it('keeps type colors and animation on low quality while using basic materials', () => {
    mockHook();
    graphics.quality = 'low';
    const element = BricksInstanced({ bricks: [] });
    const instances = element.props.children as ReactElement<{
      children: ReactElement<{ type: string; color?: string }>[];
    }>[];

    instances.forEach((mesh) => {
      expect(mesh.props.children[1].type).toBe('meshBasicMaterial');
      expect(mesh.props.children[1].props).toMatchObject({
        color: 'white',
        transparent: false,
        depthWrite: true,
      });
    });
  });

  it('highlights the keyboard-targeted brick instance and clears when target changes', () => {
    const bricks = [makeBrick('n1', 'normal'), makeBrick('n2', 'normal')];
    const hook = renderBrickHook(bricks);
    const normalMesh = hook.result.current.meshRefs.current.normal!;

    expect(getColor(normalMesh, 0).getHexString()).toBe(new Color('#123456').getHexString());
    expect(getColor(normalMesh, 1).getHexString()).toBe(new Color('#123456').getHexString());

    graphics.targetedBrickId = 'n2';
    hook.rerender({ currentBricks: [...bricks] });

    expect(getColor(normalMesh, 0).getHexString()).toBe(new Color('#123456').getHexString());
    expect(getColor(normalMesh, 1).getHexString()).toBe('ffffff');

    graphics.targetedBrickId = 'n1';
    hook.rerender({ currentBricks: [...bricks] });

    expect(getColor(normalMesh, 0).getHexString()).toBe('ffffff');
    expect(getColor(normalMesh, 1).getHexString()).toBe(new Color('#123456').getHexString());
  });
});
