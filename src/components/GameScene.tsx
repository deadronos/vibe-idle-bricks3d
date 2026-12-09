import { lazy, Suspense, useEffect, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useGameStore } from '../store/gameStore';
import { AdaptiveQualityController } from '../utils/adaptiveQuality';
import {
  detectDeviceProfile,
  selectAutoQualityTier,
  type QualityTier,
} from '../utils/deviceProfile';
import { ParticleSystem } from './effects/ParticleSystem';
import { FloatingText } from './effects/FloatingText';
import { ArenaLayer } from './GameScene/ArenaLayer';
import { BallsLayer } from './GameScene/BallsLayer';
import { BricksLayer } from './GameScene/BricksLayer';
import { Lighting } from './GameScene/Lighting';
import { SceneSetup } from './GameScene/SceneSetup';
import { getRenderingOptions } from './GameScene/utils';
import './ui/GameScene.css';

const BloomEffects = lazy(() =>
  import('./GameScene/BloomEffects').then((module) => ({ default: module.BloomEffects }))
);

/**
 * Monitors frame time inside the R3F render loop and updates the adaptive quality tier
 * when `graphicsQuality` is set to `'auto'`.
 */
function AdaptiveQualityMonitor({
  enabled,
  isPaused,
  onTierChange,
}: {
  enabled: boolean;
  isPaused: boolean;
  onTierChange?: (tier: QualityTier | null) => void;
}) {
  const initialTier = useMemo(() => selectAutoQualityTier(detectDeviceProfile()), []);
  const controller = useMemo(
    () => new AdaptiveQualityController({ maxTier: initialTier }),
    [initialTier]
  );

  useEffect(() => {
    controller.reset(initialTier);
    if (!enabled) {
      onTierChange?.(null);
    }
  }, [controller, enabled, initialTier, onTierChange]);

  useFrame((_, delta) => {
    if (!enabled || isPaused || !onTierChange) return;
    const prevTier = controller.getTier();
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const nextTier = controller.recordFrame(delta * 1000, nowMs);
    if (nextTier !== prevTier) {
      onTierChange(nextTier);
    }
  });

  return null;
}

/**
 * Main 3D game scene component.
 * Sets up the React Three Fiber Canvas, scene lighting, physics, layers, and post-processing effects.
 *
 * @returns {JSX.Element} The rendered game scene.
 */
export function GameScene() {
  const enableBloom = useGameStore((state) => state.settings.enableBloom);
  const enableShadows = useGameStore((state) => state.settings.enableShadows);
  const graphicsQuality = useGameStore((state) => state.settings.graphicsQuality);
  const enableParticles = useGameStore((state) => state.settings.enableParticles);
  const isPaused = useGameStore((state) => state.isPaused);
  const adaptiveQualityTier = useGameStore((state) => state.adaptiveQualityTier);
  const setAdaptiveQualityTier = useGameStore((state) => state.setAdaptiveQualityTier);
  const bricks = useGameStore((state) => state.bricks);
  const rapierActive = useGameStore((state) => state.rapierActive ?? false);
  const regenerateBricks = useGameStore((state) => state.regenerateBricks);

  const {
    pixelRatio,
    bloomIntensity,
    shadowSize,
    particleCount,
    computedQuality,
    floatingTextCapacity,
  } = getRenderingOptions(
    {
      graphicsQuality,
      enableBloom,
      enableShadows,
      enableParticles,
    },
    { adaptiveQuality: adaptiveQualityTier }
  );

  return (
    <div className="game-scene-root">
      <Canvas shadows={enableShadows && computedQuality !== 'low'}>
        <AdaptiveQualityMonitor
          enabled={(graphicsQuality ?? 'auto') === 'auto'}
          isPaused={isPaused}
          onTierChange={setAdaptiveQualityTier}
        />
        <SceneSetup pixelRatio={pixelRatio}>
          <Lighting enableShadows={enableShadows} shadowSize={shadowSize} />
          <ArenaLayer />
          <BallsLayer rapierActive={rapierActive} computedQuality={computedQuality} />
          <BricksLayer bricks={bricks} onRegenerate={regenerateBricks} />
          {enableParticles && particleCount > 0 && <ParticleSystem maxParticles={particleCount} />}
          <FloatingText maxLabels={floatingTextCapacity} />
        </SceneSetup>
        {enableBloom && bloomIntensity > 0 && (
          <Suspense fallback={null}>
            <BloomEffects intensity={bloomIntensity} />
          </Suspense>
        )}
      </Canvas>
    </div>
  );
}
