import type { GameSettings } from '../../store/types';
import {
  detectDeviceProfile,
  minQualityTier,
  selectAutoQualityTier,
  type DeviceProfile,
  type QualityTier,
} from '../../utils/deviceProfile';

export type RenderingOptionsContext = {
  /** Override device capability profile (useful for testing). */
  profile?: DeviceProfile;
  /** Runtime adaptive quality tier cap when graphicsQuality is 'auto'. */
  adaptiveQuality?: QualityTier | null;
  /** Whether the reflector is experiencing performance pressure even on high quality. */
  reduceReflector?: boolean;
};

export type RenderingOptions = {
  computedQuality: QualityTier;
  shadowSize: number;
  particleCount: number;
  bloomIntensity: number;
  pixelRatio: number;
  reflectorEnabled: boolean;
  reflectorResolution: number;
  reflectorBlur: [number, number];
  floatingTextCapacity: number;
};

/**
 * Returns the maximum concurrent floating-text capacity for a graphics quality tier.
 */
export function getFloatingTextCapacity(quality: QualityTier): number {
  return quality === 'high' ? 48 : quality === 'medium' ? 24 : 12;
}

/**
 * Computes rendering parameters based on game settings, device capabilities,
 * and optional runtime adaptive quality state.
 *
 * @param {Partial<GameSettings> | undefined} settings - The current game settings.
 * @param {RenderingOptionsContext} [context] - Optional capability profile and adaptive tier.
 * @returns {RenderingOptions} Computed rendering options.
 */
export function getRenderingOptions(
  settings: Partial<GameSettings> | undefined,
  context?: RenderingOptionsContext
): RenderingOptions {
  const quality = settings?.graphicsQuality ?? 'auto';
  const profile = context?.profile ?? detectDeviceProfile();
  const dpr = profile.dpr || 1;

  const computedQuality: QualityTier = (() => {
    if (quality === 'auto') {
      if (settings?.enableShadows === false) return 'low';
      const capabilityTier = selectAutoQualityTier(profile);
      return context?.adaptiveQuality
        ? minQualityTier(capabilityTier, context.adaptiveQuality)
        : capabilityTier;
    }
    return quality as QualityTier;
  })();

  const shadowSize = computedQuality === 'high' ? 2048 : computedQuality === 'medium' ? 1024 : 512;
  const particleCount = settings?.enableParticles
    ? computedQuality === 'high'
      ? 1000
      : computedQuality === 'medium'
        ? 200
        : 0
    : 0;
  const bloomIntensity = settings?.enableBloom
    ? computedQuality === 'high'
      ? 1.5
      : computedQuality === 'medium'
        ? 0.8
        : 0.0
    : 0.0;
  const pixelRatio =
    computedQuality === 'low' ? 0.75 : computedQuality === 'medium' ? 1.0 : Math.min(dpr, 2);
  const reflectorEnabled = computedQuality === 'high';
  const reflectorResolution = reflectorEnabled ? (context?.reduceReflector ? 256 : 512) : 0;
  const reflectorBlur: [number, number] = reflectorEnabled
    ? context?.reduceReflector
      ? [150, 50]
      : [300, 100]
    : [0, 0];
  const floatingTextCapacity = getFloatingTextCapacity(computedQuality);

  return {
    computedQuality,
    shadowSize,
    particleCount,
    bloomIntensity,
    pixelRatio,
    reflectorEnabled,
    reflectorResolution,
    reflectorBlur,
    floatingTextCapacity,
  };
}

export default getRenderingOptions;
