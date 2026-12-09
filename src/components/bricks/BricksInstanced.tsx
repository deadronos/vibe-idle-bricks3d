import type { Brick } from '../../store/types';
import { BRICK_SIZE } from '../../engine/collision';
import { BRICK_TYPES, useInstancedBricks } from './useInstancedBricks';
import { useGameStore } from '../../store/gameStore';
import { getRenderingOptions } from '../GameScene/utils';

const SPECIAL_MATERIALS = {
  golden: {
    emissive: '#FFD700',
    emissiveIntensity: 0.25,
    metalness: 0.9,
    roughness: 0.2,
  },
  armor: { metalness: 0.8, roughness: 0.35 },
  explosive: {
    emissive: '#FF4500',
    emissiveIntensity: 0.8,
    metalness: 0.2,
    roughness: 0.4,
  },
  boss: {
    emissive: '#8A2BE2',
    emissiveIntensity: 0.6,
    metalness: 0.5,
    roughness: 0.3,
  },
} as const;

/**
 * Props for the BricksInstanced component.
 */
interface BricksInstancedProps {
  /** List of bricks to render. */
  bricks: Brick[];
}

/**
 * Renders all bricks using one instanced mesh per type for performance.
 * Handles pointer interactions for hover effects and adapts material quality to game settings.
 *
 * @param {BricksInstancedProps} props - Component props.
 * @returns {JSX.Element} The instanced meshes.
 */
export function BricksInstanced({ bricks }: BricksInstancedProps) {
  const { setMeshRef, handlePointerMove, handlePointerOut, handleClick } =
    useInstancedBricks(bricks);
  const settings = useGameStore((state) => state.settings);
  const adaptiveQualityTier = useGameStore((state) => state.adaptiveQualityTier);
  const { computedQuality } = getRenderingOptions(settings, {
    adaptiveQuality: adaptiveQualityTier,
  });
  const castShadow = computedQuality !== 'low' && !!settings.enableShadows;
  const receiveShadow = computedQuality !== 'low' && !!settings.enableShadows;

  return (
    <>
      {BRICK_TYPES.map((type) => (
        <instancedMesh
          key={type}
          ref={(mesh) => setMeshRef(type, mesh)}
          args={[undefined, undefined, bricks.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handleClick}
        >
          <boxGeometry args={[BRICK_SIZE.x, BRICK_SIZE.y, BRICK_SIZE.z]} />
          {computedQuality === 'low' ? (
            <meshBasicMaterial color="white" transparent={false} depthWrite />
          ) : type === 'normal' ? (
            <meshStandardMaterial
              emissiveIntensity={0.1}
              metalness={0.3}
              roughness={0.7}
              transparent={false}
              depthWrite
            />
          ) : (
            <meshStandardMaterial {...SPECIAL_MATERIALS[type]} transparent={false} depthWrite />
          )}
        </instancedMesh>
      ))}
    </>
  );
}
