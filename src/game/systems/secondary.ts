/** Secondary guns: one escort gun that fires with the main weapon's trigger. */

import type { CoopDrone } from '../core/entities';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { EFFECT_SECONDARY_SPEED, moduleEffectLevel } from '../modules';
import { SECONDARIES, type SecondarySpec } from '../secondaries';
import { applyHeavyRound } from './heavyShotModule';
import { spawnBurst } from './fx';
import { findNearestEnemy, roomBounds } from './world';

/** Attack-speed bonus the equipped modules give the secondary gun. */
export function secondarySpeed(world: GameWorld): number {
  return moduleEffectLevel(world.player.module) * EFFECT_SECONDARY_SPEED;
}

/** Tick the secondary cooldown while the player is alive. */
export function tickSecondary(world: GameWorld, dt: number) {
  const player = world.player;
  if (player.dead) return;
  player.secondaryCooldown = Math.max(0, player.secondaryCooldown - dt);
}

/**
 * Fire the secondary if its cooldown is ready. It shares the main trigger but
 * keeps its own cadence, so a fast main gun cannot make it fire every shot.
 */
export function fireSecondary(world: GameWorld, offset: number) {
  const player = world.player;
  if (player.dead) return;
  const spec = player.secondary ? SECONDARIES[player.secondary] : null;
  if (!spec || player.secondaryCooldown > 0) return;
  player.secondaryCooldown = spec.cooldown / (1 + secondarySpeed(world));
  const bulletStart = world.bullets.length;
  if (spec.id === 'coop') fireCoopSecondary(world, spec);
  else fireMultiSecondary(world, spec, offset);
  // The heavy module covers the secondary too, splitting its fixed damage
  // across the arrows this shot produced.
  applyHeavyRound(world, bulletStart);
}

/** Two fixed arrows off to either side of the aim line. */
function fireMultiSecondary(
  world: GameWorld,
  spec: SecondarySpec,
  offset: number,
) {
  const player = world.player;
  for (const side of [-1, 1]) {
    const angle = player.angle + side * spec.spread;
    const x = player.x + Math.cos(angle) * offset;
    const y = player.y + Math.sin(angle) * offset;
    world.bullets.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(angle) * spec.speed,
      vy: Math.sin(angle) * spec.speed,
      radius: spec.radius,
      damage: spec.damage,
      life: spec.life,
      color: spec.color,
      pierce: 0,
      hitIds: [],
      // Fixed damage: no crit roll, execute, range or other bonuses.
      plain: true,
    });
  }
  world.sfx.play('scatter');
  spawnBurst(world, player.x, player.y, spec.color, 8, 150, 0.3);
  world.shake = Math.max(world.shake, 1.2);
}

/** One fixed bullet from the escort drone at the nearest enemy. */
function fireCoopSecondary(world: GameWorld, spec: SecondarySpec) {
  const drone = ensureCoopDrone(world);
  if (!drone) return;
  const enemy = findNearestEnemy(world, drone.x, drone.y, 900);
  const angle = enemy
    ? Math.atan2(enemy.y - drone.y, enemy.x - drone.x)
    : world.player.angle;
  const x = drone.x + Math.cos(angle) * 10;
  const y = drone.y + Math.sin(angle) * 10;
  world.bullets.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * spec.speed,
    vy: Math.sin(angle) * spec.speed,
    radius: spec.radius,
    damage: spec.damage,
    life: spec.life,
    color: spec.color,
    pierce: 0,
    hitIds: [],
    // Fixed damage: no crit roll, execute, range or other bonuses.
    plain: true,
  });
  drone.angle = angle;
  drone.muzzle = 0.08;
  world.sfx.play('funnel');
  spawnBurst(world, x, y, spec.color, 2, 65, 0.16);
}

/** Keep exactly one escort drone alive while the coop secondary is equipped. */
export function ensureCoopDrone(world: GameWorld): CoopDrone | null {
  if (world.player.secondary !== 'coop' || world.player.dead) {
    world.coopDrone = null;
    return null;
  }
  if (world.coopDrone) return world.coopDrone;
  const spec = SECONDARIES.coop;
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
  if (world.player.secondary !== 'coop' || world.player.dead) {
    world.coopDrone = null;
    return;
  }
  const drone = ensureCoopDrone(world);
  if (!drone) return;
  const spec = SECONDARIES.coop;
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
