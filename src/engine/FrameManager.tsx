import { useCallback, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Ball } from '../store/types';
import { useGameStore, ARENA_SIZE } from '../store/gameStore';
import { stepBallFrame } from './collision';
import type { RapierWorld, BallState, ContactEvent } from './rapier/rapierWorld';
import { handleContact } from '../systems/brickBehaviors';
import {
  calculateDamage,
  createFallbackContactEvent,
  applyFrameHits,
  getBallCritChance,
  getCritMultiplier,
  type HitResult,
} from './physics/utils';

/**
 * Store ball velocities are authored in units per 60 Hz frame (see `stepBallFrame` in
 * `collision.ts`, which multiplies by `clampDelta(delta) * 60`). Rapier linear velocities
 * are in units per second, so convert at the FrameManager <-> Rapier boundary.
 */
const RAPIER_VELOCITY_SCALE = 60;
const MIN_RAPIER_SPEED_SQ = 1e-8;

const toRapierBall = (ball: Ball): Ball => ({
  ...ball,
  velocity: [
    ball.velocity[0] * RAPIER_VELOCITY_SCALE,
    ball.velocity[1] * RAPIER_VELOCITY_SCALE,
    ball.velocity[2] * RAPIER_VELOCITY_SCALE,
  ],
});

const fromRapierVelocity = (
  velocity: [number, number, number],
  fallback: [number, number, number]
): [number, number, number] => {
  const speedSq = velocity[0] * velocity[0] + velocity[1] * velocity[1] + velocity[2] * velocity[2];
  if (!Number.isFinite(speedSq) || speedSq <= MIN_RAPIER_SPEED_SQ) {
    return fallback;
  }
  return [
    velocity[0] / RAPIER_VELOCITY_SCALE,
    velocity[1] / RAPIER_VELOCITY_SCALE,
    velocity[2] / RAPIER_VELOCITY_SCALE,
  ];
};

/**
 * Component that manages the game loop and physics simulation.
 * Handles both the legacy collision system and the Rapier physics engine.
 * Synchronizes physics state with the Zustand store.
 *
 * @returns {null} This component does not render anything.
 */
export function FrameManager() {
  const isPaused = useGameStore((state) => state.isPaused);
  const useRapierPhysics = useGameStore((state) => state.useRapierPhysics);
  const tryProcessBallSpawnQueue = useGameStore((state) => state.tryProcessBallSpawnQueue);
  const resetCombo = useGameStore((state) => state.resetCombo);

  // Refs for multithreaded runtime
  const mtRuntimeRef = useRef<typeof import('./multithread/runtime').default | null>(null);
  const hasLoggedMultithreadError = useRef(false);
  const lastBallSyncRef = useRef(0);

  // Refs for Rapier runtime when enabled (dynamically imported on demand)
  const rapierSystemRef = useRef<
    typeof import('./rapier/RapierPhysicsSystem').RapierPhysicsSystem | null
  >(null);
  const rapierWorldRef = useRef<RapierWorld | null>(null);
  const rapierInitRef = useRef<Promise<RapierWorld> | null>(null);
  const rapierGenerationRef = useRef(0);
  const regBallIds = useRef<Set<string>>(new Set());
  const regBrickIds = useRef<Set<string>>(new Set());

  const teardownRapier = useCallback(() => {
    rapierGenerationRef.current += 1;
    try {
      rapierSystemRef.current?.destroy();
    } catch (e) {
      void e;
    }
    if (useGameStore.getState().rapierLoading) {
      useGameStore.setState({ rapierLoading: false });
    }
    rapierWorldRef.current = null;
    regBallIds.current.clear();
    regBrickIds.current.clear();
    lastBallSyncRef.current = 0;
  }, []);

  useEffect(() => {
    if (!useRapierPhysics) teardownRapier();
  }, [teardownRapier, useRapierPhysics]);

  useEffect(() => {
    if (isPaused) rapierWorldRef.current?.resetAccumulator?.();
  }, [isPaused]);

  useEffect(() => {
    // Lazy-load the multithread runtime once on mount
    import('./multithread/runtime')
      .then((m) => {
        mtRuntimeRef.current = m.default;
      })
      .catch((err) => {
        if (!hasLoggedMultithreadError.current) {
          console.warn('[FrameManager] failed to load multithread runtime', err);
          hasLoggedMultithreadError.current = true;
        }
      });

    // Clean up rapier resources on unmount
    return () => {
      try {
        mtRuntimeRef.current?.destroySABRuntime?.();
        mtRuntimeRef.current?.destroyRuntime?.();
      } catch (e) {
        void e;
      }
      mtRuntimeRef.current = null;
      teardownRapier();
    };
  }, [teardownRapier]);

  useFrame((_, delta) => {
    if (isPaused) return;

    // Process ball spawn queue (for gradual spawning on reload)
    tryProcessBallSpawnQueue();

    // Check combo timeout (3 seconds)
    const { lastHitTime, comboCount } = useGameStore.getState();
    if (comboCount > 0 && Date.now() - lastHitTime > 3000) {
      resetCombo();
    }

    const state = useGameStore.getState();
    const { balls, bricks, useRapierPhysics } = state;
    if (!balls.length) return;

    if (useRapierPhysics) {
      // Initialize Rapier lazily if toggle was enabled but not initialized yet
      if (!rapierWorldRef.current && !rapierInitRef.current) {
        const generation = rapierGenerationRef.current;
        try {
          useGameStore.setState({ rapierLoading: true, rapierInitError: null });
        } catch {
          /* ignore */
        }
        const initialization = import('./rapier/RapierPhysicsSystem').then(
          async ({ RapierPhysicsSystem }) => {
            rapierSystemRef.current = RapierPhysicsSystem;
            return RapierPhysicsSystem.init();
          }
        );
        rapierInitRef.current = initialization;
        initialization
          .then((w) => {
            if (
              generation !== rapierGenerationRef.current ||
              !useGameStore.getState().useRapierPhysics
            ) {
              if (rapierSystemRef.current?.getWorld() === w) {
                rapierSystemRef.current.destroy();
              }
              try {
                useGameStore.setState({ rapierLoading: false });
              } catch {
                /* ignore */
              }
              return;
            }

            try {
              rapierWorldRef.current = w;
              try {
                useGameStore.setState({
                  rapierActive: true,
                  rapierLoading: false,
                  rapierInitError: null,
                });
              } catch {
                /* ignore */
              }

              // FrameManager owns all Rapier brick and ball registration.
              const current = useGameStore.getState();
              for (const b of current.bricks) {
                try {
                  w.addBrick(b);
                  regBrickIds.current.add(b.id);
                } catch (e) {
                  void e;
                }
              }

              for (const b of current.balls) {
                try {
                  if (w.addBall(toRapierBall(b)) !== false) regBallIds.current.add(b.id);
                } catch (e) {
                  void e;
                }
              }
            } catch (err) {
              if (generation === rapierGenerationRef.current) {
                try {
                  useGameStore.setState({
                    useRapierPhysics: false,
                    rapierActive: false,
                    rapierLoading: false,
                    rapierInitError: (err as Error).message,
                  });
                } catch {
                  /* ignore */
                }
              }
            }
          })
          .catch((err) => {
            if (generation === rapierGenerationRef.current) {
              const current = useGameStore.getState();
              if (!current.rapierInitError || current.rapierLoading) {
                try {
                  useGameStore.setState({
                    useRapierPhysics: false,
                    rapierActive: false,
                    rapierLoading: false,
                    rapierInitError:
                      current.rapierInitError ?? (err instanceof Error ? err.message : String(err)),
                  });
                } catch {
                  /* ignore */
                }
              }
            }
          })
          .finally(() => {
            if (rapierInitRef.current === initialization) rapierInitRef.current = null;
          });
      }

      const w = rapierWorldRef.current;
      if (w) {
        const ballIds = new Set(balls.map((b) => b.id));

        // Free stale physics capacity before registering replacement balls.
        for (const id of Array.from(regBallIds.current)) {
          if (!ballIds.has(id)) {
            try {
              w.removeBall(id);
              regBallIds.current.delete(id);
            } catch (e) {
              void e;
            }
          }
        }

        for (const b of balls) {
          if (!regBallIds.current.has(b.id)) {
            try {
              if (w.addBall(toRapierBall(b)) !== false) regBallIds.current.add(b.id);
            } catch (e) {
              void e;
            }
          }
        }

        // Sync bricks similarly
        const brickIds = new Set(bricks.map((b) => b.id));
        for (const br of bricks) {
          if (!regBrickIds.current.has(br.id)) {
            try {
              w.addBrick(br);
            } catch (e) {
              void e;
            }
            regBrickIds.current.add(br.id);
          }
        }

        for (const id of Array.from(regBrickIds.current)) {
          if (!brickIds.has(id)) {
            try {
              w.removeBrick(id);
            } catch (e) {
              void e;
            }
            regBrickIds.current.delete(id);
          }
        }

        // Step the world
        w.step(delta);

        // Drain events and forward to the store; also notify behavior hooks.
        const events = w.drainContactEvents();
        if (events.length > 0) {
          const { critChance, prestigePerks } = useGameStore.getState();
          const critMultiplier = getCritMultiplier(prestigePerks);
          const hitsForStore: HitResult[] = [];

          for (const e of events) {
            const by = balls.find((x) => x.id === e.ballId);
            const baseDamage = by ? by.damage : 1;
            const damage = calculateDamage(
              baseDamage,
              getBallCritChance(critChance || 0, by?.type),
              critMultiplier
            );

            hitsForStore.push({
              brickId: e.brickId,
              damage,
              critical: damage > baseDamage,
              ballType: by?.type,
            });

            // Impulse application (Rapier specific)
            const point = e.point ?? (by ? by.position : [0, 0, 0]);
            const relVel = e.relativeVelocity ?? (by ? by.velocity : [0, 0, 0]);
            const normal =
              e.normal ??
              (() => {
                const rv = relVel;
                const speed = Math.sqrt(rv[0] * rv[0] + rv[1] * rv[1] + rv[2] * rv[2]);
                return speed > 1e-6 ? [rv[0] / speed, rv[1] / speed, rv[2] / speed] : [0, 0, 1];
              })();
            const impulse = e.impulse ?? baseDamage;

            try {
              const impVec: [number, number, number] = [
                normal[0] * (impulse as number),
                normal[1] * (impulse as number),
                normal[2] * (impulse as number),
              ];
              rapierSystemRef.current?.applyImpulse(
                e.ballId,
                impVec as [number, number, number],
                point as [number, number, number]
              );
            } catch {
              /* ignore */
            }
          }

          // Use shared application logic
          applyFrameHits(hitsForStore, events, {
            applyHits: useGameStore.getState().applyHits,
            handleContact,
          });
        }

        // Read back ball states and update store so UI/legacy consumers stay consistent
        try {
          const states: BallState[] = w.getBallStates();
          if (states && states.length) {
            const next: Ball[] = balls.map((b) => {
              const s = states.find((x) => x.id === b.id);
              if (!s) return b;

              return {
                ...b,
                position: [s.position[0], s.position[1], s.position[2]] as [number, number, number],
                velocity: fromRapierVelocity(s.velocity, b.velocity),
              };
            });

            const now = Date.now();
            if (balls.length !== next.length || now - lastBallSyncRef.current > 100) {
              useGameStore.setState({ balls: next });
              lastBallSyncRef.current = now;
            }
          }
        } catch {
          // best-effort; ignore transform reading errors
        }
      }

      return;
    }

    const { critChance, prestigePerks } = useGameStore.getState();
    const critMultiplier = getCritMultiplier(prestigePerks);

    // Helper to process results
    const applySimulationResult = (result: {
      positions: Float32Array;
      velocities: Float32Array;
      hitBrickIds?: readonly (string | null)[];
      hitIndices?: Int32Array;
    }) => {
      const hits: HitResult[] = [];
      const contactInfos: ContactEvent[] = [];

      const next: typeof balls = balls.map((b, i) => {
        const off = i * 3;
        const nextPosition: [number, number, number] = [
          result.positions[off],
          result.positions[off + 1],
          result.positions[off + 2],
        ];
        const nextVelocity: [number, number, number] = [
          result.velocities[off],
          result.velocities[off + 1],
          result.velocities[off + 2],
        ];

        let hitBrickId: string | null = null;
        if (result.hitBrickIds) {
          hitBrickId = result.hitBrickIds[i];
        } else if (result.hitIndices) {
          const hitIdx = result.hitIndices[i];
          if (hitIdx >= 0) {
            hitBrickId = bricks[hitIdx]?.id || null;
          }
        }

        if (hitBrickId) {
          const damage = calculateDamage(
            b.damage,
            getBallCritChance(critChance || 0, b.type),
            critMultiplier
          );
          hits.push({
            brickId: hitBrickId,
            damage,
            critical: damage > b.damage,
            ballType: b.type,
          });
          contactInfos.push(createFallbackContactEvent(b, hitBrickId, nextPosition, b.velocity));
        }

        return {
          ...b,
          position: nextPosition,
          velocity: nextVelocity,
        };
      });

      applyFrameHits(hits, contactInfos, {
        applyHits: useGameStore.getState().applyHits,
        handleContact,
      });

      useGameStore.setState({ balls: next });
    };

    // Use a dedicated worker when available, applying the previous completed result.
    // Only prepare transfer buffers after the runtime is usable so fallback frames do not allocate them.
    try {
      const mt = mtRuntimeRef.current;
      if (mt) {
        mt.ensureRuntime();

        if (mt.isRuntimeUsable()) {
          // Preferred path: SharedArrayBuffer + Atomics (zero-copy) if available and explicitly enabled
          const sabEnabledEnv = Boolean(import.meta.env?.VITE_ENABLE_SAB);
          const sabEnabledSetting = Boolean(state.settings?.enableSABPhysics);
          const sabEnabled = sabEnabledEnv && sabEnabledSetting;

          if (sabEnabled && mt.supportsSharedArrayBuffer && mt.ensureSABRuntime) {
            mt.ensureSABRuntime(Math.max(64, balls.length));
            mt.updateSABBricks?.(bricks);
            mt.submitSABJob?.(balls, delta, ARENA_SIZE);

            const r = mt.takeSABResult();
            if (r) applySimulationResult(r);
            return;
          }

          const count = balls.length;
          const positions = new Float32Array(count * 3);
          const velocitiesArr = new Float32Array(count * 3);
          const radiiArr = new Float32Array(count);
          const damagesArr = new Float32Array(count);
          const ids: string[] = Array.from({ length: count });

          for (let i = 0; i < count; i++) {
            const b = balls[i];
            const off = i * 3;
            positions[off] = b.position[0];
            positions[off + 1] = b.position[1];
            positions[off + 2] = b.position[2];

            velocitiesArr[off] = b.velocity[0];
            velocitiesArr[off + 1] = b.velocity[1];
            velocitiesArr[off + 2] = b.velocity[2];

            radiiArr[i] = b.radius;
            damagesArr[i] = b.damage;
            ids[i] = b.id;
          }

          mt.tickSimulation({
            count,
            delta,
            arena: ARENA_SIZE,
            positions,
            velocities: velocitiesArr,
            radii: radiiArr,
            ids,
            damages: damagesArr,
            bricks,
          });

          const res = mt.takePendingResult();
          if (res) applySimulationResult(res);
          return;
        }
      }
    } catch (err) {
      if (!hasLoggedMultithreadError.current) {
        console.warn('[FrameManager] multithread runtime unavailable — falling back', err);
        hasLoggedMultithreadError.current = true;
      }
    }

    // Fallback: single-threaded simulation (original behaviour)
    const hits: HitResult[] = [];
    const contactInfos: ContactEvent[] = [];

    const nextBalls = balls.map((ball) => {
      const { nextPosition, nextVelocity, hitBrickId } = stepBallFrame(
        ball,
        delta,
        ARENA_SIZE,
        bricks
      );

      if (hitBrickId) {
        const damage = calculateDamage(
          ball.damage,
          getBallCritChance(critChance || 0, ball.type),
          critMultiplier
        );
        hits.push({
          brickId: hitBrickId,
          damage,
          critical: damage > ball.damage,
          ballType: ball.type,
        });
        contactInfos.push(
          createFallbackContactEvent(
            ball,
            hitBrickId,
            [nextPosition[0], nextPosition[1], nextPosition[2]] as [number, number, number],
            ball.velocity
          )
        );
      }

      return {
        ...ball,
        position: nextPosition,
        velocity: nextVelocity,
      };
    });

    applyFrameHits(hits, contactInfos, {
      applyHits: useGameStore.getState().applyHits,
      handleContact,
    });

    useGameStore.setState({ balls: nextBalls });
  });

  return null;
}
