/** The off-hand gun: a coop-style drone fires the weapon in the other slot. */

import type { CoopDrone, Enemy } from '../core/entities';
import { DRONE_COLOR } from '../core/config';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { WEAPONS, type WeaponSpec } from '../weapons';
import { spawnBurst } from './fx';
import { applyHeavyRound } from './heavyShotModule';
import { launchBomber } from './weaponItems';
import { updateOrbit } from './orbit';
import { roomBounds } from './world';

const KEEP_DISTANCE = 64;
const DRONE_SPEED = 380;
const FIRE_RANGE = 560;
/** Firing spot from the target, on the player's side of it. */
const STANDOFF = 210;
const MAX_PELLETS = 10;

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
  };
  world.coopDrone = drone;
  return drone;
}

/**
 * The off-hand drone hunts on its own: it flies to a firing spot on the
 * player's side of the nearest enemy, fires the other slot's weapon, and only
 * returns to the player when the room is clear. Its attack speed is a quarter
 * of the weapon's own.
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
  const bounds = roomBounds(world);

  const target = pickTarget(world, drone.x, drone.y);
  if (target) {
    // Fly to a firing spot on the player's side of the target instead of
    // trailing the player like an escort.
    const separated =
      Math.hypot(player.x - target.x, player.y - target.y) > 32;
    const side = separated
      ? Math.atan2(player.y - target.y, player.x - target.x)
      : Math.atan2(drone.y - target.y, drone.x - target.x);
    const destX = clamp(
      target.x + Math.cos(side) * STANDOFF,
      bounds.left + 18,
      bounds.right - 18,
    );
    const destY = clamp(
      target.y + Math.sin(side) * STANDOFF,
      bounds.top + 18,
      bounds.bottom - 18,
    );
    moveDrone(drone, destX, destY, dt);
    drone.angle = Math.atan2(target.y - drone.y, target.x - drone.x);
  } else {
    // Nobody to fight: fall back to trailing the player.
    const dx = player.x - drone.x;
    const dy = player.y - drone.y;
    const d = Math.hypot(dx, dy);
    if (d > KEEP_DISTANCE) {
      const step = Math.min(d - KEEP_DISTANCE, DRONE_SPEED * dt);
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
  drone.x = clamp(drone.x, bounds.left + 18, bounds.right - 18);
  drone.y = clamp(drone.y, bounds.top + 18, bounds.bottom - 18);

  world.droneCooldown = Math.max(0, world.droneCooldown - dt);
  if (!target || world.droneCooldown > 0) return;
  if (Math.hypot(target.x - drone.x, target.y - drone.y) > FIRE_RANGE) return;
  fireDroneWeapon(world, weapon, drone, drone.angle);
  // A quarter of the weapon's normal attack speed; no module speeds it up.
  // A few guns have no cooldown of their own (flamer, orbit), so keep a floor.
  world.droneCooldown = Math.max(weapon.cooldown * 4, 0.16);
}

function moveDrone(drone: CoopDrone, tx: number, ty: number, dt: number) {
  const dx = tx - drone.x;
  const dy = ty - drone.y;
  const d = Math.hypot(dx, dy);
  if (d <= 3) {
    drone.vx = 0;
    drone.vy = 0;
    return;
  }
  const step = Math.min(d, DRONE_SPEED * dt);
  drone.vx = (dx / d) * DRONE_SPEED;
  drone.vy = (dy / d) * DRONE_SPEED;
  drone.x += (dx / d) * step;
  drone.y += (dy / d) * step;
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
 * Fire the off-hand weapon's bullet pattern from the drone: pellets and
 * spread are kept. The bomber calls its plane in from the drone; guns without
 * projectile stats (beams, melee, flames) fire those stats as a plain round.
 * Rounds are plain throughout, and the heavy module still rewrites their
 * fixed damage.
 */
function fireDroneWeapon(
  world: GameWorld,
  weapon: WeaponSpec,
  drone: CoopDrone,
  angle: number,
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

  // Beam, melee and flame guns carry no projectile stats; the drone still
  // fires that gun's damage as a plain round so the off-hand always attacks.
  const fallback =
    weapon.speed <= 0 || weapon.radius <= 0 || weapon.life <= 0;
  const speed = fallback ? 1000 : weapon.speed;
  const radius = fallback ? 4 : weapon.radius;
  const life = fallback ? 1.3 : weapon.life;
  const pellets = clamp(Math.round(weapon.pellets), 1, MAX_PELLETS);
  const start = world.bullets.length;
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
  applyHeavyRound(world, start);
  drone.angle = angle;
  drone.muzzle = 0.09;
  world.sfx.play('funnel');
  spawnBurst(world, drone.x, drone.y, DRONE_COLOR, 4, 120, 0.2);
}
