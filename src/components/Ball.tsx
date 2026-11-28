import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '../store/gameStore';
import { getRenderingOptions } from './GameScene/utils';
import type { Mesh } from 'three';
import type { Ball as BallType } from '../store/types';

/**
 * Props for the Ball component.
 */
interface BallProps {
  /** The ball entity data. */
  ball: BallType;
}

/**
 * Renders a single ball in the scene.
 * Used when instanced rendering is not active (e.g., legacy physics).
 *
 * @param {BallProps} props - Component props.
 * @returns {JSX.Element} The ball mesh.
 */
export function Ball({ ball }: BallProps) {
  const meshRef = useRef<Mesh>(null);
  const settings = useGameStore((state) => state.settings);
  const { computedQuality } = getRenderingOptions(settings);
  const segments = computedQuality === 'high' ? 16 : computedQuality === 'medium' ? 12 : 8;

  useFrame(() => {
    const current = useGameStore.getState().balls.find((item) => item.id === ball.id);
    if (!current || !meshRef.current) return;

    meshRef.current.position.set(current.position[0], current.position[1], current.position[2]);
  });

  return (
    <mesh ref={meshRef} position={ball.position} castShadow>
      <sphereGeometry args={[ball.radius, segments, segments]} />
      <meshStandardMaterial
        color={ball.color}
        emissive={ball.color}
        emissiveIntensity={0.3}
        metalness={0.8}
        roughness={0.2}
      />
    </mesh>
  );
}
