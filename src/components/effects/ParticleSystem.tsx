import { useRef, useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { effectBus, type EffectEvent } from '../../systems/EffectEventBus';

// default count if not provided via props
const DEFAULT_MAX_PARTICLES = 1000;
const PARTICLE_LIFE = 1.0; // seconds

/**
 * Props for the ParticleSystem component.
 */
export type ParticleSystemProps = {
  /** Maximum number of simultaneous particles. */
  maxParticles?: number;
};

/**
 * Instanced mesh particle system.
 * Spawns particles on brick hits and destruction effects.
 * Handles physics update (gravity/velocity) on each frame.
 *
 * @param {ParticleSystemProps} props - Component props.
 * @returns {JSX.Element} The instanced mesh particle system.
 */
export function ParticleSystem({ maxParticles = DEFAULT_MAX_PARTICLES }: ParticleSystemProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const activeCount = useRef(0);
  const freeIndices = useRef<number[]>([]);

  // Particle state
  const particles = useRef<
    {
      position: THREE.Vector3;
      velocity: THREE.Vector3;
      color: THREE.Color;
      life: number;
      scale: number;
      active: boolean;
    }[]
  >([]);

  // Initialize pool
  useEffect(() => {
    const count = Math.max(0, Math.floor(maxParticles));
    particles.current = Array.from({ length: count }, () => ({
      position: new THREE.Vector3(),
      velocity: new THREE.Vector3(),
      color: new THREE.Color(),
      life: 0,
      scale: 1,
      active: false,
    }));
    activeCount.current = 0;
    freeIndices.current = Array.from({ length: count }, (_, index) => count - index - 1);

    // InstancedMesh starts with identity matrices, so hide the unused pool once.
    const mesh = meshRef.current;
    if (mesh) {
      dummy.position.set(0, -1000, 0);
      dummy.updateMatrix();
      for (let i = 0; i < count; i++) mesh.setMatrixAt(i, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [maxParticles, dummy]);

  useEffect(() => {
    const handleEffect = (event: EffectEvent) => {
      if (event.type === 'brick_destroy' || event.type === 'brick_hit') {
        const count = event.type === 'brick_destroy' ? 15 : 3;
        const speed = event.type === 'brick_destroy' ? 5 : 2;

        for (let i = 0; i < count; i++) {
          const index = freeIndices.current.pop();
          if (index === undefined) break;
          const particle = particles.current[index];

          particle.active = true;
          activeCount.current += 1;
          particle.life = PARTICLE_LIFE;
          particle.position.set(...event.position);
          particle.color.set(event.color);

          // Random velocity
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.random() * Math.PI;
          particle.velocity
            .set(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta))
            .multiplyScalar(Math.random() * speed);

          particle.scale = Math.random() * 0.3 + 0.1;
        }
      }
    };

    return effectBus.subscribe(handleEffect);
  }, []);

  useFrame((_state, delta) => {
    const mesh = meshRef.current;
    if (!mesh || activeCount.current === 0) return;

    particles.current.forEach((particle, i) => {
      if (!particle.active) return;

      // Update physics
      particle.life -= delta;
      particle.velocity.y -= 9.8 * delta; // Gravity
      particle.position.addScaledVector(particle.velocity, delta);

      if (particle.life <= 0) {
        particle.active = false;
        activeCount.current -= 1;
        freeIndices.current.push(i);

        dummy.position.set(0, -1000, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      } else {
        dummy.position.copy(particle.position);
        const scale = particle.scale * (particle.life / PARTICLE_LIFE);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, particle.color);
      }
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  const instancedArgs: [THREE.BufferGeometry | undefined, THREE.Material | undefined, number] = [
    undefined,
    undefined,
    Math.max(0, Math.floor(maxParticles)),
  ];

  return (
    <instancedMesh ref={meshRef} args={instancedArgs} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial
        color="#ffffff"
        toneMapped={false}
        emissive="#ffffff"
        emissiveIntensity={2}
      />
    </instancedMesh>
  );
}
