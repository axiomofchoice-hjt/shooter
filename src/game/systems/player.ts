/** Player movement, aiming, dodge and trigger dispatch. */

import {
  AUTOAIM_RANGE,
  DASH_SPEED,
  DASH_TIME,
  DODGE_COOLDOWN,
  DOOR_HALF,
  PLAYER_COLOR,
  WALL_PAD,
} from '../core/config';
import {
  NEIGHBOURS,
  ROOMS,
  roomRect,
  type Direction,
} from '../core/dungeon';
import type { Player } from '../core/entities';
import { clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { isArenaMode } from '../types';
import type { WeaponId } from '../types';
import { armorOf } from '../armors';
import { moduleDoubleShot, moduleRangeBonus } from '../modules';
import { WEAPON_CAP, WEAPONS } from '../weapons';
import { updateArmor } from './armor';
import { launchDodgeMissiles } from './dodgeMissile';
import { shakeFor } from './feedback';
import { updateFlamer } from './flamer';
import { spawnBurst } from './fx';
import { updateFunnels } from './funnels';
import { emitHud } from './hud';
import { readMoveInput } from './input';
import { updateOrbit } from './orbit';
import {
  cancelBarrage,
  firePlayerBullet,
  fireVolleyMissiles,
  startBarrage,
  updateBarrage,
  weaponCooldown,
} from './weapons';
import {
  clampCamera,
  findNearestEnemy,
  isDoorOpen,
  playerMoveSpeed,
  recycleBoltInFlight,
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
  world.dashTrail.life = 0;
  world.dashGhostTimer = 0;
  shakeFor(world, 'medium');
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

interface WallRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface SweepContact {
  t: number;
  nx: number;
  ny: number;
}

/**
 * Walls are solid rectangles `WALL_THICK` wide, centred on the room edges.
 * A doorway is only a gap while its door is open; when the gate is shut the
 * whole edge is solid. The hull sweeps against these rectangles, so it stops
 * at the contact and slides along the face instead of being placed there
 * after the fact.
 */
function roomWallRects(world: GameWorld): WallRect[] {
  const rect = roomRect(world.roomIndex);
  const exits = NEIGHBOURS[world.roomIndex] ?? {};
  const open = isDoorOpen(world);
  const walls: WallRect[] = [];

  const leftDoor = open ? exits.left?.door : undefined;
  if (leftDoor) {
    const x0 = rect.left - WALL_PAD;
    const x1 = rect.left + WALL_PAD;
    walls.push({ x0, y0: rect.top, x1, y1: leftDoor.y - DOOR_HALF });
    walls.push({
      x0,
      y0: leftDoor.y + DOOR_HALF,
      x1,
      y1: rect.bottom,
    });
  } else {
    walls.push({
      x0: rect.left - WALL_PAD,
      y0: rect.top,
      x1: rect.left + WALL_PAD,
      y1: rect.bottom,
    });
  }

  const rightDoor = open ? exits.right?.door : undefined;
  if (rightDoor) {
    const x0 = rect.right - WALL_PAD;
    const x1 = rect.right + WALL_PAD;
    walls.push({ x0, y0: rect.top, x1, y1: rightDoor.y - DOOR_HALF });
    walls.push({
      x0,
      y0: rightDoor.y + DOOR_HALF,
      x1,
      y1: rect.bottom,
    });
  } else {
    walls.push({
      x0: rect.right - WALL_PAD,
      y0: rect.top,
      x1: rect.right + WALL_PAD,
      y1: rect.bottom,
    });
  }

  const upDoor = open ? exits.up?.door : undefined;
  if (upDoor) {
    const y0 = rect.top - WALL_PAD;
    const y1 = rect.top + WALL_PAD;
    walls.push({ x0: rect.left, y0, x1: upDoor.x - DOOR_HALF, y1 });
    walls.push({
      x0: upDoor.x + DOOR_HALF,
      y0,
      x1: rect.right,
      y1,
    });
  } else {
    walls.push({
      x0: rect.left,
      y0: rect.top - WALL_PAD,
      x1: rect.right,
      y1: rect.top + WALL_PAD,
    });
  }

  const downDoor = open ? exits.down?.door : undefined;
  if (downDoor) {
    const y0 = rect.bottom - WALL_PAD;
    const y1 = rect.bottom + WALL_PAD;
    walls.push({ x0: rect.left, y0, x1: downDoor.x - DOOR_HALF, y1 });
    walls.push({
      x0: downDoor.x + DOOR_HALF,
      y0,
      x1: rect.right,
      y1,
    });
  } else {
    walls.push({
      x0: rect.left,
      y0: rect.bottom - WALL_PAD,
      x1: rect.right,
      y1: rect.bottom + WALL_PAD,
    });
  }

  return walls;
}

function circleOverlapsWall(
  x: number,
  y: number,
  radius: number,
  wall: WallRect,
) {
  const closestX = clamp(x, wall.x0, wall.x1);
  const closestY = clamp(y, wall.y0, wall.y1);
  const dx = x - closestX;
  const dy = y - closestY;
  return dx * dx + dy * dy < radius * radius;
}

/** Normal pointing from the wall surface toward the hull's centre. */
function wallContactNormal(x: number, y: number, wall: WallRect) {
  const closestX = clamp(x, wall.x0, wall.x1);
  const closestY = clamp(y, wall.y0, wall.y1);
  const dx = x - closestX;
  const dy = y - closestY;
  const length = Math.hypot(dx, dy);
  if (length > 1e-6) {
    return { nx: dx / length, ny: dy / length };
  }
  // The centre is inside the wall: leave through the nearest face.
  const toLeft = x - wall.x0;
  const toRight = wall.x1 - x;
  const toTop = y - wall.y0;
  const toBottom = wall.y1 - y;
  const nearest = Math.min(toLeft, toRight, toTop, toBottom);
  if (nearest === toLeft) return { nx: -1, ny: 0 };
  if (nearest === toRight) return { nx: 1, ny: 0 };
  if (nearest === toTop) return { nx: 0, ny: -1 };
  return { nx: 0, ny: 1 };
}

/** Earliest contact of a moving circle with the wall rectangles. */
function sweepWalls(
  px: number,
  py: number,
  radius: number,
  moveX: number,
  moveY: number,
  walls: WallRect[],
): SweepContact | null {
  const length = Math.hypot(moveX, moveY);
  if (length < 1e-9) return null;

  // Small substeps guarantee the sweep cannot step over a wall; half the hull
  // radius is well under the 52px wall thickness.
  const steps = Math.max(1, Math.ceil(length / Math.max(1, radius * 0.5)));
  let previous = 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = px + moveX * t;
    const y = py + moveY * t;
    const hit = walls.find((wall) => circleOverlapsWall(x, y, radius, wall));
    if (!hit) {
      previous = t;
      continue;
    }
    let lo = previous;
    let hi = t;
    for (let k = 0; k < 12; k++) {
      const mid = (lo + hi) / 2;
      const mx = px + moveX * mid;
      const my = py + moveY * mid;
      if (walls.some((wall) => circleOverlapsWall(mx, my, radius, wall))) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    // Stop at the last legal position, not at the first overlapping one.
    // Placing the hull a hair inside the wall and then pushing it back out is
    // what reads as "the wall shoves me"; a real wall stops the move before it.
    const contactX = px + moveX * lo;
    const contactY = py + moveY * lo;
    const normal = wallContactNormal(contactX, contactY, hit);
    return { t: lo, nx: normal.nx, ny: normal.ny };
  }
  return null;
}

/**
 * Safety net for a hull that starts inside a wall (room entry, a huge impulse
 * or a resumed save). The sweep normally leaves only a sub-pixel overlap.
 */
function resolveWallOverlaps(world: GameWorld, walls: WallRect[]) {
  const player = world.player;
  const radius = player.radius;
  for (const wall of walls) {
    const closestX = clamp(player.x, wall.x0, wall.x1);
    const closestY = clamp(player.y, wall.y0, wall.y1);
    const dx = player.x - closestX;
    const dy = player.y - closestY;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq >= radius * radius) continue;

    if (distanceSq > 1e-8) {
      const distance = Math.sqrt(distanceSq);
      const push = radius - distance;
      player.x += (dx / distance) * push;
      player.y += (dy / distance) * push;
      continue;
    }

    // Centre inside the wall: leave through the nearest face.
    const toLeft = player.x - wall.x0;
    const toRight = wall.x1 - player.x;
    const toTop = player.y - wall.y0;
    const toBottom = wall.y1 - player.y;
    const nearest = Math.min(toLeft, toRight, toTop, toBottom);
    if (nearest === toLeft) player.x = wall.x0 - radius;
    else if (nearest === toRight) player.x = wall.x1 + radius;
    else if (nearest === toTop) player.y = wall.y0 - radius;
    else player.y = wall.y1 + radius;
  }
}

/**
 * The room only changes once the hull is completely past the wall, so the
 * gate sealing the old room can never shove the player back through it.
 *
 * The doorway itself is already gated by the solid wall rectangles: with the
 * gates down only the door gap is passable, and with them open the hull still
 * has to squeeze through that gap. So there is no extra "is the player in the
 * doorway" test here: re-checking the doorway centre once the hull has cleared
 * the wall would miss a diagonal crossing. The hull can drift sideways after
 * rounding the jamb but before it is fully past the wall, and the room would
 * never change: the player then walks on in the next room's space with the old
 * room's walls and no encounter.
 */
function finishRoomTransition(world: GameWorld) {
  const player = world.player;
  if (!isDoorOpen(world)) return;
  const exits = NEIGHBOURS[world.roomIndex] ?? {};
  const rect = roomRect(world.roomIndex);
  const directions: Direction[] = ['left', 'right', 'up', 'down'];

  for (const direction of directions) {
    const exit = exits[direction];
    if (!exit) continue;
    const horizontal = direction === 'left' || direction === 'right';

    const edge =
      direction === 'left'
        ? rect.left
        : direction === 'right'
          ? rect.right
          : direction === 'up'
            ? rect.top
            : rect.bottom;
    const passed =
      direction === 'left' || direction === 'up'
        ? (horizontal ? player.x : player.y) <= edge - WALL_PAD - player.radius
        : (horizontal ? player.x : player.y) >= edge + WALL_PAD + player.radius;
    if (!passed) continue;
    enterRoom(world, exit.room.id);
    return;
  }
}

/**
 * Move the hull by its velocity and resolve wall contacts against the solid
 * rectangles. The first contact advances the hull to the surface, cancels the
 * normal component and lets the leftovers slide along the wall; the result is
 * physical movement instead of a post-step position clamp.
 */
function confinePlayer(world: GameWorld, prevX: number, prevY: number) {
  const player = world.player;
  if (isArenaMode(world.mode)) {
    const bounds = roomBounds(world);
    player.x = clamp(player.x, bounds.left + 24, bounds.right - 24);
    player.y = clamp(player.y, bounds.top + 24, bounds.bottom - 24);
    return;
  }

  const walls = roomWallRects(world);
  // Rescue only a hull that already starts inside a wall (spawn, teleport or a
  // resumed state). Normal movement never penetrates, so this never fires and
  // can never push a walking player around.
  const startsInsideWall = walls.some((wall) =>
    circleOverlapsWall(prevX, prevY, player.radius, wall),
  );
  if (startsInsideWall) {
    resolveWallOverlaps(world, walls);
  }
  let moveX = player.x - prevX;
  let moveY = player.y - prevY;
  let x = prevX;
  let y = prevY;

  for (let pass = 0; pass < 3; pass++) {
    const hit = sweepWalls(x, y, player.radius, moveX, moveY, walls);
    if (!hit) break;

    x += moveX * hit.t;
    y += moveY * hit.t;

    // Slide: remove the part of the remaining movement that points into the
    // wall, keep the tangential part.
    const remaining = 1 - hit.t;
    let slideX = moveX * remaining;
    let slideY = moveY * remaining;
    const intoWall = slideX * hit.nx + slideY * hit.ny;
    if (intoWall < 0) {
      slideX -= intoWall * hit.nx;
      slideY -= intoWall * hit.ny;
    }
    moveX = slideX;
    moveY = slideY;

    // Cancel the same normal component on the velocity, so the next frame
    // does not immediately try to penetrate the wall again.
    const vx = player.vx + player.knockX;
    const vy = player.vy + player.knockY;
    const normalSpeed = vx * hit.nx + vy * hit.ny;
    if (normalSpeed < 0) {
      // Cancel the into-wall normal exactly once, on the combined velocity.
      // Absorb the external knock first; subtracting from both the input and
      // the knock would remove the normal twice and make the wall bounce the
      // player away from itself.
      const knockNormal = player.knockX * hit.nx + player.knockY * hit.ny;
      const knockTake = Math.min(-normalSpeed, Math.max(0, -knockNormal));
      player.knockX += knockTake * hit.nx;
      player.knockY += knockTake * hit.ny;
      const remainder = -normalSpeed - knockTake;
      player.vx += remainder * hit.nx;
      player.vy += remainder * hit.ny;
    }

    if (Math.abs(moveX) < 1e-6 && Math.abs(moveY) < 1e-6) break;
  }

  player.x = x + moveX;
  player.y = y + moveY;
  finishRoomTransition(world);
}

/** Move the run into a neighbouring room and drop what belonged to the old one. */
function enterRoom(world: GameWorld, room: number) {
  if (!ROOMS[room] || room === world.roomIndex) return;
  world.roomIndex = room;
  // Turrets belong to the room they were left in.
  world.turrets = [];
  // The camera keeps its current offset across the threshold: the hull is
  // still walking at full speed, so dropping the look-ahead here would stall
  // the frame for a moment and read as a sudden slow-down at every door.
  clampCamera(world);
}

// ------------------------------------------------------------------- player
export function updatePlayer(world: GameWorld, dt: number) {
  const player = world.player;
  if (player.dead) return;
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

  const prevX = player.x;
  const prevY = player.y;
  player.x += (player.vx + player.knockX) * dt;
  player.y += (player.vy + player.knockY) * dt;
  confinePlayer(world, prevX, prevY);
  updateArmor(world, dt);

  // Every slot counts down even while holstered, so its cooldown is where the
  // player left it when they switch back.
  player.weaponSlot = currentWeaponSlot(world);
  for (let i = 0; i < player.weaponCooldowns.length; i++) {
    player.weaponCooldowns[i] = Math.max(
      0,
      (player.weaponCooldowns[i] ?? 0) - dt,
    );
  }
  player.dodgeShotWindow = Math.max(0, player.dodgeShotWindow - dt);
  player.activeCooldown = Math.max(0, player.activeCooldown - dt);
  updatePendingDoubleShot(world, player, dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.muzzle = Math.max(0, player.muzzle - dt);
  player.shieldFlash = Math.max(0, player.shieldFlash - dt * 3.2);
  updateShield(player, dt);

  updateAim(world, player, move, dt);
  // Escorts are autonomous: they update even when the trigger is released.
  updateFunnels(world, dt);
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
    const doubleShot = moduleDoubleShot(player.modules);
    if (doubleShot) player.dodgeShotWindow = doubleShot.window;
    // The missile salvo leaves from the point the slide ended, after the
    // i-frames stop, so the launch never hides under the dash itself.
    launchDodgeMissiles(world);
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
  const speed = playerMoveSpeed(world);
  player.vx = moveX * speed;
  player.vy = moveY * speed;
}

/** Auto-aim, suppression-burst heading lock and laser charge. */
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
      ? equipped.range + moduleRangeBonus(player.modules)
      : equipped.recycle
        ? Infinity
        : AUTOAIM_RANGE;
  // A suppression burst holds the heading it opened on: no reticle, no turn,
  // until the last bullet is out. Looking around resumes the moment it ends.
  const barraging = world.barrageTime > 0;
  world.autoTarget = barraging
    ? null
    : findNearestEnemy(world, player.x, player.y, aimRange, true);
  if (barraging) {
    player.angle = world.barrageAngle;
  } else if (world.autoTarget) {
    player.angle = Math.atan2(
      world.autoTarget.y - player.y,
      world.autoTarget.x - player.x,
    );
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

/** Firing, assault-rifle shot counting and release, the orbit spin-up and funnels. */
function updateTrigger(world: GameWorld, player: Player, dt: number) {
  // Standing on a pickup, a shop pedestal or the portal turns fire into interact.
  const firing =
    !world.interactTarget &&
    !world.interactConsumed &&
    (world.input.fireKey || world.input.touchFire || world.input.padFire);
  const activeWeapon = WEAPONS[player.weapon];
  if (activeWeapon.volley) {
    // A release salvo only happens once the hold has put the required number
    // of shots downrange; a short tap just resets the count.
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
  if (activeWeapon.barrage) {
    // The burst runs to its end, trigger or not; a fresh pull only starts once
    // it is over and the 2s cooldown has come back.
    if (updateBarrage(world, dt)) return;
    if (!firing || weaponCooldown(player) > 0) return;
    startBarrage(world, activeWeapon);
    return;
  }
  if (activeWeapon.funnel) {
    // These weapons fight through their drones; the hull itself has no gun.
    world.flameTick = 0;
    return;
  }
  if (activeWeapon.flame) {
    // Held fire keeps spraying: no burn/rest cycle, so the cone stays on as
    // long as the trigger is down.
    if (!firing) {
      world.flameTick = 0;
      return;
    }
    updateFlamer(world, dt);
    return;
  }
  if (!firing) {
    // Let the next held burst start on a fresh tick instead of waiting out
    // the remainder of the last one.
    world.flameTick = 0;
    return;
  }
  if (weaponCooldown(player) > 0) return;
  // The salvage cannon cannot fire again until its bolt has flown all
  // the way home. The gun's own cooldown keeps the minimum interval.
  const waitingForBolt = activeWeapon.recycle && recycleBoltInFlight(world);
  if (!waitingForBolt) firePlayerBullet(world);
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
 * run never carries more than WEAPON_CAP. The loadout array is
 * replaced rather than mutated: the dungeon default is a shared constant, so a
 * granted gun must not leak into the next run.
 */
export function grantWeapon(
  world: GameWorld,
  weapon: WeaponId,
): WeaponId | null {
  const player = world.player;
  if (world.weaponPool.length < WEAPON_CAP) {
    const slot = world.weaponPool.length;
    world.weaponPool = [...world.weaponPool, weapon];
    // The new gun arrives ready: it had no cooldown before this moment.
    player.weaponCooldowns[slot] = 0;
    player.shotCounts[slot] = 0;
    equipWeapon(world, weapon, slot);
    return null;
  }
  // Replace only the held slot, not every copy of that gun: the other slot
  // may hold a duplicate of the same weapon. The caller drops the replaced
  // gun where the new one was found.
  const slot = currentWeaponSlot(world);
  const previous = world.weaponPool[slot] ?? null;
  world.weaponPool = world.weaponPool.map((id, index) =>
    index === slot ? weapon : id,
  );
  // The replaced gun's remaining cooldown and shot cadence do not follow the
  // new one.
  player.weaponCooldowns[slot] = 0;
  player.shotCounts[slot] = 0;
  equipWeapon(world, weapon, slot);
  return previous;
}

function equipWeapon(world: GameWorld, weapon: WeaponId, slot: number) {
  const player = world.player;
  player.weapon = weapon;
  player.weaponSlot = slot;
  world.volleyShots = 0;
  world.volleyFiring = false;
  // A half-finished suppression burst belongs to the gun that opened it.
  cancelBarrage(world);
  // The off-hand drone stays in the air across a swap: only the gun it fires
  // changes, and its 2s/6s clock keeps running.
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
