import type { Vector3Tuple } from 'three';
import type { GameStoreSlice } from '../types';
import { effectBus, type EffectEvent, type EffectSource } from '../../../systems/EffectEventBus';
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
 * Input payload describing a single brick hit event.
 */
export interface HitInput {
  brickId: string;
  damage: number;
  critical?: boolean;
  ballType?: BallType;
}

/**
 * Result of a pure hit or wave transition, separating state changes from effects.
 */
export interface HitTransitionResult<TState extends Partial<GameState> = Partial<GameState>> {
  nextState: TState;
  effects: EffectEvent[];
}

const COLLATERAL_RADIUS_SQ = 2.5 * 2.5;
const COMBO_WINDOW_MS = 3000;

/**
 * Builds a brick hit effect event without emitting it.
 */
const buildBrickHitEffect = (
  position: Vector3Tuple,
  color: string,
  amount: number,
  critical = false,
  combo?: number,
  source?: EffectSource,
  collateralCount?: number
): EffectEvent => ({
  type: 'brick_hit',
  position,
  color,
  amount,
  critical,
  combo,
  ...(source !== undefined ? { source } : {}),
  ...(collateralCount !== undefined ? { collateralCount } : {}),
});

/**
 * Builds a brick destroy effect event without emitting it.
 */
const buildBrickDestroyEffect = (
  position: Vector3Tuple,
  color: string,
  options?: {
    critical?: boolean;
    combo?: number;
    source?: EffectSource;
    collateralCount?: number;
  }
): EffectEvent => ({
  type: 'brick_destroy',
  position,
  color,
  ...(options?.critical !== undefined ? { critical: options.critical } : {}),
  ...(options?.combo !== undefined ? { combo: options.combo } : {}),
  ...(options?.source !== undefined ? { source: options.source } : {}),
  ...(options?.collateralCount !== undefined ? { collateralCount: options.collateralCount } : {}),
});

/**
 * Emits a list of effect events to the global effect bus after a committed transition.
 */
export const emitEffectEvents = (events: readonly EffectEvent[]): void => {
  for (const event of events) {
    effectBus.emit(event);
  }
};

/**
 * Applies area damage from a splash or explosive hit and collects at most one
 * aggregated hit and one aggregated destroy effect with full source/crit/combo context.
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
): {
  nextBricks: Brick[];
  scoreGain: number;
  bricksDestroyedGain: number;
  effects: EffectEvent[];
} => {
  const survivors: Brick[] = [];
  const effects: EffectEvent[] = [];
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
    effects.push(
      buildBrickHitEffect(
        hitPosition,
        hitColor,
        damageAmount * hitCount,
        critical,
        combo,
        source,
        hitCount
      )
    );
  }
  if (destroyCount > 0 && destroyPosition && destroyColor) {
    effects.push(
      buildBrickDestroyEffect(destroyPosition, destroyColor, {
        critical,
        combo,
        source,
        collateralCount: destroyCount,
      })
    );
  }

  return { nextBricks: survivors, scoreGain, bricksDestroyedGain, effects };
};

/**
 * Pure helper to process a single hit against a working brick list.
 */
const processSingleHit = (
  state: Pick<GameState, 'comboMultiplier' | 'prestigeMultiplier'>,
  workingBricks: Brick[],
  hit: HitInput,
  comboCount: number
): {
  nextBricks: Brick[];
  scoreGain: number;
  bricksDestroyedGain: number;
  effects: EffectEvent[];
} => {
  const brickIndex = workingBricks.findIndex((b) => b.id === hit.brickId);
  if (brickIndex === -1) {
    return { nextBricks: workingBricks, scoreGain: 0, bricksDestroyedGain: 0, effects: [] };
  }

  const brick = workingBricks[brickIndex];
  const effects: EffectEvent[] = [];
  let actualDamage = hit.damage * state.comboMultiplier;

  // Piercing balls ignore armor; all other types respect the damage reduction.
  if (brick.armorMultiplier && hit.ballType !== 'piercing') {
    actualDamage = actualDamage * (1 - brick.armorMultiplier);
  }

  const newHealth = brick.health - actualDamage;
  const hitCombo = comboCount + 1;
  const isCritical = Boolean(hit.critical);

  effects.push(
    buildBrickHitEffect(brick.position, brick.color, actualDamage, isCritical, hitCombo, 'direct')
  );

  let scoreGain = 0;
  let bricksDestroyedGain = 0;
  let nextBricks: Brick[];

  if (newHealth <= 0) {
    effects.push(
      buildBrickDestroyEffect(brick.position, brick.color, {
        critical: isCritical,
        combo: hitCombo,
        source: 'direct',
      })
    );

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
      effects.push(...collateral.effects);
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
    effects.push(...collateral.effects);
  }

  return { nextBricks, scoreGain, bricksDestroyedGain, effects };
};

/**
 * Pure reducer that applies a batch of hits and returns the next state patch and effects.
 */
export const reduceApplyHits = (
  state: GameState,
  hits: readonly HitInput[],
  now = Date.now()
): HitTransitionResult => {
  if (!hits || hits.length === 0) {
    return { nextState: {}, effects: [] };
  }

  let currentBricks = state.bricks;
  let totalScoreGain = 0;
  let totalBricksDestroyedGain = 0;
  let successfulHits = 0;
  const collectedEffects: EffectEvent[] = [];
  let comboCount =
    state.comboCount > 0 && now - state.lastHitTime <= COMBO_WINDOW_MS ? state.comboCount : 0;

  for (const hit of hits) {
    const result = processSingleHit(state, currentBricks, hit, comboCount);
    const hitApplied = result.nextBricks !== currentBricks;
    currentBricks = result.nextBricks;
    totalScoreGain += result.scoreGain;
    totalBricksDestroyedGain += result.bricksDestroyedGain;
    collectedEffects.push(...result.effects);
    if (hitApplied) {
      successfulHits++;
      comboCount++;
    }
  }

  const score = state.score + totalScoreGain;
  const bricksDestroyed = state.bricksDestroyed + totalBricksDestroyedGain;

  let comboUpdate: Partial<Pick<GameState, 'comboCount' | 'comboMultiplier' | 'lastHitTime'>> = {};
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
    nextState: {
      bricks: currentBricks,
      score,
      bricksDestroyed,
      unlockedAchievements,
      ...comboUpdate,
    },
    effects: collectedEffects,
  };
};

/**
 * Pure reducer that advances to the next wave and returns the next state patch and wave-clear effect.
 */
export const reduceRegenerateBricks = (state: GameState): HitTransitionResult => {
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

  const announcements: string[] = [];
  if (newlyUnlocked.length > 0) {
    announcements.push(`Unlocked ${newlyUnlocked.join(', ')} ball!`);
  }
  if (autoUpgrade > 0) {
    announcements.push(`Autoforge: +${autoUpgrade} damage`);
  }

  const updatedBalls = autoUpgrade > 0 ? updateBallDamages(state.balls, ballDamage) : state.balls;
  const balls =
    newlyUnlocked.length > 0
      ? reassignBallsForUnlocks(updatedBalls, unlockedBallTypes, newlyUnlocked)
      : updatedBalls;

  return {
    nextState: {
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
    },
    effects: [{ type: 'wave_clear', amount: nextWave }],
  };
};

/**
 * Creates the hits slice of the game store.
 * Manages brick damage, removal, combo system, and wave regeneration.
 *
 * @param {Function} set - The Zustand set function.
 * @param {Function} get - The Zustand get function.
 * @returns {Object} The hits slice actions.
 */
export const createHitsSlice: GameStoreSlice<{
  damageBrick: (id: string, damage: number) => void;
  clickBrick: (id: string) => void;
  removeBrick: (id: string) => void;
  resetCombo: () => void;
  applyHits: (hits: HitInput[]) => void;
  regenerateBricks: () => void;
}> = (set, get) => ({
  damageBrick: (id: string, damage: number) => {
    get().applyHits([{ brickId: id, damage }]);
  },

  clickBrick: (id: string) => {
    const state = get();
    state.applyHits([{ brickId: id, damage: state.clickDamage ?? 1 }]);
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

  applyHits: (hits: HitInput[]) => {
    if (!hits || hits.length === 0) return;

    const now = Date.now();
    let pendingEffects: EffectEvent[] = [];
    set((state) => {
      const transition = reduceApplyHits(state, hits, now);
      pendingEffects = transition.effects;
      return transition.nextState;
    });
    emitEffectEvents(pendingEffects);
  },

  regenerateBricks: () => {
    let pendingEffects: EffectEvent[] = [];
    set((state) => {
      const transition = reduceRegenerateBricks(state);
      pendingEffects = transition.effects;
      return transition.nextState;
    });
    emitEffectEvents(pendingEffects);
  },
});
