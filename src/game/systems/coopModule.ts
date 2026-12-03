/** The cooperative-funnel module: one loose escort that answers player hits. */

import type { CoopDrone, Enemy } from '../core/entities';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { MODULES, effectTriggerEvery, moduleCoop } from '../modules';
import { spawnBurst } from './fx';
import { roomBounds } from './world';

/** Keep exactly one drone alive while the module is equipped. */
export function ensureCoopDrone(world: GameWorld): CoopDrone | null {
  const spec = moduleCoop(world.player.module);
  if (!spec || world.player.dead) {
    world.coopDrone = null;
    return null;
  }
  if (world.coopDrone) return world.coopDrone;

  const player = world.player;
  const bounds = roomBounds(world);
  // Spawn beside the player, not behind the aim or movement direction.
  const x = clamp(
    player.x - spec.keepDistance,
    bounds.left + 18,
    bounds.right - 18,
  );
  const y = clamp(player.y, bounds.top + 18, bounds.bottom - 18);
  const drone: CoopDrone = {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.atan2(player.y - y, player.x - x),
    seed: rand(0, TAU),
    muzzle: 0,
  };
  world.coopDrone = drone;
  return drone;
}

/**
 * A loose escort: within keepDistance it stays exactly where it is, with no
 * formation slot to seek and no reason to circle. Farther away it flies
 * straight toward the player until it is close again.
 */
export function updateCoopDrone(world: GameWorld, dt: number) {
  const spec = moduleCoop(world.player.module);
  if (!spec || world.player.dead) {
    world.coopDrone = null;
    return;
  }
  const drone = ensureCoopDrone(world);
  if (!drone) return;

  const player = world.player;
  drone.muzzle = Math.max(0, drone.muzzle - dt);

  const dx = player.x - drone.x;
  const dy = player.y - drone.y;
  const d = Math.hypot(dx, dy);
  if (d > spec.keepDistance) {
    const step = Math.min(d - spec.keepDistance, spec.droneSpeed * dt);
    const nx = dx / d;
    const ny = dy / d;
    drone.vx = nx * spec.droneSpeed;
    drone.vy = ny * spec.droneSpeed;
    drone.x += nx * step;
    drone.y += ny * step;
    drone.angle = Math.atan2(ny, nx);
  } else {
    drone.vx = 0;
    drone.vy = 0;
  }
}

/**
 * Count one projectile-firing attack. Every Nth attack arms the drone; the
 * next qualifying hit answers once. The charge persists until a hit, so a
 * missed Nth shot does not waste the cycle.
 */
export function advanceCoopModule(world: GameWorld, firedProjectile: boolean) {
  const spec = moduleCoop(world.player.module);
  if (!spec || !firedProjectile) return;
  const player = world.player;
  player.coopRounds += 1;
  if (player.coopRounds < effectTriggerEvery(spec.every, player.module)) {
    return;
  }
  player.coopRounds = 0;
  player.coopCharged = true;
}

/**
 * Answer the armed hit with one straight, bonus-free bullet. The caller clears
 * the charge, so a shotgun's pellets cannot stack into a burst.
 */
export function fireCoopShot(world: GameWorld, enemy: Enemy) {
  const spec = moduleCoop(world.player.module);
  if (!spec || world.player.dead || enemy.dead) return;
  const drone = ensureCoopDrone(world);
  if (!drone) return;

  const angle = Math.atan2(enemy.y - drone.y, enemy.x - drone.x);
  const x = drone.x + Math.cos(angle) * 10;
  const y = drone.y + Math.sin(angle) * 10;
  world.bullets.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * spec.bulletSpeed,
    vy: Math.sin(angle) * spec.bulletSpeed,
    radius: spec.radius,
    damage: spec.damage,
    life: spec.life,
    color: MODULES.coop.color,
    pierce: 0,
    hitIds: [],
    // Fixed damage: no crit roll, execute or funnel chain.
    plain: true,
  });
  drone.angle = angle;
  drone.muzzle = 0.08;
  world.sfx.play('funnel');
  spawnBurst(world, x, y, MODULES.coop.color, 2, 65, 0.16);
}
