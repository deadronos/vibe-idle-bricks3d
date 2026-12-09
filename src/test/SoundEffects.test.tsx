import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildInitialState, useGameStore } from '../store';
import { effectBus } from '../systems/EffectEventBus';
import {
  AUDIO_BUDGET_WINDOW_MS,
  AUDIO_MAX_VOICES_PER_WINDOW,
  COLLATERAL_AUDIO_COOLDOWN_MS,
  SoundEffects,
} from '../systems/SoundEffects';

interface MockOscillator {
  type: OscillatorType;
  frequency: ReturnType<typeof makeParam>;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

function makeParam() {
  const values: number[] = [];
  return {
    value: 0,
    values,
    setValueAtTime: vi.fn((value: number) => values.push(value)),
    exponentialRampToValueAtTime: vi.fn((value: number) => values.push(value)),
  };
}

class MockAudioContext {
  state: AudioContextState = 'suspended';
  currentTime = 0;
  destination = {} as AudioDestinationNode;
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  close = vi.fn(async () => {
    this.state = 'closed';
  });
  createGain = vi.fn(() => ({
    gain: makeParam(),
    connect: vi.fn(),
    disconnect: vi.fn(),
  }));
  createOscillator = vi.fn(() => {
    const oscillator: MockOscillator = {
      type: 'sine',
      frequency: makeParam(),
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    };
    oscillators.push(oscillator);
    return oscillator;
  });
}

const oscillators: MockOscillator[] = [];
let audio: MockAudioContext;
let AudioContextConstructor: ReturnType<typeof vi.fn>;

async function interact(event = 'pointerdown') {
  await act(async () => {
    window.dispatchEvent(new Event(event));
  });
}

function emit(
  type: 'brick_hit' | 'brick_destroy' | 'upgrade_purchase' | 'wave_clear',
  combo?: number
) {
  act(() => {
    if (type === 'upgrade_purchase' || type === 'wave_clear') {
      effectBus.emit({ type });
    } else {
      effectBus.emit({ type, position: [0, 0, 0], color: '#ffffff', combo });
    }
  });
}

describe('SoundEffects', () => {
  beforeEach(() => {
    oscillators.length = 0;
    audio = new MockAudioContext();
    AudioContextConstructor = vi.fn(function () {
      return audio;
    });
    vi.stubGlobal('AudioContext', AudioContextConstructor);
    useGameStore.setState(buildInitialState());
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('creates no audio context before a user interaction', async () => {
    render(<SoundEffects />);
    emit('brick_hit');

    expect(AudioContextConstructor).not.toHaveBeenCalled();
    expect(oscillators).toHaveLength(0);

    await interact();
    expect(AudioContextConstructor).toHaveBeenCalledTimes(1);
    expect(audio.resume).toHaveBeenCalledTimes(1);
  });

  it('respects enableSound when unlocking and playing', async () => {
    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, enableSound: false },
    });
    render(<SoundEffects />);
    await interact();
    expect(AudioContextConstructor).not.toHaveBeenCalled();

    useGameStore.setState({ settings: { ...useGameStore.getState().settings, enableSound: true } });
    await interact('keydown');
    emit('upgrade_purchase');
    expect(oscillators).toHaveLength(2);

    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, enableSound: false },
    });
    emit('upgrade_purchase');
    expect(oscillators).toHaveLength(2);
  });

  it('unlocks on the same click that enables sound in settings', async () => {
    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, enableSound: false },
    });
    const { getByRole } = render(
      <>
        <button
          onClick={() =>
            useGameStore.setState({
              settings: { ...useGameStore.getState().settings, enableSound: true },
            })
          }
        >
          Enable sound
        </button>
        <SoundEffects />
      </>
    );

    await act(async () => getByRole('button', { name: 'Enable sound' }).click());

    expect(AudioContextConstructor).toHaveBeenCalledTimes(1);
    expect(audio.resume).toHaveBeenCalledTimes(1);
  });

  it('waits for autoplay resume before scheduling tones', async () => {
    let finishResume!: () => void;
    audio.resume.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishResume = () => {
            audio.state = 'running';
            resolve();
          };
        })
    );
    render(<SoundEffects />);
    await interact();
    emit('brick_hit');
    expect(oscillators).toHaveLength(0);

    await act(async () => finishResume());
    emit('brick_hit');
    expect(oscillators).toHaveLength(1);
  });

  it('retries a denied resume on a later interaction', async () => {
    audio.resume.mockRejectedValueOnce(new Error('autoplay denied'));
    render(<SoundEffects />);
    await interact();
    emit('brick_hit');
    expect(oscillators).toHaveLength(0);

    await interact('pointerdown');
    emit('brick_hit');
    expect(audio.resume).toHaveBeenCalledTimes(2);
    expect(oscillators).toHaveLength(1);
  });

  it('synthesizes combo-scaled hits, critical hits, and destruction', async () => {
    render(<SoundEffects />);
    await interact();

    emit('brick_hit');
    expect(oscillators[0].frequency.values[0]).toBe(320);

    emit('brick_hit', 10);
    expect(oscillators[1].frequency.values[0]).toBe(480);

    act(() => {
      effectBus.emit({
        type: 'brick_hit',
        position: [0, 0, 0],
        color: '#ffffff',
        critical: true,
      });
    });
    expect(oscillators.slice(2, 4).map((oscillator) => oscillator.type)).toEqual([
      'triangle',
      'sine',
    ]);
    expect(oscillators[2].frequency.values).toEqual([880, 1320]);

    emit('brick_destroy');
    expect(oscillators[4].frequency.values).toEqual([180, 60]);
    expect(oscillators[5].frequency.values).toEqual([90, 50]);
  });

  it('synthesizes purchase and wave-clear arpeggios', async () => {
    render(<SoundEffects />);
    await interact();

    emit('upgrade_purchase');
    expect(oscillators.map((oscillator) => oscillator.frequency.values[0])).toEqual([440, 660]);

    oscillators.length = 0;
    emit('wave_clear');
    expect(oscillators.map((oscillator) => oscillator.frequency.values[0])).toEqual([
      523.25, 659.25, 783.99, 1046.5,
    ]);
  });

  it('unsubscribes, removes unlock listeners, and closes audio on unmount', async () => {
    const { unmount } = render(<SoundEffects />);
    await interact();
    unmount();

    emit('brick_hit');
    await interact();
    expect(audio.resume).toHaveBeenCalledTimes(1);
    expect(oscillators).toHaveLength(0);
    expect(audio.close).toHaveBeenCalledTimes(1);
  });

  it('scales master gain with soundVolume and mutes at zero volume', async () => {
    render(<SoundEffects />);
    await interact();

    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, soundVolume: 0.4 },
    });
    emit('brick_hit');
    const masterGain = audio.createGain.mock.results[0]?.value;
    expect(masterGain.gain.value).toBeCloseTo(0.1);
    expect(oscillators).toHaveLength(1);

    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, soundVolume: 0 },
    });
    emit('brick_hit');
    expect(oscillators).toHaveLength(1);
  });

  it('enforces voice budget on dense hit workloads while keeping progression cues', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    render(<SoundEffects />);
    await interact();

    for (let i = 0; i < 30; i++) {
      emit('brick_hit');
    }
    expect(oscillators).toHaveLength(AUDIO_MAX_VOICES_PER_WINDOW);

    // Progression cues still play even when hit budget is exhausted.
    emit('upgrade_purchase');
    expect(oscillators).toHaveLength(AUDIO_MAX_VOICES_PER_WINDOW + 2);

    vi.advanceTimersByTime(AUDIO_BUDGET_WINDOW_MS + 1);
    emit('brick_hit');
    expect(oscillators).toHaveLength(AUDIO_MAX_VOICES_PER_WINDOW + 3);
  });

  it('throttles and softens collateral audio cues', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    render(<SoundEffects />);
    await interact();

    act(() => {
      effectBus.emit({
        type: 'brick_hit',
        position: [0, 0, 0],
        color: '#ffaa00',
        source: 'splash',
        collateralCount: 6,
        combo: 4,
        critical: true,
      });
      effectBus.emit({
        type: 'brick_hit',
        position: [1, 0, 0],
        color: '#ffaa00',
        source: 'explosive',
        collateralCount: 4,
      });
    });
    expect(oscillators).toHaveLength(1);

    vi.advanceTimersByTime(COLLATERAL_AUDIO_COOLDOWN_MS + 1);
    act(() => {
      effectBus.emit({
        type: 'brick_destroy',
        position: [1, 0, 0],
        color: '#ff5500',
        source: 'explosive',
        collateralCount: 3,
      });
    });
    expect(oscillators).toHaveLength(2);
  });
});
