import {
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  DEFAULT_CLICK_DAMAGE,
  DEFAULT_WAVE,
  MAX_BALL_COUNT,
  MAX_BALL_SPEED,
  MAX_CRIT_CHANCE,
} from '../constants';
import { createDefaultPrestigePerks, PRESTIGE_PERKS } from '../prestigePerks';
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

const isOptionalNumber = (value: unknown, min: number, max = Number.POSITIVE_INFINITY): boolean =>
  value === undefined ||
  (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max);

const isOptionalInteger = (value: unknown, min: number, max = Number.POSITIVE_INFINITY): boolean =>
  value === undefined ||
  (typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= min &&
    value <= max);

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

const isValidRecord = (
  value: unknown,
  defaultValue: Readonly<object>,
  validate: (key: string, value: unknown) => boolean
): boolean => {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;

  const record = value as Record<string, unknown>;
  const defaultRecord = defaultValue as Readonly<Record<string, unknown>>;
  return Object.keys(record).every(
    (key) =>
      Object.hasOwn(defaultRecord, key) && (record[key] === undefined || validate(key, record[key]))
  );
};

const getDefaultSettings = (): GameSettings => {
  const defaultGraphicsSettings = computeGraphicsSettings('auto');

  return {
    ...defaultGraphicsSettings,
    enableSound: true,
    soundVolume: 1,
    effectsIntensity: 1,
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

const isUnitInterval = (value: unknown): boolean =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;

const isValidSettings = (value: unknown): boolean => {
  const graphicsQualities = new Set(['auto', 'low', 'medium', 'high']);
  const defaultSettings = getDefaultSettings();

  return isValidRecord(value, defaultSettings, (key, setting) => {
    if (key === 'graphicsQuality') {
      return typeof setting === 'string' && graphicsQualities.has(setting);
    }
    if (key === 'soundVolume' || key === 'effectsIntensity') {
      return isUnitInterval(setting);
    }
    return typeof setting === typeof defaultSettings[key as keyof GameSettings];
  });
};

const isValidPrestigePerks = (value: unknown): boolean => {
  const defaults = createDefaultPrestigePerks();
  const maxLevels = new Map(PRESTIGE_PERKS.map((perk) => [perk.id, perk.maxLevel]));

  return isValidRecord(value, defaults, (key, level) =>
    isOptionalInteger(level, 0, maxLevels.get(key as keyof typeof defaults))
  );
};

const isValidBallTypes = (value: unknown): boolean =>
  value === undefined ||
  (Array.isArray(value) &&
    value.every((type) => ['normal', 'piercing', 'splash', 'sniper'].includes(type as string)));

const isValidAchievements = (value: unknown): boolean =>
  value === undefined ||
  (Array.isArray(value) && value.every((achievement) => typeof achievement === 'string'));

const isValidPersistedState = (s: Partial<GameState>): boolean => {
  if (
    !isOptionalNumber(s.score, 0) ||
    !isOptionalNumber(s.bricksDestroyed, 0) ||
    !isOptionalInteger(s.wave, DEFAULT_WAVE) ||
    !isOptionalInteger(s.maxWaveReached, DEFAULT_WAVE) ||
    !isOptionalNumber(s.ballDamage, 1) ||
    !isOptionalInteger(s.ballDamageLevel, 1) ||
    !isOptionalNumber(s.ballSpeed, 0.02, MAX_BALL_SPEED) ||
    !isOptionalInteger(s.ballCount, 1, MAX_BALL_COUNT) ||
    !isOptionalNumber(s.critChance, 0, MAX_CRIT_CHANCE) ||
    !isOptionalNumber(s.clickDamage, DEFAULT_CLICK_DAMAGE) ||
    !isOptionalInteger(s.clickDamageLevel, 1) ||
    !isValidBallTypes(s.unlockedBallTypes) ||
    !isValidPrestigePerks(s.prestigePerks) ||
    !isValidAchievements(s.unlockedAchievements) ||
    !isValidSettings(s.settings) ||
    !isOptionalNumber(s.vibeCrystals, 0) ||
    !isOptionalNumber(s.totalVibeCrystalsEarned, 0) ||
    !isOptionalInteger(s.prestigeLevel, 0) ||
    !isOptionalNumber(s.prestigeMultiplier, 1) ||
    !isValidSaveTimestamp(s.lastSaveTime)
  ) {
    return false;
  }

  return true;
};

const isDefaultState = (s: Partial<GameState>): boolean =>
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
  isDefaultValue(s.totalVibeCrystalsEarned, 0) &&
  isDefaultValue(s.prestigeLevel, 0) &&
  isDefaultValue(s.prestigeMultiplier, 1);

/**
 * Checks if persisted state lacks meaningful, valid progress.
 * Invalid data is non-meaningful so storage fallback can prefer a valid meta snapshot.
 *
 * @param {Partial<GameState> | null | undefined} s - The state to check.
 * @returns {boolean} True if the state is default, legacy-empty, or invalid.
 */
export const isDefaultPersisted = (s: Partial<GameState> | null | undefined): boolean => {
  if (s === null || s === undefined) return true;
  if (typeof s !== 'object' || Array.isArray(s)) return true;

  return !isValidPersistedState(s) || isDefaultState(s);
};
