import { describe, expect, it } from 'vitest';
import { AdaptiveQualityController } from '../utils/adaptiveQuality';

describe('AdaptiveQualityController', () => {
  it('ignores transient slow frames and background pauses without downgrading', () => {
    const controller = new AdaptiveQualityController({
      maxTier: 'high',
      sustainedSlowMs: 2000,
      cooldownMs: 5000,
      minSamples: 5,
    });

    let now = 0;
    // Warm up at 60 FPS (16.67ms)
    for (let i = 0; i < 10; i++) {
      now += 16.67;
      expect(controller.recordFrame(16.67, now)).toBe('high');
    }

    // Single tab-switch spike (> maxSampleDeltaMs) should be ignored
    now += 500;
    expect(controller.recordFrame(500, now)).toBe('high');

    // Brief 500ms slow burst (< 2000ms) should not downgrade
    for (let i = 0; i < 15; i++) {
      now += 33.33;
      expect(controller.recordFrame(33.33, now)).toBe('high');
    }
  });

  it('downgrades one tier at a time on sustained low FPS with cooldown', () => {
    const controller = new AdaptiveQualityController({
      maxTier: 'high',
      downgradeFpsThreshold: 45,
      upgradeFpsThreshold: 55,
      sustainedSlowMs: 2000,
      cooldownMs: 5000,
      minSamples: 5,
    });

    let now = 0;
    // Sustained 25 FPS (40ms per frame) for > 2s
    for (let i = 0; i < 70; i++) {
      now += 40;
      controller.recordFrame(40, now);
    }
    expect(controller.getTier()).toBe('medium');

    // Immediately continuing slow frames during 5s cooldown must NOT double-downgrade
    for (let i = 0; i < 50; i++) {
      now += 40;
      controller.recordFrame(40, now);
    }
    expect(controller.getTier()).toBe('medium');

    // After cooldown expires + another 2s of sustained slow frames -> downgrades to low
    for (let i = 0; i < 150; i++) {
      now += 40;
      controller.recordFrame(40, now);
    }
    expect(controller.getTier()).toBe('low');
  });

  it('respects hysteresis band and upgrades only after sustained recovery up to maxTier', () => {
    const controller = new AdaptiveQualityController({
      maxTier: 'medium',
      downgradeFpsThreshold: 45,
      upgradeFpsThreshold: 55,
      sustainedSlowMs: 1500,
      sustainedFastMs: 4000,
      cooldownMs: 3000,
      minSamples: 5,
    });

    let now = 0;
    // Downgrade medium -> low
    for (let i = 0; i < 60; i++) {
      now += 40;
      controller.recordFrame(40, now);
    }
    expect(controller.getTier()).toBe('low');

    //Wait out cooldown at 50 FPS (20ms, inside 45-55 FPS hysteresis band) -> stays low
    for (let i = 0; i < 300; i++) {
      now += 20;
      controller.recordFrame(20, now);
    }
    expect(controller.getTier()).toBe('low');

    // Sustained 60 FPS (16.6ms) for > 4s -> upgrades back to medium
    for (let i = 0; i < 300; i++) {
      now += 16.6;
      controller.recordFrame(16.6, now);
    }
    expect(controller.getTier()).toBe('medium');

    // Continuing at 60 FPS never exceeds maxTier ('medium')
    for (let i = 0; i < 400; i++) {
      now += 16.6;
      controller.recordFrame(16.6, now);
    }
    expect(controller.getTier()).toBe('medium');
  });
});
