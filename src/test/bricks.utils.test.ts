import { describe, expect, it } from 'vitest';
import { Color } from 'three';
import { getDamageColor } from '../components/bricks/utils';
import type { Brick, BrickType } from '../store/types';

const makeBrick = (overrides: Partial<Brick> = {}): Brick => ({
  id: 'brick-1',
  position: [0, 0, 0],
  health: 10,
  maxHealth: 10,
  color: '#123456',
  type: 'normal',
  value: 10,
  ...overrides,
});

const getHsl = (color: string) => {
  const hsl = { h: 0, s: 0, l: 0 };
  new Color(color).getHSL(hsl, 'srgb');
  return hsl;
};

describe('bricks utils - getDamageColor', () => {
  it('returns white when hovered', () => {
    const brick = makeBrick();
    expect(getDamageColor(brick, true)).toBe('#FFFFFF');
  });

  it('returns original color when above half health', () => {
    const brick = makeBrick({ health: 8, maxHealth: 10, color: '#abcdef' });
    expect(getDamageColor(brick, false)).toBe('#abcdef');
  });

  it('darkens the original hue below half health', () => {
    const brick = makeBrick({ health: 2.5, maxHealth: 10 });
    expect(getDamageColor(brick, false)).toBe('hsl(210, 52%, 15%)');
  });

  it.each<{ type: BrickType; color: string }>([
    { type: 'normal', color: '#123456' },
    { type: 'golden', color: '#FFD700' },
    { type: 'armor', color: '#B0C4DE' },
    { type: 'explosive', color: '#FF4500' },
  ])('preserves the $type brick hue while damaged', ({ type, color }) => {
    const brick = makeBrick({ type, color, health: 2.5, maxHealth: 10 });
    const original = getHsl(color);
    const damaged = getHsl(getDamageColor(brick, false));

    expect(damaged.h * 360).toBeCloseTo(original.h * 360, 0);
    expect(damaged.s).toBeLessThan(original.s);
    expect(damaged.l).toBeLessThan(original.l);
  });

  it('clamps damage feedback at zero health', () => {
    const brick = makeBrick({ health: 0, maxHealth: 10 });
    expect(getDamageColor(brick, false)).toBe('hsl(210, 39%, 10%)');
  });
});
