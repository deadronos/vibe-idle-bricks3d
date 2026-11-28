import { useEffect } from 'react';
import { useGameStore } from '../store';
import { effectBus, type EffectEvent } from './EffectEventBus';

const UNLOCK_EVENTS = ['pointerdown', 'keydown'] as const;

function playTone(
  context: AudioContext,
  output: GainNode,
  frequency: number,
  duration: number,
  delay = 0,
  type: OscillatorType = 'sine',
  endFrequency = frequency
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
  envelope.gain.exponentialRampToValueAtTime(0.25, start + 0.005);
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
      if (
        !useGameStore.getState().settings.enableSound ||
        !context ||
        context.state !== 'running'
      ) {
        return;
      }
      const audio = context;
      const master = output!;

      switch (event.type) {
        case 'brick_hit': {
          if (event.critical) {
            playTone(audio, master, 880, 0.12, 0, 'triangle', 1320);
            playTone(audio, master, 1320, 0.1, 0.06);
          } else {
            const comboMultiplier =
              event.combo === undefined
                ? Math.max(1, useGameStore.getState().comboMultiplier)
                : Math.min(3, 1 + event.combo * 0.05);
            const pitch = 320 * comboMultiplier;
            playTone(audio, master, pitch, 0.055);
          }
          break;
        }
        case 'brick_destroy':
          playTone(audio, master, 180, 0.14, 0, 'triangle', 60);
          playTone(audio, master, 90, 0.1, 0.03, 'sine', 50);
          break;
        case 'upgrade_purchase':
          playTone(audio, master, 440, 0.1);
          playTone(audio, master, 660, 0.14, 0.08);
          break;
        case 'wave_clear':
          [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
            playTone(audio, master, frequency, 0.16, index * 0.09);
          });
          break;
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
