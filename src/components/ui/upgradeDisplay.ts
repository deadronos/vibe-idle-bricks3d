import { MAX_BALL_COUNT } from '../../store/constants';
import type { UpgradeId, UpgradePreview } from '../../store/slices/progression/upgrades';

/**
 * Formats the current (and resulting, when quantity > 0) stat text for an upgrade preview.
 */
export function formatUpgradeStat(id: UpgradeId, preview: UpgradePreview): string {
  switch (id) {
    case 'clickDamage':
    case 'ballDamage':
      return preview.quantity > 0
        ? `${preview.currentStat.toLocaleString()} → ${preview.nextStat.toLocaleString()} dmg`
        : `${preview.currentStat.toLocaleString()} dmg`;
    case 'ballSpeed':
    case 'critChance': {
      const currentPct = Math.round(preview.currentStat * 100);
      const nextPct = Math.round(preview.nextStat * 100);
      return preview.quantity > 0 ? `${currentPct}% → ${nextPct}%` : `${currentPct}%`;
    }
    case 'ballCount':
      return preview.quantity > 0
        ? `${preview.currentStat} → ${preview.nextStat} / ${MAX_BALL_COUNT}`
        : `${preview.currentStat} / ${MAX_BALL_COUNT}`;
  }
}

/**
 * Formats an accessible button label including quantity, resulting stat, cost, and cap state.
 */
export function formatUpgradeAriaLabel(
  actionName: string,
  preview: UpgradePreview,
  statText: string
): string {
  if (preview.disabledReason === 'maxed') {
    return `${actionName} — maxed at ${statText}, quantity 0`;
  }
  if (preview.disabledReason === 'capacity') {
    return `${actionName} — capped at ball capacity (${statText}), quantity 0`;
  }
  if (preview.disabledReason === 'insufficient-score') {
    return `${actionName} — costs ${preview.cost.toLocaleString()} points for +${preview.quantity} (${statText}), insufficient score`;
  }
  return `${actionName} — costs ${preview.cost.toLocaleString()} points for +${preview.quantity} (${statText})${
    preview.reachesCap ? ', reaches cap' : ''
  }`;
}
