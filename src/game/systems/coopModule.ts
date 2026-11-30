/** The cooperative-funnel module: one round escort that answers player hits. */

import type { CoopDrone, Enemy } from '../core/entities';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { MODULES, moduleCoop } from '../modules';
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
  const base = behindAngle(world);
  const drone: CoopDrone = {
    x: clamp(
      player.x - Math.cos(base) * spec.followDistance,
      bounds.left + 18,
      bounds.right - 18,
    ),
    y: clamp(
      player.y - Math.sin(base) * spec.followDistance,
      bounds.top + 18,
      bounds.bottom - 18,
    ),
    vx: 0,
    vy: 0,
    angle: base,
    seed: rand(0, TAU),
    muzzle: 0,
  };
  world.coopDrone = drone;
  return drone;
}

/**
 * The drone holds a spot behind the player's movement (or aim while standing
 * still). If that point is far away it flies toward it at its own speed; it
 * never teleports and never picks its own targets.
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
  const bounds = roomBounds(world);
  drone.muzzle = Math.max(0, drone.muzzle - dt);

  const base = behindAngle(world);
  const desiredX = clamp(
    player.x - Math.cos(base) * spec.followDistance,
    bounds.left + 18,
    bounds.right - 18,
  );
  const desiredY = clamp(
    player.y - Math.sin(base) * spec.followDistance,
    bounds.top + 18,
    bounds.bottom - 18,
  );

  const dx = desiredX - drone.x;
  const dy = desiredY - drone.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    const step = Math.min(d, spec.droneSpeed * dt);
    drone.vx = (dx / d) * spec.droneSpeed;
    drone.vy = (dy / d) * spec.droneSpeed;
    drone.x += (dx / d) * step;
    drone.y += (dy / d) * step;
    drone.angle = Math.atan2(dy, dx);
  } else {
    drone.vx = 0;
    drone.vy = 0;
  }
}

/**
 * Answer one enemy hit with one straight, bonus-free bullet. The caller
 * dedupes per round, so a shotgun's pellets do not stack into a burst.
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
    // Fixed damage: no crit roll, execute, rate stack or funnel chain.
    plain: true,
  });
  drone.angle = angle;
  drone.muzzle = 0.08;
  world.sfx.play('funnel');
  spawnBurst(world, x, y, MODULES.coop.color, 2, 65, 0.16);
}

function behindAngle(world: GameWorld) {
  const player = world.player;
  const moving = Math.hypot(player.vx, player.vy) > 30;
  return moving ? Math.atan2(player.vy, player.vx) : player.angle;
}
