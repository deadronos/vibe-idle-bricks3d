import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { effectBus, type EffectEvent, type SpatialEffectEvent } from '../../systems/EffectEventBus';

interface FloatingTextMesh extends THREE.Mesh {
  text: string;
  color: string | number | THREE.Color;
  fontSize: number;
  fillOpacity: number;
  outlineOpacity: number;
  sync: () => void;
}

interface FloatingTextItem {
  id: number;
  ref: RefObject<FloatingTextMesh | null>;
  active: boolean;
  life: number;
}

interface ScratchObjects {
  position: THREE.Vector3;
  cameraPosition: THREE.Vector3;
  targetQuaternion: THREE.Quaternion;
}

const POOL_SIZE = 64;
const TEXT_LIFE = 0.8;
const RISE_SPEED = 2;
const FONT_SIZE = 0.8;
const CRIT_SCALE = 1.4;
const NORMAL_COLORS = ['#ffffff', '#67e8f9'];
const CRIT_COLOR = '#ffd700';
const UP = new THREE.Vector3(0, 1, 0);

function spawnFloatingText(
  items: FloatingTextItem[],
  nextId: { current: number },
  event: SpatialEffectEvent
) {
  const amount = event.amount;
  if (!amount || amount <= 0) return;

  // shortcut: cap concurrent labels at 64 and recycle the oldest slot; raise if needed.
  const item = items.find((entry) => !entry.active) ?? items[nextId.current++ % items.length];
  const mesh = item.ref.current;
  if (!mesh) return;

  item.active = true;
  item.life = TEXT_LIFE;
  mesh.visible = true;
  mesh.text = Math.round(amount).toString();
  mesh.position.set(...event.position);
  mesh.position.y += 1;
  const nextColor = event.critical ? CRIT_COLOR : NORMAL_COLORS[item.id % NORMAL_COLORS.length];
  if (typeof mesh.color === 'object' && mesh.color !== null && 'set' in mesh.color) {
    mesh.color.set(nextColor);
  } else {
    mesh.color = nextColor;
  }
  mesh.scale.setScalar(event.critical ? CRIT_SCALE : 1);
  mesh.fillOpacity = 1;
  mesh.outlineOpacity = 1;
  mesh.sync();
}

function updateFloatingText(
  items: FloatingTextItem[],
  scratch: ScratchObjects,
  camera: THREE.Camera,
  delta: number
) {
  camera.getWorldPosition(scratch.cameraPosition);

  for (const item of items) {
    if (!item.active) continue;

    item.life -= delta;
    const mesh = item.ref.current;
    if (!mesh || item.life <= 0) {
      item.active = false;
      if (mesh) mesh.visible = false;
      continue;
    }

    const opacity = item.life / TEXT_LIFE;
    mesh.position.y += RISE_SPEED * delta;
    mesh.fillOpacity = opacity;
    mesh.outlineOpacity = opacity;

    mesh.getWorldPosition(scratch.position);
    const dx = scratch.cameraPosition.x - scratch.position.x;
    const dz = scratch.cameraPosition.z - scratch.position.z;
    if (Math.abs(dx) >= 1e-5 || Math.abs(dz) >= 1e-5) {
      scratch.targetQuaternion.setFromAxisAngle(UP, Math.atan2(dx, dz));
      mesh.quaternion.slerp(scratch.targetQuaternion, 1 - Math.exp(-8 * delta));
    }

    mesh.sync();
  }
}

/**
 * System for displaying floating damage numbers.
 * Subscribes to the effect bus to spawn numbers on damage events.
 *
 * @returns {JSX.Element} The floating text system.
 */
export function FloatingText() {
  const items = useMemo<FloatingTextItem[]>(
    () =>
      Array.from({ length: POOL_SIZE }, (_, id) => ({
        id,
        ref: { current: null },
        active: false,
        life: 0,
      })),
    []
  );
  const nextIdRef = useRef(0);
  const scratch = useMemo<ScratchObjects>(
    () => ({
      position: new THREE.Vector3(),
      cameraPosition: new THREE.Vector3(),
      targetQuaternion: new THREE.Quaternion(),
    }),
    []
  );

  useEffect(() => {
    const handleEffect = (event: EffectEvent) => {
      if (event.type === 'brick_hit' || event.type === 'brick_destroy') {
        spawnFloatingText(items, nextIdRef, event);
      }
    };
    return effectBus.subscribe(handleEffect);
  }, [items]);

  useFrame(({ camera }, delta) => updateFloatingText(items, scratch, camera, delta));

  return (
    <>
      {items.map((item) => (
        <Text
          key={item.id}
          ref={item.ref}
          visible={false}
          color="#ffffff"
          fontSize={FONT_SIZE}
          outlineWidth={0.05}
          outlineColor="#001018"
          fillOpacity={0}
          outlineOpacity={0}
        >
          {null}
        </Text>
      ))}
    </>
  );
}
