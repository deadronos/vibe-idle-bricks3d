import type { Vector3Tuple } from 'three';

/**
 * Supported visual and audio effect events.
 */
export type EffectType =
  | 'brick_hit'
  | 'brick_destroy'
  | 'shake'
  | 'upgrade_purchase'
  | 'wave_clear';

/**
 * Origin of a brick hit or destruction effect event.
 */
export type EffectSource = 'direct' | 'splash' | 'explosive';

interface EffectEventBase {
  /** Optional numeric value, e.g., for damage numbers or shake intensity. */
  amount?: number;
  /** Whether the damage came from a critical hit. */
  critical?: boolean;
  /** Combo count after this hit, used for pitch-scaled audio. */
  combo?: number;
  /** Origin of the hit or destruction event. */
  source?: EffectSource;
  /** Number of collateral targets represented by an aggregated event. */
  collateralCount?: number;
}

/** Visual effects require a world-space location and color. */
export interface SpatialEffectEvent extends EffectEventBase {
  type: 'brick_hit' | 'brick_destroy' | 'shake';
  position: Vector3Tuple;
  color: string;
}

/** Audio-only progression effects do not need a world-space location. */
export interface SoundEffectEvent extends EffectEventBase {
  type: 'upgrade_purchase' | 'wave_clear';
}

export type EffectEvent = SpatialEffectEvent | SoundEffectEvent;

/**
 * Function signature for effect event listeners.
 */
type Listener = (event: EffectEvent) => void;

/**
 * A simple event bus for decoupling game logic from visual effects.
 * Allows components to subscribe to events like brick hits without
 * coupling the store directly to the rendering components.
 */
class EffectEventBus {
  private listeners: Listener[] = [];

  /**
   * Subscribes a listener to effect events.
   *
   * @param {Listener} listener - The callback function to invoke on events.
   * @returns {Function} A cleanup function to unsubscribe the listener.
   */
  subscribe(listener: Listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  /**
   * Emits an effect event to all subscribers.
   *
   * @param {EffectEvent} event - The event data to emit.
   */
  emit(event: EffectEvent) {
    this.listeners.forEach((l) => l(event));
  }
}

/**
 * Singleton instance of the EffectEventBus.
 */
export const effectBus = new EffectEventBus();
