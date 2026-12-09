import { createBodyManager } from './body-management';
import { parseRuntimeEvents } from './contact-parsing';
import { detectOverlaps } from './overlap-detector';
import type {
  RapierModule,
  RapierWorldRuntime,
  RapierWorld,
  ContactEvent,
  BallState,
  Vec3,
} from './types';

export type { RapierModule, RapierWorld, ContactEvent, BallState, Vec3 };

export const RAPIER_FIXED_TIMESTEP = 1 / 120;
export const RAPIER_MAX_SUBSTEPS = 8;

const ACCUMULATOR_EPSILON = 1e-10;

/**
 * Creates a new Rapier physics world.
 *
 * @param {unknown} rapierParam - The loaded Rapier module.
 * @param {Object} [gravity] - The gravity vector.
 * @param {number} [gravity.x=0] - X component.
 * @param {number} [gravity.y=0] - Y component.
 * @param {number} [gravity.z=0] - Z component.
 * @returns {RapierWorld} A wrapper around the physics world.
 * @throws {Error} If world initialization fails.
 */
export function createWorld(rapierParam: unknown, gravity = { x: 0, y: 0, z: 0 }): RapierWorld {
  const rapier = rapierParam as RapierModule;
  let world: RapierWorldRuntime | undefined;
  try {
    world = new rapier.World(gravity);
  } catch (err) {
    // Re-throw with additional context so tests/consumers can decide fallback behaviour.
    throw new Error(
      `Failed to create Rapier World — runtime may not be initialized or WASM failed to load: ${(err as Error).message}`,
      { cause: err }
    );
  }

  if (!world) throw new Error('Failed to initialize Rapier world');
  const runtime = world as RapierWorldRuntime;
  runtime.timestep = RAPIER_FIXED_TIMESTEP;
  let accumulator = 0;
  const pendingContactEvents: ContactEvent[] = [];
  const pendingContactKeys = new Set<string>();

  const bodyManager = createBodyManager(rapier, runtime);

  function collectContactEvents() {
    const runtimeEvents = parseRuntimeEvents(runtime, bodyManager.handleToEntity);
    const events =
      runtimeEvents.length > 0
        ? runtimeEvents
        : detectOverlaps(bodyManager.getBallStates(), bodyManager.brickBodies);

    for (const event of events) {
      const key = `${event.ballId}\0${event.brickId}`;
      if (pendingContactKeys.has(key)) continue;
      pendingContactKeys.add(key);
      pendingContactEvents.push(event);
    }
  }

  function resetAccumulator() {
    accumulator = 0;
    pendingContactEvents.length = 0;
    pendingContactKeys.clear();
  }

  function step(dt = RAPIER_FIXED_TIMESTEP) {
    if (!Number.isFinite(dt) || dt <= 0 || typeof runtime.step !== 'function') return;

    accumulator += Math.min(dt, RAPIER_FIXED_TIMESTEP * RAPIER_MAX_SUBSTEPS);

    let substeps = 0;
    while (
      accumulator + ACCUMULATOR_EPSILON >= RAPIER_FIXED_TIMESTEP &&
      substeps < RAPIER_MAX_SUBSTEPS
    ) {
      runtime.step();
      collectContactEvents();
      accumulator = Math.max(0, accumulator - RAPIER_FIXED_TIMESTEP);
      substeps += 1;
    }

    if (substeps === RAPIER_MAX_SUBSTEPS) accumulator = 0;
  }

  function drainContactEvents() {
    collectContactEvents();
    const events = pendingContactEvents.splice(0);
    pendingContactKeys.clear();
    return events;
  }

  function destroy() {
    // Best-effort cleanup; libs may or may not expose explicit disposers.
    pendingContactEvents.length = 0;
    pendingContactKeys.clear();
    bodyManager.destroy();
    try {
      if (typeof runtime.free === 'function') runtime.free();
    } catch {
      // ignore
    }
  }

  return {
    addBall: bodyManager.addBall,
    removeBall: bodyManager.removeBall,
    addBrick: bodyManager.addBrick,
    removeBrick: bodyManager.removeBrick,
    step,
    resetAccumulator,
    drainContactEvents,
    getBallStates: bodyManager.getBallStates,
    normalizeBallSpeeds: bodyManager.normalizeBallSpeeds,
    applyImpulseToBall: bodyManager.applyImpulseToBall,
    applyTorqueToBall: bodyManager.applyTorqueToBall,
    destroy,
  };
}
