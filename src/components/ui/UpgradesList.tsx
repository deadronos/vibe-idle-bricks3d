import { useGameStore } from '../../store/gameStore';
import {
  getRemainingBallCapacity,
  MAX_BALL_COUNT,
  MAX_BALL_SPEED,
  MAX_CRIT_CHANCE,
} from '../../store/constants';

export function UpgradesList() {
  const score = useGameStore((state) => state.score);
  const ballCount = useGameStore((state) => state.ballCount);
  const hasRemainingBallCapacity = useGameStore(
    (state) => getRemainingBallCapacity(state.balls.length, state.ballSpawnQueue) > 0
  );
  const upgradeBallDamage = useGameStore((state) => state.upgradeBallDamage);
  const upgradeBallSpeed = useGameStore((state) => state.upgradeBallSpeed);
  const upgradeBallCount = useGameStore((state) => state.upgradeBallCount);
  const upgradeCritChance = useGameStore((state) => state.upgradeCritChance);
  const upgradeClickDamage = useGameStore((state) => state.upgradeClickDamage);

  const damageCost = useGameStore((state) => state.getBallDamageCost());
  const speedCost = useGameStore((state) => state.getBallSpeedCost());
  const ballCost = useGameStore((state) => state.getBallCountCost());
  const critCost = useGameStore((state) => state.getCritChanceCost());
  const clickCost = useGameStore((state) => state.getClickDamageCost());
  const clickDamage = useGameStore((state) => state.clickDamage);
  const critChance = useGameStore((state) => state.critChance);
  const ballSpeed = useGameStore((state) => state.ballSpeed);

  return (
    <>
      <button
        className="upgrade-button"
        onClick={upgradeClickDamage}
        disabled={score < clickCost}
        aria-label={`Upgrade Tap Damage — costs ${clickCost.toLocaleString()} points`}
      >
        <div className="upgrade-info">
          <span className="upgrade-name">👆 Tap Damage</span>
          <span className="upgrade-cost">
            {clickDamage} dmg · {clickCost.toLocaleString()} pts
          </span>
        </div>
      </button>

      <button
        className="upgrade-button"
        onClick={upgradeBallDamage}
        disabled={score < damageCost}
        aria-label={`Upgrade Ball Damage — costs ${damageCost.toLocaleString()} points`}
      >
        <div className="upgrade-info">
          <span className="upgrade-name">⚔️ Ball Damage</span>
          <span className="upgrade-cost">{damageCost.toLocaleString()} pts</span>
        </div>
      </button>

      <button
        className="upgrade-button"
        onClick={upgradeBallSpeed}
        disabled={score < speedCost || ballSpeed >= MAX_BALL_SPEED}
        aria-label={`Upgrade Ball Speed — costs ${speedCost.toLocaleString()} points`}
      >
        <div className="upgrade-info">
          <span className="upgrade-name">💨 Ball Speed</span>
          <span className="upgrade-cost">
            {ballSpeed >= MAX_BALL_SPEED ? 'MAX' : `${speedCost.toLocaleString()} pts`}
          </span>
        </div>
      </button>

      <button
        className="upgrade-button"
        onClick={upgradeBallCount}
        disabled={score < ballCost || ballCount >= MAX_BALL_COUNT || !hasRemainingBallCapacity}
        aria-label={`Add Ball — costs ${ballCost.toLocaleString()} points`}
      >
        <div className="upgrade-info">
          <span className="upgrade-name">🔮 New Ball</span>
          <span className="upgrade-cost">
            {ballCount >= MAX_BALL_COUNT || !hasRemainingBallCapacity
              ? 'MAX'
              : `${ballCost.toLocaleString()} pts`}
          </span>
        </div>
      </button>

      <button
        className="upgrade-button"
        onClick={upgradeCritChance}
        disabled={score < critCost || (critChance || 0) >= MAX_CRIT_CHANCE}
        aria-label={`Upgrade Crit Chance — costs ${critCost.toLocaleString()} points`}
      >
        <div className="upgrade-info">
          <span className="upgrade-name">⚡ Crit Chance</span>
          <span className="upgrade-cost">
            {(critChance || 0) >= MAX_CRIT_CHANCE ? 'MAX' : `${critCost.toLocaleString()} pts`}
          </span>
        </div>
      </button>
    </>
  );
}
