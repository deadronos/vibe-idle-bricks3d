import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { UI } from '../../src/components/ui/UI';
import { buildInitialState, useGameStore } from '../../src/store/gameStore';

const stylesheet = readFileSync(resolve(process.cwd(), 'src/components/ui/UI.css'), 'utf8');
const mobileRules = stylesheet.match(/@media \(max-width: 768px\) \{[\s\S]*?\n\}/)?.[0];
const desktopOnlyCss = mobileRules ? stylesheet.replace(mobileRules, '') : stylesheet;

function desktopRule(selector: string): string {
  const start = desktopOnlyCss.indexOf(`\n${selector} {`);
  if (start === -1) throw new Error(`Missing desktop CSS rule: ${selector}`);

  return desktopOnlyCss.slice(start + selector.length + 3, desktopOnlyCss.indexOf('}', start));
}

function expectDeclarations(rule: string, declarations: Record<string, string>): void {
  for (const [property, value] of Object.entries(declarations)) {
    const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll(' ', '\\s*');
    expect(rule).toMatch(new RegExp(`(?:^|;)\\s*${property}:\\s*${escapedValue}\\s*;`));
  }
}

describe('desktop HUD layout', () => {
  it('groups the right-side panels with responsive gaps and a constrained upgrades width', () => {
    render(<UI />);

    const stats = screen.getByRole('region', { name: 'Stats' });
    const upgrades = screen.getByRole('region', { name: 'Upgrades' });
    const achievements = screen.getByRole('region', { name: 'Achievements' });
    const hud = stats.parentElement;

    expect(hud).toHaveClass('desktop-hud');
    expect(hud).toContainElement(upgrades);
    expect(hud).toContainElement(achievements);

    expectDeclarations(desktopRule('.desktop-hud'), {
      top: '20px',
      right: '20px',
      bottom: '20px',
      width: '260px',
      display: 'flex',
      'flex-direction': 'column',
      gap: '16px',
    });
    expectDeclarations(desktopRule('.desktop-hud .panel'), {
      position: 'static',
      flex: '0 1 auto',
      'min-height': '0',
      'max-height': 'none',
    });
    expectDeclarations(desktopRule('.upgrades-panel'), {
      width: '240px',
      'max-width': '260px',
      'min-height': '0',
    });
  });

  it('keeps compact HUD available on desktop', () => {
    useGameStore.setState(buildInitialState());
    useGameStore.setState({
      settings: { ...useGameStore.getState().settings, compactHudEnabled: true },
    });

    render(<UI />);

    expect(screen.queryByRole('region', { name: 'Stats' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Achievements' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Upgrades' })).toBeInTheDocument();
  });

  it('gives the desktop instructions a translucent pill and brighter text', () => {
    render(<UI />);

    expect(screen.getByText('Watch the balls break bricks automatically!')).toBeInTheDocument();
    expect(stylesheet).toContain('max-width: calc(100% - 40px)');
    expectDeclarations(desktopRule('.instructions'), {
      padding: '8px 16px',
      border: '1px solid rgba(255, 255, 255, 0.12)',
      'border-radius': '999px',
      background: 'rgba(10, 14, 22, 0.72)',
      color: '#e5edf8',
    });
  });
});
