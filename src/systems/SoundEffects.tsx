import { useEffect } from 'react';
import { useGameStore } from '../store';
import { effectBus, type EffectEvent } from './EffectEventBus';

const UNLOCK_EVENTS = ['pointerdown', 'keydown'] as const;

/** Sliding window duration (ms) for audio voice budgeting. */
export const AUDIO_BUDGET_WINDOW_MS = 100;
/** Maximum oscillator voices scheduled per budget window at full intensity. */
export const AUDIO_MAX_VOICES_PER_WINDOW = 16;
/** Minimum interval (ms) between collateral hit/destroy audio cues. */
export const COLLATERAL_AUDIO_COOLDOWN_MS = 40;

const clampUnit = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;

function playTone(
  context: AudioContext,
  output: GainNode,
  frequency: number,
  duration: number,
  delay = 0,
  type: OscillatorType = 'sine',
  endFrequency = frequency,
  peakGain = 0.25
) {
  const start = context.currentTime + delay;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency !== frequency) {
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  }
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), start + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(envelope);
  envelope.connect(output);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
  oscillator.onended = () => {
    oscillator.disconnect();
    envelope.disconnect();
  };
}

/** Keeps audio outside React renders and the deferred 3D scene. */
export function SoundEffects() {
  useEffect(() => {
    let context: AudioContext | null = null;
    let output: GainNode | null = null;
    let budgetWindowStart = 0;
    let budgetVoicesUsed = 0;
    let lastCollateralTime = Number.NEGATIVE_INFINITY;

    const getContext = () => {
      if (context) return context;
      if (typeof AudioContext === 'undefined') return null;

      try {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = 0.25;
        output.connect(context.destination);
        return context;
      } catch {
        return null;
      }
    };

    const unlock = () => {
      if (!useGameStore.getState().settings.enableSound) return;
      const audio = getContext();
      if (!audio || audio.state === 'running') return;
      try {
        void audio.resume().catch(() => {
          // A later user interaction can retry if the browser denied the gesture.
        });
      } catch {
        // Some browsers throw synchronously when a resume is not allowed.
      }
    };

    const play = (event: EffectEvent) => {
      const { settings, comboMultiplier: storeComboMultiplier } = useGameStore.getState();
      const soundVolume = clampUnit(settings.soundVolume ?? 1);
      if (!settings.enableSound || soundVolume <= 0 || !context || context.state !== 'running') {
        return;
      }
      const audio = context;
      const master = output!;
      master.gain.value = 0.25 * soundVolume;

      if (event.type === 'upgrade_purchase') {
        playTone(audio, master, 440, 0.1);
        playTone(audio, master, 660, 0.14, 0.08);
        return;
      }
      if (event.type === 'wave_clear') {
        [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
          playTone(audio, master, frequency, 0.16, index * 0.09);
        });
        return;
      }
      if (event.type !== 'brick_hit' && event.type !== 'brick_destroy') {
        return;
      }

      const effectsIntensity = clampUnit(settings.effectsIntensity ?? 1);
      const now = performance.now();
      if (now - budgetWindowStart >= AUDIO_BUDGET_WINDOW_MS) {
        budgetWindowStart = now;
        budgetVoicesUsed = 0;
      }

      const maxVoices = Math.max(
        2,
        Math.round(AUDIO_MAX_VOICES_PER_WINDOW * Math.max(0.25, effectsIntensity))
      );
      const remainingVoices = maxVoices - budgetVoicesUsed;
      if (remainingVoices <= 0) return;

      const isCollateral = event.source === 'splash' || event.source === 'explosive';
      if (isCollateral) {
        if (now - lastCollateralTime < COLLATERAL_AUDIO_COOLDOWN_MS) return;
        lastCollateralTime = now;
      }

      const intensityGainScale = 0.35 + 0.65 * effectsIntensity;
      const collateralGainScale =
        event.source === 'explosive' ? 0.7 : event.source === 'splash' ? 0.55 : 1;
      const peakGain = 0.25 * intensityGainScale * collateralGainScale;

      if (event.type === 'brick_hit') {
        const comboMultiplier =
          event.combo === undefined
            ? Math.max(1, storeComboMultiplier)
            : Math.min(3, 1 + event.combo * 0.05);

        if (isCollateral) {
          const basePitch = (event.source === 'explosive' ? 210 : 280) * comboMultiplier;
          const endFreq = event.critical ? basePitch * 1.35 : basePitch;
          const oscType: OscillatorType = event.source === 'explosive' ? 'triangle' : 'sine';
          playTone(audio, master, basePitch, 0.06, 0, oscType, endFreq, peakGain);
          budgetVoicesUsed += 1;
        } else if (event.critical) {
          playTone(audio, master, 880, 0.12, 0, 'triangle', 1320, peakGain);
          if (remainingVoices >= 2) {
            playTone(audio, master, 1320, 0.1, 0.06, 'sine', 1320, peakGain);
            budgetVoicesUsed += 2;
          } else {
            budgetVoicesUsed += 1;
          }
        } else {
          const pitch = 320 * comboMultiplier;
          playTone(audio, master, pitch, 0.055, 0, 'sine', pitch, peakGain);
          budgetVoicesUsed += 1;
        }
        return;
      }

      // brick_destroy
      if (isCollateral) {
        playTone(audio, master, 150, 0.11, 0, 'triangle', 55, peakGain);
        budgetVoicesUsed += 1;
      } else {
        playTone(audio, master, 180, 0.14, 0, 'triangle', 60, peakGain);
        if (remainingVoices >= 2) {
          playTone(audio, master, 90, 0.1, 0.03, 'sine', 50, peakGain);
          budgetVoicesUsed += 2;
        } else {
          budgetVoicesUsed += 1;
        }
      }
    };

    UNLOCK_EVENTS.forEach((name) => window.addEventListener(name, unlock, { capture: true }));
    // Bubble after React settings handlers so enabling sound also unlocks audio.
    window.addEventListener('click', unlock);
    const unsubscribe = effectBus.subscribe(play);

    return () => {
      UNLOCK_EVENTS.forEach((name) => window.removeEventListener(name, unlock, { capture: true }));
      window.removeEventListener('click', unlock);
      unsubscribe();
      if (context && context.state !== 'closed') void context.close().catch(() => {});
    };
  }, []);

  return null;
}
