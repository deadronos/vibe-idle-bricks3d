import { BRICK_HALF_SIZE } from '../collision/constants';
import { ARENA_SIZE, MAX_BALL_COUNT } from '../../store/constants';
import type { Ball, Brick } from '../../store/types';
import type { RapierModule, RapierWorldRuntime, RapierBody, BallState, Vec3 } from './types';
import {
  maybeHandle,
  readTranslation,
  readLinvel,
  readRotation,
  readAngvel,
  safeApplyImpulse,
  safeApplyTorque,
} from './runtime-probes';

const BOUNDARY_HALF_THICKNESS = 0.25;

/**
 * Creates a body manager to handle Rapier bodies for balls and bricks.
 * Manages creation, removal, and state synchronization of physics bodies.
 *
 * @param {RapierModule} rapier - The Rapier module.
 * @param {RapierWorldRuntime} runtime - The Rapier world runtime.
 * @returns {Object} The body manager instance.
 */
export function createBodyManager(rapier: RapierModule, runtime: RapierWorldRuntime) {
  const boundaryColliders: unknown[] = [];
  const ballBodies = new Map<string, RapierBody | undefined>();
  const ballRadii = new Map<string, number>();
  const brickBodies = new Map<
    string,
    { body: RapierBody | undefined; size: { x: number; y: number; z: number } }
  >();
  // Map of runtime handles (body or collider handles) -> game entity info { type, id }
  const handleToEntity = new Map<unknown, { type: 'ball' | 'brick'; id: string }>();

  function addBoundary(
    halfExtents: [number, number, number],
    translation: [number, number, number]
  ) {
    const collider = rapier
      .ColliderDesc!.cuboid(...halfExtents)
      .setRestitution(1)
      .setFriction(0);
    collider.setTranslation(...translation);
    boundaryColliders.push(runtime.createCollider(collider));
  }

  const halfArena = [ARENA_SIZE.width / 2, ARENA_SIZE.height / 2, ARENA_SIZE.depth / 2] as const;

  addBoundary(
    [BOUNDARY_HALF_THICKNESS, halfArena[1], halfArena[2]],
    [-halfArena[0] - BOUNDARY_HALF_THICKNESS, 0, 0]
  );
  addBoundary(
    [BOUNDARY_HALF_THICKNESS, halfArena[1], halfArena[2]],
    [halfArena[0] + BOUNDARY_HALF_THICKNESS, 0, 0]
  );
  addBoundary(
    [halfArena[0], BOUNDARY_HALF_THICKNESS, halfArena[2]],
    [0, -halfArena[1] - BOUNDARY_HALF_THICKNESS, 0]
  );
  addBoundary(
    [halfArena[0], BOUNDARY_HALF_THICKNESS, halfArena[2]],
    [0, halfArena[1] + BOUNDARY_HALF_THICKNESS, 0]
  );
  addBoundary(
    [halfArena[0], halfArena[1], BOUNDARY_HALF_THICKNESS],
    [0, 0, -halfArena[2] - BOUNDARY_HALF_THICKNESS]
  );
  addBoundary(
    [halfArena[0], halfArena[1], BOUNDARY_HALF_THICKNESS],
    [0, 0, halfArena[2] + BOUNDARY_HALF_THICKNESS]
  );

  /**
   * Adds or updates a ball in the physics world.
   *
   * @param {Ball} b - The ball to add.
   */
  function addBall(b: Ball): boolean {
    if (ballBodies.has(b.id)) {
      // Update existing body's transform and velocity if possible
      const existing = ballBodies.get(b.id);
      try {
        const ex = existing ?? undefined;
        if (ex && typeof ex.setTranslationRaw === 'function') {
          ex.setTranslationRaw(b.position[0], b.position[1], b.position[2]);
        } else if (ex && typeof ex.setTranslation === 'function') {
          const setTranslation = ex.setTranslation as unknown as (
            translation: { x: number; y: number; z: number },
            wakeUp: boolean
          ) => unknown;
          setTranslation.call(
            ex,
            {
              x: b.position[0],
              y: b.position[1],
              z: b.position[2],
            },
            true
          );
        }
        if (ex && typeof ex.setLinvel === 'function') {
          const setLinvel = ex.setLinvel as unknown as (
            velocity: { x: number; y: number; z: number },
            wakeUp: boolean
          ) => unknown;
          setLinvel.call(
            ex,
            {
              x: b.velocity[0],
              y: b.velocity[1],
              z: b.velocity[2],
            },
            true
          );
        }
      } catch (e) {
        void e;
      }
      return true;
    }
    if (ballBodies.size >= MAX_BALL_COUNT) return false;

    const descBuilder = rapier.RigidBodyDesc!.dynamic();
    descBuilder.setTranslation(b.position[0], b.position[1], b.position[2]);
    if (typeof descBuilder.setLinvel === 'function') {
      descBuilder.setLinvel(b.velocity[0], b.velocity[1], b.velocity[2]);
    }
    if (typeof descBuilder.setCanSleep === 'function') {
      descBuilder.setCanSleep(false);
    }
    if (typeof descBuilder.setLinearDamping === 'function') {
      descBuilder.setLinearDamping(0);
    }
    if (typeof descBuilder.setCcdEnabled === 'function') {
      descBuilder.setCcdEnabled(true);
    }

    const body = runtime.createRigidBody(descBuilder) as RapierBody | undefined;

    const collider = rapier.ColliderDesc!.ball(b.radius).setRestitution(1).setFriction(0);
    // Compat builds generally accept the body object; some older builds require its handle.
    let createdCollider: unknown | undefined;
    try {
      createdCollider = runtime.createCollider(collider, body);
    } catch (e) {
      // Some builds may return a plain handle or throw — tolerate both styles.
      void e;
      try {
        const bAs = body as { handle?: unknown } | undefined;
        createdCollider = runtime.createCollider(collider, bAs?.handle ?? body);
      } catch (innerErr) {
        void innerErr;
        // ignore; collider is optional for the PoC step (we'll still be able to read transforms)
      }
    }

    // Attempt to capture runtime handles for mapping contact events back to game ids
    try {
      const bodyKey = maybeHandle(body);
      if (typeof bodyKey !== 'undefined' && bodyKey !== null)
        handleToEntity.set(bodyKey, { type: 'ball', id: b.id });
      const collKey = maybeHandle(createdCollider);
      if (typeof collKey !== 'undefined' && collKey !== null)
        handleToEntity.set(collKey, { type: 'ball', id: b.id });
    } catch {
      /* ignore */
    }

    ballBodies.set(b.id, body);
    ballRadii.set(b.id, b.radius);
    return true;
  }

  /**
   * Removes a ball from the physics world.
   *
   * @param {string} id - The ID of the ball to remove.
   */
  function removeBall(id: string) {
    if (!ballBodies.has(id)) return;
    const b = ballBodies.get(id);
    try {
      // World exposes removeRigidBody in several builds
      const bAs = b as { handle?: unknown } | undefined;
      const bodyKey = bAs?.handle ?? b;
      if (b && typeof runtime.removeRigidBody === 'function') {
        try {
          runtime.removeRigidBody(b);
        } catch {
          runtime.removeRigidBody(bodyKey);
        }
      }
      // remove potential mappings
      try {
        handleToEntity.delete(bodyKey);
      } catch {
        /* ignore */
      }
    } catch {
      // ignore
    }
    // Also remove any collider mappings that referenced this ball id
    for (const [h, info] of Array.from(handleToEntity.entries())) {
      if (info.type === 'ball' && info.id === id) handleToEntity.delete(h);
    }
    ballBodies.delete(id);
    ballRadii.delete(id);
  }

  /**
   * Adds or updates a brick in the physics world.
   *
   * @param {Brick} brick - The brick to add.
   */
  function addBrick(brick: Brick) {
    if (brickBodies.has(brick.id)) {
      // Update transform if available
      const info = brickBodies.get(brick.id);
      if (info) {
        try {
          const b = info.body;
          if (b && typeof b.setTranslation === 'function')
            b.setTranslation(brick.position[0], brick.position[1], brick.position[2]);
          else if (b && typeof b.setTranslationRaw === 'function')
            b.setTranslationRaw(brick.position[0], brick.position[1], brick.position[2]);
        } catch (e) {
          void e;
        }
      }
      return;
    }
    const descBuilder = rapier.RigidBodyDesc!.fixed();
    descBuilder.setTranslation(brick.position[0], brick.position[1], brick.position[2]);
    const body = runtime.createRigidBody(descBuilder) as RapierBody | undefined;

    const halfX = BRICK_HALF_SIZE.x;
    const halfY = BRICK_HALF_SIZE.y;
    const halfZ = BRICK_HALF_SIZE.z;

    const collider = rapier
      .ColliderDesc!.cuboid(halfX, halfY, halfZ)
      .setRestitution(1)
      .setFriction(0);

    let createdCollider: unknown | undefined;
    try {
      createdCollider = runtime.createCollider(collider, body);
    } catch (e) {
      void e;
      try {
        const bAs = body as { handle?: unknown } | undefined;
        createdCollider = runtime.createCollider(collider, bAs?.handle ?? body);
      } catch (innerErr) {
        void innerErr;
      }
    }

    // Capture runtime handles for mapping
    try {
      const bodyKey = maybeHandle(body);
      if (typeof bodyKey !== 'undefined' && bodyKey !== null)
        handleToEntity.set(bodyKey, { type: 'brick', id: brick.id });
      const collKey = maybeHandle(createdCollider);
      if (typeof collKey !== 'undefined' && collKey !== null)
        handleToEntity.set(collKey, { type: 'brick', id: brick.id });
    } catch {
      /* ignore */
    }

    brickBodies.set(brick.id, { body, size: { x: halfX * 2, y: halfY * 2, z: halfZ * 2 } });
  }

  /**
   * Removes a brick from the physics world.
   *
   * @param {string} id - The ID of the brick to remove.
   */
  function removeBrick(id: string) {
    const info = brickBodies.get(id);
    if (!info) return;
    try {
      const bAs = info.body as { handle?: unknown } | undefined;
      const bodyKey = bAs?.handle ?? info.body;
      if (typeof runtime.removeRigidBody === 'function') {
        try {
          runtime.removeRigidBody(info.body);
        } catch {
          runtime.removeRigidBody(bodyKey);
        }
      }
      try {
        handleToEntity.delete(bodyKey);
      } catch {
        /* ignore */
      }
    } catch (e) {
      void e;
    }
    for (const [h, entry] of Array.from(handleToEntity.entries())) {
      if (entry.type === 'brick' && entry.id === id) handleToEntity.delete(h);
    }
    brickBodies.delete(id);
  }

  /**
   * Retrieves the current state of all balls in the simulation.
   *
   * @returns {BallState[]} List of ball states.
   */
  function getBallStates(): BallState[] {
    const out: BallState[] = [];
    for (const [id, body] of ballBodies.entries()) {
      try {
        if (!body) {
          out.push({
            id,
            position: [0, 0, 0],
            velocity: [0, 0, 0],
            radius: ballRadii.get(id) ?? 0.25,
            rotation: [0, 0, 0, 1],
            angularVelocity: [0, 0, 0],
          });
          continue;
        }

        const pos = readTranslation(body);
        const vel = readLinvel(body);
        const rot = readRotation(body);
        const ang = readAngvel(body);

        out.push({
          id,
          position: pos,
          velocity: vel,
          radius: ballRadii.get(id) ?? 0.25,
          rotation: rot,
          angularVelocity: ang,
        });
      } catch (e) {
        void e;
        out.push({
          id,
          position: [0, 0, 0],
          velocity: [0, 0, 0],
          radius: ballRadii.get(id) ?? 0.25,
          rotation: [0, 0, 0, 1],
          angularVelocity: [0, 0, 0],
        });
      }
    }
    return out;
  }

  /**
   * Applies an impulse to a ball.
   *
   * @param {string} id - The ID of the ball.
   * @param {Vec3} impulse - The impulse vector.
   * @param {Vec3} [point] - The point of application (optional).
   * @returns {boolean} True if successful, false otherwise.
   */
  function applyImpulseToBall(id: string, impulse: Vec3, point?: Vec3): boolean {
    const b = ballBodies.get(id);
    if (!b) return false;
    return safeApplyImpulse(b, impulse, point);
  }

  /**
   * Applies torque to a ball.
   *
   * @param {string} id - The ID of the ball.
   * @param {Vec3} torque - The torque vector.
   * @returns {boolean} True if successful, false otherwise.
   */
  function applyTorqueToBall(id: string, torque: Vec3): boolean {
    const b = ballBodies.get(id);
    if (!b) return false;
    return safeApplyTorque(b, torque);
  }

  /**
   * Normalizes every live ball's linear velocity magnitude to `targetSpeed` (units/sec)
   * while preserving its 3D travel direction, and clamps out-of-bounds drift back inside the arena.
   */
  function normalizeBallSpeeds(targetSpeed: number) {
    if (!Number.isFinite(targetSpeed) || targetSpeed <= 0) return;

    for (const [id, body] of ballBodies.entries()) {
      if (!body || typeof body.setLinvel !== 'function') continue;
      try {
        const vel = readLinvel(body);
        const speed = Math.hypot(vel[0], vel[1], vel[2]);
        let vx: number;
        let vy: number;
        let vz: number;
        if (!Number.isFinite(speed) || speed < 1e-4) {
          // Recover from a stalled/zero velocity with a gentle upward diagonal launch.
          vx = targetSpeed * 0.4;
          vy = targetSpeed * 0.8;
          vz = targetSpeed * 0.4472;
        } else if (Math.abs(speed - targetSpeed) / targetSpeed > 1e-3) {
          const scale = targetSpeed / speed;
          vx = vel[0] * scale;
          vy = vel[1] * scale;
          vz = vel[2] * scale;
        } else {
          vx = vel[0];
          vy = vel[1];
          vz = vel[2];
        }

        if (vx !== vel[0] || vy !== vel[1] || vz !== vel[2]) {
          const setLinvel = body.setLinvel as unknown as (
            velocity: { x: number; y: number; z: number },
            wakeUp: boolean
          ) => unknown;
          setLinvel.call(body, { x: vx, y: vy, z: vz }, true);
        }

        // Guard against numerical tunneling outside the arena box.
        const radius = ballRadii.get(id) ?? 0.3;
        const pos = readTranslation(body);
        const limitX = halfArena[0] - radius;
        const limitY = halfArena[1] - radius;
        const limitZ = halfArena[2] - radius;
        const clampedX = Math.max(-limitX, Math.min(limitX, pos[0]));
        const clampedY = Math.max(-limitY, Math.min(limitY, pos[1]));
        const clampedZ = Math.max(-limitZ, Math.min(limitZ, pos[2]));
        if (clampedX !== pos[0] || clampedY !== pos[1] || clampedZ !== pos[2]) {
          if (typeof body.setTranslation === 'function') {
            const setTranslation = body.setTranslation as unknown as (
              translation: { x: number; y: number; z: number },
              wakeUp: boolean
            ) => unknown;
            setTranslation.call(body, { x: clampedX, y: clampedY, z: clampedZ }, true);
          } else if (typeof body.setTranslationRaw === 'function') {
            body.setTranslationRaw(clampedX, clampedY, clampedZ);
          }
        }
      } catch {
        // best-effort; ignore mock bodies with incompatible signatures
      }
    }
  }

  /**
   * Cleans up all managed bodies and mappings.
   */
  function destroy() {
    for (const collider of boundaryColliders) {
      try {
        runtime.removeCollider?.(collider, false);
      } catch {
        // The containing world is freed immediately after this manager is destroyed.
      }
    }
    boundaryColliders.length = 0;
    ballBodies.clear();
    ballRadii.clear();
    brickBodies.clear();
    handleToEntity.clear();
  }

  return {
    boundaryColliders,
    ballBodies,
    brickBodies,
    handleToEntity,
    addBall,
    removeBall,
    addBrick,
    removeBrick,
    getBallStates,
    normalizeBallSpeeds,
    applyImpulseToBall,
    applyTorqueToBall,
    destroy,
  };
}
