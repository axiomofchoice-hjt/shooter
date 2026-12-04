/** The off-hand gun: a coop-style drone fires the weapon in the other slot. */

import type { CoopDrone } from '../core/entities';
import { DRONE_COLOR } from '../core/config';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { WEAPONS, type WeaponSpec } from '../weapons';
import { spawnBurst } from './fx';
import { applyHeavyRound } from './heavyShotModule';
import { launchBomber } from './weaponItems';
import { findNearestEnemy, roomBounds } from './world';

const KEEP_DISTANCE = 64;
const DRONE_SPEED = 340;
const FIRE_RANGE = 560;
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
 * The drone trails the player like the old coop module and, whenever its gun
 * is ready, fires the off-hand weapon at the nearest visible enemy. Its
 * attack speed is half of that weapon's own; effect levels speed it up.
 */
export function updateCoopDrone(world: GameWorld, dt: number) {
  const weapon = droneWeapon(world);
  const player = world.player;
  if (!weapon || player.dead) {
    world.coopDrone = null;
    return;
  }
  const drone = ensureCoopDrone(world);
  if (!drone) return;

  drone.muzzle = Math.max(0, drone.muzzle - dt);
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
  }

  world.droneCooldown = Math.max(0, world.droneCooldown - dt);
  if (world.droneCooldown > 0) return;
  const enemy = findNearestEnemy(world, drone.x, drone.y, FIRE_RANGE, true);
  if (!enemy) return;
  const angle = Math.atan2(enemy.y - drone.y, enemy.x - drone.x);
  fireDroneWeapon(world, weapon, drone, angle);
  // Half the weapon's normal attack speed; no module speeds it up. A few
  // guns have no cooldown of their own (flamer, orbit), so keep a floor.
  world.droneCooldown = Math.max(weapon.cooldown * 2, 0.16);
}

/**
 * Fire the off-hand weapon's bullet pattern from the drone: its pellets and
 * spread are kept, but exotic behaviours (locks, lasers, rams, mines) are not
 * simulated — the drone simply fires that gun's rounds. Rounds are plain, and
 * the heavy module still rewrites their fixed damage.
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
