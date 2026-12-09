import { describe, expect, it } from 'vitest';
import { getRenderingOptions } from '../components/GameScene/utils';
import type { GameSettings } from '../store/types';
import type { DeviceProfile } from '../utils/deviceProfile';

const desktopHighProfile: DeviceProfile = {
  deviceMemory: 8,
  hardwareConcurrency: 8,
  prefersReducedMotion: false,
  smallScreen: false,
  coarsePointer: false,
  dpr: 2,
};

describe('getRenderingOptions', () => {
  it('returns low defaults for low quality', () => {
    const settings = {
      graphicsQuality: 'low',
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
    } as Partial<GameSettings>;
    const opts = getRenderingOptions(settings, { profile: desktopHighProfile });
    expect(opts.computedQuality).toBe('low');
    expect(opts.shadowSize).toBe(512);
    expect(opts.particleCount).toBe(0);
    expect(opts.bloomIntensity).toBe(0);
    expect(opts.pixelRatio).toBe(0.75);
    expect(opts.reflectorEnabled).toBe(false);
  });

  it('returns medium defaults for medium quality', () => {
    const settings = {
      graphicsQuality: 'medium',
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
    } as Partial<GameSettings>;
    const opts = getRenderingOptions(settings, { profile: desktopHighProfile });
    expect(opts.computedQuality).toBe('medium');
    expect(opts.shadowSize).toBe(1024);
    expect(opts.particleCount).toBe(200);
    expect(opts.bloomIntensity).toBe(0.8);
    expect(opts.pixelRatio).toBe(1);
    expect(opts.reflectorEnabled).toBe(false);
  });

  it('returns high defaults for high quality', () => {
    const settings = {
      graphicsQuality: 'high',
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
    } as Partial<GameSettings>;
    const opts = getRenderingOptions(settings, { profile: desktopHighProfile });
    expect(opts.computedQuality).toBe('high');
    expect(opts.shadowSize).toBe(2048);
    expect(opts.particleCount).toBe(1000);
    expect(opts.bloomIntensity).toBe(1.5);
    expect(opts.pixelRatio).toBe(2);
    expect(opts.reflectorEnabled).toBe(true);
    expect(opts.reflectorResolution).toBe(512);
    expect(opts.reflectorBlur).toEqual([300, 100]);
  });

  it('selects high in auto mode only when capability profile supports it', () => {
    const settings = {
      graphicsQuality: 'auto',
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
    } as Partial<GameSettings>;
    const opts = getRenderingOptions(settings, { profile: desktopHighProfile });
    expect(opts.computedQuality).toBe('high');
    expect(opts.shadowSize).toBe(2048);
    expect(opts.pixelRatio).toBe(2);
    expect(opts.reflectorEnabled).toBe(true);
  });

  it('does not select high in auto mode for high-DPR mobile or constrained devices', () => {
    const settings = {
      graphicsQuality: 'auto',
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
    } as Partial<GameSettings>;

    // High-DPR mobile phone -> low
    const mobileOpts = getRenderingOptions(settings, {
      profile: {
        deviceMemory: 4,
        hardwareConcurrency: 6,
        prefersReducedMotion: false,
        smallScreen: true,
        coarsePointer: true,
        dpr: 3,
      },
    });
    expect(mobileOpts.computedQuality).toBe('low');
    expect(mobileOpts.pixelRatio).toBe(0.75);
    expect(mobileOpts.reflectorEnabled).toBe(false);

    // High-DPR 4-core laptop/tablet -> medium, not high
    const midLaptopOpts = getRenderingOptions(settings, {
      profile: {
        deviceMemory: 4,
        hardwareConcurrency: 4,
        prefersReducedMotion: false,
        smallScreen: false,
        coarsePointer: false,
        dpr: 2,
      },
    });
    expect(midLaptopOpts.computedQuality).toBe('medium');
    expect(midLaptopOpts.pixelRatio).toBe(1);
    expect(midLaptopOpts.reflectorEnabled).toBe(false);
  });

  it('downgrades features when adaptiveQuality caps auto mode', () => {
    const settings = {
      graphicsQuality: 'auto',
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
    } as Partial<GameSettings>;

    const downgradedMedium = getRenderingOptions(settings, {
      profile: desktopHighProfile,
      adaptiveQuality: 'medium',
    });
    expect(downgradedMedium.computedQuality).toBe('medium');
    expect(downgradedMedium.pixelRatio).toBe(1);
    expect(downgradedMedium.shadowSize).toBe(1024);
    expect(downgradedMedium.particleCount).toBe(200);
    expect(downgradedMedium.bloomIntensity).toBe(0.8);
    expect(downgradedMedium.reflectorEnabled).toBe(false);

    const downgradedLow = getRenderingOptions(settings, {
      profile: desktopHighProfile,
      adaptiveQuality: 'low',
    });
    expect(downgradedLow.computedQuality).toBe('low');
    expect(downgradedLow.pixelRatio).toBe(0.75);
    expect(downgradedLow.particleCount).toBe(0);
    expect(downgradedLow.bloomIntensity).toBe(0);
    expect(downgradedLow.reflectorEnabled).toBe(false);
  });

  it('reduces reflector resolution and blur when reduceReflector is set', () => {
    const settings = {
      graphicsQuality: 'high',
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
    } as Partial<GameSettings>;

    const reduced = getRenderingOptions(settings, {
      profile: desktopHighProfile,
      reduceReflector: true,
    });
    expect(reduced.reflectorEnabled).toBe(true);
    expect(reduced.reflectorResolution).toBe(256);
    expect(reduced.reflectorBlur).toEqual([150, 50]);
  });
});
