import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SimInput } from '../engine/multithread/kernel';

class MockWorker {
  static instances: MockWorker[] = [];

  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();

  constructor() {
    MockWorker.instances.push(this);
  }
}

const input: SimInput = {
  count: 0,
  delta: 1 / 60,
  arena: { width: 20, height: 20, depth: 20 },
  positions: new Float32Array(0),
  velocities: new Float32Array(0),
  radii: new Float32Array(0),
  ids: [],
  damages: new Float32Array(0),
  bricks: [],
};

describe('multithread runtime', () => {
  beforeEach(() => {
    MockWorker.instances = [];
    vi.stubGlobal('Worker', MockWorker);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('runs jobs in one dedicated module worker and returns completed results', async () => {
    const runtime = await import('../engine/multithread/runtime');
    const result = {
      positions: new Float32Array(0),
      velocities: new Float32Array(0),
      hitBrickIds: [],
    };

    runtime.tickSimulation(input);
    runtime.ensureRuntime(2);

    expect(MockWorker.instances).toHaveLength(1);
    const worker = MockWorker.instances[0];
    expect(worker.postMessage).toHaveBeenCalledWith(input);

    worker.onmessage?.({ data: { ok: true, value: result } } as MessageEvent);

    expect(runtime.takePendingResult()).toBe(result);
    expect(runtime.isRuntimeUsable()).toBe(true);
    runtime.destroyRuntime();
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('disables retries after a worker ReferenceError', async () => {
    const runtime = await import('../engine/multithread/runtime');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    runtime.tickSimulation(input);
    const worker = MockWorker.instances[0];
    worker.onerror?.(
      new ErrorEvent('error', {
        error: new ReferenceError('stepBallFrame is not defined'),
        message: 'stepBallFrame is not defined',
      })
    );

    runtime.tickSimulation(input);
    runtime.tickSimulation(input);

    expect(runtime.isRuntimeUsable()).toBe(false);
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(worker.postMessage).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('disables retries when the worker reports a job error', async () => {
    const runtime = await import('../engine/multithread/runtime');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    runtime.tickSimulation(input);
    const worker = MockWorker.instances[0];
    worker.onmessage?.({
      data: { ok: false, error: { message: 'stepBallFrame is not defined' } },
    } as MessageEvent);

    runtime.tickSimulation(input);

    expect(runtime.isRuntimeUsable()).toBe(false);
    expect(worker.postMessage).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('falls back when a worker cannot be created', async () => {
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Worker unavailable');
        }
      }
    );
    const runtime = await import('../engine/multithread/runtime');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    runtime.tickSimulation(input);
    runtime.tickSimulation(input);

    expect(runtime.isRuntimeUsable()).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
