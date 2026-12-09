import { minQualityTier, type QualityTier } from './deviceProfile';

export type AdaptiveQualityConfig = {
  /** Initial (and maximum) quality tier allowed for this device. */
  maxTier: QualityTier;
  /** Average FPS below which a sustained slow-frame timer accumulates. */
  downgradeFpsThreshold?: number;
  /** Average FPS at or above which a sustained recovery timer accumulates. */
  upgradeFpsThreshold?: number;
  /** Duration of sustained slow frames (ms) required before downgrading one tier. */
  sustainedSlowMs?: number;
  /** Duration of sustained fast frames (ms) required before upgrading one tier. */
  sustainedFastMs?: number;
  /** Minimum cooldown (ms) between consecutive tier transitions. */
  cooldownMs?: number;
  /** Smoothing factor for exponential moving average of frame time. */
  emaAlpha?: number;
  /** Deltas above this threshold (ms) are treated as background pauses and ignored. */
  maxSampleDeltaMs?: number;
  /** Minimum valid frame samples required before any transition. */
  minSamples?: number;
};

const DOWNGRADE_MAP: Record<QualityTier, QualityTier> = {
  high: 'medium',
  medium: 'low',
  low: 'low',
};

const UPGRADE_MAP: Record<QualityTier, QualityTier> = {
  low: 'medium',
  medium: 'high',
  high: 'high',
};

/**
 * Runtime frame-time monitor that steps graphics quality down when sustained FPS
 * drops below target and steps back up only after sustained recovery, with
 * hysteresis and cooldown to prevent oscillation.
 */
export class AdaptiveQualityController {
  private maxTier: QualityTier;
  private currentTier: QualityTier;
  private readonly downgradeMaxFrameMs: number;
  private readonly upgradeMinFrameMs: number;
  private readonly sustainedSlowMs: number;
  private readonly sustainedFastMs: number;
  private readonly cooldownMs: number;
  private readonly emaAlpha: number;
  private readonly maxSampleDeltaMs: number;
  private readonly minSamples: number;

  private emaFrameMs: number | null = null;
  private sampleCount = 0;
  private slowAccumulatedMs = 0;
  private fastAccumulatedMs = 0;
  private lastTransitionMs = -Infinity;

  constructor(config: AdaptiveQualityConfig) {
    this.maxTier = config.maxTier;
    this.currentTier = config.maxTier;
    const downgradeFps = config.downgradeFpsThreshold ?? 45;
    const upgradeFps = config.upgradeFpsThreshold ?? 55;
    this.downgradeMaxFrameMs = 1000 / downgradeFps;
    this.upgradeMinFrameMs = 1000 / upgradeFps;
    this.sustainedSlowMs = config.sustainedSlowMs ?? 2000;
    this.sustainedFastMs = config.sustainedFastMs ?? 8000;
    this.cooldownMs = config.cooldownMs ?? 5000;
    this.emaAlpha = config.emaAlpha ?? 0.15;
    this.maxSampleDeltaMs = config.maxSampleDeltaMs ?? 250;
    this.minSamples = config.minSamples ?? 10;
  }

  /**
   * Returns the current adaptive quality tier.
   */
  getTier(): QualityTier {
    return this.currentTier;
  }

  /**
   * Returns the smoothed average FPS, or 60 if no samples have been recorded yet.
   */
  getAverageFps(): number {
    if (this.emaFrameMs === null || this.emaFrameMs <= 0) return 60;
    return 1000 / this.emaFrameMs;
  }

  /**
   * Resets the monitor state and optionally updates the maximum capability tier.
   */
  reset(maxTier?: QualityTier): void {
    if (maxTier) {
      this.maxTier = maxTier;
    }
    this.currentTier = this.maxTier;
    this.emaFrameMs = null;
    this.sampleCount = 0;
    this.slowAccumulatedMs = 0;
    this.fastAccumulatedMs = 0;
    this.lastTransitionMs = -Infinity;
  }

  /**
   * Records a frame delta (in milliseconds) at `nowMs` and returns the resulting tier.
   */
  recordFrame(deltaMs: number, nowMs: number): QualityTier {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > this.maxSampleDeltaMs) {
      this.slowAccumulatedMs = 0;
      this.fastAccumulatedMs = 0;
      return this.currentTier;
    }

    this.sampleCount += 1;
    this.emaFrameMs =
      this.emaFrameMs === null
        ? deltaMs
        : this.emaAlpha * deltaMs + (1 - this.emaAlpha) * this.emaFrameMs;

    if (this.sampleCount < this.minSamples) {
      return this.currentTier;
    }

    if (nowMs - this.lastTransitionMs < this.cooldownMs) {
      this.slowAccumulatedMs = 0;
      this.fastAccumulatedMs = 0;
      return this.currentTier;
    }

    if (this.emaFrameMs > this.downgradeMaxFrameMs) {
      this.slowAccumulatedMs += deltaMs;
      this.fastAccumulatedMs = 0;

      if (this.slowAccumulatedMs >= this.sustainedSlowMs && this.currentTier !== 'low') {
        this.currentTier = DOWNGRADE_MAP[this.currentTier];
        this.lastTransitionMs = nowMs;
        this.slowAccumulatedMs = 0;
      }
    } else if (this.emaFrameMs <= this.upgradeMinFrameMs) {
      this.fastAccumulatedMs += deltaMs;
      this.slowAccumulatedMs = 0;

      if (this.fastAccumulatedMs >= this.sustainedFastMs && this.currentTier !== this.maxTier) {
        this.currentTier = minQualityTier(UPGRADE_MAP[this.currentTier], this.maxTier);
        this.lastTransitionMs = nowMs;
        this.fastAccumulatedMs = 0;
      }
    } else {
      // Inside hysteresis band: decay accumulators rather than oscillating.
      this.slowAccumulatedMs = Math.max(0, this.slowAccumulatedMs - deltaMs * 0.5);
      this.fastAccumulatedMs = Math.max(0, this.fastAccumulatedMs - deltaMs * 0.5);
    }

    return this.currentTier;
  }
}
