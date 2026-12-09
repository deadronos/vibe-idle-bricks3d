import { act } from '@testing-library/react';
import { advance, createRoot, extend, type RootState } from '@react-three/fiber';
import * as THREE from 'three';

extend(THREE as unknown as Parameters<typeof extend>[0]);
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Arena } from '../../components/Arena';
import { BallsInstanced } from '../../components/BallsInstanced';
import { BricksInstanced } from '../../components/bricks/BricksInstanced';
import { BRICK_TYPES } from '../../components/bricks/useInstancedBricks';
import { ParticleSystem } from '../../components/effects/ParticleSystem';
import {
  GEOMETRIC_BACKGROUND_DRAW_CALL_BUDGET,
  GeometricBackground,
} from '../../components/GeometricBackground';
import { Lighting } from '../../components/GameScene/Lighting';
import { getRenderingOptions } from '../../components/GameScene/utils';
import { buildInitialState, useGameStore } from '../../store/gameStore';
import type { Ball, Brick, BrickType } from '../../store/types';
import { effectBus } from '../../systems/EffectEventBus';
import { createHeadlessRenderer, type HeadlessWebGLContextResult } from './headlessWebglDriver';

const BRICK_COLORS: Record<BrickType, string> = {
  normal: '#4ECDC4',
  golden: '#FFD700',
  armor: '#B0C4DE',
  explosive: '#FF4500',
  boss: '#8A2BE2',
};

function makeBricks(countPerType = 4): Brick[] {
  const bricks: Brick[] = [];
  let idx = 0;
  for (const type of BRICK_TYPES) {
    for (let i = 0; i < countPerType; i += 1) {
      bricks.push({
        id: `brick-${type}-${i}`,
        position: [(idx % 6) * 2 - 5, Math.floor(idx / 6) * 1.2 - 2, -2],
        health: 10,
        maxHealth: 10,
        color: BRICK_COLORS[type],
        value: 10,
        type,
      });
      idx += 1;
    }
  }
  return bricks;
}

function makeBalls(count = 12): Ball[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `ball-${i}`,
    position: [(i % 4) - 1.5, Math.floor(i / 4) - 1, 0],
    velocity: [0.5, 0.3, -0.2],
    radius: 0.25 + (i % 3) * 0.05,
    damage: 1,
    color: i % 2 === 0 ? '#00ffff' : '#ff00ff',
  }));
}

function computePercentile(sorted: number[], percentile: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sorted.length) - 1)
  );
  return sorted[index];
}

function disposeSceneResources(scene: THREE.Scene) {
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of materials) {
        if (mat && typeof mat.dispose === 'function') {
          mat.dispose();
        }
      }
    }
  });
}

function assertNoNaNInstancedMatrices(scene: THREE.Scene) {
  let instancedMeshCount = 0;
  scene.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      instancedMeshCount += 1;
      const arr = obj.instanceMatrix.array as Float32Array;
      const activeFloats = obj.count * 16;
      for (let i = 0; i < activeFloats; i += 1) {
        expect(Number.isNaN(arr[i])).toBe(false);
        expect(Number.isFinite(arr[i])).toBe(true);
      }
      if (obj.instanceColor) {
        const colors = obj.instanceColor.array as Float32Array;
        const activeColors = obj.count * 3;
        for (let i = 0; i < activeColors; i += 1) {
          expect(Number.isNaN(colors[i])).toBe(false);
          expect(Number.isFinite(colors[i])).toBe(true);
        }
      }
    }
  });
  return instancedMeshCount;
}

describe('Headless WebGL regression & soak suite', () => {
  let ctx: HeadlessWebGLContextResult & { renderer: THREE.WebGLRenderer };
  let root: ReturnType<typeof createRoot> | null = null;

  beforeEach(() => {
    useGameStore.setState({
      ...buildInitialState(),
      bricks: makeBricks(3),
      balls: makeBalls(10),
      settings: {
        ...buildInitialState().settings,
        graphicsQuality: 'medium',
        enableBloom: false,
        enableShadows: false,
        enableParticles: true,
      },
    });
    ctx = createHeadlessRenderer(800, 600);
  });

  afterEach(async () => {
    if (root) {
      const r = root;
      root = null;
      await act(async () => {
        r.unmount();
      });
    }
    ctx.renderer.dispose();
    vi.restoreAllMocks();
  });

  async function mountR3F(element: React.ReactElement, dpr = 1): Promise<RootState> {
    root = createRoot(ctx.canvas);
    let capturedState: RootState | null = null;
    await act(async () => {
      await root!.configure({
        gl: ctx.renderer,
        frameloop: 'never',
        dpr,
        camera: { position: [10, 6, 10], fov: 50 },
        onCreated: (s) => {
          capturedState = s;
        },
      });
      root!.render(element);
    });
    if (!capturedState) {
      throw new Error('Expected R3F root state to be initialized');
    }
    return capturedState;
  }

  function stepFrame(timestampMs: number) {
    ctx.clearRecordedDrawCalls();
    advance(timestampMs);
  }

  it('enforces draw-call budgets across instanced bricks, balls, particles, neon background, and combined scene', async () => {
    const bricks = makeBricks(4);
    const balls = makeBalls(16);

    // 1. Instanced bricks (5 brick types => <= 5 draw calls)
    let state = await mountR3F(<BricksInstanced bricks={bricks} />);
    stepFrame(16);
    expect(ctx.renderer.info.render.calls).toBeGreaterThan(0);
    expect(ctx.renderer.info.render.calls).toBeLessThanOrEqual(BRICK_TYPES.length);
    await act(async () => {
      root!.unmount();
    });
    disposeSceneResources(state.scene);
    root = null;

    // 2. Instanced balls (single instancedMesh => 1 draw call)
    state = await mountR3F(<BallsInstanced source="store" balls={balls} maxInstances={64} />);
    stepFrame(32);
    expect(ctx.renderer.info.render.calls).toBe(1);
    await act(async () => {
      root!.unmount();
    });
    disposeSceneResources(state.scene);
    root = null;

    // 3. Particle system (single instancedMesh => 1 draw call)
    state = await mountR3F(<ParticleSystem maxParticles={200} />);
    effectBus.emit({ type: 'brick_destroy', position: [0, 0, 0], color: '#00ffff' });
    stepFrame(48);
    expect(ctx.renderer.info.render.calls).toBe(1);
    await act(async () => {
      root!.unmount();
    });
    disposeSceneResources(state.scene);
    root = null;

    // 4. Neon background (within GEOMETRIC_BACKGROUND_DRAW_CALL_BUDGET on medium quality)
    state = await mountR3F(<GeometricBackground />);
    stepFrame(64);
    expect(ctx.renderer.info.render.calls).toBeGreaterThan(0);
    expect(ctx.renderer.info.render.calls).toBeLessThanOrEqual(
      GEOMETRIC_BACKGROUND_DRAW_CALL_BUDGET
    );
    await act(async () => {
      root!.unmount();
    });
    disposeSceneResources(state.scene);
    root = null;

    // 5. Combined gameplay scene
    state = await mountR3F(
      <>
        <Lighting enableShadows={false} shadowSize={1024} />
        <GeometricBackground />
        <Arena />
        <BricksInstanced bricks={bricks} />
        <BallsInstanced source="store" balls={balls} maxInstances={128} />
        <ParticleSystem maxParticles={200} />
      </>
    );
    stepFrame(80);
    // Combined budget: 10 (background) + 15 (arena) + 5 (bricks) + 1 (balls) + 1 (particles) = 32
    expect(ctx.renderer.info.render.calls).toBeGreaterThan(10);
    expect(ctx.renderer.info.render.calls).toBeLessThanOrEqual(35);
    expect(ctx.renderer.info.render.triangles).toBeGreaterThan(0);
    disposeSceneResources(state.scene);
  });

  it('maintains bounded geometries/textures during soak loop and releases all resources on unmount/dispose', async () => {
    const bricks = makeBricks(4);
    const balls = makeBalls(20);

    const state = await mountR3F(
      <>
        <Lighting enableShadows={false} shadowSize={1024} />
        <GeometricBackground />
        <Arena />
        <BricksInstanced bricks={bricks} />
        <BallsInstanced source="store" balls={balls} maxInstances={128} />
        <ParticleSystem maxParticles={200} />
      </>
    );

    // Warm up 5 frames so initial geometries/programs/textures are allocated
    for (let f = 1; f <= 5; f += 1) {
      stepFrame(f * 16);
    }

    const baselineGeometries = ctx.renderer.info.memory.geometries;
    const baselineTextures = ctx.renderer.info.memory.textures;
    const baselineLiveBuffers = ctx.getStats().liveBuffers;
    const baselineLiveTextures = ctx.getStats().liveTextures;

    expect(baselineGeometries).toBeGreaterThan(0);

    // Run 120-frame soak loop with moving balls and periodic particle bursts
    const frameTimesMs: number[] = [];
    for (let f = 6; f <= 125; f += 1) {
      useGameStore.setState({
        balls: balls.map((b, idx) => ({
          ...b,
          position: [
            Math.sin(f * 0.05 + idx) * 3,
            Math.cos(f * 0.04 + idx) * 2,
            Math.sin(f * 0.03) * 1.5,
          ],
        })),
      });

      if (f % 15 === 0) {
        effectBus.emit({ type: 'brick_hit', position: [0, 0, 0], color: '#ff00ff' });
      }

      const start = performance.now();
      stepFrame(f * 16.67);
      frameTimesMs.push(performance.now() - start);

      // Memory counts must stay strictly bounded during soak
      expect(ctx.renderer.info.memory.geometries).toBeLessThanOrEqual(baselineGeometries + 1);
      expect(ctx.renderer.info.memory.textures).toBeLessThanOrEqual(baselineTextures + 1);
    }

    // Frame-time percentiles (p50/p95/p99) within budget
    const sorted = [...frameTimesMs].sort((a, b) => a - b);
    const p50 = computePercentile(sorted, 50);
    const p95 = computePercentile(sorted, 95);
    const p99 = computePercentile(sorted, 99);

    expect(p50).toBeLessThan(16);
    expect(p95).toBeLessThan(33);
    expect(p99).toBeLessThan(50);

    // Unmount and dispose all scene resources
    const r = root!;
    root = null;
    await act(async () => {
      r.unmount();
    });
    disposeSceneResources(state.scene);
    ctx.renderer.dispose();

    expect(ctx.renderer.info.memory.geometries).toBe(0);
    expect(ctx.renderer.info.memory.textures).toBe(0);
    expect(ctx.getStats().liveBuffers).toBeLessThanOrEqual(baselineLiveBuffers);
    expect(ctx.getStats().liveTextures).toBeLessThanOrEqual(baselineLiveTextures);
  });

  it('updates drawingBufferSize and pixelRatio accurately across quality/DPR changes and unmount', async () => {
    const bricks = makeBricks(2);
    await mountR3F(<BricksInstanced bricks={bricks} />, 1);
    stepFrame(16);

    const bufSize = new THREE.Vector2();

    // Low quality => pixelRatio 0.75
    const lowOpts = getRenderingOptions(
      { graphicsQuality: 'low', enableShadows: false, enableBloom: false, enableParticles: false },
      {
        profile: {
          hardwareConcurrency: 4,
          deviceMemory: 4,
          prefersReducedMotion: false,
          smallScreen: false,
          coarsePointer: false,
          dpr: 2,
        },
      }
    );
    ctx.renderer.setPixelRatio(lowOpts.pixelRatio);
    ctx.renderer.setSize(800, 600, false);
    ctx.renderer.getDrawingBufferSize(bufSize);
    expect(ctx.renderer.getPixelRatio()).toBe(0.75);
    expect(bufSize.x).toBe(600);
    expect(bufSize.y).toBe(450);

    // Medium quality => pixelRatio 1.0
    const medOpts = getRenderingOptions(
      { graphicsQuality: 'medium', enableShadows: true, enableBloom: false, enableParticles: true },
      {
        profile: {
          hardwareConcurrency: 4,
          deviceMemory: 4,
          prefersReducedMotion: false,
          smallScreen: false,
          coarsePointer: false,
          dpr: 2,
        },
      }
    );
    ctx.renderer.setPixelRatio(medOpts.pixelRatio);
    ctx.renderer.setSize(800, 600, false);
    ctx.renderer.getDrawingBufferSize(bufSize);
    expect(ctx.renderer.getPixelRatio()).toBe(1.0);
    expect(bufSize.x).toBe(800);
    expect(bufSize.y).toBe(600);

    // High quality => pixelRatio min(dpr=2, 2) = 2
    const highOpts = getRenderingOptions(
      { graphicsQuality: 'high', enableShadows: true, enableBloom: true, enableParticles: true },
      {
        profile: {
          hardwareConcurrency: 8,
          deviceMemory: 8,
          prefersReducedMotion: false,
          smallScreen: false,
          coarsePointer: false,
          dpr: 2,
        },
      }
    );
    ctx.renderer.setPixelRatio(highOpts.pixelRatio);
    ctx.renderer.setSize(800, 600, false);
    ctx.renderer.getDrawingBufferSize(bufSize);
    expect(ctx.renderer.getPixelRatio()).toBe(2);
    expect(bufSize.x).toBe(1600);
    expect(bufSize.y).toBe(1200);

    stepFrame(32);
    const lastCall = ctx.getStats().drawCalls.at(-1);
    expect(lastCall?.viewport).toEqual([0, 0, 1600, 1200]);

    // Reset/unmount restores clean renderer state
    const r = root!;
    root = null;
    await act(async () => {
      r.unmount();
    });
    ctx.renderer.setPixelRatio(1);
    ctx.renderer.setSize(800, 600, false);
    ctx.renderer.getDrawingBufferSize(bufSize);
    expect(bufSize.x).toBe(800);
    expect(bufSize.y).toBe(600);
  });

  it('prevents flicker: deterministic draw-state, pixel readback, non-NaN matrices, and opaque brick z-depth', async () => {
    // Use normal/armor/boss bricks for steady-state comparison (no sin(time) pulse)
    const steadyBricks: Brick[] = [
      {
        id: 'steady-normal',
        position: [-2, 0, 0],
        health: 10,
        maxHealth: 10,
        color: '#4ECDC4',
        value: 10,
        type: 'normal',
      },
      {
        id: 'steady-armor',
        position: [0, 0, 0],
        health: 20,
        maxHealth: 20,
        color: '#B0C4DE',
        value: 20,
        type: 'armor',
      },
      {
        id: 'steady-boss',
        position: [2, 0, 0],
        health: 50,
        maxHealth: 50,
        color: '#8A2BE2',
        value: 50,
        type: 'boss',
      },
    ];
    const steadyBalls = makeBalls(6);
    useGameStore.setState({ bricks: steadyBricks, balls: steadyBalls });

    const state = await mountR3F(
      <>
        <Lighting enableShadows={false} shadowSize={1024} />
        <BricksInstanced bricks={steadyBricks} />
        <BallsInstanced source="store" balls={steadyBalls} maxInstances={64} />
      </>
    );

    // Warm up 1 frame
    stepFrame(16);

    // Verify opaque brick rendering & deterministic z-depth
    const brickMeshes: THREE.InstancedMesh[] = [];
    state.scene.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh && obj.userData.brickType) {
        brickMeshes.push(obj);
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of materials) {
          expect(mat.transparent).toBe(false);
          expect(mat.depthWrite).toBe(true);
        }
      }
    });
    expect(brickMeshes).toHaveLength(BRICK_TYPES.length);

    // Verify draw calls used depthTest=true, depthMask=true, blend=false for opaque meshes
    const initialDrawCalls = ctx.getStats().drawCalls;
    expect(initialDrawCalls.length).toBeGreaterThan(0);
    for (const call of initialDrawCalls) {
      expect(call.depthTest).toBe(true);
      expect(call.depthMask).toBe(true);
      expect(call.blend).toBe(false);
    }

    // Capture baseline pixel readback & draw-call sequence across 10 consecutive steady frames
    const pixelBuf = new Uint8Array(16 * 16 * 4);
    ctx.gl.readPixels(0, 0, 16, 16, ctx.gl.RGBA, ctx.gl.UNSIGNED_BYTE, pixelBuf);
    const baselinePixels = Array.from(pixelBuf);
    const baselineSignature = initialDrawCalls.map(
      (c) => `${c.kind}:${c.count}:${c.instanceCount}:${c.depthMask}:${c.depthTest}:${c.blend}`
    );

    for (let f = 2; f <= 11; f += 1) {
      stepFrame(f * 16);

      const instancedCount = assertNoNaNInstancedMatrices(state.scene);
      expect(instancedCount).toBeGreaterThanOrEqual(BRICK_TYPES.length + 1);

      // No disappearing instances and visibility remains intact
      const activeBrickInstances = brickMeshes.reduce((sum, m) => sum + m.count, 0);
      expect(activeBrickInstances).toBe(steadyBricks.length);
      for (const m of brickMeshes) {
        expect(m.visible).toBe(true);
      }

      const ballMeshes: THREE.InstancedMesh[] = [];
      state.scene.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh && !obj.userData.brickType) {
          ballMeshes.push(obj);
        }
      });
      expect(ballMeshes).toHaveLength(1);
      expect(ballMeshes[0].count).toBe(steadyBalls.length);
      expect(ballMeshes[0].visible).toBe(true);

      // Identical draw-state signature across consecutive steady frames
      const frameSig = ctx
        .getStats()
        .drawCalls.map(
          (c) => `${c.kind}:${c.count}:${c.instanceCount}:${c.depthMask}:${c.depthTest}:${c.blend}`
        );
      expect(frameSig).toEqual(baselineSignature);

      // Identical pixel readback across consecutive steady frames
      ctx.gl.readPixels(0, 0, 16, 16, ctx.gl.RGBA, ctx.gl.UNSIGNED_BYTE, pixelBuf);
      expect(Array.from(pixelBuf)).toEqual(baselinePixels);
    }

    disposeSceneResources(state.scene);
  });
});
