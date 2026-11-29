/** Hostile fire zones shared by enemy attacks. */

import {
  SCORCH_RING_COLOR,
  SCORCH_RING_LIFE,
  SCORCH_RING_RADIUS,
  SCORCH_TICK_INTERVAL,
} from '../core/config';
import { TAU, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { spawnBurst } from './fx';

/**
 * Drops one enemy fire ring. It burns the player and their sentries in fixed
 * ticks, and shares the airstrike's ring list so both kinds expire together.
 */
export function spawnHostileFireRing(
  world: GameWorld,
  x: number,
  y: number,
  damage: number,
) {
  world.fireRings.push({
    x,
    y,
    radius: SCORCH_RING_RADIUS,
    life: SCORCH_RING_LIFE,
    maxLife: SCORCH_RING_LIFE,
    // The first burn tick comes one interval after the ring appears.
    tickTimer: SCORCH_TICK_INTERVAL,
    tickInterval: SCORCH_TICK_INTERVAL,
    tickDamage: damage,
    pulse: 1,
    seed: rand(0, TAU),
    color: SCORCH_RING_COLOR,
    hostile: true,
  });
  while (world.fireRings.length > 24) world.fireRings.shift();
  spawnBurst(world, x, y, '#ff8a3d', 5, 90, 0.3);
}
