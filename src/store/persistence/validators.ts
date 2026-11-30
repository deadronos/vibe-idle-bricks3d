import {
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  DEFAULT_CLICK_DAMAGE,
  DEFAULT_WAVE,
} from '../constants';
import { createDefaultPrestigePerks } from '../prestigePerks';
import type { GameSettings, GameState } from '../types';
import { computeGraphicsSettings } from '../slices/ui';

/**
 * Validates a number, ensuring it's finite and above a minimum value.
 *
 * @param {unknown} value - The value to check.
 * @param {number} fallback - The fallback value if invalid.
 * @param {number} min - The minimum allowed value.
 * @returns {number} The valid number.
 */
export const clampNumber = (value: unknown, fallback: number, min: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min ? value : fallback;

const isDefaultValue = (value: unknown, defaultValue: unknown): boolean =>
  value === undefined || Object.is(value, defaultValue);

const isDefaultArray = (value: unknown, defaultValue: readonly unknown[]): boolean =>
  value === undefined ||
  (Array.isArray(value) &&
    value.length === defaultValue.length &&
    value.every((item, index) => Object.is(item, defaultValue[index])));

const isValidSaveTimestamp = (value: unknown): boolean =>
  value === undefined || (typeof value === 'number' && Number.isFinite(value) && value >= 0);

const isDefaultRecord = (value: unknown, defaultValue: Readonly<object>): boolean => {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;

  const record = value as Record<string, unknown>;
  const defaultRecord = defaultValue as Readonly<Record<string, unknown>>;
  return (
    Object.keys(record).every((key) => Object.hasOwn(defaultRecord, key)) &&
    Object.entries(defaultRecord).every(([key, item]) => isDefaultValue(record[key], item))
  );
};

const getDefaultSettings = (): GameSettings => {
  const defaultGraphicsSettings = computeGraphicsSettings('auto');

  return {
    ...defaultGraphicsSettings,
    enableSound: true,
    enableFullRigidPhysics: defaultGraphicsSettings.enableFullRigidPhysics,
    graphicsQuality: 'auto',
    compactHudEnabled:
      typeof window !== 'undefined' && typeof window.innerWidth === 'number'
        ? window.innerWidth <= 768
        : false,
    enableSABPhysics: false,
    debugMode: false,
  };
};

/**
 * Checks if the persisted state matches the default (initial) state.
 * Used to determine if a state represents meaningful progress.
 *
 * @param {Partial<GameState> | null | undefined} s - The state to check.
 * @returns {boolean} True if the state is default or empty.
 */
export const isDefaultPersisted = (s: Partial<GameState> | null | undefined): boolean => {
  if (!s) return true;

  return (
    isDefaultValue(s.score, 0) &&
    isDefaultValue(s.bricksDestroyed, 0) &&
    isDefaultValue(s.wave, DEFAULT_WAVE) &&
    isDefaultValue(s.maxWaveReached, DEFAULT_WAVE) &&
    isDefaultValue(s.ballDamage, DEFAULT_BALL_DAMAGE) &&
    isDefaultValue(s.ballDamageLevel, 1) &&
    isDefaultValue(s.ballSpeed, DEFAULT_BALL_SPEED) &&
    isDefaultValue(s.ballCount, DEFAULT_BALL_COUNT) &&
    isDefaultValue(s.critChance, 0) &&
    isDefaultValue(s.clickDamage, DEFAULT_CLICK_DAMAGE) &&
    isDefaultValue(s.clickDamageLevel, 1) &&
    isDefaultArray(s.unlockedBallTypes, ['normal']) &&
    isDefaultRecord(s.prestigePerks, createDefaultPrestigePerks()) &&
    isDefaultArray(s.unlockedAchievements, []) &&
    isDefaultRecord(s.settings, getDefaultSettings()) &&
    isDefaultValue(s.vibeCrystals, 0) &&
    isDefaultValue(s.prestigeLevel, 0) &&
    isDefaultValue(s.prestigeMultiplier, 1) &&
    isValidSaveTimestamp(s.lastSaveTime)
  );
};
