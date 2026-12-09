import React from 'react';
import { ACHIEVEMENTS, useGameStore } from '../../store/gameStore';
import { PerfOverlay } from '../PerfOverlay';
import { AchievementsPanel } from './AchievementsPanel';
import { ComboDisplay } from './ComboDisplay';
import { Controls } from './Controls';
import { ScorePanel } from './ScorePanel';
import { StatsPanel } from './StatsPanel';
import { UpgradesPanel } from './UpgradesPanel';
import { MobileUpgrades } from './MobileUpgrades';
import { SettingsPanel } from './SettingsPanel';
import { useKeyboardShortcuts } from './useKeyboardShortcuts';
import './UI.css';

interface ToastMessage {
  id: number;
  message: string;
}

function Toast({
  id,
  message,
  onDismiss,
}: {
  id: number;
  message: string;
  onDismiss: (id: number) => void;
}) {
  React.useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(id), 4000);
    return () => window.clearTimeout(timer);
  }, [id, onDismiss]);

  return <div className="toast">{message}</div>;
}

/**
 * Main UI layout component.
 * Composes all other UI panels and handles global UI state (like settings modal visibility).
 * Manages keyboard shortcuts, performance overlay visibility, and visual notifications.
 *
 * @returns {JSX.Element} The complete UI overlay.
 */
export function UI() {
  const unlockedAchievements = useGameStore((state) => state.unlockedAchievements);
  const [showSettings, setShowSettings] = React.useState(false);
  const [showPerfOverlay, setShowPerfOverlay] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    const value = new URLSearchParams(window.location.search).get('perf');
    return value === '1' || value === 'true';
  });
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);
  const nextToastId = React.useRef(0);
  const knownAchievements = React.useRef(new Set(unlockedAchievements));
  const shownAnnouncement = React.useRef<string | null | undefined>(undefined);

  useKeyboardShortcuts();

  const showToast = React.useCallback((message: string) => {
    const id = ++nextToastId.current;
    setToasts((current) => [...current, { id, message }]);
  }, []);

  const dismissToast = React.useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  React.useEffect(() => {
    const newlyUnlocked = unlockedAchievements.filter((id) => !knownAchievements.current.has(id));
    knownAchievements.current = new Set(unlockedAchievements);

    for (const id of newlyUnlocked) {
      const achievement = ACHIEVEMENTS.find((item) => item.id === id);
      if (achievement) showToast(`Achievement unlocked: ${achievement.label}`);
    }
  }, [showToast, unlockedAchievements]);

  const latestAnnouncement = useGameStore((state) => state.latestAnnouncement);
  const useRapierPhysics = useGameStore((state) => state.useRapierPhysics ?? false);
  const rapierActive = useGameStore((state) => state.rapierActive ?? false);
  const rapierLoading = useGameStore((state) => state.rapierLoading ?? false);
  const rapierInitError = useGameStore((state) => state.rapierInitError ?? null);
  const setRapierInitError = useGameStore((state) => state.setRapierInitError);
  React.useEffect(() => {
    if (latestAnnouncement) {
      if (shownAnnouncement.current !== latestAnnouncement) {
        showToast(latestAnnouncement);
        shownAnnouncement.current = latestAnnouncement;
      }
    } else {
      shownAnnouncement.current = null;
    }
  }, [latestAnnouncement, showToast]);

  const latestAchievementId = unlockedAchievements[unlockedAchievements.length - 1];
  const latestAchievement = ACHIEVEMENTS.find((item) => item.id === latestAchievementId);
  const compactHudEnabled = useGameStore((state) => state.settings.compactHudEnabled);
  const liveMessage =
    latestAnnouncement ||
    (latestAchievement ? `Achievement unlocked: ${latestAchievement.label}` : '');

  return (
    <div className="ui-container">
      <div className="sr-only" aria-live="polite">
        {liveMessage}
      </div>
      <div className="toast-region" aria-hidden="true">
        {toasts.map((toast) => (
          <Toast key={toast.id} {...toast} onDismiss={dismissToast} />
        ))}
      </div>

      {rapierInitError ? (
        <div className="physics-banner error" role="alert">
          <span>Rapier physics failed to load ({rapierInitError}). Using fallback physics.</span>
          <button
            type="button"
            className="physics-banner-dismiss"
            aria-label="Dismiss physics error"
            onClick={() => setRapierInitError?.(null)}
          >
            ✕
          </button>
        </div>
      ) : (
        (rapierLoading || (useRapierPhysics && !rapierActive)) && (
          <div className="physics-banner loading" role="status">
            <span>Loading Rapier physics…</span>
          </div>
        )
      )}

      <PerfOverlay enabled={showPerfOverlay} />
      <ComboDisplay />
      <ScorePanel onOpenSettings={() => setShowSettings(true)} />
      <div className="desktop-hud">
        {!compactHudEnabled && <StatsPanel />}
        <UpgradesPanel />
        {!compactHudEnabled && <AchievementsPanel />}
      </div>
      <MobileUpgrades />
      {showSettings && (
        <SettingsPanel
          onClose={() => setShowSettings(false)}
          showPerfOverlay={showPerfOverlay}
          onTogglePerfOverlay={() => setShowPerfOverlay((enabled) => !enabled)}
        />
      )}
      <Controls />
    </div>
  );
}
