import type { AchievementDefinition, BallType } from './types';

/**
 * Palette of colors used for bricks.
 */
export const BRICK_COLORS = [
  '#FF6B6B',
  '#4ECDC4',
  '#45B7D1',
  '#96CEB4',
  '#FFEAA7',
  '#DDA0DD',
  '#98D8C8',
  '#F7DC6F',
];

/**
 * Dimensions of the gameplay arena.
 */
export const ARENA_SIZE = { width: 12, height: 10, depth: 8 };

/** Default starting wave number. */
export const DEFAULT_WAVE = 1;
/** Default starting ball speed. */
export const DEFAULT_BALL_SPEED = 0.1;
/** Default starting ball damage. */
export const DEFAULT_BALL_DAMAGE = 1;
/** Default starting ball count. */
export const DEFAULT_BALL_COUNT = 1;
/** Default damage dealt by a click. */
export const DEFAULT_CLICK_DAMAGE = 1;
/** Damage multiplier applied by each click damage upgrade. */
export const CLICK_DAMAGE_UPGRADE_MULTIPLIER = 1.5;
/** A boss brick spawns every N waves. */
export const BOSS_WAVE_INTERVAL = 5;
/** Extra critical chance for sniper balls. */
export const SNIPER_CRIT_BONUS = 0.15;
/** Extra critical damage granted by each Overcharge perk level. */
export const CRIT_MULTIPLIER_PER_LEVEL = 0.25;
/** Extra offline earnings granted by each Moonlighting perk level. */
export const OFFLINE_EFFICIENCY_PER_LEVEL = 0.1;

/** Ball types unlocked as the player reaches each wave. */
export const BALL_TYPE_UNLOCKS: ReadonlyArray<{ type: BallType; wave: number }> = [
  { type: 'piercing', wave: 3 },
  { type: 'splash', wave: 6 },
  { type: 'sniper', wave: 9 },
];

/** Distinct colors so each ball type is readable at a glance. */
export const BALL_TYPE_COLORS: Record<BallType, string> = {
  normal: '#FFFFFF',
  piercing: '#4ECDC4',
  splash: '#FFA500',
  sniper: '#FF69B4',
};
/** Scaling factor for wave brick health. */
export const WAVE_HEALTH_SCALE_FACTOR = 0.08;
/** Scaling factor for wave score rewards. */
export const WAVE_SCORE_SCALE_FACTOR = 0.15;
/** Maximum number of balls allowed. */
export const MAX_BALL_COUNT = 20;

/** Remaining ball slots after active and queued reservations. */
export const getRemainingBallCapacity = (activeCount: number, queuedCount = 0): number =>
  Math.max(0, MAX_BALL_COUNT - activeCount - queuedCount);
/** Maximum ball speed allowed through upgrades and restored saves. */
export const MAX_BALL_SPEED = 0.3;
/** Damage multiplier applied by each damage upgrade. */
export const DAMAGE_UPGRADE_MULTIPLIER = 1.35;
/** Maximum critical hit chance allowed through upgrades. */
export const MAX_CRIT_CHANCE = 0.5;
/** Minimum wave required to prestige. */
export const PRESTIGE_MIN_WAVE = 5;
/** Permanent score multiplier gained per Vibe Crystal. */
export const PRESTIGE_CRYSTAL_BONUS = 0.25;

/**
 * Key used for local storage persistence.
 */
export const STORAGE_KEY = 'idle-bricks3d:game:v1';

/**
 * List of available achievements.
 */
export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'score-1k',
    label: 'Rising Star',
    description: 'Reach 1,000 score',
    type: 'score',
    threshold: 1000,
  },
  {
    id: 'score-10k',
    label: 'Meteoric',
    description: 'Reach 10,000 score',
    type: 'score',
    threshold: 10000,
  },
  {
    id: 'bricks-50',
    label: 'Crusher',
    description: 'Destroy 50 bricks',
    type: 'bricks',
    threshold: 50,
  },
  {
    id: 'bricks-200',
    label: 'Pulverizer',
    description: 'Destroy 200 bricks',
    type: 'bricks',
    threshold: 200,
  },
  {
    id: 'wave-3',
    label: 'Wave Rider',
    description: 'Reach wave 3',
    type: 'wave',
    threshold: 3,
  },
  {
    id: 'wave-5',
    label: 'Tide Surfer',
    description: 'Reach wave 5',
    type: 'wave',
    threshold: 5,
  },
  {
    id: 'upgrade-damage-5',
    label: 'Sharper Edge',
    description: 'Reach Ball Damage level 5',
    type: 'upgrade',
    threshold: 5,
    metric: 'ballDamage',
  },
  {
    id: 'upgrade-speed-5',
    label: 'Speed Demon',
    description: 'Reach Ball Speed level 5',
    type: 'upgrade',
    threshold: 5,
    metric: 'ballSpeed',
  },
  {
    id: 'upgrade-count-5',
    label: 'Ball Brigade',
    description: 'Reach 5 balls',
    type: 'upgrade',
    threshold: 5,
    metric: 'ballCount',
  },
  {
    id: 'upgrade-crit-10',
    label: 'Lucky Strike',
    description: 'Reach 10% Critical Hit chance',
    type: 'upgrade',
    threshold: 0.1,
    metric: 'critChance',
  },
  {
    id: 'upgrade-crit-50',
    label: 'Sharpshooter',
    description: 'Reach 50% Critical Hit chance',
    type: 'upgrade',
    threshold: 0.5,
    metric: 'critChance',
  },
];
