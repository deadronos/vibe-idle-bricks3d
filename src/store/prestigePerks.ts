import { DEFAULT_BALL_COUNT, MAX_BALL_COUNT, PRESTIGE_CRYSTAL_BONUS } from './constants';

export type PrestigePerkId =
  | 'startingBalls'
  | 'offlineEfficiency'
  | 'critMultiplier'
  | 'autoUpgrade';

export interface PrestigePerkDefinition {
  id: PrestigePerkId;
  name: string;
  description: string;
  maxLevel: number;
}

export type PrestigePerkLevels = Record<PrestigePerkId, number>;

export const PRESTIGE_PERKS: PrestigePerkDefinition[] = [
  {
    id: 'startingBalls',
    name: '🚀 Head Start',
    description: '+1 ball when starting a new run',
    maxLevel: 5,
  },
  {
    id: 'offlineEfficiency',
    name: '🌙 Moonlighting',
    description: '+10% offline earnings per level',
    maxLevel: 5,
  },
  {
    id: 'critMultiplier',
    name: '💥 Overcharge',
    description: '+25% critical hit damage per level',
    maxLevel: 5,
  },
  {
    id: 'autoUpgrade',
    name: '⚙️ Autoforge',
    description: '+1 ball damage per wave cleared',
    maxLevel: 5,
  },
];

export const createDefaultPrestigePerks = (): PrestigePerkLevels => ({
  startingBalls: 0,
  offlineEfficiency: 0,
  critMultiplier: 0,
  autoUpgrade: 0,
});

export const getPrestigePerkCost = (level: number): number => 3 + Math.max(0, level) * 3;

/**
 * Computes the total vibe crystals spent to reach the given perk levels.
 */
/**
 * Calculates the prestige score multiplier from lifetime earned vibe crystals.
 */
export const calculatePrestigeMultiplier = (totalVibeCrystalsEarned: number): number =>
  1 + Math.max(0, totalVibeCrystalsEarned) * PRESTIGE_CRYSTAL_BONUS;

export const getTotalPrestigePerkCost = (perks: PrestigePerkLevels | undefined): number => {
  let total = 0;
  for (const perk of PRESTIGE_PERKS) {
    const level = getPerkLevel(perks, perk.id);
    for (let i = 0; i < level; i++) {
      total += getPrestigePerkCost(i);
    }
  }
  return total;
};

export const getPerkLevel = (perks: PrestigePerkLevels | undefined, id: PrestigePerkId): number =>
  Math.max(0, Math.floor(perks?.[id] ?? 0));

export const normalizePrestigePerks = (perks: unknown): PrestigePerkLevels => {
  const defaults = createDefaultPrestigePerks();
  if (!perks || typeof perks !== 'object') return defaults;

  for (const perk of PRESTIGE_PERKS) {
    const value = (perks as Record<string, unknown>)[perk.id];
    if (typeof value === 'number' && Number.isFinite(value)) {
      defaults[perk.id] = Math.min(perk.maxLevel, Math.max(0, Math.floor(value)));
    }
  }
  return defaults;
};

export const getStartingBallCount = (perks: PrestigePerkLevels | undefined): number =>
  Math.min(MAX_BALL_COUNT, DEFAULT_BALL_COUNT + getPerkLevel(perks, 'startingBalls'));
