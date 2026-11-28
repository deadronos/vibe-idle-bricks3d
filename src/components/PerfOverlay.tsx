import { useEffect, useState, type CSSProperties } from 'react';

const overlayStyle: CSSProperties = {
  position: 'fixed',
  top: 12,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 200,
  padding: '8px 12px',
  borderRadius: 8,
  background: 'rgba(10, 12, 20, 0.85)',
  border: '1px solid rgba(74, 144, 226, 0.35)',
  color: '#e0e6ff',
  fontSize: 12,
  lineHeight: 1.4,
  pointerEvents: 'none',
  boxShadow: '0 6px 16px rgba(0, 0, 0, 0.35)',
  textAlign: 'center',
};

/**
 * Performance metrics overlay.
 * Controlled by Settings; `?perf=1` or `?perf=true` sets its initial UI state.
 * Displays FPS and frame time.
 *
 * @param {Object} props - Component props.
 * @param {boolean} props.enabled - Whether to measure and display performance metrics.
 * @returns {JSX.Element | null} The overlay component.
 */
export function PerfOverlay({ enabled }: { enabled: boolean }) {
  const [fps, setFps] = useState(0);
  const [frameMs, setFrameMs] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let frame = 0;
    let last = performance.now();
    let rafId: number;

    const tick = (now: number) => {
      const delta = now - last;
      last = now;
      frame += 1;

      // Smooth updates so we are not rerendering every frame
      if (frame % 10 === 0) {
        setFrameMs(delta);
        setFps(1000 / delta);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div style={overlayStyle} aria-live="polite">
      <div>Perf Overlay</div>
      <div>{fps.toFixed(0)} fps</div>
      <div>{frameMs.toFixed(1)} ms/frame</div>
    </div>
  );
}
