import type { GameStoreSlice } from '../types';
import type { GameActions } from '../../types';
import { createScoreSlice } from './score';
import { createUpgradesSlice } from './upgrades';
import { createPrestigeSlice } from './prestige';
import { createHitsSlice } from './hits';

/**
 * Progression-related actions for the game store.
 */
type ProgressionActions = Pick<
  GameActions,
  | 'addScore'
  | 'damageBrick'
  | 'removeBrick'
  | 'regenerateBricks'
  | 'upgradeBallDamage'
  | 'upgradeBallSpeed'
  | 'upgradeBallCount'
  | 'upgradeCritChance'
  | 'upgradeClickDamage'
  | 'getBallDamageCost'
  | 'getBallSpeedCost'
  | 'getBallCountCost'
  | 'getCritChanceCost'
  | 'getClickDamageCost'
  | 'clickBrick'
  | 'performPrestige'
  | 'getPrestigeReward'
  | 'purchasePrestigePerk'
  | 'getPrestigePerkCost'
  | 'resetCombo'
  | 'applyHits'
>;

/**
 * Creates the aggregated progression slice.
 * Combines score, upgrades, prestige, and hits slices.
 *
 * @param {Function} set - The Zustand set function.
 * @param {Function} get - The Zustand get function.
 * @param {Object} store - The Zustand store API.
 * @returns {ProgressionActions} The aggregated progression actions.
 */
export const createProgressionSlice: GameStoreSlice<ProgressionActions> = (set, get, store) => ({
  ...createScoreSlice(set, get, store),
  ...createUpgradesSlice(set, get, store),
  ...createPrestigeSlice(set, get, store),
  ...createHitsSlice(set, get, store),
});
