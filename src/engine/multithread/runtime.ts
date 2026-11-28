import type { SimInput, SimResult } from './kernel';
import type { ArenaSize } from '../collision';
import type { Ball, Brick } from '../../store/types';

let runtimeReady = false;
let jobInFlight = false;
let pendingResult: SimResult | null = null;
let runtimeDisabled = false;
let worker: Worker | null = null;

const SAB_AVAILABLE =
  typeof SharedArrayBuffer !== 'undefined' &&
  'crossOriginIsolated' in globalThis &&
  globalThis.crossOriginIsolated === true;

/** Whether SharedArrayBuffer + crossOriginIsolated are available. */
export const supportsSharedArrayBuffer = SAB_AVAILABLE;

// Optional SAB-based runtime for zero-copy updates
import sabRuntime from './sabRuntime';

export function ensureSABRuntime(capacity?: number, ringSize?: number) {
  return sabRuntime.ensure(capacity, ringSize);
}

export function submitSABJob(balls: Ball[], delta: number, arena: ArenaSize) {
  return sabRuntime.submitJobIfIdle(balls, delta, arena);
}

export function takeSABResult() {
  return sabRuntime.takeResultIfReady();
}

export function updateSABBricks(bricks: Brick[]) {
  return sabRuntime.updateBricks(bricks);
}

export function destroySABRuntime() {
  return sabRuntime.destroy();
}

function disableRuntime(message: string, err: unknown) {
  runtimeDisabled = true;
  runtimeReady = false;
  jobInFlight = false;
  pendingResult = null;
  worker?.terminate();
  worker = null;
  console.warn(`[multithread/runtime] ${message} - disabling runtime`, err);
}

/** Initialize one dedicated module worker (idempotent). */
export function ensureRuntime(_maxWorkers?: number) {
  if (runtimeDisabled || runtimeReady) return;

  try {
    const currentWorker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });

    currentWorker.onmessage = (
      event: MessageEvent<{ ok: boolean; value?: SimResult; error?: unknown }>
    ) => {
      if (worker !== currentWorker) return;
      jobInFlight = false;

      if (!event.data.ok) {
        disableRuntime('worker job failed', event.data.error);
        return;
      }

      pendingResult = event.data.value ?? null;
    };

    currentWorker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      if (worker === currentWorker) {
        disableRuntime('worker failed', event.error ?? event.message);
      }
    };

    worker = currentWorker;
    runtimeReady = true;
  } catch (err) {
    disableRuntime('failed to initialize worker', err);
  }
}

/** Non-blocking tick: starts a worker job if none is in flight. */
export function tickSimulation(input: SimInput) {
  if (runtimeDisabled) return;
  ensureRuntime();
  if (!runtimeReady || jobInFlight || !worker) return;

  try {
    jobInFlight = true;
    worker.postMessage(input);
  } catch (err) {
    disableRuntime('failed to submit worker job', err);
  }
}

/** Retrieve and clear any pending simulation result. */
export function takePendingResult(): SimResult | null {
  const r = pendingResult;
  pendingResult = null;
  return r;
}

/** Destroy/disable the runtime (best-effort). */
export function destroyRuntime() {
  try {
    worker?.terminate();
  } catch {
    /* ignore */
  }

  worker = null;
  runtimeReady = false;
  jobInFlight = false;
  pendingResult = null;
  runtimeDisabled = false;
}

/** Returns true if the runtime appears usable. */
export function isRuntimeUsable(): boolean {
  return !runtimeDisabled && runtimeReady;
}

export default {
  ensureRuntime,
  tickSimulation,
  takePendingResult,
  destroyRuntime,
  isRuntimeUsable,
  supportsSharedArrayBuffer,
  // SAB helpers
  ensureSABRuntime,
  submitSABJob,
  takeSABResult,
  updateSABBricks,
  destroySABRuntime,
};
