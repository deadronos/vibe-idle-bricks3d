// Use Three's color conversion so damage feedback stays relative to any supported brick color.
import { Color } from 'three';
import type { Brick } from '../../store/types';

const tempColor = new Color();
const tempHsl = { h: 0, s: 0, l: 0 };

/**
 * Determines the visual color of a brick based on its health and hover state.
 *
 * @param {Brick} brick - The brick entity.
 * @param {boolean} isHovered - Whether the brick is currently hovered.
 * @returns {string} The CSS-compatible color string.
 */
export const getDamageColor = (brick: Brick, isHovered: boolean) => {
  if (isHovered) return '#FFFFFF';

  const healthRatio = brick.health / brick.maxHealth;

  // If brick is healthy (>50%), keep the original color.
  if (healthRatio > 0.5) return brick.color;

  // Darken and desaturate the brick's own hue instead of erasing its type identity.
  const damage = Math.max(0, Math.min(0.5, healthRatio));
  tempColor.set(brick.color).getHSL(tempHsl, 'srgb');
  const hue = Math.round(tempHsl.h * 360);
  const saturation = Math.round(tempHsl.s * 100 * (0.6 + damage * 0.8));
  const lightness = Math.round(tempHsl.l * 100 * (0.5 + damage));
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
};
