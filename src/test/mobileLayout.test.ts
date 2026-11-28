import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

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

describe('mobile HUD layout', () => {
  it('stacks Pause and Achievements above the quick-upgrades toolbar', () => {
    const container = findStyleRule('.ui-container', '(max-width: 768px)');
    const toolbar = findStyleRule('.quick-upgrades-row', '(max-width: 768px)');
    const quickUpgrade = findStyleRule('.quick-upgrade', '(max-width: 768px)');
    const controls = findStyleRule('.controls-panel', '(max-width: 768px)');
    const achievements = findStyleRule('.achievements-panel', '(max-width: 768px)');

    expect(container.justifyContent).toBe('flex-end');
    expect(container.gap).toBe('12px');
    expect(container.paddingBottom).toBe('calc(80px + env(safe-area-inset-bottom, 0px))');
    expect(toolbar.bottom).toBe('calc(16px + env(safe-area-inset-bottom, 0px))');
    expect(quickUpgrade.height).toBe('44px');
    expect(quickUpgrade.margin).toBe('0px');
    expect(quickUpgrade.lineHeight).toBe('1');
    expect(controls.position).toBe('static');
    expect(achievements.position).toBe('static');
  });

  it('uses the available prestige class in reduced-motion mode', () => {
    const reducedMotion = uiCss.match(
      /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/
    )?.[1];

    expect(reducedMotion).toContain('.prestige-trigger.available');
    expect(reducedMotion).not.toContain('.prestige-trigger.active');
  });

  it('centers the drawer handle above its header', () => {
    const header = findStyleRule('.mobile-upgrades-header');
    const handle = findStyleRule('.mobile-upgrades-handle');

    expect(header.position).toBe('relative');
    expect(header.paddingTop).toBe('16px');
    expect(handle.position).toBe('absolute');
    expect(handle.top).toBe('0px');
    expect(handle.left).toBe('50%');
    expect(handle.transform).toBe('translateX(-50%)');
    expect(handle.margin).toBe('0px');
  });
});
