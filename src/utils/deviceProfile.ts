/**
 * Graphics quality tier levels.
 */
export type QualityTier = 'low' | 'medium' | 'high';

/**
 * Snapshot of device hardware and viewport capabilities used for automatic quality selection.
 */
export type DeviceProfile = {
  /** Approximate amount of device memory in gigabytes. */
  deviceMemory?: number;
  /** Number of logical processors available to run threads on the user's computer. */
  hardwareConcurrency?: number;
  /** Whether the user has requested the system to minimize non-essential motion. */
  prefersReducedMotion: boolean;
  /** Whether the screen width is considered small (<= 768px). */
  smallScreen: boolean;
  /** Whether the primary pointing device is coarse (e.g., touch screen). */
  coarsePointer: boolean;
  /** Device pixel ratio. */
  dpr: number;
};

const TIER_RANK: Record<QualityTier, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

/**
 * Returns the lower of two quality tiers.
 *
 * @param {QualityTier} a - First quality tier.
 * @param {QualityTier} b - Second quality tier.
 * @returns {QualityTier} The lower tier.
 */
export function minQualityTier(a: QualityTier, b: QualityTier): QualityTier {
  return TIER_RANK[a] <= TIER_RANK[b] ? a : b;
}

/**
 * Detects the current device's hardware and viewport capabilities.
 *
 * @returns {DeviceProfile} Detected device profile.
 */
export function detectDeviceProfile(): DeviceProfile {
  const isBrowser = typeof window !== 'undefined' && typeof navigator !== 'undefined';
  const nav = isBrowser ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const deviceMemory = isBrowser ? nav?.deviceMemory : undefined;
  const hardwareConcurrency = isBrowser ? navigator.hardwareConcurrency : undefined;
  const matchMedia =
    isBrowser && typeof window.matchMedia === 'function' ? window.matchMedia : null;
  const prefersReducedMotion = matchMedia
    ? Boolean(matchMedia('(prefers-reduced-motion: reduce)').matches)
    : false;
  const coarsePointer = matchMedia ? Boolean(matchMedia('(pointer: coarse)').matches) : false;
  const smallScreen = isBrowser ? window.innerWidth <= 768 : false;
  const dpr = isBrowser && window.devicePixelRatio ? window.devicePixelRatio : 1;

  return {
    deviceMemory,
    hardwareConcurrency,
    prefersReducedMotion,
    smallScreen,
    coarsePointer,
    dpr,
  };
}

/**
 * Selects an initial graphics quality tier for `auto` mode using device capabilities
 * rather than device pixel ratio alone.
 *
 * @param {DeviceProfile} profile - Detected or provided device capability profile.
 * @returns {QualityTier} Selected quality tier.
 */
export function selectAutoQualityTier(profile: DeviceProfile): QualityTier {
  const lowMemory = profile.deviceMemory !== undefined && profile.deviceMemory <= 2;
  const veryLowCores = profile.hardwareConcurrency !== undefined && profile.hardwareConcurrency < 2;
  const mobilePhone = profile.smallScreen && profile.coarsePointer;
  const lowCoreConstrained =
    profile.hardwareConcurrency !== undefined &&
    profile.hardwareConcurrency <= 2 &&
    (profile.smallScreen || profile.coarsePointer);

  if (
    profile.prefersReducedMotion ||
    lowMemory ||
    veryLowCores ||
    mobilePhone ||
    lowCoreConstrained
  ) {
    return 'low';
  }

  const mediumMemory = profile.deviceMemory !== undefined && profile.deviceMemory <= 4;
  const mediumCores = profile.hardwareConcurrency !== undefined && profile.hardwareConcurrency <= 4;

  if (profile.coarsePointer || profile.smallScreen || mediumMemory || mediumCores) {
    return 'medium';
  }

  return 'high';
}
