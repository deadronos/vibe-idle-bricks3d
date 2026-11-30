import { describe, it, expect } from 'vitest';
import { RapierPhysicsSystem } from '../engine/rapier/RapierPhysicsSystem';
import { resetRapier } from '../engine/rapier/rapierInit';
import { resetAll } from '../engine/rapier/rapierRuntime';
import type { Ball } from '../store/types';

const BALL: Ball = {
  id: 'async-fixed-step-ball',
  position: [0, 0, 0],
  velocity: [1, 0, 0],
  radius: 0.25,
  damage: 1,
  color: '#fff',
};

describe('RapierPhysicsSystem init/destroy', () => {
  it('init, getWorld, destroy', async () => {
    try {
      const w = await RapierPhysicsSystem.init();
      expect(w).toBeTruthy();

      const gw = RapierPhysicsSystem.getWorld();
      expect(gw).toBeTruthy();

      RapierPhysicsSystem.addBall(BALL);
      for (let frame = 0; frame < 60; frame += 1) {
        RapierPhysicsSystem.step(1 / 60);
      }
      const ballState = w.getBallStates().find((ball) => ball.id === BALL.id);
      expect(ballState?.position[0]).toBeCloseTo(1, 3);

      RapierPhysicsSystem.destroy();
      expect(RapierPhysicsSystem.getWorld()).toBeNull();
    } finally {
      // Ensure global state reset for other tests
      resetAll();
      resetRapier();
    }
  });
});
