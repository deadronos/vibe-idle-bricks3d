import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { isValidElement, type ReactElement } from 'react';
import { MeshReflectorMaterial } from '@react-three/drei';
import {
  GEOMETRIC_BACKGROUND_DRAW_CALL_BUDGET,
  GeometricBackground,
} from '../components/GeometricBackground';

const hooks = vi.hoisted(() => ({
  quality: 'high' as 'auto' | 'low' | 'medium' | 'high',
  adaptiveQualityTier: null as 'low' | 'medium' | 'high' | null,
  layoutEffects: [] as Array<() => void>,
  cleanups: [] as Array<() => void>,
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useRef: <T,>(value: T) => ({ current: value }),
    useMemo: <T,>(factory: () => T) => factory(),
    useLayoutEffect: (effect: () => void) => {
      hooks.layoutEffects.push(effect);
    },
    useEffect: (effect: () => void | (() => void)) => {
      const cleanup = effect();
      if (typeof cleanup === 'function') hooks.cleanups.push(cleanup);
    },
  };
});

vi.mock('@react-three/fiber', () => ({
  useFrame: vi.fn(),
}));

vi.mock('@react-three/drei', () => ({
  MeshReflectorMaterial: function MeshReflectorMaterial() {
    return null;
  },
}));

vi.mock('../store/gameStore', () => ({
  useGameStore: (
    selector: (state: {
      settings: { graphicsQuality: 'auto' | 'low' | 'medium' | 'high'; enableShadows: boolean };
      adaptiveQualityTier: 'low' | 'medium' | 'high' | null;
    }) => unknown
  ) =>
    selector({
      settings: { graphicsQuality: hooks.quality, enableShadows: true },
      adaptiveQualityTier: hooks.adaptiveQualityTier,
    }),
}));

type ElementProps = {
  children?: ReactElement | ReactElement[];
  [key: string]: unknown;
};

type TestBlock = {
  position: [number, number, number];
  scale: [number, number, number];
  color: string;
  hasNeonEdge: boolean;
  neonColor: string;
};

function childElements(element: ReactElement<ElementProps>): ReactElement<ElementProps>[] {
  const children = element.props.children;
  const list = Array.isArray(children) ? children : [children];
  return list.filter((child): child is ReactElement<ElementProps> => isValidElement(child));
}

function findComponent(tree: ReactElement<ElementProps>, name: string) {
  const component = childElements(tree).find(
    (child) => typeof child.type === 'function' && child.type.name === name
  );
  if (!component) throw new Error(`Missing ${name}`);
  return component;
}

function invokeComponent(element: ReactElement<ElementProps>) {
  const component = element.type as (props: ElementProps) => ReactElement<ElementProps>;
  return component(element.props);
}

function renderBackground() {
  const tree = GeometricBackground();
  const buildingComponent = findComponent(tree, 'BuildingBlocks');
  return {
    blocks: buildingComponent.props.blocks as TestBlock[],
    buildings: invokeComponent(buildingComponent),
    frame: invokeComponent(findComponent(tree, 'CentralNeonFrame')),
    floating: invokeComponent(findComponent(tree, 'FloatingNeonBoxes')),
  };
}

function renderFloor() {
  return invokeComponent(findComponent(GeometricBackground(), 'ReflectiveFloor'));
}

describe('GeometricBackground', () => {
  beforeEach(() => {
    hooks.quality = 'high';
    hooks.adaptiveQualityTier = null;
    hooks.layoutEffects.length = 0;
    hooks.cleanups.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses supported point lights without uninitialized area lights', () => {
    const lighting = invokeComponent(findComponent(GeometricBackground(), 'NeonLighting'));
    const lights = childElements(lighting);

    expect(lights).toHaveLength(5);
    expect(lights.every((light) => light.type === 'pointLight')).toBe(true);
    expect(lights.every((light) => !('lookAt' in light.props))).toBe(true);
  });

  it('batches all solid blocks into one instanced mesh and neon edges into one line geometry', () => {
    const { blocks, buildings } = renderBackground();
    const [meshElement, edgeElement] = childElements(buildings);

    expect(meshElement.type).toBe('instancedMesh');
    expect(edgeElement.type).toBe('lineSegments');
    expect(blocks.length).toBeGreaterThan(1700);

    const [geometry, material, count] = meshElement.props.args as [
      THREE.BoxGeometry,
      THREE.MeshStandardMaterial,
      number,
    ];
    expect(count).toBe(blocks.length);

    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const meshRef = meshElement.props.ref as { current: THREE.InstancedMesh | null };
    meshRef.current = mesh;
    hooks.layoutEffects.forEach((effect) => effect());

    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    mesh.getMatrixAt(0, matrix);
    matrix.decompose(position, rotation, scale);
    position
      .toArray()
      .forEach((value, axis) => expect(value).toBeCloseTo(blocks[0].position[axis]));
    scale.toArray().forEach((value, axis) => expect(value).toBeCloseTo(blocks[0].scale[axis]));

    const color = new THREE.Color();
    mesh.getColorAt(0, color);
    expect(color.getHexString()).toBe(new THREE.Color(blocks[0].color).getHexString());

    const edgeGeometry = edgeElement.props.geometry as THREE.BufferGeometry;
    const edgeCount = blocks.filter((block) => block.hasNeonEdge).length * 24;
    expect(edgeGeometry.getAttribute('position').count).toBe(edgeCount);
    expect(edgeGeometry.getAttribute('color').count).toBe(edgeCount);

    const firstNeonBlock = blocks.find((block) => block.hasNeonEdge)!;
    const unitEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const unitBox = unitEdges.parameters.geometry as THREE.BoxGeometry;
    const edgePositions = edgeGeometry.getAttribute('position');
    expect(edgePositions.getX(0)).toBeCloseTo(
      firstNeonBlock.position[0] +
        unitEdges.getAttribute('position').getX(0) * firstNeonBlock.scale[0] * 1.001
    );
    unitBox.dispose();
    unitEdges.dispose();

    mesh.dispose();
    hooks.cleanups.forEach((cleanup) => cleanup());
  });

  it('batches floating neon boxes into one instanced mesh and one line geometry within budget', () => {
    const { buildings, frame, floating } = renderBackground();
    const floor = renderFloor();

    const [floatingMesh, floatingEdges] = childElements(floating);
    expect(floatingMesh.type).toBe('instancedMesh');
    expect(floatingEdges.type).toBe('lineSegments');

    const [, , floatingCount] = floatingMesh.props.args as [
      THREE.BoxGeometry,
      THREE.MeshBasicMaterial,
      number,
    ];
    expect(floatingCount).toBe(40);

    const floatingEdgeGeometry = floatingEdges.props.geometry as THREE.BufferGeometry;
    expect(floatingEdgeGeometry.getAttribute('position').count).toBe(40 * 24);
    expect(floatingEdgeGeometry.getAttribute('color').count).toBe(40 * 24);

    // Count draw-call primitives across all static background sections
    const countPrimitives = (el: ReactElement<ElementProps>): number => {
      const drawable =
        el.type === 'mesh' ||
        el.type === 'instancedMesh' ||
        el.type === 'lineSegments' ||
        el.type === 'gridHelper';
      return (drawable ? 1 : 0) + childElements(el).reduce((sum, c) => sum + countPrimitives(c), 0);
    };

    const totalDrawCalls =
      countPrimitives(floor) +
      countPrimitives(frame) +
      countPrimitives(buildings) +
      countPrimitives(floating);

    expect(totalDrawCalls).toBeLessThanOrEqual(GEOMETRIC_BACKGROUND_DRAW_CALL_BUDGET);
    expect(totalDrawCalls).toBe(10);
  });

  it('disposes every manually created geometry and material on unmount', () => {
    const { buildings, frame, floating } = renderBackground();
    const [meshElement, edgeElement] = childElements(buildings);
    const [geometry, material] = meshElement.props.args as [
      THREE.BoxGeometry,
      THREE.MeshStandardMaterial,
      number,
    ];
    const frameEdges = childElements(frame)[0].props.geometry as THREE.EdgesGeometry;
    const [floatingMesh, floatingEdges] = childElements(floating);
    const [floatingBoxGeo, floatingBoxMat] = floatingMesh.props.args as [
      THREE.BoxGeometry,
      THREE.MeshBasicMaterial,
      number,
    ];
    const resources = [
      geometry,
      material,
      edgeElement.props.geometry as THREE.BufferGeometry,
      edgeElement.props.material as THREE.LineBasicMaterial,
      frameEdges,
      floatingBoxGeo,
      floatingBoxMat,
      floatingEdges.props.geometry as THREE.BufferGeometry,
      floatingEdges.props.material as THREE.LineBasicMaterial,
    ];
    const disposeSpies = resources.map((resource) => vi.spyOn(resource, 'dispose'));

    hooks.cleanups.forEach((cleanup) => cleanup());

    disposeSpies.forEach((dispose) => expect(dispose).toHaveBeenCalledTimes(1));
  });

  it.each(['low', 'medium'] as const)('uses a standard dark floor on %s quality', (quality) => {
    hooks.quality = quality;
    const floor = renderFloor();
    const mesh = childElements(floor)[0];
    const material = childElements(mesh)[1];

    expect(material.type).toBe('meshStandardMaterial');
    expect(material.props.color).toBe('#101010');
  });

  it('disables the reflector when auto quality is downgraded by adaptiveQualityTier', () => {
    hooks.quality = 'auto';
    hooks.adaptiveQualityTier = 'medium';
    const floor = renderFloor();
    const mesh = childElements(floor)[0];
    const material = childElements(mesh)[1];

    expect(material.type).toBe('meshStandardMaterial');
  });

  it('uses a reduced-resolution reflector only on high quality', () => {
    const floor = renderFloor();
    const mesh = childElements(floor)[0];
    const material = childElements(mesh)[1];

    expect(material.type).toBe(MeshReflectorMaterial);
    expect(material.props.resolution).toBe(512);
  });
});
