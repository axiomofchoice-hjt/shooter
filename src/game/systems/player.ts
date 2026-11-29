/** Player movement, aiming, dodge and trigger dispatch. */

import {
  AUTOAIM_RANGE,
  CARDINAL_DIRS,
  DASH_SPEED,
  DASH_TIME,
  DODGE_COOLDOWN,
  DOOR_HALF,
  PLAYER_COLOR,
  TRAVEL_SPEED_SCALE,
  WALL_PAD,
} from '../core/config';
import {
  NEIGHBOURS,
  ROOMS,
  roomRect,
  type Direction,
} from '../core/dungeon';
import type { Enemy, Player } from '../core/entities';
import { angleDelta, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { isArenaMode } from '../types';
import type { WeaponId } from '../types';
import { armorOf } from '../armors';
import { moduleDoubleShot, moduleRangeBonus } from '../modules';
import { DUNGEON_WEAPON_CAP, WEAPONS } from '../weapons';
import { updateArmor } from './armor';
import { updateFlamer } from './flamer';
import { spawnBurst } from './fx';
import { clearFunnels, updateFunnels } from './funnels';
import { emitHud } from './hud';
import { readMoveInput } from './input';
import { updateOrbit } from './orbit';
import { updatePartner } from './partner';
import { removeDummy } from './spawn';
import { firePlayerBullet, fireVolleyMissiles, weaponCooldown } from './weapons';
import {
  clampCamera,
  findNearestEnemy,
  isDoorOpen,
  recycleBoltInFlight,
  resetCameraBias,
  roomBounds,
} from './world';

export function beginDodge(world: GameWorld) {
  if (
    world.phase !== 'playing' ||
    world.paused ||
    world.player.dead ||
    world.dodgeCooldown > 0 ||
    world.player.dashTime > 0
  ) {
    return;
  }

  // Dodge direction only ever follows movement: the auto-aim heading must
  // not pick it, or standing still would fling the player at the nearest
  // enemy. With no input it reuses the last travel direction, which starts
  // out as the ship's initial facing.
  const move = readMoveInput(world);
  const player = world.player;
  if (move.magnitude > 0.12) {
    player.dashDirX = move.x / move.magnitude;
    player.dashDirY = move.y / move.magnitude;
  } else {
    player.dashDirX = player.lastMoveX;
    player.dashDirY = player.lastMoveY;
  }

  player.dashTime = DASH_TIME;
  // i-frames cover the whole slide, which is now longer than the old 0.3s.
  player.invuln = Math.max(player.invuln, DASH_TIME + 0.05);
  player.vx = player.dashDirX * DASH_SPEED;
  player.vy = player.dashDirY * DASH_SPEED;
  world.dashRing.x = player.x;
  world.dashRing.y = player.y;
  world.dashRing.life = world.dashRing.maxLife;
  world.dashFlash = 0.22;
  world.dashTrail.life = 0;
  world.dashGhostTimer = 0;
  world.shake = Math.max(world.shake, 3.5);
  world.sfx.play('dash');
  spawnBurst(
    world,
    player.x - player.dashDirX * 12,
    player.y - player.dashDirY * 12,
    PLAYER_COLOR,
    14,
    210,
    0.4,
  );
  emitHud(world, true);
}

function confinePlayer(world: GameWorld) {
  const player = world.player;
  if (isArenaMode(world.mode)) {
    const bounds = roomBounds(world);
    player.x = clamp(player.x, bounds.left + 24, bounds.right - 24);
    player.y = clamp(player.y, bounds.top + 24, bounds.bottom - 24);
    return;
  }

  const rect = roomRect(world.roomIndex);
  const left = rect.left + WALL_PAD + player.radius;
  const right = rect.right - WALL_PAD - player.radius;
  const top = rect.top + WALL_PAD + player.radius;
  const bottom = rect.bottom - WALL_PAD - player.radius;

  if (player.x < left) {
    const result = crossDoor(world, 'left');
    if (result === 'entered') return;
    if (result === 'blocked') player.x = left;
  } else if (player.x > right) {
    const result = crossDoor(world, 'right');
    if (result === 'entered') return;
    if (result === 'blocked') player.x = right;
  }

  if (player.y < top) {
    const result = crossDoor(world, 'up');
    if (result === 'entered') return;
    if (result === 'blocked') player.y = top;
  } else if (player.y > bottom) {
    const result = crossDoor(world, 'down');
    if (result === 'entered') return;
    if (result === 'blocked') player.y = bottom;
  }
}

/**
 * Checks the edge the player is pushing against. A doorway lets the hull sit
 * inside the wall band while it slides through ("threshold"); the room only
 * counts as entered once the hull is fully past the wall, so sealing the doors
 * on entry can never shove anyone back through a wall.
 */
function crossDoor(
  world: GameWorld,
  direction: Direction,
): 'blocked' | 'threshold' | 'entered' {
  const exit = NEIGHBOURS[world.roomIndex]?.[direction];
  if (!exit || !isDoorOpen(world)) return 'blocked';
  const player = world.player;
  const horizontal = direction === 'left' || direction === 'right';
  const along = horizontal ? player.y : player.x;
  const doorway = horizontal ? exit.door.y : exit.door.x;
  if (Math.abs(along - doorway) > DOOR_HALF - player.radius) return 'blocked';

  const rect = roomRect(world.roomIndex);
  const edge =
    direction === 'left'
      ? rect.left
      : direction === 'right'
        ? rect.right
        : direction === 'up'
          ? rect.top
          : rect.bottom;
  const far =
    direction === 'left' || direction === 'up'
      ? edge - WALL_PAD - player.radius
      : edge + WALL_PAD + player.radius;
  const passed =
    direction === 'left' || direction === 'up'
      ? (horizontal ? player.x : player.y) <= far
      : (horizontal ? player.x : player.y) >= far;
  if (!passed) return 'threshold';
  enterRoom(world, exit.room.id);
  return 'entered';
}

/** Move the run into a neighbouring room and drop what belonged to the old one. */
function enterRoom(world: GameWorld, room: number) {
  if (!ROOMS[room] || room === world.roomIndex) return;
  world.roomIndex = room;
  // The dummy belongs to the start room; it is rebuilt on the way back.
  removeDummy(world);
  // Turrets belong to the room they were left in.
  world.turrets = [];
  // Funnels reform around the player in the new room instead of flying
  // through the wall.
  clearFunnels(world);
  resetCameraBias(world);
  clampCamera(world);
}

// ------------------------------------------------------------------- player
export function updatePlayer(world: GameWorld, dt: number) {
  const player = world.player;
  if (player.dead) return;
  player.executeCooldown = Math.max(0, player.executeCooldown - dt);
  if (player.attackSpeedTimer > 0) {
    player.attackSpeedTimer = Math.max(0, player.attackSpeedTimer - dt);
    if (player.attackSpeedTimer === 0) player.attackSpeedStacks = 0;
  } else if (player.attackSpeedStacks > 0) {
    player.attackSpeedStacks = 0;
  }
  const move = readMoveInput(world);

  world.dodgeCooldown = Math.max(0, world.dodgeCooldown - dt);
  player.trailTimer -= dt;

  if (player.dashTime > 0) updateDash(world, player, dt);
  else updateWalk(world, player, move);

  // External impulses (contact hits, blasts) are tracked separately from the
  // stick velocity so they can shove the player without reintroducing drift.
  const knockDecay = Math.exp(-7 * dt);
  player.knockX *= knockDecay;
  player.knockY *= knockDecay;
  if (Math.abs(player.knockX) < 0.5) player.knockX = 0;
  if (Math.abs(player.knockY) < 0.5) player.knockY = 0;

  player.x += (player.vx + player.knockX) * dt;
  player.y += (player.vy + player.knockY) * dt;
  confinePlayer(world);
  updateArmor(world, dt);

  // Every slot counts down even while holstered, so its cooldown is where the
  // player left it when they switch back.
  if (!Array.isArray(player.weaponCooldowns)) player.weaponCooldowns = [];
  player.weaponSlot = currentWeaponSlot(world);
  for (let i = 0; i < player.weaponCooldowns.length; i++) {
    player.weaponCooldowns[i] = Math.max(
      0,
      (player.weaponCooldowns[i] ?? 0) - dt,
    );
  }
  player.dodgeShotWindow = Math.max(0, player.dodgeShotWindow - dt);
  updatePendingDoubleShot(world, player, dt);
  world.bomberCooldown = Math.max(0, world.bomberCooldown - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.muzzle = Math.max(0, player.muzzle - dt);
  player.shieldFlash = Math.max(0, player.shieldFlash - dt * 3.2);
  updateShield(player, dt);

  updateAim(world, player, move, dt);
  // Escorts are autonomous: they update even when the trigger is released.
  updateFunnels(world, dt);
  updatePartner(world, dt);
  updateTrigger(world, player, dt);
}

/**
 * The dodge window arms on the first shot after the dash. Only weapons with a
 * cooldown of at least 0.2s qualify; fast guns consume the window without a
 * second shot. The queued shot is automatic, so releasing the trigger does not
 * cancel it.
 */
function updatePendingDoubleShot(world: GameWorld, player: Player, dt: number) {
  if (player.pendingDoubleShot <= 0) return;
  player.pendingDoubleShot -= dt;
  if (player.pendingDoubleShot > 0) return;
  player.pendingDoubleShot = 0;
  const weaponId = player.pendingDoubleWeapon;
  player.pendingDoubleWeapon = null;
  if (!weaponId || player.dead || player.weapon !== weaponId) return;
  firePlayerBullet(world, true);
}

/**
 * Shield recharge: nothing happens for the armor's delay after a hit, then
 * the pool refills at its own rate. The bar stays put at full so the player
 * can see exactly when the armor is back up.
 */
function updateShield(player: Player, dt: number) {
  if (player.shieldMax <= 0) return;
  if (player.shieldRegenTimer > 0) {
    player.shieldRegenTimer = Math.max(0, player.shieldRegenTimer - dt);
    return;
  }
  if (player.shield >= player.shieldMax) return;
  const armor = armorOf(player.armor);
  player.shield = Math.min(player.shieldMax, player.shield + armor.regenRate * dt);
}

/**
 * The dash locks the launch direction, even if the stick is released mid-slide.
 * The last partial frame is scaled so the slide covers exactly DASH_DISTANCE.
 */
function updateDash(world: GameWorld, player: Player, dt: number) {
  const dashStep = Math.min(dt, player.dashTime);
  player.dashTime = Math.max(0, player.dashTime - dt);
  if (player.dashTime === 0) {
    // The cooldown (and its HUD sweep) only starts once the slide is over,
    // so the button reads as ready during the dash itself.
    world.dodgeCooldown = DODGE_COOLDOWN;
    const doubleShot = moduleDoubleShot(player.module);
    if (doubleShot) player.dodgeShotWindow = doubleShot.window;
    if (world.dashTrail.life === 0) {
      world.dashTrail.x1 = world.dashRing.x;
      world.dashTrail.y1 = world.dashRing.y;
      world.dashTrail.x2 = player.x;
      world.dashTrail.y2 = player.y;
      world.dashTrail.life = world.dashTrail.maxLife;
    }
  }
  const stepScale = dt > 0 ? dashStep / dt : 0;
  player.vx = player.dashDirX * DASH_SPEED * stepScale;
  player.vy = player.dashDirY * DASH_SPEED * stepScale;
  // The slide is movement too: release the stick mid-dodge and the next
  // dodge still heads where the ship actually travelled.
  player.lastMoveX = player.dashDirX;
  player.lastMoveY = player.dashDirY;
  world.dashGhostTimer -= dt;
  if (world.dashGhostTimer <= 0) {
    world.dashGhostTimer = 0.045;
    world.ghosts.push({
      x: player.x,
      y: player.y,
      angle: player.angle,
      dirX: player.dashDirX,
      dirY: player.dashDirY,
      life: 0.26,
      maxLife: 0.26,
    });
  }
  if (player.trailTimer <= 0) {
    player.trailTimer = 0.018;
    world.particles.push({
      x: player.x + rand(-4, 4),
      y: player.y + rand(-4, 4),
      vx: -player.dashDirX * rand(30, 70) + rand(-10, 10),
      vy: -player.dashDirY * rand(30, 70) + rand(-10, 10),
      life: rand(0.16, 0.3),
      maxLife: 0.3,
      size: rand(2.5, 5),
      color: PLAYER_COLOR,
      drag: 3,
    });
  }
}

function updateWalk(
  world: GameWorld,
  player: Player,
  move: { x: number; y: number; magnitude: number },
) {
  let moveX = move.x;
  let moveY = move.y;
  if (move.magnitude > 1) {
    moveX /= move.magnitude;
    moveY /= move.magnitude;
  }

  // Remember where the player is actually travelling, so a dodge from a
  // standstill can reuse it after the stick is released.
  if (move.magnitude > 0.12) {
    const length = Math.hypot(moveX, moveY);
    player.lastMoveX = moveX / length;
    player.lastMoveY = moveY / length;
  }

  // No inertia: velocity follows the stick exactly, so releasing it stops
  // the character in the same frame instead of sliding on.
  const speed =
    world.mode === 'dungeon' && !world.encounterActive
      ? player.speed * TRAVEL_SPEED_SCALE
      : player.speed;
  player.vx = moveX * speed;
  player.vy = moveY * speed;
}

/** Auto-aim, cardinal snapping and laser charge. */
function updateAim(
  world: GameWorld,
  player: Player,
  move: { x: number; y: number; magnitude: number },
  dt: number,
) {
  // Range-limited weapons only auto-aim at targets they can actually lock.
  // Past that ring there is no reticle and no turn: the shot just goes
  // wherever the player is already facing. The salvage cannon has no range
  // cap, so it locks the nearest enemy anywhere on screen.
  const equipped = WEAPONS[player.weapon];
  // A scope only reaches weapons that declare their own range. Guns with no
  // range cap (laser, arc, dart, ...) keep their unrestricted aim.
  const aimRange =
    equipped.range !== undefined
      ? equipped.range + moduleRangeBonus(player.module)
      : equipped.recycle
        ? Infinity
        : AUTOAIM_RANGE;
  world.autoTarget = findNearestEnemy(world, player.x, player.y, aimRange, true);
  if (equipped.cardinal) {
    // The orthogonal cannon snaps the hull itself to one of the four screen
    // axes, so the ship and its muzzle agree.
    world.cardinalAim = pickCardinalAngle(world, move);
    player.angle = world.cardinalAim;
  } else if (world.autoTarget) {
    player.angle = Math.atan2(world.autoTarget.y - player.y, world.autoTarget.x - player.x);
  } else if (move.magnitude > 0.12) {
    player.angle = Math.atan2(move.y, move.x);
  }

  const laserSpec = equipped.laser;
  if (!laserSpec) {
    world.laserCharge = 0;
    return;
  }
  // The charge ring stays empty until the equipped weapon's cooldown is over;
  // only the part of this frame after the cooldown ends counts.
  const cooldown = weaponCooldown(player);
  if (cooldown <= 0) {
    const cooldownBefore = cooldown + dt;
    const chargeDt = cooldownBefore > 0 ? Math.max(0, -cooldown) : dt;
    world.laserCharge = Math.min(
      1,
      world.laserCharge + chargeDt / laserSpec.chargeTime,
    );
  }
}

/** Firing, volley release, the orbit spin-up and funnels. */
function updateTrigger(world: GameWorld, player: Player, dt: number) {
  const firing = world.input.fireKey || world.input.touchFire || world.input.padFire;
  const activeWeapon = WEAPONS[player.weapon];
  if (activeWeapon.volley) {
    // A release volley only happens once the hold has actually put the
    // required number of shots downrange; a short tap just resets the count.
    if (world.volleyFiring && !firing) {
      if (world.volleyShots >= activeWeapon.volley.shots) {
        fireVolleyMissiles(world, activeWeapon);
      }
      world.volleyShots = 0;
    }
    world.volleyFiring = firing;
  } else {
    world.volleyShots = 0;
    world.volleyFiring = false;
  }

  if (activeWeapon.orbit) {
    // The orbit guards keep circling after the trigger is released: a press
    // starts a timed spin-up, holding simply keeps refilling it.
    updateOrbit(world, dt, firing, activeWeapon);
    return;
  }

  // Leaving the orbit weapon drops whatever spin-up was left.
  world.orbitActive = 0;
  world.orbitExpand = Math.max(0, world.orbitExpand - dt * 4);
  if (activeWeapon.funnel || activeWeapon.partner) {
    // These weapons fight through their drones; the hull itself has no gun.
    world.flameTick = 0;
    return;
  }
  if (!firing) {
    // Let the next held burst start on a fresh tick instead of waiting out
    // the remainder of the last one.
    world.flameTick = 0;
    return;
  }
  if (activeWeapon.flame) {
    updateFlamer(world, dt);
    return;
  }
  if (weaponCooldown(player) > 0) return;
  // The salvage cannon cannot fire again until its bolt has flown all
  // the way home. The gun's own cooldown keeps the minimum interval.
  const waitingForBolt = activeWeapon.recycle && recycleBoltInFlight(world);
  const waitingForBomber = activeWeapon.bomber && world.bomberCooldown > 0;
  if (!waitingForBolt && !waitingForBomber) firePlayerBullet(world);
}

/**
 * Orthogonal cannon aim, in three passes:
 * 1. the axis holding the nearest enemy the shot can actually reach;
 * 2. otherwise the axis closest to the nearest enemy's angle;
 * 3. otherwise the axis closest to the movement direction.
 * The corridor test in pass 1 uses the bullet and enemy radii, so "an enemy
 * in that direction" means "this bullet would hit it", not a loose quadrant.
 */
function pickCardinalAngle(
  world: GameWorld,
  move: { x: number; y: number; magnitude: number },
): number {
  const player = world.player;
  const shotRadius = WEAPONS[player.weapon].radius + 2;
  let bestAxis: number | null = null;
  let bestAlong = Infinity;
  let nearest: Enemy | null = null;
  let nearestDist = Infinity;

  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    const ex = enemy.x - player.x;
    const ey = enemy.y - player.y;
    const distance = ex * ex + ey * ey;
    if (distance < nearestDist) {
      nearestDist = distance;
      nearest = enemy;
    }
    for (const dir of CARDINAL_DIRS) {
      const along = ex * dir.x + ey * dir.y;
      if (along <= 0) continue;
      if (Math.abs(ex * dir.y - ey * dir.x) > enemy.radius + shotRadius) continue;
      if (along < bestAlong) {
        bestAlong = along;
        bestAxis = dir.angle;
      }
    }
  }

  if (bestAxis !== null) return bestAxis;
  if (nearest) {
    return snapToCardinal(
      Math.atan2(nearest.y - player.y, nearest.x - player.x),
    );
  }
  if (move.magnitude > 0.12) {
    return snapToCardinal(Math.atan2(move.y, move.x));
  }
  return snapToCardinal(player.angle);
}

function snapToCardinal(angle: number): number {
  let best = CARDINAL_DIRS[0].angle;
  let bestDelta = Math.PI;
  for (const dir of CARDINAL_DIRS) {
    const delta = Math.abs(angleDelta(angle, dir.angle));
    if (delta < bestDelta) {
      bestDelta = delta;
      best = dir.angle;
    }
  }
  return best;
}

export function switchWeapon(world: GameWorld, direction: 1 | -1 = 1) {
  if (world.phase !== 'playing' || world.paused || world.player.dead) return;
  const pool = world.weaponPool;
  if (pool.length < 2) return;
  // Slots, not ids: two copies of the same gun are two entries and must keep
  // their own cooldowns.
  const current = currentWeaponSlot(world);
  const next = (current + direction + pool.length) % pool.length;
  const weapon = pool[next];
  if (!weapon) return;
  equipWeapon(world, weapon, next);
}

/** Index of the gun in hand, repairing the slot when the loadout changed. */
function currentWeaponSlot(world: GameWorld): number {
  const player = world.player;
  const pool = world.weaponPool;
  if (pool.length === 0) return 0;
  if (
    Number.isInteger(player.weaponSlot) &&
    player.weaponSlot >= 0 &&
    player.weaponSlot < pool.length &&
    pool[player.weaponSlot] === player.weapon
  ) {
    return player.weaponSlot;
  }
  const found = pool.indexOf(player.weapon);
  const slot = found >= 0 ? found : 0;
  player.weaponSlot = slot;
  player.weapon = pool[slot] ?? player.weapon;
  return slot;
}

/**
 * Banks a newly found gun in the run loadout and equips it. A gun the run
 * already carries is not filtered out: with room left it becomes a second copy
 * of the same weapon. A full loadout swaps the gun in hand for the find, so the
 * run never carries more than DUNGEON_WEAPON_CAP. The loadout array is
 * replaced rather than mutated: the dungeon default is a shared constant, so a
 * granted gun must not leak into the next run.
 */
export function grantWeapon(world: GameWorld, weapon: WeaponId) {
  const player = world.player;
  if (!Array.isArray(player.weaponCooldowns)) player.weaponCooldowns = [];
  if (world.weaponPool.length < DUNGEON_WEAPON_CAP) {
    const slot = world.weaponPool.length;
    world.weaponPool = [...world.weaponPool, weapon];
    // The new gun arrives ready: it had no cooldown before this moment.
    player.weaponCooldowns[slot] = 0;
    equipWeapon(world, weapon, slot);
  } else {
    // Replace only the held slot, not every copy of that gun: the other slot
    // may hold a duplicate of the same weapon.
    const slot = currentWeaponSlot(world);
    world.weaponPool = world.weaponPool.map((id, index) =>
      index === slot ? weapon : id,
    );
    // The replaced gun's remaining cooldown does not follow the new one.
    player.weaponCooldowns[slot] = 0;
    equipWeapon(world, weapon, slot);
  }
}

function equipWeapon(world: GameWorld, weapon: WeaponId, slot: number) {
  const player = world.player;
  player.weapon = weapon;
  player.weaponSlot = slot;
  world.volleyShots = 0;
  world.volleyFiring = false;
  // Drones belong to the gun that launched them; the next frame spawns a
  // fresh pair if the new weapon is the funnel gun.
  clearFunnels(world);
  const spec = WEAPONS[weapon];
  world.floaters.push({
    x: world.player.x,
    y: world.player.y - 44,
    text: spec.name,
    color: spec.color,
    life: 0.9,
    maxLife: 0.9,
    size: 16,
  });
  spawnBurst(world, world.player.x, world.player.y, spec.color, 10, 120, 0.35);
  world.sfx.play('pickup');
  emitHud(world, true);
}
