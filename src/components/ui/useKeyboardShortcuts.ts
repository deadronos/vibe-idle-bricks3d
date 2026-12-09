import { useEffect } from 'react';
import { useGameStore } from '../../store/gameStore';

/**
 * Custom hook for handling global keyboard shortcuts.
 * - Space: Toggle pause
 * - U: Upgrade ball damage
 * - T: Tap targeted brick
 * - [ / ]: Select previous / next brick target
 */
export const useKeyboardShortcuts = () => {
  const togglePause = useGameStore((state) => state.togglePause);
  const upgradeBallDamage = useGameStore((state) => state.upgradeBallDamage);
  const tapTargetedBrick = useGameStore((state) => state.tapTargetedBrick);
  const cycleTargetBrick = useGameStore((state) => state.cycleTargetBrick);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : document.activeElement;
      if (
        document.querySelector('[role="dialog"]') ||
        target?.closest('input, select, textarea, button, [contenteditable]')
      ) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        togglePause();
      }
      if (event.code === 'KeyU') {
        event.preventDefault();
        upgradeBallDamage();
      }
      if (event.code === 'KeyT') {
        event.preventDefault();
        tapTargetedBrick?.();
      }
      if (event.code === 'BracketLeft') {
        event.preventDefault();
        cycleTargetBrick?.(-1);
      }
      if (event.code === 'BracketRight') {
        event.preventDefault();
        cycleTargetBrick?.(1);
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [togglePause, upgradeBallDamage, tapTargetedBrick, cycleTargetBrick]);
};
