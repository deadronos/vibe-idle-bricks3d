import { describe, it, expect } from 'vitest';
import { clampNumber, isDefaultPersisted } from '../../store/persistence/validators';
import {
  DEFAULT_BALL_COUNT,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  DEFAULT_CLICK_DAMAGE,
  DEFAULT_WAVE,
} from '../../store/constants';
import type { GameState } from '../../store/types';

const createDefaultPersistedState = (): Partial<GameState> => ({
  score: 0,
  bricksDestroyed: 0,
  wave: DEFAULT_WAVE,
  maxWaveReached: DEFAULT_WAVE,
  ballDamage: DEFAULT_BALL_DAMAGE,
  ballDamageLevel: 1,
  ballSpeed: DEFAULT_BALL_SPEED,
  ballCount: DEFAULT_BALL_COUNT,
  critChance: 0,
  clickDamage: DEFAULT_CLICK_DAMAGE,
  clickDamageLevel: 1,
  unlockedBallTypes: ['normal'],
  prestigePerks: {
    startingBalls: 0,
    offlineEfficiency: 0,
    critMultiplier: 0,
    autoUpgrade: 0,
  },
  unlockedAchievements: [],
  settings: {
    enableBloom: true,
    enableShadows: true,
    enableSound: true,
    enableParticles: true,
    enableFullRigidPhysics: true,
    graphicsQuality: 'auto',
    compactHudEnabled: false,
    enableSABPhysics: false,
    debugMode: false,
  },
  vibeCrystals: 0,
  totalVibeCrystalsEarned: 0,
  prestigeLevel: 0,
  prestigeMultiplier: 1,
  lastSaveTime: 1,
});

describe('validators', () => {
  describe('clampNumber', () => {
    it('should return value if it is a number and >= min', () => {
      expect(clampNumber(10, 5, 0)).toBe(10);
    });

    it('should return fallback if value is not a number', () => {
      expect(clampNumber('10', 5, 0)).toBe(5);
      expect(clampNumber(null, 5, 0)).toBe(5);
      expect(clampNumber(undefined, 5, 0)).toBe(5);
    });

    it('should return fallback if value is < min', () => {
      expect(clampNumber(-1, 5, 0)).toBe(5);
    });

    it('should return fallback if value is NaN or Infinity', () => {
      expect(clampNumber(NaN, 5, 0)).toBe(5);
      expect(clampNumber(Infinity, 5, 0)).toBe(5);
    });
  });

  describe('isDefaultPersisted', () => {
    it('should return true for null or undefined', () => {
      expect(isDefaultPersisted(null)).toBe(true);
      expect(isDefaultPersisted(undefined)).toBe(true);
    });

    it('should return true for default state', () => {
      expect(isDefaultPersisted(createDefaultPersistedState())).toBe(true);
    });

    it('should treat omitted legacy fields as default', () => {
      expect(
        isDefaultPersisted({
          score: 0,
          bricksDestroyed: 0,
          wave: DEFAULT_WAVE,
          maxWaveReached: DEFAULT_WAVE,
          ballDamage: DEFAULT_BALL_DAMAGE,
          ballSpeed: DEFAULT_BALL_SPEED,
          ballCount: DEFAULT_BALL_COUNT,
          unlockedAchievements: [],
        })
      ).toBe(true);
    });

    it.each([
      ['score', 1],
      ['bricksDestroyed', 1],
      ['wave', 2],
      ['maxWaveReached', 2],
      ['ballDamage', 2],
      ['ballDamageLevel', 2],
      ['ballSpeed', 0.2],
      ['ballCount', 2],
      ['critChance', 0.1],
      ['clickDamage', 2],
      ['clickDamageLevel', 2],
      ['unlockedBallTypes', ['normal', 'piercing']],
      ['unlockedAchievements', ['score-1k']],
    ] as const)('should detect progression-only %s progress', (field, value) => {
      expect(
        isDefaultPersisted({
          ...createDefaultPersistedState(),
          [field]: value,
        })
      ).toBe(false);
    });

    it.each([
      ['enableBloom', false],
      ['enableShadows', false],
      ['enableSound', false],
      ['soundVolume', 0.5],
      ['enableParticles', false],
      ['effectsIntensity', 0.5],
      ['enableFullRigidPhysics', false],
      ['graphicsQuality', 'high'],
      ['compactHudEnabled', true],
      ['enableSABPhysics', true],
      ['debugMode', true],
    ] as const)('should detect settings-only %s progress', (field, value) => {
      const state = createDefaultPersistedState();
      expect(
        isDefaultPersisted({
          ...state,
          settings: {
            ...state.settings!,
            [field]: value,
          },
        })
      ).toBe(false);
    });

    it.each([
      ['vibeCrystals', 1],
      ['totalVibeCrystalsEarned', 1],
      ['prestigeLevel', 1],
      ['prestigeMultiplier', 1.25],
    ] as const)('should detect prestige-only %s progress', (field, value) => {
      expect(
        isDefaultPersisted({
          ...createDefaultPersistedState(),
          [field]: value,
        })
      ).toBe(false);
    });

    it.each(['startingBalls', 'offlineEfficiency', 'critMultiplier', 'autoUpgrade'] as const)(
      'should detect prestige-only %s perk progress',
      (perk) => {
        const state = createDefaultPersistedState();
        expect(
          isDefaultPersisted({
            ...state,
            prestigePerks: {
              ...state.prestigePerks!,
              [perk]: 1,
            },
          })
        ).toBe(false);
      }
    );

    it.each([
      ['settings', 'futureSetting'],
      ['settings', 'toString'],
      ['settings', 'constructor'],
      ['prestigePerks', 'futurePerk'],
      ['prestigePerks', 'toString'],
      ['prestigePerks', 'constructor'],
    ] as const)('should classify unknown %s property %s as non-meaningful', (section, property) => {
      const state = createDefaultPersistedState();
      const record = { ...state[section]! };
      Object.defineProperty(record, property, {
        configurable: true,
        enumerable: true,
        value: 1,
      });
      Reflect.set(state, section, record);

      expect(isDefaultPersisted(state)).toBe(true);
    });

    it.each([
      ['score', 'invalid'],
      ['unlockedBallTypes', 'normal'],
      ['unlockedAchievements', {}],
      ['settings', null],
      ['prestigePerks', null],
    ] as const)('should classify invalid %s value as non-meaningful', (field, value) => {
      const state = createDefaultPersistedState();
      Reflect.set(state, field, value);

      expect(isDefaultPersisted(state)).toBe(true);
    });

    it.each([
      ['settings', 'enableSound', 'yes'],
      ['settings', 'soundVolume', -0.1],
      ['settings', 'soundVolume', 1.5],
      ['settings', 'soundVolume', 'loud'],
      ['settings', 'effectsIntensity', Number.NaN],
      ['settings', 'effectsIntensity', 2],
      ['prestigePerks', 'startingBalls', 'one'],
    ] as const)(
      'should classify invalid %s.%s value as non-meaningful',
      (section, field, value) => {
        const state = createDefaultPersistedState();
        const record = { ...state[section]! };
        Reflect.set(record, field, value);
        Reflect.set(state, section, record);

        expect(isDefaultPersisted(state)).toBe(true);
      }
    );

    it.each([-1, Number.NaN, Number.POSITIVE_INFINITY, 'now'])(
      'should classify invalid save timestamp %s as non-meaningful',
      (lastSaveTime) => {
        const state = createDefaultPersistedState();
        Reflect.set(state, 'lastSaveTime', lastSaveTime);

        expect(isDefaultPersisted(state)).toBe(true);
      }
    );

    it('should ignore timestamp-only changes in a fully default save', () => {
      expect(
        isDefaultPersisted({
          ...createDefaultPersistedState(),
          lastSaveTime: Date.now(),
        })
      ).toBe(true);
    });
  });
});
