import {
  BALL_TYPE_COLORS,
  BALL_TYPE_UNLOCKS,
  BOSS_WAVE_INTERVAL,
  BRICK_COLORS,
  DEFAULT_BALL_DAMAGE,
  DEFAULT_BALL_SPEED,
  WAVE_HEALTH_SCALE_FACTOR,
  WAVE_SCORE_SCALE_FACTOR,
} from './constants';
import type { Ball, BallType, Brick, BrickType } from './types';

/**
 * Generates a unique ID for a brick.
 * @returns {string} Unique brick ID.
 */
const generateBrickId = () => `brick-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

/**
 * Generates a unique ID for a ball.
 * @returns {string} Unique ball ID.
 */
const generateBallId = () => `ball-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

/**
 * Scales a value based on the current wave number.
 *
 * @param {number} base - The base value.
 * @param {number} wave - The current wave number.
 * @returns {number} The scaled value.
 */
export const scaleForWave = (base: number, wave: number, scaleFactor = WAVE_HEALTH_SCALE_FACTOR) =>
  Math.max(1, Math.round(base * (1 + scaleFactor * Math.max(0, wave - 1))));

export type WaveFormation = 'box' | 'pyramid' | 'hollowCube' | 'spiral' | 'shieldedCore';

/**
 * Picks the formation for a wave. Wave 3 stays a box so early progression is stable.
 */
export const getWaveFormation = (wave: number): WaveFormation => {
  if (wave % BOSS_WAVE_INTERVAL === 0) return 'shieldedCore';
  const cycle = wave % 6;
  if (cycle === 2) return 'pyramid';
  if (cycle === 4) return 'hollowCube';
  if (cycle === 0) return 'spiral';
  return 'box';
};

const shouldKeepCell = (
  formation: WaveFormation,
  row: number,
  col: number,
  layer: number,
  rows: number,
  cols: number,
  layers: number
): boolean => {
  switch (formation) {
    case 'pyramid':
      return Math.abs(col - (cols - 1) / 2) <= cols / 2 - layer;
    case 'hollowCube':
      return (
        row === 0 ||
        row === rows - 1 ||
        col === 0 ||
        col === cols - 1 ||
        layer === 0 ||
        layer === layers - 1
      );
    case 'spiral':
      return (col + row * 2 + layer * 3) % 4 < 2;
    default:
      return true;
  }
};

const createBossBrick = (wave: number): Brick => {
  const health = scaleForWave(150, wave);
  return {
    id: generateBrickId(),
    position: [0, 1.9, 2],
    health,
    maxHealth: health,
    color: '#8A2BE2',
    value: scaleForWave(600, wave, WAVE_SCORE_SCALE_FACTOR),
    type: 'boss',
  };
};

/**
 * Creates the initial set of bricks for a given wave.
 *
 * @param {number} wave - The wave number to generate bricks for.
 * @returns {Brick[]} An array of generated bricks.
 */
export const createInitialBricks = (wave: number): Brick[] => {
  const rows = 4;
  const cols = 6;
  const layers = 3;
  const spacing = 1.8;
  const formation = getWaveFormation(wave);
  const bricks: Brick[] = [];

  for (let layer = 0; layer < layers; layer++) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (!shouldKeepCell(formation, row, col, layer, rows, cols, layers)) continue;

        const baseHealth = (layer + 1) * 3;
        const health = scaleForWave(baseHealth, wave);
        const baseValue = scaleForWave((layer + 1) * 10, wave, WAVE_SCORE_SCALE_FACTOR);

        // Determine brick type
        const rand = Math.random();
        let type: BrickType = 'normal';
        let color = BRICK_COLORS[(row + col + layer) % BRICK_COLORS.length];
        let value = baseValue;
        let armorMultiplier: number | undefined = undefined;

        if (rand < 0.05) {
          // 5% chance for Golden Brick
          type = 'golden';
          color = '#FFD700'; // Gold color
          value = baseValue * 10; // 10x score
        } else if (rand < 0.15) {
          // 10% chance for Armor Brick (5-15% range)
          type = 'armor';
          color = '#B0C4DE'; // Steel blue
          armorMultiplier = 0.5; // 50% damage reduction
        } else if (rand < 0.2) {
          // 5% chance for Explosive Brick (15-20% range)
          type = 'explosive';
          color = '#FF4500'; // OrangeRed
        }

        // Shielded core waves protect the center of the middle layer.
        if (
          formation === 'shieldedCore' &&
          layer === 1 &&
          row >= 1 &&
          row <= 2 &&
          col >= 2 &&
          col <= 3
        ) {
          type = 'armor';
          color = '#B0C4DE';
          armorMultiplier = 0.5;
        }

        // Keep the first brick normal so early tests and deterministic behaviour hold.
        if (bricks.length === 0) {
          type = 'normal';
          armorMultiplier = undefined;
          value = baseValue;
        }

        bricks.push({
          id: generateBrickId(),
          position: [
            (col - cols / 2 + 0.5) * spacing,
            (row - rows / 2 + 0.5) * spacing + 2,
            (layer - layers / 2 + 0.5) * spacing - 1,
          ],
          health,
          maxHealth: health,
          color,
          value,
          type,
          armorMultiplier,
        });
      }
    }
  }

  if (wave % BOSS_WAVE_INTERVAL === 0) bricks.push(createBossBrick(wave));

  return bricks;
};

/**
 * Adds every ball type unlocked by the given wave.
 */
export const getUnlockedBallTypes = (wave: number, existing: BallType[] = []): BallType[] => {
  const unlocked = new Set<BallType>(['normal', ...existing]);
  for (const unlock of BALL_TYPE_UNLOCKS) {
    if (wave >= unlock.wave) unlocked.add(unlock.type);
  }
  return Array.from(unlocked);
};

/**
 * Rotates through unlocked ball types so every spawn can differ.
 * When `existingBalls` is provided, prioritizes any unlocked type not yet present
 * in the active roster (newest unlock first) before falling back to rotation.
 */
export const getBallTypeForIndex = (
  unlockedBallTypes: BallType[] | undefined,
  index: number,
  existingBalls?: ReadonlyArray<Pick<Ball, 'type'>>
): BallType => {
  const pool = unlockedBallTypes?.length ? unlockedBallTypes : (['normal'] as BallType[]);
  if (existingBalls) {
    const presentTypes = new Set(existingBalls.map((ball) => ball.type ?? 'normal'));
    for (let i = pool.length - 1; i >= 0; i--) {
      if (!presentTypes.has(pool[i])) {
        return pool[i];
      }
    }
  }
  return pool[Math.abs(index) % pool.length];
};

/**
 * Reassigns existing live balls so each newly unlocked ball type is immediately
 * active in the roster, prioritizing duplicated and basic ('normal') balls.
 */
export const reassignBallsForUnlocks = (
  balls: Ball[],
  unlockedBallTypes: BallType[],
  newlyUnlocked: BallType[]
): Ball[] => {
  if (newlyUnlocked.length === 0 || balls.length === 0) return balls;

  const nextBalls = balls.map((ball) => ({ ...ball }));
  const reassignedIndices = new Set<number>();

  for (const targetType of newlyUnlocked) {
    if (nextBalls.some((ball) => ball.type === targetType)) continue;

    const typeCounts = new Map<BallType, number>();
    for (const ball of nextBalls) {
      const ballType = ball.type ?? 'normal';
      typeCounts.set(ballType, (typeCounts.get(ballType) ?? 0) + 1);
    }

    let bestIndex = -1;
    let bestScore = -1;

    for (let i = 0; i < nextBalls.length; i++) {
      const ballType = nextBalls[i].type ?? 'normal';
      const count = typeCounts.get(ballType) ?? 1;
      const isFresh = !reassignedIndices.has(i);
      const isDuplicated = count > 1;
      const isNormal = ballType === 'normal';
      const unlockOrder = unlockedBallTypes.indexOf(ballType);
      const orderBias = unlockOrder >= 0 ? unlockedBallTypes.length - unlockOrder : 0;

      const score =
        (isFresh ? 10000 : 0) + (isDuplicated ? 1000 : 0) + (isNormal ? 100 : 0) + orderBias;

      if (score > bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }

    if (bestIndex !== -1) {
      nextBalls[bestIndex] = {
        ...nextBalls[bestIndex],
        type: targetType,
        color: BALL_TYPE_COLORS[targetType],
      };
      reassignedIndices.add(bestIndex);
    }
  }

  return nextBalls;
};

/**
 * Creates an initial ball with random direction.
 *
 * @param {number} [speed=DEFAULT_BALL_SPEED] - The ball's speed.
 * @param {number} [damage=DEFAULT_BALL_DAMAGE] - The ball's damage.
 * @param {BallType} [type='normal'] - The ball's behaviour.
 * @returns {Ball} The generated ball.
 */
export const createInitialBall = (
  speed: number = DEFAULT_BALL_SPEED,
  damage: number = DEFAULT_BALL_DAMAGE,
  type: BallType = 'normal'
): Ball => {
  // Generate a random direction vector with positive Y (upward)
  // We use cylindrical coordinates to ensure uniform distribution
  const angle = Math.random() * Math.PI * 2;
  // Restrict Y component to be between 0.2 and 0.8 to avoid too shallow or too vertical launches
  const y = 0.2 + Math.random() * 0.6;
  const r = Math.sqrt(1 - y * y);

  const x = r * Math.cos(angle);
  const z = r * Math.sin(angle);

  return {
    id: generateBallId(),
    position: [0, -3, 0],
    velocity: [x * speed, y * speed, z * speed],
    radius: 0.3,
    damage,
    color: BALL_TYPE_COLORS[type],
    type,
  };
};
