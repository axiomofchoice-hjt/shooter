/** The off-hand gun: a coop-style drone fires the weapon in the other slot. */

import type { CoopDrone, Enemy } from '../core/entities';
import {
  DRONE_BURN_TIME,
  DRONE_COLOR,
  DRONE_REST_TIME,
  FLAME_TICK,
} from '../core/config';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { WEAPONS, type WeaponSpec } from '../weapons';
import { spawnBurst } from './fx';
import { applyHeavyRound } from './heavyShotModule';
import { launchBomber } from './weaponItems';
import { spawnWeaponRounds } from './weapons';
import { updateOrbit } from './orbit';
import { roomBounds } from './world';

const KEEP_DISTANCE = 64;
const DRONE_SPEED = 380;
const MAX_PELLETS = 10;
// Zero-cooldown guns (the flamer) keep firing on their own tick, not every
// frame; every other gun uses its own cooldown unchanged.
const MIN_FIRE_INTERVAL = FLAME_TICK;

/** The gun in the slot that is not in hand, or null with only one weapon. */
export function droneWeapon(world: GameWorld): WeaponSpec | null {
  if (world.weaponPool.length < 2) return null;
  const other = world.player.weaponSlot === 0 ? 1 : 0;
  const id = world.weaponPool[other];
  return id ? WEAPONS[id] : null;
}

/** Keep exactly one escort drone alive while a second weapon is carried. */
export function ensureCoopDrone(world: GameWorld): CoopDrone | null {
  if (!droneWeapon(world) || world.player.dead) {
    world.coopDrone = null;
    return null;
  }
  if (world.coopDrone) return world.coopDrone;
  const player = world.player;
  const bounds = roomBounds(world);
  // Spawn beside the player, not behind the aim or movement direction.
  const x = clamp(player.x - KEEP_DISTANCE, bounds.left + 18, bounds.right - 18);
  const y = clamp(player.y, bounds.top + 18, bounds.bottom - 18);
  const drone: CoopDrone = {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.atan2(player.y - y, player.x - x),
    seed: rand(0, TAU),
    muzzle: 0,
    cycle: world.droneCycle,
  };
  world.coopDrone = drone;
  return drone;
}

/**
 * The off-hand drone fights on its own. It may fire from as far as the
 * weapon's own reach: it does not need to close in first. The gun runs the
 * weapon's own attack speed for two seconds and then rests for six; it holds
 * still while the burst is firing, and uses the rest to close to the weapon's
 * set distance (always shorter than the firing range). The 2s/6s clock never
 * resets: losing or re-acquiring a target, leaving the room or running dry
 * all leave it running, so the six-second rest always finishes.
 */
export function updateCoopDrone(world: GameWorld, dt: number) {
  const weapon = droneWeapon(world);
  const player = world.player;
  if (!weapon || player.dead) {
    world.coopDrone = null;
    return;
  }

  // Orbit guards circle the player themselves: no escort is shown, and the
  // off-hand orbit simply idles around the player (never spins out).
  if (weapon.orbit) {
    world.coopDrone = null;
    if (!WEAPONS[player.weapon].orbit) updateOrbit(world, dt, false, weapon);
    return;
  }

  const drone = ensureCoopDrone(world);
  if (!drone) return;
  drone.muzzle = Math.max(0, drone.muzzle - dt);
  world.droneCooldown = Math.max(0, world.droneCooldown - dt);
  // The clock runs every frame and is never reset by events: a lost lock, an
  // empty room or a room change still has to finish the current rest.
  const burning = advanceCycle(drone, dt);
  world.droneCycle = drone.cycle;

  const bounds = roomBounds(world);
  if (
    drone.x < bounds.left ||
    drone.x > bounds.right ||
    drone.y < bounds.top ||
    drone.y > bounds.bottom
  ) {
    // Left behind in the previous room: fly straight through the walls to the
    // player, without shooting, and resume the fight once back inside.
    escortPlayer(world, drone, dt, 0);
    return;
  }

  const target = pickTarget(world, drone.x, drone.y);
  if (!target) {
    escortPlayer(world, drone, dt);
  } else {
    const fireRange = weapon.range ?? Infinity;
    const distance = Math.hypot(target.x - drone.x, target.y - drone.y);
    drone.angle = Math.atan2(target.y - drone.y, target.x - drone.x);
    if (distance > fireRange) {
      // Out of reach: close in, but let the rest clock keep running.
      approachTarget(drone, target, weapon.droneStandoff, dt);
    } else if (burning) {
      // Planted while firing: no movement during the two-second burst.
      drone.vx = 0;
      drone.vy = 0;
      if (world.droneCooldown <= 0) {
        fireDroneWeapon(world, weapon, drone, drone.angle, target);
        // The gun's own attack speed; no off-hand penalty changes it.
        world.droneCooldown = Math.max(weapon.cooldown, MIN_FIRE_INTERVAL);
      }
    } else {
      // Resting: no shots, so drift in to the set distance instead.
      approachTarget(drone, target, weapon.droneStandoff, dt);
    }
  }

  drone.x = clamp(drone.x, bounds.left + 18, bounds.right - 18);
  drone.y = clamp(drone.y, bounds.top + 18, bounds.bottom - 18);
}

/** Advance the 2s fire / 6s rest clock; true while the burst is firing. */
function advanceCycle(drone: CoopDrone, dt: number) {
  drone.cycle += dt;
  return drone.cycle % (DRONE_BURN_TIME + DRONE_REST_TIME) < DRONE_BURN_TIME;
}

/** Close to `standoff` from the target, never overshooting it. */
function approachTarget(
  drone: CoopDrone,
  target: Enemy,
  standoff: number,
  dt: number,
) {
  const dx = target.x - drone.x;
  const dy = target.y - drone.y;
  const d = Math.hypot(dx, dy);
  if (d <= standoff) {
    drone.vx = 0;
    drone.vy = 0;
    return;
  }
  const step = Math.min(d - standoff, DRONE_SPEED * dt);
  const nx = dx / d;
  const ny = dy / d;
  drone.vx = nx * DRONE_SPEED;
  drone.vy = ny * DRONE_SPEED;
  drone.x += nx * step;
  drone.y += ny * step;
}

/** Trail the player, stopping `keep` px short unless already that close. */
function escortPlayer(
  world: GameWorld,
  drone: CoopDrone,
  dt: number,
  keep = KEEP_DISTANCE,
) {
  const player = world.player;
  const dx = player.x - drone.x;
  const dy = player.y - drone.y;
  const d = Math.hypot(dx, dy);
  if (d > keep) {
    const step = Math.min(d - keep, DRONE_SPEED * dt);
    const nx = dx / d;
    const ny = dy / d;
    drone.vx = nx * DRONE_SPEED;
    drone.vy = ny * DRONE_SPEED;
    drone.x += nx * step;
    drone.y += ny * step;
    drone.angle = Math.atan2(ny, nx);
  } else {
    drone.vx = 0;
    drone.vy = 0;
    drone.angle = player.angle;
  }
}

/** Nearest enemy in the current room; the drone hunts on its own. */
function pickTarget(world: GameWorld, x: number, y: number): Enemy | null {
  const bounds = roomBounds(world);
  let best: Enemy | null = null;
  let bestDistance = Infinity;
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    if (
      enemy.x < bounds.left ||
      enemy.x > bounds.right ||
      enemy.y < bounds.top ||
      enemy.y > bounds.bottom
    ) {
      continue;
    }
    const d = Math.hypot(enemy.x - x, enemy.y - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = enemy;
    }
  }
  return best;
}

/**
 * Fire the off-hand weapon from the drone. The real spawner is reused so the
 * projectile traits match the gun (bubbles, homing bolts, darts, bouncing
 * rings, splits, summons, shock shells, mines), with the round marked plain:
 * fixed damage, no crit or execute. The bomber calls its plane in from the
 * drone; guns without projectile stats (beams, melee, flames) still fire one
 * plain round of that gun's damage so the off-hand always attacks.
 */
function fireDroneWeapon(
  world: GameWorld,
  weapon: WeaponSpec,
  drone: CoopDrone,
  angle: number,
  target: Enemy,
) {
  // The bomber has no rounds of its own: the drone calls the same plane in,
  // aimed at the target instead of firing a dead 0-speed bullet.
  if (weapon.bomber) {
    launchBomber(world, weapon, drone.x, drone.y, angle);
    drone.angle = angle;
    drone.muzzle = 0.12;
    world.sfx.play('funnel');
    return;
  }

  const start = world.bullets.length;
  // Beam, melee and flame guns carry no projectile stats; the drone still
  // fires that gun's damage as a plain round so the off-hand always attacks.
  if (weapon.speed <= 0 || weapon.radius <= 0 || weapon.life <= 0) {
    const speed = 1000;
    const radius = 4;
    const life = 1.3;
    const pellets = clamp(Math.round(weapon.pellets), 1, MAX_PELLETS);
    for (let i = 0; i < pellets; i++) {
      const fan = pellets > 1 ? (i / (pellets - 1) - 0.5) * weapon.spread : 0;
      const launch = angle + fan + rand(-0.015, 0.015);
      const x = drone.x + Math.cos(launch) * 12;
      const y = drone.y + Math.sin(launch) * 12;
      world.bullets.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(launch) * speed,
        vy: Math.sin(launch) * speed,
        radius,
        damage: weapon.damage,
        life,
        color: weapon.color,
        pierce: weapon.pierce,
        hitIds: [],
        // Fixed rounds: no crit roll, execute or other player bonuses.
        plain: true,
        effectChance: weapon.effectChance,
      });
    }
  } else {
    // Same spawner as the main hand: bubbles drift, homing bolts lock this
    // drone's target, darts grind, carom fires its ring with bounces, and
    // fission / summoner / shock / minefield keep their hit effects.
    spawnWeaponRounds(
      world,
      weapon,
      { x: drone.x, y: drone.y, angle, target, plain: true },
      12,
    );
  }
  applyHeavyRound(world, start);
  drone.angle = angle;
  drone.muzzle = 0.09;
  world.sfx.play('funnel');
  spawnBurst(world, drone.x, drone.y, DRONE_COLOR, 4, 120, 0.2);
}
