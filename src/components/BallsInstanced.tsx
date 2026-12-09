import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { RapierWorld, BallState } from '../engine/rapier/rapierWorld';
import type { Ball as BallType } from '../store/types';
import { getWorld as getRapierWorld } from '../engine/rapier/rapierRuntime';
import { useGameStore } from '../store/gameStore';
import { MAX_BALL_COUNT } from '../store/constants';
import { getRenderingOptions } from './GameScene/utils';

/**
 * Props for the BallsInstanced component.
 */
interface BallsInstancedProps {
  /** Optional physics world instance. Defaults to global runtime. */
  world?: RapierWorld | null;
  /** Source of per-frame ball transforms: Rapier world or Zustand store. */
  source?: 'rapier' | 'store';
  /** Requested instance capacity. The shared ball cap is always reserved. */
  maxInstances?: number;
  /** Ball entities used for per-instance colors. */
  balls?: BallType[];
  /** Number of segments for the sphere geometry. Defaults based on quality settings. */
  geometrySegments?: number;
}

/**
 * Renders multiple balls using instanced rendering.
 * Efficiently updates positions based on physics or store state.
 *
 * @param {BallsInstancedProps} props - Component props.
 * @returns {JSX.Element} The instanced mesh.
 */
export function BallsInstanced({
  world,
  source = 'rapier',
  maxInstances = 128,
  balls = [],
  geometrySegments,
}: BallsInstancedProps) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  // Instance indices follow physics/store state order; Rapier colors are looked up by ball id.
  const tmpMat = useMemo(() => new THREE.Matrix4(), []);
  const tmpScale = useMemo(() => new THREE.Vector3(), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const ballColors = useMemo(
    () => (source === 'rapier' ? new Map(balls.map((ball) => [ball.id, ball.color])) : null),
    [balls, source]
  );
  const settings = useGameStore((state) => state.settings);
  const adaptiveQualityTier = useGameStore((state) => state.adaptiveQualityTier);
  const { computedQuality } = useMemo(
    () => getRenderingOptions(settings, { adaptiveQuality: adaptiveQualityTier }),
    [settings, adaptiveQualityTier]
  );
  const instanceCapacity = Math.max(maxInstances, MAX_BALL_COUNT);
  const segments =
    geometrySegments ?? (computedQuality === 'high' ? 16 : computedQuality === 'medium' ? 8 : 6);

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const isStoreSource = source === 'store';
    let states: readonly (BallState | BallType)[];
    if (isStoreSource) {
      states = useGameStore.getState().balls;
    } else {
      // If caller didn't pass a world instance, try the shared runtime registry
      const w = world ?? getRapierWorld();
      if (!w) return;
      states = w.getBallStates();
    }

    // The physics/store cap guarantees every valid state fits in the instance capacity.
    const count = Math.min(states.length, instanceCapacity);

    // Update the instance count if it changed
    if (mesh.count !== count) {
      mesh.count = count;
    }

    const hadInstanceColor = mesh.instanceColor !== null;

    // Direct assignment loop - O(count) with no allocations or .find() scans
    for (let i = 0; i < count; i++) {
      const s = states[i];
      tmpMat.identity();
      tmpMat.setPosition(s.position[0], s.position[1], s.position[2]);
      // simple uniform scale from radius - reuse tmpScale to avoid allocations
      tmpMat.scale(tmpScale.set(s.radius, s.radius, s.radius));

      mesh.setMatrixAt(i, tmpMat);

      const color = isStoreSource
        ? ((s as BallType).color ?? '#ffffff')
        : (ballColors?.get(s.id) ?? '#ffffff');
      mesh.setColorAt(i, tmpColor.set(color));
    }

    if (count > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
        if (!hadInstanceColor && !Array.isArray(mesh.material)) {
          mesh.material.needsUpdate = true;
        }
      }
    }
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[
        undefined as unknown as THREE.BufferGeometry,
        undefined as unknown as THREE.Material,
        instanceCapacity,
      ]}
      castShadow={computedQuality !== 'low'}
      frustumCulled={false}
    >
      <sphereGeometry args={[1, segments, segments]} />
      <meshStandardMaterial color="#ffffff" metalness={0.8} roughness={0.2} />
    </instancedMesh>
  );
}

export default BallsInstanced;
