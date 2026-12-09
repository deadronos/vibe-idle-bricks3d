import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { effectBus, type EffectEvent, type SpatialEffectEvent } from '../../systems/EffectEventBus';
import { useGameStore } from '../../store/gameStore';
import { getFloatingTextCapacity, getRenderingOptions } from '../GameScene/utils';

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
  mesh: FloatingTextMesh | null;
  refCallback: (mesh: FloatingTextMesh | null) => void;
  active: boolean;
  life: number;
  text: string;
  position: [number, number, number];
  color: string;
  scale: number;
  needsInit: boolean;
}

interface ScratchObjects {
  position: THREE.Vector3;
  cameraPosition: THREE.Vector3;
  targetQuaternion: THREE.Quaternion;
}

export interface FloatingTextProps {
  /** Maximum number of concurrent floating damage labels. Defaults to quality-scaled capacity. */
  maxLabels?: number;
}

const TEXT_LIFE = 0.8;
const RISE_SPEED = 2;
const FONT_SIZE = 0.8;
const CRIT_SCALE = 1.4;
const NORMAL_COLORS = ['#ffffff', '#67e8f9'];
const CRIT_COLOR = '#ffd700';
const UP = new THREE.Vector3(0, 1, 0);

export { getFloatingTextCapacity };

function applyItemToMesh(item: FloatingTextItem, mesh: FloatingTextMesh) {
  mesh.visible = true;
  mesh.text = item.text;
  mesh.position.set(item.position[0], item.position[1], item.position[2]);
  if (typeof mesh.color === 'object' && mesh.color !== null && 'set' in mesh.color) {
    mesh.color.set(item.color);
  } else {
    mesh.color = item.color;
  }
  mesh.scale.setScalar(item.scale);
  mesh.fillOpacity = 1;
  mesh.outlineOpacity = 1;
  mesh.sync();
}

function releaseMeshResources(mesh: FloatingTextMesh) {
  mesh.visible = false;
  mesh.text = '';
  mesh.fillOpacity = 0;
  mesh.outlineOpacity = 0;
  mesh.sync();
  mesh.dispose?.();
}

function createFloatingTextItem(id: number): FloatingTextItem {
  const item: FloatingTextItem = {
    id,
    mesh: null,
    refCallback: (mesh: FloatingTextMesh | null) => {
      if (mesh) {
        item.mesh = mesh;
        if (item.active && item.needsInit) {
          applyItemToMesh(item, mesh);
          item.needsInit = false;
        }
      } else if (item.mesh) {
        releaseMeshResources(item.mesh);
        item.mesh = null;
      }
    },
    active: false,
    life: 0,
    text: '',
    position: [0, 0, 0],
    color: NORMAL_COLORS[0],
    scale: 1,
    needsInit: false,
  };
  return item;
}

function populateItem(item: FloatingTextItem, event: SpatialEffectEvent, amount: number) {
  item.active = true;
  item.life = TEXT_LIFE;
  item.text = Math.round(amount).toString();
  item.position = [event.position[0], event.position[1] + 1, event.position[2]];
  item.color = event.critical ? CRIT_COLOR : NORMAL_COLORS[item.id % NORMAL_COLORS.length];
  item.scale = event.critical ? CRIT_SCALE : 1;

  if (item.mesh) {
    applyItemToMesh(item, item.mesh);
    item.needsInit = false;
  } else {
    item.needsInit = true;
  }
}

function spawnFloatingText(
  items: FloatingTextItem[],
  nextId: { current: number },
  recycleIndex: { current: number },
  capacity: number,
  event: SpatialEffectEvent,
  onMountChange: (nextItems: FloatingTextItem[]) => void
) {
  const amount = event.amount;
  if (!amount || amount <= 0 || capacity <= 0) return;

  const inactive = items.find((entry) => !entry.active);
  if (inactive) {
    populateItem(inactive, event, amount);
    return;
  }

  if (items.length < capacity) {
    const item = createFloatingTextItem(nextId.current++);
    populateItem(item, event, amount);
    items.push(item);
    onMountChange([...items]);
    return;
  }

  const target = items[recycleIndex.current++ % items.length];
  populateItem(target, event, amount);
}

function updateFloatingText(
  items: FloatingTextItem[],
  scratch: ScratchObjects,
  camera: THREE.Camera,
  delta: number,
  onMountChange: (nextItems: FloatingTextItem[]) => void
) {
  if (items.length === 0) return;

  camera.getWorldPosition(scratch.cameraPosition);
  let expiredAny = false;

  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i];
    if (!item.active) {
      if (item.mesh) {
        releaseMeshResources(item.mesh);
        item.mesh = null;
      }
      items.splice(i, 1);
      expiredAny = true;
      continue;
    }

    item.life -= delta;
    const mesh = item.mesh;
    if (item.life <= 0) {
      item.active = false;
      if (mesh) {
        releaseMeshResources(mesh);
        item.mesh = null;
      }
      items.splice(i, 1);
      expiredAny = true;
      continue;
    }

    if (!mesh) continue;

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

  if (expiredAny) {
    onMountChange([...items]);
  }
}

/**
 * System for displaying floating damage numbers.
 * Dynamically mounts active labels up to a quality-scaled capacity and releases expired glyph resources.
 *
 * @param {FloatingTextProps} props - Component props.
 * @returns {JSX.Element} The floating text system.
 */
export function FloatingText({ maxLabels }: FloatingTextProps) {
  const settings = useGameStore((state) => state.settings);
  const { floatingTextCapacity } = getRenderingOptions(settings);
  const capacity = Math.max(0, Math.floor(maxLabels ?? floatingTextCapacity));

  const itemsRef = useRef<FloatingTextItem[]>([]);
  const [mountedItems, setMountedItems] = useState<FloatingTextItem[]>([]);
  const nextIdRef = useRef(0);
  const recycleIndexRef = useRef(0);
  const scratch = useMemo<ScratchObjects>(
    () => ({
      position: new THREE.Vector3(),
      cameraPosition: new THREE.Vector3(),
      targetQuaternion: new THREE.Quaternion(),
    }),
    []
  );

  useEffect(() => {
    const items = itemsRef.current;
    if (items.length <= capacity) return;

    const removed = items.splice(capacity);
    for (const item of removed) {
      item.active = false;
      if (item.mesh) {
        releaseMeshResources(item.mesh);
        item.mesh = null;
      }
    }
    setMountedItems([...items]);
  }, [capacity]);

  useEffect(() => {
    const handleEffect = (event: EffectEvent) => {
      if (event.type === 'brick_hit' || event.type === 'brick_destroy') {
        spawnFloatingText(
          itemsRef.current,
          nextIdRef,
          recycleIndexRef,
          capacity,
          event,
          setMountedItems
        );
      }
    };
    return effectBus.subscribe(handleEffect);
  }, [capacity]);

  useEffect(() => {
    const items = itemsRef.current;
    return () => {
      for (const item of items) {
        item.active = false;
        if (item.mesh) {
          releaseMeshResources(item.mesh);
          item.mesh = null;
        }
      }
      items.length = 0;
    };
  }, []);

  useFrame(({ camera }, delta) =>
    updateFloatingText(itemsRef.current, scratch, camera, delta, setMountedItems)
  );

  return (
    <>
      {mountedItems.map((item) => (
        <Text
          key={item.id}
          ref={item.refCallback}
          visible={item.active}
          color={item.color}
          fontSize={FONT_SIZE}
          outlineWidth={0.05}
          outlineColor="#001018"
          fillOpacity={1}
          outlineOpacity={1}
        >
          {item.text}
        </Text>
      ))}
    </>
  );
}
