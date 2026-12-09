import React from 'react';
import { createPortal } from 'react-dom';
import { useGameStore } from '../../store/gameStore';
import { PRESTIGE_MIN_WAVE } from '../../store/constants';
import {
  PRESTIGE_PERKS,
  calculatePrestigeMultiplier,
  getPerkLevel,
} from '../../store/prestigePerks';
import './PrestigeModal.css';

/**
 * Props for the PrestigeModal component.
 */
interface PrestigeModalProps {
  /** Callback fired when the modal requests to be closed. */
  onClose: () => void;
}

/**
 * Modal dialog for the prestige system.
 * Shows current progress, potential rewards, and allows the user to reset progress for bonuses.
 * Handles focus trapping for accessibility.
 *
 * @param {PrestigeModalProps} props - Component props.
 * @returns {JSX.Element} The rendered modal.
 */
export function PrestigeModal({ onClose }: PrestigeModalProps) {
  const vibeCrystals = useGameStore((state) => state.vibeCrystals);
  const totalVibeCrystalsEarned = useGameStore((state) => state.totalVibeCrystalsEarned);
  const prestigeLevel = useGameStore((state) => state.prestigeLevel);
  const prestigeMultiplier = useGameStore((state) => state.prestigeMultiplier);
  const maxWaveReached = useGameStore((state) => state.maxWaveReached);
  const getPrestigeReward = useGameStore((state) => state.getPrestigeReward);
  const performPrestige = useGameStore((state) => state.performPrestige);
  const prestigePerks = useGameStore((state) => state.prestigePerks);
  const purchasePrestigePerk = useGameStore((state) => state.purchasePrestigePerk);
  const getPrestigePerkCost = useGameStore((state) => state.getPrestigePerkCost);

  const reward = getPrestigeReward();
  const canPrestige = reward > 0;
  const multiplierBonus = Math.round((prestigeMultiplier - 1) * 100);
  const effectiveEarnedCrystals = Math.max(totalVibeCrystalsEarned ?? 0, vibeCrystals);
  const futureMultiplier = calculatePrestigeMultiplier(effectiveEarnedCrystals + reward);
  const futureBonus = Math.round((futureMultiplier - 1) * 100);

  const modalRef = React.useRef<HTMLDivElement | null>(null);
  const handlePrestige = () => {
    if (canPrestige) {
      performPrestige();
      onClose();
    }
  };

  React.useEffect(() => {
    const root = modalRef.current;
    if (!root) return;
    const prevActive = document.activeElement as HTMLElement | null;
    const focusables = root.querySelectorAll<HTMLElement>(
      'a[href], button, textarea, input, select, [tabindex]:not([tabindex="-1"])'
    );
    if (focusables && focusables.length > 0) focusables[0].focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
      if (e.key !== 'Tab') return;
      if (!focusables || focusables.length === 0) return;
      if (e.shiftKey) {
        if (document.activeElement === focusables[0]) {
          e.preventDefault();
          focusables[focusables.length - 1].focus();
        }
      } else {
        if (document.activeElement === focusables[focusables.length - 1]) {
          e.preventDefault();
          focusables[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (prevActive) prevActive.focus();
    };
  }, [onClose]);

  // dynamically scale the modal to ensure it fits tight containers (e.g. inside an upgrade panel)
  React.useEffect(() => {
    const el = modalRef.current;
    if (!el || typeof window === 'undefined') return;

    const overlay = el.parentElement as HTMLElement | null;
    if (!overlay) return;

    let mounted = true;

    const updateScale = () => {
      if (!mounted) return;

      // Temporarily clear transform to measure natural size
      const prevTransform = el.style.transform;
      el.style.transform = 'none';

      // measure on next frame to ensure layout is complete
      window.requestAnimationFrame(() => {
        const modalRect = el.getBoundingClientRect();
        const overlayRect = overlay.getBoundingClientRect();

        // put a small margin so the modal doesn't touch container edges
        const margin = Math.min(48, overlayRect.width * 0.06);
        const maxW = Math.max(0, overlayRect.width - margin * 2);
        const maxH = Math.max(0, overlayRect.height - margin * 2);

        let scale = 1;
        if (modalRect.width > 0 && modalRect.height > 0) {
          const scaleX = Math.min(1, maxW / modalRect.width);
          const scaleY = Math.min(1, maxH / modalRect.height);
          scale = Math.min(scaleX, scaleY);
        }

        // prefer readable minimum scale
        scale = Math.max(0.6, Math.min(1, scale));

        el.style.setProperty('--modal-scale', String(scale));

        // restore previous transform if any
        el.style.transform = prevTransform;
      });
    };

    updateScale();
    window.addEventListener('resize', updateScale);

    let ro: ResizeObserver | null = null;
    const globalObj = window as Window & { ResizeObserver?: typeof ResizeObserver };
    if (typeof globalObj.ResizeObserver === 'function') {
      const _ro = new globalObj.ResizeObserver(updateScale);
      _ro.observe(overlay);
      _ro.observe(el);
      ro = _ro;
    }

    return () => {
      mounted = false;
      window.removeEventListener('resize', updateScale);
      if (ro) ro.disconnect();
      if (el) el.style.removeProperty('--modal-scale');
    };
  }, []);

  const content = (
    <div className="modal-overlay" onClick={onClose}>
      <div
        ref={modalRef}
        className="modal-content prestige-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="prestige-heading"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close" onClick={onClose} aria-label="Close">
          ×
        </button>

        <h2 id="prestige-heading">🌟 Prestige System</h2>

        <div className="prestige-stats">
          <div className="prestige-stat">
            <span className="stat-label">Vibe Crystals:</span>
            <span className="stat-value crystal-glow">{vibeCrystals}</span>
          </div>
          <div className="prestige-stat">
            <span className="stat-label">Prestige Level:</span>
            <span className="stat-value">{prestigeLevel}</span>
          </div>
          <div className="prestige-stat">
            <span className="stat-label">Current Multiplier:</span>
            <span className="stat-value multiplier-glow">+{multiplierBonus}%</span>
          </div>
        </div>

        <div className="prestige-divider"></div>

        <div className="prestige-skills">
          <h3>Prestige Skill Tree</h3>
          {PRESTIGE_PERKS.map((perk) => {
            const level = getPerkLevel(prestigePerks, perk.id);
            const maxed = level >= perk.maxLevel;
            const cost = getPrestigePerkCost(perk.id);
            return (
              <div key={perk.id} className="prestige-perk">
                <div className="prestige-perk-info">
                  <span className="prestige-perk-name">
                    {perk.name}{' '}
                    <span className="prestige-perk-level">
                      Lv.{level}/{perk.maxLevel}
                    </span>
                  </span>
                  <span className="prestige-perk-desc">{perk.description}</span>
                </div>
                {maxed ? (
                  <span className="prestige-perk-max">✓ MAX</span>
                ) : (
                  <button
                    className="prestige-perk-buy"
                    data-testid={`buy-perk-${perk.id}`}
                    onClick={() => purchasePrestigePerk(perk.id)}
                    disabled={vibeCrystals < cost}
                  >
                    💎 {cost}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="prestige-divider"></div>

        {canPrestige ? (
          <>
            <div className="prestige-reward">
              <p className="reward-text">
                Prestige now to earn <span className="crystal-glow">{reward}</span> Vibe Crystal
                {reward !== 1 ? 's' : ''}!
              </p>
              <p className="reward-subtext">
                New multiplier: <span className="multiplier-glow">+{futureBonus}%</span> score
              </p>
            </div>

            <div className="prestige-warning">
              ⚠️ This will reset your score, wave, and upgrades
            </div>

            <div className="prestige-actions">
              <button className="prestige-button confirm" onClick={handlePrestige}>
                ✨ Prestige Now
              </button>
              <button className="prestige-button cancel" onClick={onClose}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="prestige-requirement">
              <p>Prestige is available starting at Wave {PRESTIGE_MIN_WAVE}</p>
              <p className="requirement-detail">
                Current Wave: {maxWaveReached} / {PRESTIGE_MIN_WAVE}
              </p>
            </div>

            <div className="prestige-actions">
              <button className="prestige-button cancel" onClick={onClose}>
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(content, document.body);
  }

  return content; // fallback for SSR / tests without DOM
}
