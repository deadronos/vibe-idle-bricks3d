import React from 'react';
import { useGameStore } from '../../store/gameStore';
import type { GameSettings } from '../../store/types';
import './UI.css';

interface SettingsPanelProps {
  onClose: () => void;
  showPerfOverlay: boolean;
  onTogglePerfOverlay: () => void;
}

interface SabFeedback {
  type: 'success' | 'error';
  message: string;
}

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * Modal panel for game settings configuration.
 * Allows toggling graphics options, sound, physics engine, and performance overlay.
 *
 * @param {Object} props - Component props.
 * @param {Function} props.onClose - Callback to close the settings panel.
 * @param {boolean} props.showPerfOverlay - Whether the performance overlay is visible.
 * @param {Function} props.onTogglePerfOverlay - Callback to toggle the performance overlay.
 * @returns {JSX.Element} The settings panel component.
 */
export function SettingsPanel({
  onClose,
  showPerfOverlay,
  onTogglePerfOverlay,
}: SettingsPanelProps) {
  const settings = useGameStore((state) => state.settings);
  const toggleSetting = useGameStore((state) => state.toggleSetting);
  const setGraphicsQuality = useGameStore((state) => state.setGraphicsQuality);
  const setSoundVolume = useGameStore((state) => state.setSoundVolume);
  const setEffectsIntensity = useGameStore((state) => state.setEffectsIntensity);
  const resetGame = useGameStore((state) => state.resetGame);
  const useRapierPhysics = useGameStore((state) => state.useRapierPhysics ?? false);
  const rapierActive = useGameStore((state) => state.rapierActive ?? false);
  const rapierLoading = useGameStore((state) => state.rapierLoading ?? false);
  const rapierInitError = useGameStore((state) => state.rapierInitError ?? null);
  const modalRef = React.useRef<HTMLDivElement | null>(null);
  const isMountedRef = React.useRef<boolean>(true);
  const [confirmReset, setConfirmReset] = React.useState(false);

  const settingLabels: Record<keyof GameSettings, string> = {
    enableBloom: 'Bloom',
    enableShadows: 'Shadows',
    enableSound: 'Sound',
    soundVolume: 'Sound Volume',
    enableParticles: 'Particles',
    effectsIntensity: 'Effects Intensity',
    enableFullRigidPhysics: 'Full Rigid Physics (Rapier)',
    compactHudEnabled: 'Compact HUD',
    graphicsQuality: 'Graphics Quality',
    enableSABPhysics: 'SharedArrayBuffer Physics (Experimental)',
    debugMode: 'Debug Mode (Logs)',
  };

  // SAB runtime info and runtime actions are loaded through browser-safe ESM imports.
  const [sabAvailable, setSabAvailable] = React.useState<boolean>(false);
  const [sabInitialized, setSabInitialized] = React.useState<boolean>(false);
  const [sabBusy, setSabBusy] = React.useState(false);
  const [sabFeedback, setSabFeedback] = React.useState<SabFeedback | null>(null);

  const refreshSabStatus = React.useCallback(async () => {
    try {
      const [{ default: mt }, { default: sabRuntime }] = await Promise.all([
        import('../../engine/multithread/runtime'),
        import('../../engine/multithread/sabRuntime'),
      ]);

      if (!isMountedRef.current) return null;

      const available = Boolean(mt.supportsSharedArrayBuffer && sabRuntime.available?.());
      const initialized = available && Boolean(sabRuntime.isInitialized?.());
      setSabAvailable(available);
      setSabInitialized(initialized);
      return { available, initialized };
    } catch (e) {
      if (!isMountedRef.current) return null;

      console.warn('[SettingsPanel] SAB status check error:', e);
      setSabAvailable(false);
      setSabInitialized(false);
      setSabFeedback({
        type: 'error',
        message: `Unable to check SAB runtime: ${getErrorMessage(e)}`,
      });
      return null;
    }
  }, []);

  const handleInitializeSAB = async () => {
    setSabBusy(true);
    setSabFeedback(null);

    try {
      const { default: mt } = await import('../../engine/multithread/runtime');
      if (!isMountedRef.current) return;

      const started = mt.ensureSABRuntime(128);
      const status = await refreshSabStatus();
      if (!isMountedRef.current) return;

      if (!started || !status?.initialized) {
        setSabFeedback({
          type: 'error',
          message:
            'SAB initialization failed. Check that SharedArrayBuffer is available and cross-origin isolation is enabled.',
        });
      } else {
        setSabFeedback({ type: 'success', message: 'SAB initialized successfully.' });
      }
    } catch (e) {
      if (!isMountedRef.current) return;
      setSabFeedback({
        type: 'error',
        message: `Failed to initialize SAB: ${getErrorMessage(e)}`,
      });
    } finally {
      if (isMountedRef.current) setSabBusy(false);
    }
  };

  const handleShutdownSAB = async () => {
    setSabBusy(true);
    setSabFeedback(null);

    try {
      const { default: mt } = await import('../../engine/multithread/runtime');
      if (!isMountedRef.current) return;

      mt.destroySABRuntime();
      const status = await refreshSabStatus();
      if (!isMountedRef.current) return;

      if (status?.initialized) {
        setSabFeedback({
          type: 'error',
          message: 'SAB shutdown failed: runtime is still initialized.',
        });
      } else if (status) {
        setSabFeedback({ type: 'success', message: 'SAB shut down successfully.' });
      }
    } catch (e) {
      if (!isMountedRef.current) return;
      setSabFeedback({
        type: 'error',
        message: `Failed to shut down SAB: ${getErrorMessage(e)}`,
      });
    } finally {
      if (isMountedRef.current) setSabBusy(false);
    }
  };

  const handleModalRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      modalRef.current = node;
      if (node) {
        void refreshSabStatus();
      }
    },
    [refreshSabStatus]
  );

  React.useEffect(() => {
    isMountedRef.current = true;

    const root = modalRef.current;
    const prevActive = document.activeElement as HTMLElement | null;
    let onKeyDown: ((e: KeyboardEvent) => void) | null = null;
    let onEsc: ((e: KeyboardEvent) => void) | null = null;

    if (root) {
      // Focus first focusable element
      const getFocusables = () =>
        (
          root.querySelector<HTMLElement>('.reset-confirm-dialog') ?? root
        ).querySelectorAll<HTMLElement>(
          'a[href], button, textarea, input, select, [tabindex]:not([tabindex="-1"])'
        );
      const first = getFocusables()[0];
      if (first) first.focus();

      onKeyDown = (e: KeyboardEvent) => {
        if (e.key !== 'Tab') return;
        const focusables = getFocusables();
        if (focusables.length === 0) return;
        // const focusedIndex = Array.prototype.indexOf.call(focusables, document.activeElement);
        if (e.shiftKey) {
          // If shift-tab on first, move to last
          if (document.activeElement === focusables[0]) {
            e.preventDefault();
            focusables[focusables.length - 1].focus();
          }
        } else {
          // Tab: if on last, go to first
          if (document.activeElement === focusables[focusables.length - 1]) {
            e.preventDefault();
            focusables[0].focus();
          }
        }
      };
      document.addEventListener('keydown', onKeyDown);

      onEsc = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        if (root.querySelector('.reset-confirm-dialog')) {
          setConfirmReset(false);
        } else {
          onClose();
        }
      };
      document.addEventListener('keydown', onEsc);
    }

    return () => {
      isMountedRef.current = false;
      if (onKeyDown) document.removeEventListener('keydown', onKeyDown);
      if (onEsc) document.removeEventListener('keydown', onEsc);
      if (prevActive) prevActive.focus();
    };
  }, [onClose]);

  return (
    <div className="settings-modal-overlay" onClick={onClose}>
      <div
        className="settings-modal"
        ref={handleModalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-heading"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-header">
          <h2 id="settings-heading">Settings</h2>
          <button className="close-button" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="settings-grid">
          {(() => {
            const settingsRecord = settings as unknown as Record<string, unknown>;
            return (Object.keys(settings) as Array<keyof GameSettings>)
              .filter((k) => typeof settingsRecord[k] === 'boolean')
              .map((key) => (
                <div key={key} className="setting-item">
                  <label>
                    <input
                      type="checkbox"
                      checked={!!settings[key]}
                      onChange={() => toggleSetting(key)}
                    />
                    {settingLabels[key]}
                  </label>
                </div>
              ));
          })()}

          <div className="setting-item">
            <label>
              <input type="checkbox" checked={showPerfOverlay} onChange={onTogglePerfOverlay} />
              Show FPS / Performance Overlay
            </label>
          </div>

          <div className="setting-item setting-slider">
            <label htmlFor="sound-volume">
              <span>Sound Volume</span>
              <span className="setting-slider-value">
                {Math.round((settings.soundVolume ?? 1) * 100)}%
              </span>
            </label>
            <input
              id="sound-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.soundVolume ?? 1}
              aria-valuemin={0}
              aria-valuemax={1}
              aria-valuenow={settings.soundVolume ?? 1}
              aria-valuetext={`${Math.round((settings.soundVolume ?? 1) * 100)}%`}
              disabled={!settings.enableSound}
              onChange={(e) => setSoundVolume?.(Number(e.target.value))}
            />
          </div>

          <div className="setting-item setting-slider">
            <label htmlFor="effects-intensity">
              <span>Effects Intensity</span>
              <span className="setting-slider-value">
                {Math.round((settings.effectsIntensity ?? 1) * 100)}%
              </span>
            </label>
            <input
              id="effects-intensity"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.effectsIntensity ?? 1}
              aria-valuemin={0}
              aria-valuemax={1}
              aria-valuenow={settings.effectsIntensity ?? 1}
              aria-valuetext={`${Math.round((settings.effectsIntensity ?? 1) * 100)}%`}
              onChange={(e) => setEffectsIntensity?.(Number(e.target.value))}
            />
          </div>

          <div className="setting-item">
            <label htmlFor="graphics-quality">Graphics Quality</label>
            <select
              id="graphics-quality"
              value={settings.graphicsQuality || 'auto'}
              onChange={(e) =>
                setGraphicsQuality?.(e.target.value as 'auto' | 'low' | 'medium' | 'high')
              }
            >
              <option value="auto">Auto</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>

          <div className="setting-item physics-status" aria-busy={rapierLoading}>
            <div>
              <strong>Physics Engine</strong>
            </div>
            {rapierInitError ? (
              <p className="physics-feedback error" role="alert">
                Rapier physics failed to load: {rapierInitError}. Using fallback physics.
              </p>
            ) : rapierLoading || (useRapierPhysics && !rapierActive) ? (
              <p className="physics-feedback loading" role="status">
                Loading Rapier physics engine…
              </p>
            ) : rapierActive ? (
              <p className="physics-feedback active" role="status">
                Rapier 3D physics active.
              </p>
            ) : (
              <p className="physics-feedback idle" role="status">
                Standard physics active (Rapier disabled).
              </p>
            )}
          </div>

          <div className="setting-item sab-status" aria-busy={sabBusy}>
            <div>
              <strong>SharedArrayBuffer Runtime</strong>
            </div>
            <div id="sab-supported">
              Supported: {sabAvailable ? 'Yes' : 'No (cross-origin isolation required)'}
            </div>
            <div id="sab-initialized">Initialized: {sabInitialized ? 'Yes' : 'No'}</div>
            <div className="sab-controls">
              {sabAvailable && (
                <>
                  <button
                    type="button"
                    onClick={handleInitializeSAB}
                    disabled={sabBusy || sabInitialized}
                  >
                    Initialize SAB
                  </button>
                  <button
                    type="button"
                    onClick={handleShutdownSAB}
                    disabled={sabBusy || !sabInitialized}
                  >
                    Shutdown SAB
                  </button>
                </>
              )}
            </div>
            {sabFeedback && (
              <p
                className={`sab-feedback ${sabFeedback.type}`}
                role={sabFeedback.type === 'error' ? 'alert' : 'status'}
              >
                {sabFeedback.message}
              </p>
            )}
          </div>

          <div className="setting-item reset-save">
            <button
              type="button"
              className="settings-action danger"
              onClick={() => setConfirmReset(true)}
            >
              Reset Save
            </button>
          </div>
        </div>

        {confirmReset && (
          <div className="reset-confirm-overlay" onClick={() => setConfirmReset(false)}>
            <div
              className="reset-confirm-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="reset-save-heading"
              aria-describedby="reset-save-description"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 id="reset-save-heading">Reset Save?</h3>
              <p id="reset-save-description">
                This permanently deletes your score, upgrades, achievements, prestige progress, and
                settings. This cannot be undone.
              </p>
              <div className="reset-confirm-actions">
                <button
                  type="button"
                  className="settings-action"
                  autoFocus
                  onClick={() => setConfirmReset(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="settings-action danger"
                  onClick={() => {
                    resetGame();
                    setConfirmReset(false);
                    onClose();
                  }}
                >
                  Yes, Reset Save
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
