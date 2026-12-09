import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { UI } from '../components/ui/UI';
import { resetToKnownState } from './test-utils';

const uiCss = readFileSync(resolve(process.cwd(), 'src/components/ui/UI.css'), 'utf8');

function findStyleRule(selector: string, mediaQuery?: string) {
  const style = document.createElement('style');
  style.textContent = uiCss;
  document.head.appendChild(style);

  const rules = mediaQuery
    ? Array.from(style.sheet?.cssRules ?? []).find(
        (rule): rule is CSSMediaRule =>
          rule instanceof CSSMediaRule && rule.conditionText === mediaQuery
      )?.cssRules
    : style.sheet?.cssRules;

  const cssRule = Array.from(rules ?? []).find(
    (rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText === selector
  );

  style.remove();
  expect(cssRule).toBeDefined();
  return cssRule!.style;
}

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
  window.dispatchEvent(new Event('resize'));
}

describe('mobile onboarding guidance', () => {
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;

  beforeEach(() => {
    resetToKnownState({ isPaused: false });
  });

  afterEach(() => {
    setViewport(originalInnerWidth, originalInnerHeight);
  });

  it('hides mobile guidance on desktop and shows it in non-overlapping mobile flow', () => {
    const desktopMobileOnly = findStyleRule('.mobile-guidance, .mobile-help-button');
    expect(desktopMobileOnly.display).toBe('none');

    const mobileInstructions = findStyleRule('.instructions', '(max-width: 768px)');
    const mobileGuidance = findStyleRule('.mobile-guidance', '(max-width: 768px)');
    const mobileHelpButton = findStyleRule('.mobile-help-button', '(max-width: 768px)');
    const mobileContainer = findStyleRule('.ui-container', '(max-width: 768px)');
    const mobileControls = findStyleRule('.controls-panel', '(max-width: 768px)');
    const mobileQuickUpgrades = findStyleRule('.quick-upgrades-row', '(max-width: 768px)');
    const scorePanel = findStyleRule('.score-panel');

    expect(mobileInstructions.display).toBe('none');
    expect(mobileGuidance.display).toBe('block');
    expect(mobileGuidance.position).toBe('static');
    expect(mobileGuidance.width).toBe('100%');
    expect(mobileGuidance.maxWidth).toBe('340px');
    expect(mobileGuidance.boxSizing).toBe('border-box');

    expect(mobileHelpButton.display).toBe('inline-flex');
    expect(mobileHelpButton.minWidth).toBe('44px');
    expect(mobileHelpButton.minHeight).toBe('44px');

    expect(mobileContainer.justifyContent).toBe('flex-end');
    expect(mobileContainer.gap).toBe('12px');
    expect(mobileContainer.paddingBottom).toBe('calc(80px + env(safe-area-inset-bottom, 0px))');
    expect(mobileControls.position).toBe('static');
    expect(mobileQuickUpgrades.bottom).toBe('calc(16px + env(safe-area-inset-bottom, 0px))');
    expect(scorePanel.position).toBe('absolute');
    expect(scorePanel.top).toBe('20px');
  });

  it.each([
    { label: 'standard mobile', width: 390, height: 844 },
    { label: 'narrow mobile', width: 320, height: 568 },
  ])(
    'supports visibility, dismissal, re-openability, and non-overlap layout at $width x $height ($label)',
    ({ width, height }) => {
      setViewport(width, height);
      const { container } = render(<UI />);

      const guidance = screen.getByRole('region', { name: 'Mobile controls help' });
      expect(guidance).toBeInTheDocument();
      expect(guidance).toHaveClass('panel', 'mobile-guidance');
      expect(guidance).toHaveTextContent(/tap bricks/i);
      expect(guidance).toHaveTextContent(/drag to rotate/i);
      expect(guidance).toHaveTextContent(/pinch to zoom/i);
      expect(guidance).toHaveTextContent(/pause/i);

      const uiContainer = container.querySelector('.ui-container');
      const scorePanel = screen.getByRole('region', { name: 'Score' });
      const pauseButton = screen.getByRole('button', { name: 'Pause game' });
      const controlsPanel = pauseButton.closest('.controls-panel');
      const quickUpgradesRow = container.querySelector('.quick-upgrades-row');
      const helpButton = screen.getByRole('button', { name: 'Hide controls help' });

      expect(uiContainer).not.toBeNull();
      expect(scorePanel).toHaveClass('score-panel');
      expect(controlsPanel).not.toBeNull();
      expect(quickUpgradesRow).not.toBeNull();
      expect(helpButton).toHaveClass('mobile-help-button');
      expect(helpButton).toHaveTextContent('?');
      expect(helpButton).toHaveAttribute('aria-expanded', 'true');
      expect(helpButton).toHaveAttribute('aria-controls', 'mobile-guidance-dialog');

      // Guidance sits in the flex stack directly before controls-panel, keeping it clear of
      // the absolute score-panel at top, controls-panel below, and fixed quick-upgrades-row.
      expect(guidance.compareDocumentPosition(controlsPanel!)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );

      // Dismiss guidance
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss controls help' }));
      expect(
        screen.queryByRole('region', { name: 'Mobile controls help' })
      ).not.toBeInTheDocument();

      const reopenButton = screen.getByRole('button', { name: 'Show controls help' });
      expect(reopenButton).toHaveAttribute('aria-expanded', 'false');
      expect(reopenButton).not.toHaveAttribute('aria-controls');

      // Re-open via compact ? button
      fireEvent.click(reopenButton);
      expect(screen.getByRole('region', { name: 'Mobile controls help' })).toBeInTheDocument();

      const hideButton = screen.getByRole('button', { name: 'Hide controls help' });
      expect(hideButton).toHaveAttribute('aria-expanded', 'true');
      expect(hideButton).toHaveAttribute('aria-controls', 'mobile-guidance-dialog');

      // Toggle off via ? button
      fireEvent.click(hideButton);
      expect(
        screen.queryByRole('region', { name: 'Mobile controls help' })
      ).not.toBeInTheDocument();
    }
  );
});
