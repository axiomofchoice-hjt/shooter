/** Main-weapon firing, lasers, arcs and missiles. */

import { AUTOAIM_RANGE, SHAKE } from '../core/config';
import type { Enemy, Player, ShotRound } from '../core/entities';
import { TAU, clamp, dist, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import type { WeaponSpec } from '../weapons';
import { TURRET, WEAPONS } from '../weapons';
import {
  advanceCritPity,
  canDoubleShot,
  critChanceWithPity,
  critStats,
  moduleDoubleShot,
  moduleRangeBonus,
} from '../modules';
import { armCritPierce, knockbackResistance } from './combat';
import { damageEnemy } from './damage';
import { shakeAtLeast, shakeFor } from './feedback';
import { spawnBurst } from './fx';
import { flameTick } from './flamer';
import { spawnStormDart } from './weaponItems';
import { findNearestEnemy, outOfRoom, roomBounds } from './world';

/** A trigger's periodic fan override, in pellets and full fan angle. */
export interface ShotFan {
  pellets: number;
  spread: number;
}

/**
 * Where one trigger's projectiles start. The player passes the hull position
 * and its scope bonus; the off-hand drone passes its own position, the target
 * it locked and the same module bonuses, so both sides of a shot agree.
 */
export interface ShotOrigin {
  x: number;
  y: number;
  angle: number;
  /** Periodic fan this trigger fires, when it falls on the gun's cadence. */
  fan?: ShotFan;
  /** Extra reach from the scope module. */
  rangeBonus?: number;
  /** Locked target for homing/recycle; undefined lets the player path choose. */
  target?: Enemy | null;
  /** Shooter hull radius; the ram's near edge starts here. */
  radius?: number;
  /** Current laser charge; each shooter keeps its own meter. */
  laserCharge?: number;
  /** Consume the player's laser charge after this shot. */
  consumeLaserCharge?: boolean;
}

function playerShotOrigin(world: GameWorld): ShotOrigin {
  const player = world.player;
  return {
    x: player.x,
    y: player.y,
    angle: player.angle,
    rangeBonus: moduleRangeBonus(player.modules),
    radius: player.radius,
    laserCharge: world.laserCharge,
    consumeLaserCharge: true,
  };
}

/** Remaining cooldown for the weapon in the player's current slot. */
export function weaponCooldown(player: Player): number {
  return player.weaponCooldowns[player.weaponSlot] ?? 0;
}

export function firePlayerBullet(
  world: GameWorld,
  bonus = false,
  spendCooldown = true,
) {
  const player = world.player;
  const weapon = WEAPONS[player.weapon];
  if (!bonus) armDodgeDoubleShot(player, weapon);
  // Each slot cools down on its own timer, so switching never inherits the
  // previous slot's remaining cooldown, even between two copies of one gun.
  // The extra bullets of a suppression burst were paid for by the pull that
  // started it, so they skip this entirely.
  if (spendCooldown) {
    player.weaponCooldowns[player.weaponSlot] = weapon.cooldown;
  }
  const origin = playerShotOrigin(world);
  origin.fan = advanceShotFan(world, weapon, player.weaponSlot);
  const pellets = origin.fan?.pellets ?? weapon.pellets;
  player.muzzle =
    pellets > 1 || weapon.id === 'rail' || weapon.laser || weapon.ram
      ? 0.12
      : 0.06;
  player.muzzleColor = weapon.color;

  const offset = 26;
  const round: ShotRound = {
    bulletRound: !weapon.ram && !weapon.laser && !weapon.chain,
    weapon: weapon.id,
  };
  const bulletStart = world.bullets.length;
  fireWeapon(world, weapon, offset, round, origin);
  finishFiring(world, weapon, round, bulletStart);
  spawnMuzzleParticles(world, weapon, offset, pellets);
  shakeAtLeast(world, shotShake(weapon, pellets));
  world.sfx.play(shotSound(weapon));

  // The assault rifle releases a salvo automatically on every third shot.
  // It fires after finishFiring so the release rounds keep their fixed
  // (plain) damage instead of inheriting the primary shot's crit/effect roll.
  if (weapon.volley) {
    world.volleyShots += 1;
    if (world.volleyShots >= weapon.volley.shots) {
      world.volleyShots = 0;
      fireVolleyMissiles(world, weapon, origin, round);
    }
  }
}

/**
 * Count one trigger pull for the gun in `slot` and return the periodic fan it
 * fires on this pull, if any. The count lives on the weapon slot like the
 * cooldown, so switching guns never resets a cadence and two copies of the
 * same weapon stay independent.
 */
export function advanceShotFan(
  world: GameWorld,
  weapon: WeaponSpec,
  slot: number,
): ShotFan | undefined {
  const periodic = weapon.periodicFan;
  if (!periodic) return undefined;
  const count = ((world.player.shotCounts[slot] ?? 0) + 1) % periodic.every;
  world.player.shotCounts[slot] = count;
  return count === 0
    ? { pellets: periodic.pellets, spread: periodic.spread }
    : undefined;
}

/**
 * Close one firing: stamp every bullet it added with the gun's round and
 * effect chance, roll its crit once and arm crit-pierce. Both the main hand
 * and the off-hand drone go through here, so a shot rolls its crit and modules
 * identically wherever it came from.
 *
 * Grinding darts and concussion shells skip the pre-roll: their contact is a
 * tick or an explosion resolved by their own damage path, so they keep their
 * per-hit crit rules.
 */
export function finishFiring(
  world: GameWorld,
  weapon: WeaponSpec,
  round: ShotRound,
  bulletStart: number,
) {
  const critInfo = critStats(weapon, world.player.modules);
  for (let i = bulletStart; i < world.bullets.length; i++) {
    const bullet = world.bullets[i];
    bullet.round = round;
    bullet.effectChance = weapon.effectChance;
    if (
      round.bulletRound &&
      !bullet.plain &&
      !bullet.dart &&
      !bullet.shock
    ) {
      const chance = critChanceWithPity(
        critInfo.chance,
        world.player.critBank,
      );
      bullet.crit = Math.random() < chance;
      world.player.critBank = advanceCritPity(
        critInfo.chance,
        world.player.critBank,
        bullet.crit,
      );
      armCritPierce(world, bullet);
    }
  }
}

/**
 * Suppression cannon: the pull is the whole decision. It locks the heading the
 * hull faces right now, spends the entire cooldown, and fires the first bullet;
 * `updateBarrage` delivers the rest of the burst even if the trigger is already
 * back up. Locked heading plus paid cooldown make the burst a committed line,
 * with movement the only thing still under player control.
 */
export function startBarrage(world: GameWorld, weapon: WeaponSpec) {
  const spec = weapon.barrage;
  if (!spec) return;
  world.barrageTime = spec.duration;
  world.barrageAngle = world.player.angle;
  world.barrageTick = spec.interval;
  firePlayerBullet(world);
}

/** Advance a committed burst; true while the gun is still bursting. */
export function updateBarrage(world: GameWorld, dt: number) {
  const spec = WEAPONS[world.player.weapon].barrage;
  if (!spec || world.barrageTime <= 0) return false;
  world.barrageTime = Math.max(0, world.barrageTime - dt);
  world.barrageTick -= dt;
  while (world.barrageTick <= 0 && world.barrageTime > 0) {
    world.barrageTick += spec.interval;
    firePlayerBullet(world, false, false);
  }
  return true;
}

/** Drop the rest of a burst; the gun left the hand or the room changed. */
export function cancelBarrage(world: GameWorld) {
  world.barrageTime = 0;
  world.barrageTick = 0;
}

/**
 * Arm the dodge module's extra shot. The first normal fire after a dodge
 * consumes the window even when the weapon is too fast or cannot burst, so the
 * bonus is per dodge rather than per weapon swap. The recycler is excluded
 * because a second bolt would break its out-and-back state.
 */
function armDodgeDoubleShot(player: Player, weapon: WeaponSpec) {
  if (player.dodgeShotWindow <= 0) return;
  player.dodgeShotWindow = 0;
  const doubleShot = moduleDoubleShot(player.modules);
  if (!doubleShot) return;
  if (!canDoubleShot(weapon, doubleShot.minCooldown)) return;
  player.pendingDoubleShot = doubleShot.interval;
  player.pendingDoubleWeapon = weapon.id;
}

/**
 * Fire one trigger's worth of the weapon from `origin`: special attacks
 * resolve immediately, everything else spawns bullets. The player and the
 * off-hand drone both come through here, so both get the same attacks.
 */
export function fireWeapon(
  world: GameWorld,
  weapon: WeaponSpec,
  offset: number,
  round: ShotRound,
  origin: ShotOrigin,
) {
  if (weapon.ram) {
    fireRam(world, weapon, round, origin);
  } else if (weapon.laser) {
    const charge = origin.laserCharge ?? 0;
    if (origin.consumeLaserCharge) world.laserCharge = 0;
    fireLaser(world, weapon, round, origin, charge);
  } else if (weapon.storm) {
    spawnStormDart(world, weapon, round, origin);
  } else if (weapon.chain) {
    fireArc(world, weapon, round, origin);
  } else if (weapon.dart) {
    // A dart is a plain straight shot: no lead, no lock, no fan.
    spawnDart(world, weapon, offset, origin);
  } else if (weapon.flame) {
    // The flamer has no projectile: one cone tick from this origin.
    flameTick(world, weapon, origin, round);
  } else {
    spawnWeaponRounds(world, weapon, origin, offset);
  }
}

/**
 * Grinding dart: thrown straight down the aim heading. Its heading is fixed
 * at launch and its life is only a safety net — the blade is meant to cross
 * the whole room, slow down when it bites, and stay pinned to the first wall
 * it reaches. Contact damage is resolved in `combat.ts`.
 */
function spawnDart(
  world: GameWorld,
  weapon: WeaponSpec,
  offset: number,
  origin: ShotOrigin,
) {
  const spec = weapon.dart;
  if (!spec) return;
  const angle = origin.angle;
  const x = origin.x + Math.cos(angle) * offset;
  const y = origin.y + Math.sin(angle) * offset;
  const speed = spec.fastSpeed;
  world.bullets.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: weapon.radius,
    damage: weapon.damage,
    life: weapon.life,
    color: weapon.color,
    pierce: 0,
    hitIds: [],
    dart: {
      slowSpeed: spec.slowSpeed,
      tickInterval: spec.tickInterval,
      tickDamage: spec.tickDamage,
      bladeRadius: spec.bladeRadius,
      tick: spec.tickInterval * 0.35,
      spin: rand(0, TAU),
      speed: spec.fastSpeed,
      fastSpeed: spec.fastSpeed,
      freeSpin: spec.spin,
      grindSpin: spec.grindSpin,
      cutting: false,
      hold: 0,
    },
    effectChance: weapon.effectChance,
  });
}

/**
 * Spawn one trigger's worth of a gun's own projectiles. The player passes the
 * hull position and module scope bonus; the off-hand drone passes its own
 * position, its locked target and the same bonuses, so both share the
 * projectile traits: bubbles, homing bolts, darts, bouncing rings, splits,
 * summons, shock shells and mines.
 */
export function spawnWeaponRounds(
  world: GameWorld,
  weapon: WeaponSpec,
  origin: ShotOrigin,
  offset: number,
) {
  if (weapon.recycle) {
    spawnRecycleBolt(world, weapon, offset, origin);
    return;
  }
  if (weapon.homing) {
    spawnMissile(world, weapon, offset, origin);
    return;
  }
  if (weapon.dart) {
    spawnDart(world, weapon, offset, origin);
    return;
  }
  const rangeBonus = origin.rangeBonus ?? 0;
  const laneStep = weapon.parallelSpacing ?? 0;
  const pellets = origin.fan?.pellets ?? weapon.pellets;
  const spread = origin.fan?.spread ?? weapon.spread;
  // A periodic fan is inherently even, like the shotgun's spread.
  const uniformSpread = Boolean(origin.fan) || weapon.uniformSpread;
  for (let i = 0; i < pellets; i++) {
    const fanAngle =
      pellets > 1 ? (i / (pellets - 1) - 0.5) * spread : 0;
    const jitter = uniformSpread
      ? 0
      : pellets > 1
        ? spread * 0.08
        : spread / 2;
    const angle = weapon.ring
      ? origin.angle + (i / pellets) * TAU
      : origin.angle + fanAngle + rand(-jitter, jitter);
    // Bubbles fan out irregularly: every pellet gets its own extra angle
    // offset and speed, so the cloud does not read as a rigid line.
    const bubble = weapon.bubble;
    const launch = bubble
      ? angle + rand(-bubble.angleJitter, bubble.angleJitter)
      : angle;
    const speed = bubble
      ? weapon.speed * rand(1 - bubble.speedJitter, 1 + bubble.speedJitter)
      : weapon.speed;
    // A scope stretches the bubble cloud by the same fixed reach: lower the
    // drag so speed/drag grows by the bonus instead of only moving the ring.
    const bubbleDrag = bubble
      ? rangeBonus > 0
        ? weapon.speed / (weapon.speed / bubble.drag + rangeBonus)
        : bubble.drag
      : 0;
    // Offset each round sideways from the aim line. The two rounds keep the
    // same heading, so a double-barrel shot visibly flies as a parallel pair.
    const side = laneStep * (i - (pellets - 1) / 2);
    const x =
      origin.x + Math.cos(launch) * offset - Math.sin(launch) * side;
    const y =
      origin.y + Math.sin(launch) * offset + Math.cos(launch) * side;
    world.bullets.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(launch) * speed,
      vy: Math.sin(launch) * speed,
      radius: weapon.radius,
      damage: weapon.damage,
      life: weapon.life,
      color: weapon.color,
      longBullet: weapon.longBullet,
      squareBullet: weapon.squareBullet,
      pierce: weapon.pierce,
      hitIds: [],
      shock: weapon.shock
        ? {
            blastRadius: weapon.shock.blastRadius,
            damage: weapon.damage,
            knockback: weapon.shock.knockback,
          }
        : undefined,
      bounce: weapon.bounces ? { left: weapon.bounces } : undefined,
      split: weapon.split
        ? {
            count: weapon.split.count,
            damage: weapon.split.childDamage,
            speed: weapon.split.childSpeed,
            life: weapon.split.childLife,
            radius: weapon.split.childRadius,
          }
        : undefined,
      summonEvery: weapon.summon ? TURRET.hitsPerSummon : undefined,
      bubble: bubble
        ? { drag: bubbleDrag, seed: rand(0, 100) }
        : undefined,
      minefield: weapon.minefield
        ? { ...weapon.minefield }
        : undefined,
      effectChance: weapon.effectChance,
    });
  }
}

function spawnMuzzleParticles(
  world: GameWorld,
  weapon: WeaponSpec,
  offset: number,
  pellets = weapon.pellets,
) {
  const player = world.player;
  const muzzleCount = weapon.ram
    ? 12
    : weapon.laser
      ? 10
      : weapon.storm
        ? 6
        : weapon.chain
          ? 8
          : weapon.dart
            ? 5
            : weapon.minefield
              ? 7
              : pellets > 1
                ? 10
                : weapon.id === 'rail'
                  ? 12
                  : 4;
  for (let i = 0; i < muzzleCount; i++) {
    const spread = player.angle + Math.PI + rand(-0.6, 0.6);
    const velocity = rand(40, weapon.id === 'rail' ? 320 : 150);
    world.particles.push({
      x: player.x + Math.cos(player.angle) * offset + rand(-3, 3),
      y: player.y + Math.sin(player.angle) * offset + rand(-3, 3),
      vx: Math.cos(spread) * velocity,
      vy: Math.sin(spread) * velocity,
      life: rand(0.06, 0.18),
      maxLife: 0.18,
      size: rand(1.5, 3.4),
      color: weapon.color,
      drag: 8,
    });
  }
}

function shotShake(weapon: WeaponSpec, pellets = weapon.pellets) {
  // Recoil is part of the gun's character, so it does not snap to an event
  // tier: the pulse gun barely nudges the camera, the ram cannon shoves it.
  if (weapon.ram) return 5.5;
  if (weapon.id === 'rail') return 4.2;
  if (weapon.laser) return 3;
  if (weapon.storm) return 1.6;
  if (weapon.chain) return 2.2;
  if (pellets > 1) return 2.6;
  return 0.9;
}

function shotSound(weapon: WeaponSpec) {
  if (weapon.ram) return 'sweep';
  if (weapon.laser) return 'laser';
  if (weapon.storm || weapon.chain) return 'arc';
  if (weapon.dart) return 'dart';
  if (weapon.minefield) return 'mine';
  if (weapon.id === 'rail') return 'rail';
  if (weapon.id === 'scatter') return 'scatter';
  return 'shoot';
}

/**
 * Impact cannon: the hitbox is a rectangle projected from the hull along the
 * aim heading. It is resolved on the trigger — no projectile, so it cannot be
 * dodged by a moving enemy after the shot — and every enemy inside takes the
 * hit and a shove along the same heading.
 */
function fireRam(
  world: GameWorld,
  weapon: WeaponSpec,
  round: ShotRound,
  origin: ShotOrigin,
) {
  const spec = weapon.ram;
  if (!spec) return;
  const cos = Math.cos(origin.angle);
  const sin = Math.sin(origin.angle);
  const start = origin.radius ?? 0;
  const ramLength = spec.length + (origin.rangeBonus ?? 0);
  const reach = start + ramLength;

  world.ramBlasts.push({
    x: origin.x + cos * start,
    y: origin.y + sin * start,
    angle: origin.angle,
    length: ramLength,
    halfWidth: spec.halfWidth,
    life: 0.22,
    maxLife: 0.22,
    color: weapon.color,
  });
  spawnBurst(
    world,
    origin.x + cos * (start + 24),
    origin.y + sin * (start + 24),
    weapon.color,
    14,
    260,
    0.28,
  );

  let hits = 0;
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    // Never reach through a wall into the neighbouring room.
    if (outOfRoom(world, enemy.x, enemy.y, 0)) continue;
    const dx = enemy.x - origin.x;
    const dy = enemy.y - origin.y;
    const forward = dx * cos + dy * sin;
    if (forward < 0 || forward > reach) continue;
    if (Math.abs(-dx * sin + dy * cos) > spec.halfWidth + enemy.radius) continue;

    hits += 1;
    damageEnemy(world, enemy, weapon.damage, enemy.x, enemy.y, true, round);
    // The shove is strongest at the muzzle and tapers toward the far edge.
    const falloff = 1 - clamp(forward / reach, 0, 1) * 0.35;
    const push = spec.knockback * falloff * knockbackResistance(enemy);
    enemy.knockX += cos * push;
    enemy.knockY += sin * push;
    spawnBurst(world, enemy.x, enemy.y, weapon.color, 7, 170, 0.3);
  }

  if (hits > 0) {
    world.sfx.play('hit');
    shakeAtLeast(world, SHAKE.medium + Math.min(hits, 5));
  }
}

/**
 * Piercing hitscan: one beam through every enemy on the line. The beam grows
 * thicker and stronger with idle charge, but firing at the 0.75s cadence
 * always beats waiting for a full charge in DPS.
 */
function fireLaser(
  world: GameWorld,
  weapon: WeaponSpec,
  round: ShotRound,
  origin: ShotOrigin,
  charge: number,
) {
  const spec = weapon.laser;
  if (!spec) return;
  const level = clamp(charge, 0, 1);
  const multiplier = 1 + (spec.maxMultiplier - 1) * level;
  const width = spec.minWidth + (spec.maxWidth - spec.minWidth) * level;

  const dx = Math.cos(origin.angle);
  const dy = Math.sin(origin.angle);
  const bounds = roomBounds(world);
  let length = AUTOAIM_RANGE;
  if (dx > 0.00001) length = Math.min(length, (bounds.right - origin.x) / dx);
  else if (dx < -0.00001) length = Math.min(length, (bounds.left - origin.x) / dx);
  if (dy > 0.00001) length = Math.min(length, (bounds.bottom - origin.y) / dy);
  else if (dy < -0.00001) length = Math.min(length, (bounds.top - origin.y) / dy);
  length = Math.max(16, length);

  const startX = origin.x + dx * 22;
  const startY = origin.y + dy * 22;
  const endX = origin.x + dx * length;
  const endY = origin.y + dy * length;
  world.laserBeams.push({
    x1: startX,
    y1: startY,
    x2: endX,
    y2: endY,
    width,
    life: 0.22,
    maxLife: 0.22,
    color: weapon.color,
    seed: rand(0, 100),
  });
  shakeAtLeast(world, SHAKE.small + level * 4);

  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    if (outOfRoom(world, enemy.x, enemy.y, 0)) continue;
    const relX = enemy.x - origin.x;
    const relY = enemy.y - origin.y;
    const along = relX * dx + relY * dy;
    if (along < 0 || along > length + enemy.radius) continue;
    const perpendicular = Math.abs(relX * dy - relY * dx);
    if (perpendicular > width * 0.5 + enemy.radius) continue;
    damageEnemy(
      world,
      enemy,
      weapon.damage * multiplier,
      enemy.x,
      enemy.y,
      true,
      round,
    );
    spawnBurst(world, enemy.x, enemy.y, weapon.color, 9, 180, 0.32);
  }
}

/**
 * Chain lightning: the arc itself has no range cap, so it zaps the nearest
 * visible enemy anywhere. It then jumps to the closest not-yet-hit enemy
 * within the (larger) jump radius. Walls do not stop a jump. Damage falls
 * off with every link.
 */
function fireArc(
  world: GameWorld,
  weapon: WeaponSpec,
  round: ShotRound,
  origin: ShotOrigin,
) {
  const chain = weapon.chain;
  if (!chain) return;
  let target =
    origin.target !== undefined
      ? origin.target
      : findNearestEnemy(world, origin.x, origin.y, AUTOAIM_RANGE, true);
  if (!target) return;

  const hit = new Set<number>();
  const nodes = [{ x: origin.x, y: origin.y }];
  let damage = weapon.damage;
  for (let i = 0; i < chain.targets && target; i++) {
    hit.add(target.id);
    nodes.push({ x: target.x, y: target.y });
    damageEnemy(world, target, damage, target.x, target.y, true, round);
    spawnBurst(world, target.x, target.y, weapon.color, 10, 190, 0.3);
    spawnBurst(world, target.x, target.y, '#ffffff', 4, 120, 0.2);
    damage *= chain.falloff;
    target = pickChainTarget(world, target.x, target.y, chain.jumpRange, hit);
  }
  world.arcs.push({
    nodes,
    life: 0.18,
    maxLife: 0.18,
    color: weapon.color,
    seed: rand(0, 100),
  });
}

function pickChainTarget(
  world: GameWorld,
  x: number,
  y: number,
  maxDistance: number,
  exclude: Set<number>,
): Enemy | null {
  let nearest: Enemy | null = null;
  let nearestDist = maxDistance;
  for (const enemy of world.enemies) {
    if (enemy.dead || exclude.has(enemy.id)) continue;
    const d = dist(x, y, enemy.x, enemy.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = enemy;
    }
  }
  return nearest;
}

/**
 * Fires one seeker missile. The target is chosen now and never swapped: on
 * death, damageEnemy rewrites the lock to the death spot, and the missile
 * flies there before fizzling out. With nobody in range it simply flies
 * straight ahead. The launch offset is cosmetic — the steering corrects it.
 */
function spawnMissile(
  world: GameWorld,
  weapon: WeaponSpec,
  offset: number,
  origin: ShotOrigin,
) {
  // A homing gun must declare its lock range; there is no shared fallback,
  // so one weapon's tuning can never silently become another's.
  const baseRange = weapon.range;
  if (baseRange === undefined) return;
  const range = baseRange + (origin.rangeBonus ?? 0);
  const target =
    origin.target !== undefined
      ? origin.target
      : findNearestEnemy(world, origin.x, origin.y, range, false);
  const side = Math.random() < 0.5 ? -1 : 1;
  const lateral = 15 * side;
  // The angled launch only exists to show the homing turn. Without a target
  // there is nothing to correct it, so the shot goes straight forward.
  const launchAngle = target ? origin.angle + side * 0.18 : origin.angle;
  const x =
    origin.x +
    Math.cos(origin.angle) * offset +
    Math.cos(origin.angle + Math.PI / 2) * lateral;
  const y =
    origin.y +
    Math.sin(origin.angle) * offset +
    Math.sin(origin.angle + Math.PI / 2) * lateral;
  const speed = weapon.speed;
  // Give the curved path a little cushion, but keep the projectile close to
  // the advertised range; a shot with no target ends exactly at that range.
  const life = target
    ? Math.min(
        weapon.life,
        Math.max(0.22, dist(origin.x, origin.y, target.x, target.y) / speed + 0.04),
      )
    : range / speed;

  world.bullets.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(launchAngle) * speed,
    vy: Math.sin(launchAngle) * speed,
    radius: weapon.radius,
    damage: weapon.damage,
    life,
    color: weapon.color,
    pierce: 0,
    hitIds: [],
    trail: [{ x, y }],
    missile: target
      ? {
          targetId: target.id,
          x: target.x,
          y: target.y,
          dead: false,
          angle: launchAngle,
          turnRate: weapon.turnRate ?? 8,
        }
      : undefined,
    effectChance: weapon.effectChance,
  });
}

/**
 * Assault rifle release: three homing rounds leave in an evenly spaced 90°
 * fan, one every 45°. Each locks the nearest enemy at this instant (so all
 * three usually share a target) and deals its fixed 7 damage with no crit or
 * weapon effect. With no enemy the trio flies straight along the fan, keeping
 * the trigger responsive even in an empty room.
 */
export function fireVolleyMissiles(
  world: GameWorld,
  weapon: WeaponSpec,
  origin?: ShotOrigin,
  round?: ShotRound,
) {
  const volley = weapon.volley;
  if (!volley) return;
  const ox = origin?.x ?? world.player.x;
  const oy = origin?.y ?? world.player.y;
  const angle = origin?.angle ?? world.player.angle;
  const target =
    origin?.target !== undefined
      ? origin.target
      : findNearestEnemy(world, ox, oy, AUTOAIM_RANGE, true);
  const speed = volley.missileSpeed;
  const targetDistance = target ? dist(ox, oy, target.x, target.y) : 520;
  const life = target
    ? Math.min(2.6, Math.max(0.5, targetDistance / speed + 0.7))
    : 1.2;

  const angleStep =
    volley.missiles > 1 ? volley.spread / (volley.missiles - 1) : 0;
  for (let i = 0; i < volley.missiles; i++) {
    const side = i - (volley.missiles - 1) / 2;
    const lateral = side * 14;
    // Three initial headings 45° apart: left, forward and right, a 90° fan.
    const launchAngle = angle + side * angleStep;
    const x =
      ox + Math.cos(angle) * 26 + Math.cos(angle + Math.PI / 2) * lateral;
    const y =
      oy + Math.sin(angle) * 26 + Math.sin(angle + Math.PI / 2) * lateral;
    world.bullets.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(launchAngle) * speed,
      vy: Math.sin(launchAngle) * speed,
      radius: volley.missileRadius,
      damage: volley.missileDamage,
      life,
      color: weapon.color,
      pierce: 0,
      hitIds: [],
      trail: [{ x, y }],
      round,
      plain: true,
      effectChance: 0,
      missile: target
        ? {
            targetId: target.id,
            x: target.x,
            y: target.y,
            dead: false,
            angle: launchAngle,
            turnRate: volley.missileTurnRate,
          }
        : undefined,
    });
  }

  // The player's muzzle flash only belongs to the player's trigger; the
  // off-hand drone has its own muzzle.
  if (!origin) {
    world.player.muzzle = 0.12;
    world.player.muzzleColor = weapon.color;
  }
  shakeFor(world, 'small');
  world.sfx.play('volley');
  spawnBurst(world, ox, oy, weapon.color, 12, 150, 0.32);
}

/**
 * Salvage bolt: locks the current auto-target for its outbound leg and flies
 * back to the player once it lands. With nothing to lock it flies straight
 * ahead and comes home after hitting a wall. A locked shot ignores walls,
 * like the seeker; the bolt blocks the next shot for the whole round trip.
 */
function spawnRecycleBolt(
  world: GameWorld,
  weapon: WeaponSpec,
  offset: number,
  origin: ShotOrigin,
) {
  const target =
    origin.target !== undefined ? origin.target : world.autoTarget;
  const angle = target
    ? Math.atan2(target.y - origin.y, target.x - origin.x)
    : origin.angle;
  const speed = weapon.speed;
  const x = origin.x + Math.cos(angle) * offset;
  const y = origin.y + Math.sin(angle) * offset;

  world.bullets.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: weapon.radius,
    damage: weapon.damage,
    life: weapon.life,
    color: weapon.color,
    pierce: 0,
    hitIds: [],
    trail: [{ x, y }],
    recycle: true,
    returning: false,
    missile: target
      ? {
          targetId: target.id,
          x: target.x,
          y: target.y,
          dead: false,
          angle,
          turnRate: weapon.turnRate ?? 14,
        }
      : undefined,
    effectChance: weapon.effectChance,
  });
}

