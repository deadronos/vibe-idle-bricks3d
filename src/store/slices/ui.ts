import type { Brick, GameActions, GameDataState, GameEntitiesState, GameSettings } from '../types';
import type { GameStoreSlice } from './types';
import {
  detectDeviceProfile,
  selectAutoQualityTier,
  type DeviceProfile,
} from '../../utils/deviceProfile';

/**
 * Graphics quality presets.
 * 'auto' detects device capabilities.
 */
export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

/** Keys of GameSettings that represent toggleable boolean settings */
type BooleanSettingKeys =
  | 'enableBloom'
  | 'enableShadows'
  | 'enableSound'
  | 'enableParticles'
  | 'enableFullRigidPhysics'
  | 'enableSABPhysics'
  | 'debugMode';

/**
 * Set of keys for runtime validation of toggleable settings.
 */
const BOOLEAN_SETTING_KEYS: Set<string> = new Set([
  'enableBloom',
  'enableShadows',
  'enableSound',
  'enableParticles',
  'enableFullRigidPhysics',
  'enableSABPhysics',
  'debugMode',
]);

/**
 * UI-related actions for the game store.
 */
type UiActions = Pick<
  GameActions,
  | 'togglePause'
  | 'toggleSetting'
  | 'setGraphicsQuality'
  | 'setAdaptiveQualityTier'
  | 'setSoundVolume'
  | 'setEffectsIntensity'
  | 'announce'
  | 'setUseRapierPhysics'
  | 'setRapierActive'
  | 'setRapierLoading'
  | 'setRapierInitError'
  | 'setBuyMultiplier'
  | 'setTargetedBrickId'
  | 'cycleTargetBrick'
  | 'tapTargetedBrick'
>;

/**
 * UI-related state for the game store.
 */
type UiState = Pick<
  GameEntitiesState,
  | 'isPaused'
  | 'useRapierPhysics'
  | 'rapierActive'
  | 'rapierLoading'
  | 'rapierInitError'
  | 'buyMultiplier'
  | 'targetedBrickId'
  | 'tapAnnouncement'
  | 'adaptiveQualityTier'
> &
  Pick<GameDataState, 'latestAnnouncement'>;

/**
 * Resolves the currently targeted brick, falling back to the first live brick.
 */
export function resolveTargetBrick(
  bricks: Brick[],
  targetedBrickId: string | null | undefined
): Brick | null {
  if (bricks.length === 0) return null;
  if (targetedBrickId) {
    const match = bricks.find((brick) => brick.id === targetedBrickId);
    if (match) return match;
  }
  return bricks[0] ?? null;
}

/**
 * Computes the graphics settings based on the selected quality level and device profile.
 *
 * @param {GraphicsQuality} quality - The desired graphics quality level.
 * @param {DeviceProfile} [profile] - The device profile to use for 'auto' detection. Defaults to current device detection.
 * @returns {Pick<GameSettings, 'enableBloom' | 'enableShadows' | 'enableParticles' | 'enableFullRigidPhysics'>} Partial settings object with computed values.
 */
export const computeGraphicsSettings = (
  quality: GraphicsQuality,
  profile: DeviceProfile = detectDeviceProfile()
): Pick<
  GameSettings,
  'enableBloom' | 'enableShadows' | 'enableParticles' | 'enableFullRigidPhysics'
> => {
  const effectiveQuality = quality === 'auto' ? selectAutoQualityTier(profile) : quality;

  if (effectiveQuality === 'low') {
    return {
      enableBloom: false,
      enableShadows: false,
      enableParticles: false,
      enableFullRigidPhysics: false,
    };
  }

  if (effectiveQuality === 'medium') {
    return {
      enableBloom: true,
      enableShadows: true,
      enableParticles: true,
      enableFullRigidPhysics: true,
    };
  }

  return {
    enableBloom: true,
    enableShadows: true,
    enableParticles: true,
    enableFullRigidPhysics: true,
  };
};

/** Duration in milliseconds before an announcement is cleared. */
const ANNOUNCEMENT_DURATION_MS = 4000;

/**
 * Creates the UI slice of the game store.
 * Manages pause state, settings, announcements, and physics engine state.
 *
 * @param {Function} set - The Zustand set function.
 * @returns {UiActions & UiState} The UI slice state and actions.
 */
export const createUiSlice: GameStoreSlice<UiActions & UiState> = (set, get) => {
  let announcementTimer: ReturnType<typeof setTimeout> | null = null;
  let announcementToken = 0;

  return {
    isPaused: false,
    useRapierPhysics: Boolean(computeGraphicsSettings('auto').enableFullRigidPhysics),
    rapierActive: false,
    rapierLoading: false,
    rapierInitError: null,
    latestAnnouncement: null,
    buyMultiplier: 1,
    targetedBrickId: null,
    tapAnnouncement: null,
    adaptiveQualityTier: null,

    togglePause: () =>
      set((state) => ({
        isPaused: !state.isPaused,
      })),

    toggleSetting: (key) =>
      set((state) => {
        // Runtime guard: only toggle boolean settings
        if (!BOOLEAN_SETTING_KEYS.has(key)) {
          console.warn(`toggleSetting: "${key}" is not a toggleable boolean setting`);
          return {};
        }

        const settingKey = key as BooleanSettingKeys;
        const current = state.settings[settingKey] ?? false;
        const nextSettings: GameSettings = {
          ...state.settings,
          [settingKey]: !current,
        };

        if (settingKey === 'enableFullRigidPhysics') {
          const enabled = Boolean(nextSettings.enableFullRigidPhysics);
          return {
            settings: nextSettings,
            useRapierPhysics: enabled,
            ...(enabled ? { rapierInitError: null } : { rapierLoading: false }),
          };
        }

        return {
          settings: nextSettings,
        };
      }),

    setAdaptiveQualityTier: (tier) =>
      set((state) => (state.adaptiveQualityTier === tier ? state : { adaptiveQualityTier: tier })),

    setGraphicsQuality: (value) =>
      set((state) => {
        const profile = detectDeviceProfile();
        const nextSettingsPartial = computeGraphicsSettings(value, profile);
        const nextSettings: GameSettings = {
          ...state.settings,
          ...nextSettingsPartial,
          graphicsQuality: value,
        };

        const enabled = Boolean(nextSettings.enableFullRigidPhysics);
        return {
          settings: nextSettings,
          adaptiveQualityTier: null,
          useRapierPhysics: enabled,
          ...(enabled ? { rapierInitError: null } : { rapierLoading: false }),
        };
      }),

    setSoundVolume: (value) =>
      set((state) => {
        const clamped = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
        return {
          settings: {
            ...state.settings,
            soundVolume: Math.round(clamped * 100) / 100,
          },
        };
      }),

    setEffectsIntensity: (value) =>
      set((state) => {
        const clamped = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
        return {
          settings: {
            ...state.settings,
            effectsIntensity: Math.round(clamped * 100) / 100,
          },
        };
      }),

    announce: (msg: string) => {
      if (announcementTimer !== null) {
        clearTimeout(announcementTimer);
        announcementTimer = null;
      }

      const token = ++announcementToken;
      set(() => ({ latestAnnouncement: msg }));

      announcementTimer = setTimeout(() => {
        if (announcementToken !== token) return;
        announcementTimer = null;

        try {
          set((state) => (state.latestAnnouncement === msg ? { latestAnnouncement: null } : {}));
        } catch {
          // ignore
        }
      }, ANNOUNCEMENT_DURATION_MS);
    },

    setUseRapierPhysics: (enabled) =>
      set(() => ({
        useRapierPhysics: enabled,
        ...(enabled ? { rapierInitError: null } : { rapierLoading: false }),
      })),
    setRapierActive: (active) =>
      set((state) => ({
        rapierActive: active,
        rapierLoading: active ? false : state.rapierLoading,
        rapierInitError: active ? null : state.rapierInitError,
      })),
    setRapierLoading: (loading) => set(() => ({ rapierLoading: loading })),
    setRapierInitError: (msg) =>
      set(() => ({
        rapierInitError: msg,
        ...(msg ? { rapierLoading: false } : {}),
      })),
    setBuyMultiplier: (multiplier) => set(() => ({ buyMultiplier: multiplier })),
    setTargetedBrickId: (id) => set(() => ({ targetedBrickId: id })),
    cycleTargetBrick: (direction = 1) => {
      const state = get();
      if (state.isPaused) {
        set(() => ({ tapAnnouncement: 'Cannot select brick while paused.' }));
        return;
      }
      if (state.bricks.length === 0) {
        set(() => ({ targetedBrickId: null, tapAnnouncement: 'No bricks available.' }));
        return;
      }

      const current = resolveTargetBrick(state.bricks, state.targetedBrickId);
      const currentIndex = current ? state.bricks.findIndex((brick) => brick.id === current.id) : 0;
      const nextIndex = (currentIndex + direction + state.bricks.length) % state.bricks.length;
      const nextBrick = state.bricks[nextIndex];
      if (!nextBrick) return;

      set(() => ({
        targetedBrickId: nextBrick.id,
        tapAnnouncement: `Targeted ${nextBrick.type} brick, ${Math.ceil(nextBrick.health)} of ${Math.ceil(nextBrick.maxHealth)} HP (${nextIndex + 1} of ${state.bricks.length}).`,
      }));
    },
    tapTargetedBrick: () => {
      const state = get();
      if (state.isPaused) {
        set(() => ({ tapAnnouncement: 'Cannot tap brick while paused.' }));
        return;
      }

      const target = resolveTargetBrick(state.bricks, state.targetedBrickId);
      if (!target) {
        set(() => ({ targetedBrickId: null, tapAnnouncement: 'No bricks available to tap.' }));
        return;
      }

      const damage = state.clickDamage ?? 1;
      state.clickBrick(target.id);

      const nextState = get();
      const remaining = nextState.bricks.find((brick) => brick.id === target.id);
      if (remaining) {
        set(() => ({
          targetedBrickId: remaining.id,
          tapAnnouncement: `Tapped ${remaining.type} brick for ${damage} damage, ${Math.ceil(remaining.health)} HP remaining.`,
        }));
        return;
      }

      const nextTarget = resolveTargetBrick(nextState.bricks, null);
      set(() => ({
        targetedBrickId: nextTarget?.id ?? null,
        tapAnnouncement: nextTarget
          ? `Destroyed ${target.type} brick for ${damage} damage. Next target: ${nextTarget.type} brick, ${Math.ceil(nextTarget.health)} of ${Math.ceil(nextTarget.maxHealth)} HP.`
          : `Destroyed ${target.type} brick for ${damage} damage. Wave cleared!`,
      }));
    },
  };
};
