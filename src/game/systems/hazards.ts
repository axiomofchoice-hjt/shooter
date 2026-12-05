/** Fire zones: hostile enemy fire and the ember ring left by crits. */

import {
  SCORCH_RING_COLOR,
  SCORCH_RING_LIFE,
  SCORCH_RING_RADIUS,
  SCORCH_TICK_INTERVAL,
} from '../core/config';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { EMBER_RING_COLOR, areaRadiusScale } from '../modules';
import type { ModuleSpec } from '../modules';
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

/**
 * The ember module's ring: left where a crit landed, sized from the damage of
 * that hit, and burning enemies in fixed ticks. Its burn runs through `plain`
 * damage, so it never crits, executes or retriggers the module that made it.
 */
export function spawnEmberRing(
  world: GameWorld,
  x: number,
  y: number,
  damage: number,
  spec: NonNullable<ModuleSpec['ember']>,
) {
  const radius =
    clamp(
      spec.radiusMin + damage * spec.radiusPerDamage,
      spec.radiusMin,
      spec.radiusMax,
    ) * areaRadiusScale(world.player.modules);
  world.fireRings.push({
    x,
    y,
    radius,
    life: spec.life,
    maxLife: spec.life,
    // The crit itself already dealt damage; the first burn tick comes later.
    tickTimer: spec.tickInterval,
    tickInterval: spec.tickInterval,
    tickDamage: spec.tickDamage,
    pulse: 1,
    seed: rand(0, TAU),
    color: EMBER_RING_COLOR,
    plain: true,
  });
  while (world.fireRings.length > 24) world.fireRings.shift();
  world.shockwaves.push({
    x,
    y,
    maxRadius: radius * 1.06,
    life: 0.32,
    maxLife: 0.32,
    color: EMBER_RING_COLOR,
  });
  spawnBurst(world, x, y, EMBER_RING_COLOR, 7, 150, 0.32);
}
