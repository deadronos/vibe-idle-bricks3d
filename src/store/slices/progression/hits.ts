import type { Vector3Tuple } from 'three';
import type { GameStoreSlice } from '../types';
import { effectBus, type EffectSource } from '../../../systems/EffectEventBus';
import { checkAndUnlockAchievements } from '../../achievements';
import {
  createInitialBricks,
  getUnlockedBallTypes,
  reassignBallsForUnlocks,
} from '../../createInitials';
import { getPerkLevel } from '../../prestigePerks';
import { updateBallDamages } from '../balls';
import type { BallType, Brick, GameState } from '../../types';
import { calculateScoreAmount } from './score';

/**
 * Collection of side-effect functions for brick hits.
 * Emits events to the effect bus for visual feedback.
 */
export const effects = {
  /**
   * Emits a brick hit event.
   *
   * @param {Vector3Tuple} position - The position of the hit.
   * @param {string} color - The color of the brick.
   * @param {number} amount - The damage amount.
   * @param {boolean} critical - Whether the hit was critical.
   * @param {number} combo - The combo count after this hit.
   */
  emitBrickHit: (
    position: Vector3Tuple,
    color: string,
    amount: number,
    critical = false,
    combo?: number,
    source?: EffectSource,
    collateralCount?: number
  ) => {
    effectBus.emit({
      type: 'brick_hit',
      position,
      color,
      amount,
      critical,
      combo,
      ...(source !== undefined ? { source } : {}),
      ...(collateralCount !== undefined ? { collateralCount } : {}),
    });
  },
  /**
   * Emits a brick destroy event.
   *
   * @param {Vector3Tuple} position - The position of the destroyed brick.
   * @param {string} color - The color of the brick.
   * @param {object} [options] - Optional source, crit, combo, and collateral metadata.
   */
  emitBrickDestroy: (
    position: Vector3Tuple,
    color: string,
    options?: {
      critical?: boolean;
      combo?: number;
      source?: EffectSource;
      collateralCount?: number;
    }
  ) => {
    effectBus.emit({
      type: 'brick_destroy',
      position,
      color,
      ...(options?.critical !== undefined ? { critical: options.critical } : {}),
      ...(options?.combo !== undefined ? { combo: options.combo } : {}),
      ...(options?.source !== undefined ? { source: options.source } : {}),
      ...(options?.collateralCount !== undefined
        ? { collateralCount: options.collateralCount }
        : {}),
    });
  },
};

const COLLATERAL_RADIUS_SQ = 2.5 * 2.5;

/**
 * Applies area damage from a splash or explosive hit and emits at most one
 * aggregated hit and one aggregated destroy event with full source/crit/combo context.
 */
const applyCollateralAreaDamage = (
  bricks: Brick[],
  origin: Vector3Tuple,
  excludeBrickId: string,
  damageAmount: number,
  prestigeMultiplier: number,
  source: 'explosive' | 'splash',
  critical: boolean,
  combo: number
): { nextBricks: Brick[]; scoreGain: number; bricksDestroyedGain: number } => {
  const survivors: Brick[] = [];
  let scoreGain = 0;
  let bricksDestroyedGain = 0;
  let hitCount = 0;
  let hitPosition: Vector3Tuple | null = null;
  let hitColor: string | null = null;
  let destroyCount = 0;
  let destroyPosition: Vector3Tuple | null = null;
  let destroyColor: string | null = null;

  for (const other of bricks) {
    if (other.id === excludeBrickId) {
      survivors.push(other);
      continue;
    }
    const dx = other.position[0] - origin[0];
    const dy = other.position[1] - origin[1];
    const dz = other.position[2] - origin[2];
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq > COLLATERAL_RADIUS_SQ) {
      survivors.push(other);
      continue;
    }

    hitCount += 1;
    if (hitPosition === null) {
      hitPosition = other.position;
      hitColor = other.color;
    }

    const remainingHealth = other.health - damageAmount;
    if (remainingHealth <= 0) {
      destroyCount += 1;
      if (destroyPosition === null) {
        destroyPosition = other.position;
        destroyColor = other.color;
      }
      scoreGain += Math.floor(other.value * prestigeMultiplier);
      bricksDestroyedGain += 1;
    } else {
      survivors.push({ ...other, health: remainingHealth });
    }
  }

  if (hitCount > 0 && hitPosition && hitColor) {
    effects.emitBrickHit(
      hitPosition,
      hitColor,
      damageAmount * hitCount,
      critical,
      combo,
      source,
      hitCount
    );
  }
  if (destroyCount > 0 && destroyPosition && destroyColor) {
    effects.emitBrickDestroy(destroyPosition, destroyColor, {
      critical,
      combo,
      source,
      collateralCount: destroyCount,
    });
  }

  return { nextBricks: survivors, scoreGain, bricksDestroyedGain };
};

/**
 * Internal helper to process a single hit on a brick list.
 * This is used to batch multiple hits into a single state update.
 */
const processSingleHit = (
  state: GameState,
  workingBricks: Brick[],
  hit: { brickId: string; damage: number; critical?: boolean; ballType?: BallType },
  comboCount: number
): { nextBricks: Brick[]; scoreGain: number; bricksDestroyedGain: number } => {
  const brickIndex = workingBricks.findIndex((b) => b.id === hit.brickId);
  if (brickIndex === -1) {
    return { nextBricks: workingBricks, scoreGain: 0, bricksDestroyedGain: 0 };
  }

  const brick = workingBricks[brickIndex];
  let actualDamage = hit.damage * state.comboMultiplier;

  // Piercing balls ignore armor; all other types respect the damage reduction.
  if (brick.armorMultiplier && hit.ballType !== 'piercing') {
    actualDamage = actualDamage * (1 - brick.armorMultiplier);
  }

  const newHealth = brick.health - actualDamage;
  const hitCombo = comboCount + 1;
  const isCritical = Boolean(hit.critical);

  effects.emitBrickHit(brick.position, brick.color, actualDamage, isCritical, hitCombo, 'direct');

  let scoreGain = 0;
  let bricksDestroyedGain = 0;
  let nextBricks: Brick[];

  if (newHealth <= 0) {
    effects.emitBrickDestroy(brick.position, brick.color, {
      critical: isCritical,
      combo: hitCombo,
      source: 'direct',
    });

    scoreGain = Math.floor(brick.value * state.prestigeMultiplier);
    bricksDestroyedGain = 1;
    nextBricks = workingBricks.filter((b) => b.id !== hit.brickId);

    if (brick.type === 'explosive') {
      const damageAmount = Math.max(1, Math.floor(brick.maxHealth * 0.5));
      const collateral = applyCollateralAreaDamage(
        nextBricks,
        brick.position,
        brick.id,
        damageAmount,
        state.prestigeMultiplier,
        'explosive',
        isCritical,
        hitCombo
      );
      nextBricks = collateral.nextBricks;
      scoreGain += collateral.scoreGain;
      bricksDestroyedGain += collateral.bricksDestroyedGain;
    }
  } else {
    nextBricks = workingBricks.map((b, idx) =>
      idx === brickIndex ? { ...b, health: newHealth } : b
    );
  }

  // Splash balls deal half damage to nearby bricks on every impact.
  if (hit.ballType === 'splash') {
    const splashDamage = Math.max(1, actualDamage * 0.5);
    const collateral = applyCollateralAreaDamage(
      nextBricks,
      brick.position,
      brick.id,
      splashDamage,
      state.prestigeMultiplier,
      'splash',
      isCritical,
      hitCombo
    );
    nextBricks = collateral.nextBricks;
    scoreGain += collateral.scoreGain;
    bricksDestroyedGain += collateral.bricksDestroyedGain;
  }

  return { nextBricks, scoreGain, bricksDestroyedGain };
};

/**
 * Creates the hits slice of the game store.
 * Manages brick damage, removal, combo system, and wave regeneration.
 *
 * @param {Function} set - The Zustand set function.
 * @param {Function} get - The Zustand get function.
 * @param {Object} store - The Zustand store API.
 * @returns {Object} The hits slice actions.
 */
export const createHitsSlice: GameStoreSlice<{
  damageBrick: (id: string, damage: number) => void;
  clickBrick: (id: string) => void;
  removeBrick: (id: string) => void;
  resetCombo: () => void;
  applyHits: (
    hits: Array<{ brickId: string; damage: number; critical?: boolean; ballType?: BallType }>
  ) => void;
  regenerateBricks: () => void;
}> = (set, get) => ({
  damageBrick: (id: string, damage: number) => {
    get().applyHits?.([{ brickId: id, damage }]);
  },

  clickBrick: (id: string) => {
    const state = get();
    state.applyHits?.([{ brickId: id, damage: state.clickDamage ?? 1 }]);
  },

  removeBrick: (id: string) =>
    set((state) => ({
      bricks: state.bricks.filter((brick) => brick.id !== id),
    })),

  resetCombo: () =>
    set(() => ({
      comboCount: 0,
      comboMultiplier: 1,
      lastHitTime: 0,
    })),

  applyHits: (
    hits: { brickId: string; damage: number; critical?: boolean; ballType?: BallType }[]
  ) => {
    if (!hits || hits.length === 0) return;

    set((state) => {
      let currentBricks = state.bricks;
      let totalScoreGain = 0;
      let totalBricksDestroyedGain = 0;
      let successfulHits = 0;
      const now = Date.now();
      let comboCount =
        state.comboCount > 0 && now - state.lastHitTime <= 3000 ? state.comboCount : 0;

      for (const hit of hits) {
        const { nextBricks, scoreGain, bricksDestroyedGain } = processSingleHit(
          state,
          currentBricks,
          hit,
          comboCount
        );
        const hitApplied = nextBricks !== currentBricks;
        currentBricks = nextBricks;
        totalScoreGain += scoreGain;
        totalBricksDestroyedGain += bricksDestroyedGain;
        if (hitApplied) {
          successfulHits++;
          comboCount++;
        }
      }

      const score = state.score + totalScoreGain;
      const bricksDestroyed = state.bricksDestroyed + totalBricksDestroyedGain;

      let comboUpdate = {};
      if (successfulHits > 0) {
        const newComboMultiplier = Math.min(1 + comboCount * 0.05, 3);
        comboUpdate = {
          comboCount,
          comboMultiplier: newComboMultiplier,
          lastHitTime: now,
        };
      }

      const unlockedAchievements = checkAndUnlockAchievements(state, {
        score,
        bricksDestroyed,
      });

      return {
        bricks: currentBricks,
        score,
        bricksDestroyed,
        unlockedAchievements,
        ...comboUpdate,
      };
    });
  },

  regenerateBricks: () =>
    set((state) => {
      const nextWave = state.wave + 1;
      const maxWaveReached = Math.max(state.maxWaveReached, nextWave);
      const waveBonus = calculateScoreAmount(20 * nextWave, state.prestigeMultiplier);
      const previousTypes = state.unlockedBallTypes ?? ['normal'];
      const unlockedBallTypes = getUnlockedBallTypes(nextWave, previousTypes);
      const newlyUnlocked = unlockedBallTypes.filter((type) => !previousTypes.includes(type));
      const autoUpgrade = getPerkLevel(state.prestigePerks, 'autoUpgrade');
      const ballDamage = state.ballDamage + autoUpgrade;
      const score = state.score + waveBonus;
      const unlockedAchievements = checkAndUnlockAchievements(state, {
        score,
        wave: nextWave,
        maxWaveReached,
      });

      effectBus.emit({ type: 'wave_clear', amount: nextWave });

      const announcements = [];
      if (newlyUnlocked.length > 0) {
        announcements.push(`Unlocked ${newlyUnlocked.join(', ')} ball!`);
      }
      if (autoUpgrade > 0) announcements.push(`Autoforge: +${autoUpgrade} damage`);

      const updatedBalls =
        autoUpgrade > 0 ? updateBallDamages(state.balls, ballDamage) : state.balls;
      const balls =
        newlyUnlocked.length > 0
          ? reassignBallsForUnlocks(updatedBalls, unlockedBallTypes, newlyUnlocked)
          : updatedBalls;

      return {
        bricks: createInitialBricks(nextWave),
        wave: nextWave,
        maxWaveReached,
        score,
        unlockedAchievements,
        unlockedBallTypes,
        ballDamage,
        balls,
        latestAnnouncement:
          announcements.length > 0 ? announcements.join(' ') : state.latestAnnouncement,
      };
    }),
});
