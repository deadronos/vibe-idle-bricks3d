import type { Vector3Tuple } from 'three';
import type { PrestigePerkId, PrestigePerkLevels } from './prestigePerks';

/**
 * Brick types available in the game.
 */
export type BrickType = 'normal' | 'golden' | 'armor' | 'explosive' | 'boss';

/**
 * Ball behaviours available in the game.
 */
export type BallType = 'normal' | 'piercing' | 'splash' | 'sniper';

/**
 * Represents a single brick in the game world.
 */
export interface Brick {
  /** Unique identifier for the brick. */
  id: string;
  /** Position in 3D space [x, y, z]. */
  position: Vector3Tuple;
  /** Current health of the brick. */
  health: number;
  /** Maximum health of the brick. */
  maxHealth: number;
  /** Color hex string. */
  color: string;
  /** Score value awarded upon destruction. */
  value: number;
  /** The type of the brick. */
  type: BrickType;
  /** Damage reduction multiplier (0.5 = 50% damage taken). */
  armorMultiplier?: number; // For armor bricks (damage reduction, e.g., 0.5 = 50% reduction)
}

/**
 * Represents a ball in the game world.
 */
export interface Ball {
  /** Unique identifier for the ball. */
  id: string;
  /** Position in 3D space [x, y, z]. */
  position: Vector3Tuple;
  /** Velocity vector [x, y, z]. */
  velocity: Vector3Tuple;
  /** Radius of the ball. */
  radius: number;
  /** Damage inflicted by the ball on collision. */
  damage: number;
  /** Color hex string. */
  color: string;
  /** Behaviour applied on brick hits. */
  type?: BallType;
}

/**
 * Interface for upgrade definitions.
 */
export interface Upgrade {
  id: string;
  name: string;
  description: string;
  baseCost: number;
  costMultiplier: number;
  level: number;
  maxLevel: number;
  effect: () => void;
}

/**
 * Game configuration settings.
 */
export interface GameSettings {
  /** Enable bloom post-processing effect. */
  enableBloom: boolean;
  /** Enable dynamic shadows. */
  enableShadows: boolean;
  /** Enable game sounds. */
  enableSound: boolean;
  /** Master sound effects volume (0 to 1). */
  soundVolume?: number;
  /** Enable particle effects. */
  enableParticles: boolean;
  /** Visual and collateral effects intensity multiplier (0 to 1). */
  effectsIntensity?: number;
  /** Enable Rapier physics engine. */
  enableFullRigidPhysics?: boolean;
  /** Graphics quality preset. */
  graphicsQuality?: 'auto' | 'low' | 'medium' | 'high';
  /** Toggle compact HUD mode. */
  compactHudEnabled?: boolean;
  /** Enable SharedArrayBuffer-backed physics runtime (experimental). */
  enableSABPhysics?: boolean;
  /** Enable debug logging. */
  debugMode?: boolean;
}

/**
 * Types of achievements.
 */
export type AchievementType = 'score' | 'bricks' | 'wave' | 'upgrade';

/**
 * Definition of an achievement.
 */
export interface AchievementDefinition {
  id: string;
  label: string;
  description: string;
  type: AchievementType;
  threshold: number;
  metric?: 'ballDamage' | 'ballSpeed' | 'ballCount' | 'critChance';
}

/**
 * Persistent game data state (saved to local storage).
 */
export interface GameDataState {
  score: number;
  bricksDestroyed: number;
  wave: number;
  maxWaveReached: number;
  unlockedAchievements: string[];
  isRehydrated: boolean;
  settings: GameSettings;
  // Prestige system
  vibeCrystals: number;
  totalVibeCrystalsEarned: number;
  prestigeLevel: number;
  prestigeMultiplier: number;
  /** Permanent perks purchased with Vibe Crystals. */
  prestigePerks: PrestigePerkLevels;
  /** Ball types unlocked by reaching wave milestones. */
  unlockedBallTypes: BallType[];
  // Combo system
  comboCount: number;
  comboMultiplier: number;
  lastHitTime: number;
  // Ephemeral ARIA announcements (not persisted)
  latestAnnouncement?: string | null;
}

/**
 * Multiplier for purchasing multiple upgrades at once.
 */
export type BuyMultiplier = 1 | 10 | 100 | 'max';

/**
 * Ephemeral game entities state (reset on reload usually, but some persisted).
 */
export interface GameEntitiesState {
  bricks: Brick[];
  balls: Ball[];
  isPaused: boolean;
  ballSpawnQueue: number;
  lastBallSpawnTime: number;
  lastSaveTime?: number;
  /** Multiplier for purchasing multiple upgrades at once. Not persisted. */
  buyMultiplier?: BuyMultiplier;
  /** Currently targeted brick ID for keyboard tapping. Not persisted. */
  targetedBrickId?: string | null;
  /** Ephemeral ARIA announcement for keyboard brick targeting and tapping. */
  tapAnnouncement?: string | null;
  /** Runtime adaptive quality tier override when graphicsQuality is 'auto'. Not persisted. */
  adaptiveQualityTier?: 'low' | 'medium' | 'high' | null;
  // Rapier runtime control
  useRapierPhysics?: boolean;
  rapierActive?: boolean;
  rapierLoading?: boolean;
  rapierInitError?: string | null;
}

/**
 * State related to player upgrades.
 */
export interface UpgradeState {
  ballDamage: number;
  /** Number of damage upgrades purchased; absent in legacy saves. */
  ballDamageLevel?: number;
  ballSpeed: number;
  ballCount: number;
  critChance: number;
  /** Damage dealt by clicking a brick. */
  clickDamage: number;
  /** Number of click damage upgrades purchased. */
  clickDamageLevel: number;
}

/**
 * Actions available to modify the game state.
 */
export interface GameActions {
  addScore: (amount: number) => void;
  spawnBall: () => void;
  removeBall: (id: string) => void;
  updateBallPosition: (id: string, position: Vector3Tuple) => void;
  updateBallVelocity: (id: string, velocity: Vector3Tuple) => void;
  damageBrick: (id: string, damage: number) => void;
  removeBrick: (id: string) => void;
  regenerateBricks: () => void;
  togglePause: () => void;
  upgradeBallDamage: () => void;
  upgradeBallSpeed: () => void;
  upgradeBallCount: () => void;
  upgradeCritChance: () => void;
  upgradeClickDamage: () => void;
  getBallDamageCost: () => number;
  getBallSpeedCost: () => number;
  getBallCountCost: () => number;
  getCritChanceCost: () => number;
  getClickDamageCost: () => number;
  /** Applies click damage to a brick. */
  clickBrick: (id: string) => void;
  resetGame: () => void;
  queueBallSpawns: (count: number) => void;
  tryProcessBallSpawnQueue: () => void;
  forceProcessAllQueuedBalls: () => void;
  toggleSetting: (key: keyof GameSettings) => void;
  setGraphicsQuality?: (value: 'auto' | 'low' | 'medium' | 'high') => void;
  setAdaptiveQualityTier?: (tier: 'low' | 'medium' | 'high' | null) => void;
  setSoundVolume?: (value: number) => void;
  setEffectsIntensity?: (value: number) => void;
  announce?: (msg: string) => void;
  /** Sets the multiplier for purchasing multiple upgrades. */
  setBuyMultiplier?: (multiplier: BuyMultiplier) => void;
  /** Sets the currently targeted brick ID for keyboard tapping. */
  setTargetedBrickId?: (id: string | null) => void;
  /** Cycles the targeted brick forward (1) or backward (-1). */
  cycleTargetBrick?: (direction?: 1 | -1) => void;
  /** Applies click damage to the currently targeted brick. */
  tapTargetedBrick?: () => void;
  // Prestige actions
  performPrestige: () => void;
  getPrestigeReward: () => number;
  purchasePrestigePerk: (perkId: PrestigePerkId) => void;
  getPrestigePerkCost: (perkId: PrestigePerkId) => number;
  // Combo actions
  resetCombo: () => void;
  // Rapier control APIs (runtime)
  setUseRapierPhysics?: (enabled: boolean) => void;
  setRapierActive?: (active: boolean) => void;
  setRapierLoading?: (loading: boolean) => void;
  setRapierInitError?: (msg: string | null) => void;
  applyHits: (
    hits: Array<{ brickId: string; damage: number; critical?: boolean; ballType?: BallType }>
  ) => void;
}

/**
 * Complete game state interface, combining data, entities, upgrades, and actions.
 */
export type GameState = GameDataState & GameEntitiesState & UpgradeState & GameActions;
