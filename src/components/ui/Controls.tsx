import { useEffect } from 'react';
import { useGameStore } from '../../store/gameStore';
import { resolveTargetBrick } from '../../store/slices/ui';

/**
 * Game controls panel and help instructions.
 * Provides buttons to toggle pause/resume and keyboard-accessible brick targeting/tapping.
 *
 * @returns {JSX.Element} The controls component.
 */
export function Controls() {
  const isPaused = useGameStore((state) => state.isPaused);
  const togglePause = useGameStore((state) => state.togglePause);
  const bricks = useGameStore((state) => state.bricks);
  const clickDamage = useGameStore((state) => state.clickDamage ?? 1);
  const targetedBrickId = useGameStore((state) => state.targetedBrickId ?? null);
  const tapAnnouncement = useGameStore((state) => state.tapAnnouncement ?? null);
  const setTargetedBrickId = useGameStore((state) => state.setTargetedBrickId);
  const cycleTargetBrick = useGameStore((state) => state.cycleTargetBrick);
  const tapTargetedBrick = useGameStore((state) => state.tapTargetedBrick);

  const targetedBrick = resolveTargetBrick(bricks, targetedBrickId);
  const tapDisabled = isPaused || !targetedBrick;
  const cycleDisabled = isPaused || bricks.length <= 1;

  useEffect(() => {
    if (targetedBrickId !== null && targetedBrick?.id !== targetedBrickId) {
      setTargetedBrickId?.(targetedBrick?.id ?? null);
    }
  }, [setTargetedBrickId, targetedBrick?.id, targetedBrickId]);

  const handleControlFocus = () => {
    if (!isPaused && targetedBrick && !targetedBrickId) {
      setTargetedBrickId?.(targetedBrick.id);
    }
  };

  const tapAriaLabel = isPaused
    ? 'Tap brick (disabled while paused)'
    : targetedBrick
      ? `Tap ${targetedBrick.type} brick (${Math.ceil(targetedBrick.health)} of ${Math.ceil(targetedBrick.maxHealth)} HP) for ${clickDamage} damage`
      : 'Tap brick (no bricks available)';

  const targetSummary = isPaused
    ? 'Paused'
    : targetedBrick
      ? `${targetedBrick.type} (${Math.ceil(targetedBrick.health)}/${Math.ceil(targetedBrick.maxHealth)} HP)`
      : 'No bricks';

  return (
    <>
      <div className="panel controls-panel">
        <button
          type="button"
          className={`control-button ${isPaused ? 'paused' : ''}`}
          onClick={togglePause}
          aria-pressed={isPaused ? 'true' : 'false'}
          aria-label={isPaused ? 'Resume game' : 'Pause game'}
        >
          {isPaused ? '▶️ Resume' : '⏸️ Pause'}
        </button>

        <div className="brick-tap-controls" role="group" aria-label="Brick tapping controls">
          <button
            type="button"
            className="control-button control-button-icon"
            onClick={() => cycleTargetBrick?.(-1)}
            onFocus={handleControlFocus}
            disabled={cycleDisabled}
            aria-label="Previous brick target"
            title="Previous brick target ([)"
          >
            ◀
          </button>
          <button
            type="button"
            className="control-button control-button-tap"
            onClick={() => tapTargetedBrick?.()}
            onFocus={handleControlFocus}
            disabled={tapDisabled}
            aria-label={tapAriaLabel}
            title="Tap targeted brick (T)"
          >
            🎯 Tap Brick
          </button>
          <button
            type="button"
            className="control-button control-button-icon"
            onClick={() => cycleTargetBrick?.(1)}
            onFocus={handleControlFocus}
            disabled={cycleDisabled}
            aria-label="Next brick target"
            title="Next brick target (])"
          >
            ▶
          </button>
          <span className="brick-target-status" aria-hidden="true">
            {targetSummary}
          </span>
        </div>

        <div className="sr-only" role="status" aria-live="polite">
          {tapAnnouncement ?? ''}
        </div>
      </div>
      <div className="instructions">
        <p>🖱️ Drag to rotate camera • Scroll to zoom</p>
        <p>Watch the balls break bricks automatically!</p>
        <p>⎵ Space to pause/resume • T to tap brick • [ / ] target • U upgrade</p>
      </div>
    </>
  );
}
