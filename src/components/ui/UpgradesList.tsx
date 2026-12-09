import { useGameStore } from '../../store/gameStore';
import { getUpgradePreview, type UpgradeId } from '../../store/slices/progression/upgrades';
import { formatUpgradeAriaLabel, formatUpgradeStat } from './upgradeDisplay';

export function UpgradesList() {
  const score = useGameStore((state) => state.score);
  const buyMultiplier = useGameStore((state) => state.buyMultiplier || 1);
  const clickDamage = useGameStore((state) => state.clickDamage);
  const clickDamageLevel = useGameStore((state) => state.clickDamageLevel);
  const ballDamage = useGameStore((state) => state.ballDamage);
  const ballDamageLevel = useGameStore((state) => state.ballDamageLevel);
  const ballSpeed = useGameStore((state) => state.ballSpeed);
  const ballCount = useGameStore((state) => state.ballCount);
  const ballsLength = useGameStore((state) => state.balls.length);
  const ballSpawnQueue = useGameStore((state) => state.ballSpawnQueue);
  const critChance = useGameStore((state) => state.critChance);

  const upgradeBallDamage = useGameStore((state) => state.upgradeBallDamage);
  const upgradeBallSpeed = useGameStore((state) => state.upgradeBallSpeed);
  const upgradeBallCount = useGameStore((state) => state.upgradeBallCount);
  const upgradeCritChance = useGameStore((state) => state.upgradeCritChance);
  const upgradeClickDamage = useGameStore((state) => state.upgradeClickDamage);

  const previewState = {
    score,
    buyMultiplier,
    clickDamage,
    clickDamageLevel,
    ballDamage,
    ballDamageLevel,
    ballSpeed,
    ballCount,
    balls: { length: ballsLength },
    ballSpawnQueue,
    critChance,
  };

  const items: Array<{
    id: UpgradeId;
    title: string;
    actionName: string;
    onClick: () => void;
  }> = [
    {
      id: 'clickDamage',
      title: '👆 Tap Damage',
      actionName: 'Upgrade Tap Damage',
      onClick: upgradeClickDamage,
    },
    {
      id: 'ballDamage',
      title: '⚔️ Ball Damage',
      actionName: 'Upgrade Ball Damage',
      onClick: upgradeBallDamage,
    },
    {
      id: 'ballSpeed',
      title: '💨 Ball Speed',
      actionName: 'Upgrade Ball Speed',
      onClick: upgradeBallSpeed,
    },
    {
      id: 'ballCount',
      title: '🔮 New Ball',
      actionName: 'Add Ball',
      onClick: upgradeBallCount,
    },
    {
      id: 'critChance',
      title: '⚡ Crit Chance',
      actionName: 'Upgrade Crit Chance',
      onClick: upgradeCritChance,
    },
  ];

  return (
    <>
      {items.map((item) => {
        const preview = getUpgradePreview(item.id, previewState);
        const statText = formatUpgradeStat(item.id, preview);
        const ariaLabel = formatUpgradeAriaLabel(item.actionName, preview, statText);

        return (
          <button
            key={item.id}
            className={`upgrade-button${
              preview.disabledReason ? ` upgrade-button--${preview.disabledReason}` : ''
            }`}
            onClick={item.onClick}
            disabled={preview.disabled}
            data-disabled-reason={preview.disabledReason ?? undefined}
            aria-label={ariaLabel}
          >
            <div className="upgrade-info">
              <div className="upgrade-header">
                <span className="upgrade-name">{item.title}</span>
                <span className="upgrade-qty">
                  {preview.isCapped ? 'MAX' : `+${preview.quantity}`}
                </span>
              </div>
              <div className="upgrade-meta">
                <span className="upgrade-stat">{statText}</span>
                <span className="upgrade-cost">
                  {preview.isCapped
                    ? preview.disabledReason === 'capacity'
                      ? 'Capacity full'
                      : 'Maxed'
                    : `${preview.cost.toLocaleString()} pts`}
                </span>
              </div>
              {preview.disabledReason === 'insufficient-score' && (
                <span className="upgrade-status upgrade-status--insufficient-score">
                  Insufficient score
                </span>
              )}
              {preview.reachesCap && !preview.isCapped && (
                <span className="upgrade-status upgrade-status--reaches-cap">Reaches cap</span>
              )}
            </div>
          </button>
        );
      })}
    </>
  );
}
