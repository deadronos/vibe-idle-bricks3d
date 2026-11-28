import { useCallback, useLayoutEffect, useRef, useEffect } from 'react';
import { Color, Object3D, type InstancedMesh } from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { getBrickFromInstance } from '../../engine/picking';
import type { Brick, BrickType } from '../../store/types';
import { getDamageColor } from './utils';
import { getWorld as getRapierWorld } from '../../engine/rapier/rapierRuntime';

export const BRICK_TYPES = ['normal', 'golden', 'armor', 'explosive'] as const;

const tempObject = new Object3D();
const tempColor = new Color();

const createTypeIndices = (): Record<BrickType, Map<string, number>> => ({
  normal: new Map(),
  golden: new Map(),
  armor: new Map(),
  explosive: new Map(),
});

/**
 * Custom hook for managing instanced brick meshes.
 * Handles instanced positioning, color updates (damage/hover), type-specific animation,
 * and picking interactions. Also synchronizes bricks with the physics world (Rapier).
 *
 * @param {Brick[]} bricks - List of brick entities.
 * @returns {Object} { meshRefs, handlePointerMove, handlePointerOut }
 */
export const useInstancedBricks = (bricks: Brick[]) => {
  const meshRefs = useRef<Record<BrickType, InstancedMesh | null>>({
    normal: null,
    golden: null,
    armor: null,
    explosive: null,
  });
  const setMeshRef = useCallback((type: BrickType, mesh: InstancedMesh | null) => {
    meshRefs.current[type] = mesh;
  }, []);
  const hoveredBrickIdRef = useRef<string | null>(null);

  // Keep track of IDs we have synced to Rapier to avoid unnecessary recreation
  const syncedBrickIds = useRef<Set<string>>(new Set());
  // Maintain stable id -> index mappings to avoid depending on bricks array in callbacks
  const idToIndexRef = useRef<Map<string, number>>(new Map());
  const typeIndicesRef = useRef(createTypeIndices());
  const bricksByTypeRef = useRef<Record<BrickType, Brick[]>>({
    normal: [],
    golden: [],
    armor: [],
    explosive: [],
  });

  const applyInstanceColor = useCallback((index: number, brick: Brick, isHovered: boolean) => {
    const mesh = meshRefs.current[brick.type];
    if (!mesh) return;
    tempColor.set(getDamageColor(brick, isHovered));
    mesh.setColorAt(index, tempColor);
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, []);

  const clearHoveredInstance = useCallback(() => {
    const hoveredId = hoveredBrickIdRef.current;
    hoveredBrickIdRef.current = null;
    if (!hoveredId) return;

    const brickIndex = idToIndexRef.current.get(hoveredId);
    if (brickIndex === undefined) return;
    const brick = bricks[brickIndex];
    const typeIndex = typeIndicesRef.current[brick.type].get(hoveredId);
    if (typeIndex !== undefined) {
      applyInstanceColor(typeIndex, brick, false);
    }
  }, [applyInstanceColor, bricks]);

  useLayoutEffect(() => {
    // Update the id -> index maps for stable O(1) lookups
    const idToIndex = idToIndexRef.current;
    idToIndex.clear();
    bricks.forEach((brick, index) => {
      idToIndex.set(brick.id, index);
    });

    BRICK_TYPES.forEach((type) => {
      const mesh = meshRefs.current[type];
      const typeBricks = bricks.filter((brick) => brick.type === type);
      const typeIndices = typeIndicesRef.current[type];
      bricksByTypeRef.current[type] = typeBricks;
      typeIndices.clear();
      if (!mesh) return;

      mesh.userData.brickType = type;
      mesh.count = typeBricks.length;
      typeBricks.forEach((brick, index) => {
        typeIndices.set(brick.id, index);
        tempObject.position.set(brick.position[0], brick.position[1], brick.position[2]);
        tempObject.rotation.set(0, 0, 0);
        tempObject.scale.set(1, 1, 1);
        tempObject.updateMatrix();
        mesh.setMatrixAt(index, tempObject.matrix);

        tempColor.set(getDamageColor(brick, false));
        mesh.setColorAt(index, tempColor);
      });

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) {
        mesh.instanceColor.needsUpdate = true;
      }
    });
  }, [bricks]);

  // Keep Rapier bodies aligned with the current brick list while avoiding
  // quadratic membership checks during removal.
  useLayoutEffect(() => {
    const world = getRapierWorld();
    if (!world) return;

    const previousIdSet = syncedBrickIds.current;
    const currentIdSet = new Set(bricks.map((b) => b.id));

    // Remove bricks that disappeared from state.
    for (const id of Array.from(previousIdSet)) {
      if (!currentIdSet.has(id)) {
        try {
          world.removeBrick(id);
          previousIdSet.delete(id);
        } catch {
          // ignore
        }
      }
    }

    // Add or refresh all current bricks. `addBrick` is idempotent and updates
    // existing transforms in the physics body manager.
    for (const b of bricks) {
      try {
        world.addBrick(b);
        previousIdSet.add(b.id);
      } catch {
        // ignore
      }
    }
  }, [bricks]);

  // Cleanup effect: Remove all physics bodies when the component unmounts
  useEffect(() => {
    const ids = syncedBrickIds.current;
    return () => {
      const world = getRapierWorld();
      if (!world) return;

      for (const id of ids) {
        try {
          world.removeBrick(id);
        } catch {
          // ignore
        }
      }
      ids.clear();
    };
  }, []);

  useLayoutEffect(() => {
    const hoveredId = hoveredBrickIdRef.current;
    if (!hoveredId) return;

    const nextIndex = idToIndexRef.current.get(hoveredId);
    if (nextIndex === undefined) {
      hoveredBrickIdRef.current = null;
      return;
    }

    const brick = bricks[nextIndex];
    const typeIndex = typeIndicesRef.current[brick.type].get(hoveredId);
    if (typeIndex !== undefined) {
      applyInstanceColor(typeIndex, brick, true);
    }
  }, [applyInstanceColor, bricks]);

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    BRICK_TYPES.forEach((type) => {
      if (type !== 'golden' && type !== 'explosive') return;
      const mesh = meshRefs.current[type];
      if (!mesh) return;
      const pulse =
        type === 'golden' ? 1 + Math.sin(time * 2) * 0.015 : 1 + Math.sin(time * 10) * 0.05;
      bricksByTypeRef.current[type].forEach((brick, index) => {
        tempObject.position.set(brick.position[0], brick.position[1], brick.position[2]);
        tempObject.rotation.set(0, 0, 0);
        tempObject.scale.setScalar(pulse);
        tempObject.updateMatrix();
        mesh.setMatrixAt(index, tempObject.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  });

  const handlePointerMove = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (event.instanceId === null || event.instanceId === undefined) {
        clearHoveredInstance();
        return;
      }

      const brickType = BRICK_TYPES.find((type) => type === event.object.userData.brickType);
      if (!brickType) {
        clearHoveredInstance();
        return;
      }

      const brick = getBrickFromInstance(bricksByTypeRef.current[brickType], event.instanceId);
      if (!brick) {
        clearHoveredInstance();
        return;
      }

      if (hoveredBrickIdRef.current === brick.id) {
        return;
      }

      clearHoveredInstance();
      applyInstanceColor(event.instanceId, brick, true);
      hoveredBrickIdRef.current = brick.id;
    },
    [applyInstanceColor, clearHoveredInstance]
  );

  const handlePointerOut = useCallback(() => {
    clearHoveredInstance();
  }, [clearHoveredInstance]);

  return {
    meshRefs,
    setMeshRef,
    handlePointerMove,
    handlePointerOut,
  };
};
