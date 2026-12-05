/** Player bullets and enemy bullets, from steering to impact. */

import type { Bullet, Enemy, EnemyBullet } from '../core/entities';
import { SCORCH_RING_SPACING } from '../core/config';
import { TAU, angleDelta, clamp, dist, segmentCircleHit } from '../core/math';
import type { GameWorld } from '../core/world';
import { areaRadiusScale, moduleCritPierce, moduleEmber } from '../modules';
import { TURRET } from '../weapons';
import {
  damageEnemy,
  damageTurret,
  playerHit,
} from './damage';
import { spawnBurst } from './fx';
import { spawnEmberRing, spawnHostileFireRing } from './hazards';
import { plantMineRing } from './mines';
import { maybeTriggerWeaponEffect } from './weaponEffect';
import { registerSummonHit } from './turrets';
import { outOfRoom, roomBounds, type RoomBounds } from './world';

// ------------------------------------------------------------------ bullets
export function knockbackResistance(enemy: Enemy) {
  if (enemy.kind === 'boss') return 0.15;
  if (enemy.radius >= 22) return 0.55;
  return 1;
}

export function updateBullets(world: GameWorld, dt: number) {
  for (let i = world.bullets.length - 1; i >= 0; i--) {
    if (updateBullet(world, world.bullets[i], dt)) {
      world.bullets.splice(i, 1);
    }
  }
  compactEnemies(world);
}

/** Returns true when the shot leaves the field and must be removed. */
function updateBullet(world: GameWorld, bullet: Bullet, dt: number) {
  bullet.prevX = bullet.x;
  bullet.prevY = bullet.y;

  // The grinding dart has its own movement and contact rules: normal bullets
  // are consumed on first contact, while the dart is meant to linger.
  if (bullet.dart) return updateDartBullet(world, bullet, dt);

  const missile = bullet.missile;
  const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
  const returning = bullet.recycle === true && bullet.returning === true;
  steerBullet(world, bullet, dt, speed, missile, returning);

  // Bubbles shed speed exponentially: they leave fast, then hang almost
  // still for the rest of their long life instead of stopping abruptly.
  if (bullet.bubble) {
    const decay = Math.exp(-bullet.bubble.drag * dt);
    bullet.vx *= decay;
    bullet.vy *= decay;
  }

  bullet.x += bullet.vx * dt;
  bullet.y += bullet.vy * dt;
  bullet.life -= dt;
  // Measured after steering, so the render can cap a fresh shot's streak at
  // the distance it has actually flown since leaving the muzzle.
  bullet.traveled =
    (bullet.traveled ?? 0) +
    Math.hypot(bullet.x - bullet.prevX, bullet.y - bullet.prevY);

  // Homeward leg: nothing hurts it and walls do not stop it, it only has
  // to reach the player. Reaching them is what recycles the shot.
  if (returning) {
    if (!reachedPlayer(world, bullet)) return false;
    spawnBurst(world, world.player.x, world.player.y, bullet.color, 3, 70, 0.16);
    return true;
  }

  let consumed = collideWithEnemies(world, bullet);
  if (consumed && bullet.bubble) {
    // Soap film pops on contact, so a bubble never reads as a solid bullet.
    spawnBurst(world, bullet.x, bullet.y, bullet.color, 4, 80, 0.2);
  }
  if (!consumed) {
    consumed = resolveWallContacts(world, bullet, missile, speed * dt);
  }
  if (!consumed && !missile && !bullet.recycle) {
    consumed = hitWallFace(world, bullet);
    if (consumed) spawnWallImpact(world, bullet);
  }

  // Reached the spot where its locked target died: pop instead of
  // continuing on to an unrelated enemy. A salvage bolt never does this —
  // losing the lock sends it on to a wall so it can come home.
  if (
    !consumed &&
    missile &&
    missile.dead &&
    !bullet.recycle &&
    dist(bullet.x, bullet.y, missile.x, missile.y) <=
      speed * dt + bullet.radius + 4
  ) {
    consumed = finishMissileAtDeathSpot(world, bullet, missile);
  }

  // A salvage bolt that somehow runs out of outbound time still turns
  // around instead of vanishing.
  if (!consumed && bullet.recycle && !bullet.returning && bullet.life <= 0) {
    bullet.returning = true;
    bullet.life = 2;
  }

  const leaving =
    consumed ||
    bullet.life <= 0 ||
    // Locking missiles are not stopped by room walls, only by their range.
    // Salvage bolts handle their own wall contact above.
    (!missile && !bullet.recycle && outOfRoom(world, bullet.x, bullet.y, 24));
  if (leaving && !consumed && bullet.blast) {
    detonateBlast(
      world,
      bullet.x,
      bullet.y,
      bullet.blast,
      bullet.color,
      undefined,
      bullet.round,
    );
  }
  return leaving;
}

/**
 * Grinding dart: flies straight at full speed until something gets in the
 * blade's way. Contact with an enemy drops it to a crawl and starts a tick
 * timer that damages everything still touching the blade. The first wall it
 * touches destroys it; its long `life` is only a safety net for a dart that
 * never hits anything.
 */
function updateDartBullet(world: GameWorld, bullet: Bullet, dt: number) {
  const dart = bullet.dart;
  if (!dart) return false;
  // `bullet.life` is the safety net for a dart that never lands.
  bullet.life -= dt;

  // The first wall ends the throw: the blade shatters on contact.
  if (wallContact(world, bullet)) {
    spawnBurst(world, bullet.x, bullet.y, bullet.color, 7, 150, 0.28);
    return true;
  }

  dart.cutting = bladeContacts(world, bullet);
  // Keep crawling for a moment past the last contact, so a target that
  // wiggles in and out of the blade does not make the dart stutter
  // between full speed and a crawl.
  if (dart.cutting) dart.hold = 0.2;
  else dart.hold = Math.max(0, dart.hold - dt);
  dart.speed = dart.hold > 0 ? dart.slowSpeed : dart.fastSpeed;

  dart.spin += (dart.cutting ? dart.grindSpin : dart.freeSpin) * dt;
  const speed = Math.hypot(bullet.vx, bullet.vy);
  if (speed > 0.001) {
    const scale = dart.speed / speed;
    bullet.vx *= scale;
    bullet.vy *= scale;
  }
  bullet.x += bullet.vx * dt;
  bullet.y += bullet.vy * dt;

  // Grind ticks pay every enemy that is touching the blade right now, so a
  // slow blade parked in a crowd damages the whole crowd.
  if (dart.tick > 0) dart.tick -= dt;
  if (dart.tick <= 0) {
    dart.tick += dart.tickInterval;
    let hit = false;
    for (const enemy of world.enemies) {
      if (enemy.dead) continue;
      if (
        dist(bullet.x, bullet.y, enemy.x, enemy.y) >
        enemy.radius + dart.bladeRadius
      ) {
        continue;
      }
      const first = !bullet.hitIds.includes(enemy.id);
      if (first) bullet.hitIds.push(enemy.id);
      damageEnemy(
        world,
        enemy,
        dart.tickDamage + (first ? bullet.damage : 0),
        bullet.x,
        bullet.y,
        true,
        bullet.round,
        bullet.plain,
      );
      spawnBurst(world, bullet.x, bullet.y, bullet.color, 2, 90, 0.18);
      hit = true;
    }
    if (hit) world.sfx.play('hit');
  }
  return false;
}

/**
 * Blade sweep: returns true when any enemy is caught in the cutting area.
 * The sweep is a segment-circle test from the previous position, so neither
 * a fast dart nor a fast enemy can tunnel through the blade.
 */
function bladeContacts(world: GameWorld, bullet: Bullet) {
  const dart = bullet.dart;
  if (!dart) return false;
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    if (
      segmentCircleHit(
        bullet.prevX,
        bullet.prevY,
        bullet.x,
        bullet.y,
        enemy.x,
        enemy.y,
        enemy.radius + dart.bladeRadius,
      )
    ) {
      return true;
    }
  }
  return false;
}

/** True when the dart is overlapping a room wall. */
function wallContact(world: GameWorld, bullet: Bullet) {
  const bounds = roomBounds(world);
  const r = Math.max(2, (bullet.dart?.bladeRadius ?? bullet.radius) * 0.5);
  return (
    bullet.x <= bounds.left + r ||
    bullet.x >= bounds.right - r ||
    bullet.y <= bounds.top + r ||
    bullet.y >= bounds.bottom - r
  );
}

/** How far a circle lies beyond the room's inner wall face; <= 0 means clear. */
function wallOverflow(bounds: RoomBounds, x: number, y: number, radius: number) {
  return Math.max(
    bounds.left + radius - x,
    x - (bounds.right - radius),
    bounds.top + radius - y,
    y - (bounds.bottom - radius),
  );
}

/**
 * A shot fired at point-blank range starts at most this deep inside the wall
 * band: the muzzle offset exceeds the hull radius by 9px, plus up to 8px of
 * projectile radius. Neighbouring-room shots sit at least 52px out, so they
 * never reach this threshold.
 */
const WALL_SPAWN_TOLERANCE = 24;

/**
 * Stops a projectile on the room's inner wall face.
 *
 * The old cleanup dropped a shot only once it was 24px past the face, which
 * let it draw inside the 26px wall band. Pinning it on the first frame its
 * body touches the wall keeps the whole projectile outside the wall. A shot
 * that already started well outside this room belongs to the room it was
 * fired in, so it is left to the out-of-room cleanup instead of being snapped
 * onto this room's wall.
 */
function hitWallFace(
  world: GameWorld,
  projectile: {
    x: number;
    y: number;
    prevX: number;
    prevY: number;
    radius: number;
  },
) {
  const bounds = roomBounds(world);
  const r = projectile.radius;
  if (wallOverflow(bounds, projectile.x, projectile.y, r) <= 0) return false;
  if (
    wallOverflow(bounds, projectile.prevX, projectile.prevY, r) >
    WALL_SPAWN_TOLERANCE
  ) {
    return false;
  }
  projectile.x = clamp(projectile.x, bounds.left + r, bounds.right - r);
  projectile.y = clamp(projectile.y, bounds.top + r, bounds.bottom - r);
  return true;
}

/** Wall flavour for a shot spent on the wall: sparks, a bubble pop or a blast. */
function spawnWallImpact(world: GameWorld, bullet: Bullet) {
  if (bullet.bubble) {
    spawnBurst(world, bullet.x, bullet.y, bullet.color, 4, 80, 0.2);
  } else {
    spawnBurst(world, bullet.x, bullet.y, bullet.color, 3, 90, 0.16);
  }
  if (bullet.blast) {
    detonateBlast(
      world,
      bullet.x,
      bullet.y,
      bullet.blast,
      bullet.color,
      undefined,
      bullet.round,
    );
  }
}

/** Room-edge reactions: recall, shock burst, fission burst and ricochet. */
function resolveWallContacts(
  world: GameWorld,
  bullet: Bullet,
  missile: Bullet['missile'],
  wallMargin: number,
) {
  // A salvage bolt with no live lock is an ordinary projectile: it stops at
  // the room wall, then turns around and comes home.
  if (bullet.recycle && !bullet.returning && (!missile || missile.dead)) {
    turnRecycleBoltAtWall(world, bullet);
  }

  // Concussion shells burst against the room wall instead of leaving.
  if (bullet.shock && burstShockAtWall(world, bullet)) return true;

  // Fission shells burst against the room wall as well. The burst keeps the
  // shell's own heading, so about half of the children fly straight back
  // into the wall and are lost — that is the geometry, not an aim assist.
  if (bullet.split && burstSplitAtWall(world, bullet)) return true;

  // Ricochet shots reflect off the room walls. Each contact spends one
  // bounce; after the last one the shot breaks on the wall instead of
  // passing through it. Clamping into the room keeps the shot alive for
  // the next frame, unlike normal bullets which are dropped once outside.
  // A shot abandoned in the previous room is far past the wall and is left
  // to the regular out-of-room cleanup instead of being snapped over here.
  if (
    bullet.bounce &&
    !outOfRoom(world, bullet.x, bullet.y, wallMargin + 32) &&
    bounceOffWall(world, bullet)
  ) {
    return true;
  }

  return false;
}

function pushTrail(bullet: Bullet) {
  bullet.trail?.push({ x: bullet.x, y: bullet.y });
  if (bullet.trail && bullet.trail.length > 10) bullet.trail.shift();
}

/** Steering, trail and recycle bookkeeping before the shot moves. */
function steerBullet(
  world: GameWorld,
  bullet: Bullet,
  dt: number,
  speed: number,
  missile: Bullet['missile'],
  returning: boolean,
) {
  if (returning) {
    // The salvage bolt is recalled: once it has hit its mark (or a wall)
    // it homes straight back to the player. The next shot waits for this.
    const want = Math.atan2(world.player.y - bullet.y, world.player.x - bullet.x);
    bullet.vx = Math.cos(want) * speed;
    bullet.vy = Math.sin(want) * speed;
    pushTrail(bullet);
    return;
  }

  if (missile) {
    // Refresh the lock point only while the locked target is alive. A dead
    // target leaves the last point (its death spot) in place.
    if (!missile.dead) {
      const target = world.enemies.find(
        (enemy) => enemy.id === missile.targetId && !enemy.dead,
      );
      if (target) {
        missile.x = target.x;
        missile.y = target.y;
      } else {
        missile.dead = true;
      }
    }
    // A salvage bolt that loses its lock keeps its heading and runs into a
    // wall; every other missile flies on to the death spot.
    if (!(bullet.recycle && missile.dead)) {
      const want = Math.atan2(missile.y - bullet.y, missile.x - bullet.x);
      const maxTurn = missile.turnRate * dt;
      missile.angle += clamp(angleDelta(missile.angle, want), -maxTurn, maxTurn);
      bullet.vx = Math.cos(missile.angle) * speed;
      bullet.vy = Math.sin(missile.angle) * speed;
    }
    pushTrail(bullet);
    return;
  }

  // An unguided salvage bolt still draws its trail on the way out.
  if (bullet.recycle) pushTrail(bullet);
}

function reachedPlayer(world: GameWorld, bullet: Bullet) {
  if (bullet.life > 0) {
    const hit = segmentCircleHit(
      bullet.prevX,
      bullet.prevY,
      bullet.x,
      bullet.y,
      world.player.x,
      world.player.y,
      world.player.radius + bullet.radius + 2,
    );
    if (!hit) return false;
  }
  return true;
}

/** Returns true when the shot is spent (consumed by a target). */
function collideWithEnemies(world: GameWorld, bullet: Bullet) {
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    if (
      !segmentCircleHit(
        bullet.prevX,
        bullet.prevY,
        bullet.x,
        bullet.y,
        enemy.x,
        enemy.y,
        enemy.radius + bullet.radius,
      )
    ) {
      continue;
    }
    if (bullet.hitIds.includes(enemy.id)) continue;
    if (enemy.id === bullet.ignoreId) continue;

    if (bullet.shock) {
      detonateShock(
        world,
        bullet,
        enemy.x,
        enemy.y,
        bullet.round,
        bullet.plain,
      );
      maybeSpawnEmberRing(world, bullet, enemy);
      maybeTriggerWeaponEffect(world, bullet, enemy);
      return true;
    }

    const crit = damageEnemy(
      world,
      enemy,
      bullet.damage,
      bullet.x,
      bullet.y,
      false,
      bullet.round,
      bullet.plain,
      bullet.crit,
    );
    maybeSpawnEmberRing(world, bullet, enemy);
    maybeTriggerWeaponEffect(world, bullet, enemy);
    if (bullet.minefield) {
      // The ring goes down at the impact point, not on the enemy's centre,
      // so a shot that clips an edge still leaves the mines where it landed.
      plantMineRing(world, bullet.x, bullet.y, bullet);
      return true;
    }
    if (bullet.blast) {
      // The direct target already took the hit; the blast only spreads
      // to the neighbours.
      detonateBlast(
        world,
        bullet.x,
        bullet.y,
        bullet.blast,
        bullet.color,
        enemy.id,
        bullet.round,
      );
      return true;
    }
    if (bullet.recycle) {
      // The bolt dealt its hit; from now on it is a recall round.
      bullet.returning = true;
      break;
    }
    if (bullet.summonEvery !== undefined) {
      registerSummonHit(world, enemy, bullet.summonEvery, bullet.color);
    }
    if (bullet.split) {
      spawnSplitBullets(world, bullet, enemy.id);
      return true;
    }
    if (maybeBecomeCritPierce(world, bullet, crit)) {
      bullet.hitIds.push(enemy.id);
      continue;
    }
    if (bullet.pierce > 0) {
      bullet.pierce -= 1;
      bullet.hitIds.push(enemy.id);
    } else {
      return true;
    }
  }
  return false;
}

/** Bullet kinds that resolve contact themselves and never become crit-pierce. */
function canPierceOnCrit(bullet: Bullet): boolean {
  return !(
    bullet.dart ||
    bullet.missile ||
    bullet.recycle ||
    bullet.shock ||
    bullet.split ||
    bullet.minefield ||
    bullet.blast
  );
}

/**
 * Crit-pierce module: a bullet that rolled a crit when it was fired is armed
 * immediately. Its two wall bounces are therefore available even if it never
 * touches an enemy. Guns with their own bounce rule (the ricochet ring) keep
 * their own count. Projectiles with their own contact resolution — blasts,
 * splits, mines, salvage returns, homing missiles — stay on their own rules.
 */
export function armCritPierce(world: GameWorld, bullet: Bullet) {
  if (!bullet.crit || !canPierceOnCrit(bullet)) return;
  const pierce = moduleCritPierce(world.player.modules);
  if (!pierce) return;
  bullet.critPierce = true;
  if (!bullet.bounce) bullet.bounce = { left: pierce.bounces };
}

/**
 * Fallback for bullets that did not get their crit rolled at fire (split
 * children and other mid-flight spawns): the first crit hit converts them and
 * grants the two wall bounces.
 */
function maybeBecomeCritPierce(
  world: GameWorld,
  bullet: Bullet,
  crit: boolean,
): boolean {
  if (!canPierceOnCrit(bullet)) return false;
  const pierce = moduleCritPierce(world.player.modules);
  if (!pierce) return false;
  if (bullet.critPierce) return true;
  if (!crit) return false;
  bullet.critPierce = true;
  if (!bullet.bounce) bullet.bounce = { left: pierce.bounces };
  spawnBurst(world, bullet.x, bullet.y, bullet.color, 5, 140, 0.28);
  return true;
}

function turnRecycleBoltAtWall(world: GameWorld, bullet: Bullet) {
  const bounds = roomBounds(world);
  const r = bullet.radius;
  if (
    bullet.x <= bounds.left + r ||
    bullet.x >= bounds.right - r ||
    bullet.y <= bounds.top + r ||
    bullet.y >= bounds.bottom - r
  ) {
    bullet.x = clamp(bullet.x, bounds.left + r, bounds.right - r);
    bullet.y = clamp(bullet.y, bounds.top + r, bounds.bottom - r);
    bullet.returning = true;
    spawnBurst(world, bullet.x, bullet.y, bullet.color, 4, 90, 0.22);
  }
}

function burstShockAtWall(world: GameWorld, bullet: Bullet) {
  const bounds = roomBounds(world);
  const hitWall =
    bullet.x <= bounds.left + bullet.radius ||
    bullet.x >= bounds.right - bullet.radius ||
    bullet.y <= bounds.top + bullet.radius ||
    bullet.y >= bounds.bottom - bullet.radius;
  if (!hitWall && bullet.life > 0) return false;
  detonateShock(
    world,
    bullet,
    clamp(bullet.x, bounds.left, bounds.right),
    clamp(bullet.y, bounds.top, bounds.bottom),
  );
  return true;
}

function burstSplitAtWall(world: GameWorld, bullet: Bullet) {
  const bounds = roomBounds(world);
  const r = bullet.radius;
  const hitWall =
    bullet.x <= bounds.left + r ||
    bullet.x >= bounds.right - r ||
    bullet.y <= bounds.top + r ||
    bullet.y >= bounds.bottom - r;
  if (!hitWall) return false;
  bullet.x = clamp(bullet.x, bounds.left + r, bounds.right - r);
  bullet.y = clamp(bullet.y, bounds.top + r, bounds.bottom - r);
  spawnSplitBullets(world, bullet);
  return true;
}

function bounceOffWall(world: GameWorld, bullet: Bullet) {
  const bounds = roomBounds(world);
  const r = bullet.radius;
  let hitWall = false;
  if (bullet.x < bounds.left + r) {
    bullet.x = bounds.left + r;
    bullet.vx = Math.abs(bullet.vx);
    hitWall = true;
  } else if (bullet.x > bounds.right - r) {
    bullet.x = bounds.right - r;
    bullet.vx = -Math.abs(bullet.vx);
    hitWall = true;
  }
  if (bullet.y < bounds.top + r) {
    bullet.y = bounds.top + r;
    bullet.vy = Math.abs(bullet.vy);
    hitWall = true;
  } else if (bullet.y > bounds.bottom - r) {
    bullet.y = bounds.bottom - r;
    bullet.vy = -Math.abs(bullet.vy);
    hitWall = true;
  }
  if (!hitWall) return false;
  // A corner hit is still one bounce: both axes flip together.
  if (bullet.bounce && bullet.bounce.left > 0) {
    bullet.bounce.left -= 1;
    spawnBurst(world, bullet.x, bullet.y, bullet.color, 2, 80, 0.18);
    return false;
  }
  return true;
}

function finishMissileAtDeathSpot(
  world: GameWorld,
  bullet: Bullet,
  missile: NonNullable<Bullet['missile']>,
) {
  if (bullet.blast) {
    detonateBlast(
      world,
      missile.x,
      missile.y,
      bullet.blast,
      bullet.color,
      undefined,
      bullet.round,
    );
  } else {
    spawnBurst(world, missile.x, missile.y, bullet.color, 6, 110, 0.3);
  }
  return true;
}

/**
 * Drops dead enemies in place. Rebuilding the array with filter() every frame
 * would allocate a new array (and garbage) at 60Hz for no reason.
 */
export function compactEnemies(world: GameWorld) {
  const enemies = world.enemies;
  let write = 0;
  for (let read = 0; read < enemies.length; read++) {
    const enemy = enemies[read];
    if (enemy.dead) continue;
    enemies[write++] = enemy;
  }
  if (write !== enemies.length) enemies.length = write;
}

/**
 * Small blast carried by a volley missile. `excludeId` is the enemy that
 * took the direct hit, so one missile never damages it twice.
 */
function detonateBlast(
  world: GameWorld,
  x: number,
  y: number,
  blast: { radius: number; damage: number },
  color: string,
  excludeId?: number,
  round?: Bullet['round'],
) {
  const radius = blast.radius * areaRadiusScale(world.player.modules);
  world.shockwaves.push({
    x,
    y,
    maxRadius: radius * 1.2,
    life: 0.3,
    maxLife: 0.3,
    color,
  });
  world.shake = Math.max(world.shake, 3.2);
  world.sfx.play('blast');
  spawnBurst(world, x, y, color, 14, 220, 0.4);
  spawnBurst(world, x, y, '#ffffff', 6, 140, 0.25);

  for (const enemy of world.enemies) {
    if (enemy.dead || enemy.id === excludeId) continue;
    if (outOfRoom(world, enemy.x, enemy.y, 0)) continue;
    if (dist(x, y, enemy.x, enemy.y) > radius + enemy.radius) continue;
    damageEnemy(world, enemy, blast.damage, enemy.x, enemy.y, true, round);
    spawnBurst(world, enemy.x, enemy.y, color, 5, 130, 0.25);
  }
}

/**
 * Concussion shell: damages every enemy in the blast and shoves them
 * outward. The player is deliberately untouched — the shockwave only
 * affects enemies.
 */
function detonateShock(
  world: GameWorld,
  bullet: Bullet,
  x: number,
  y: number,
  round?: Bullet['round'],
  plain = false,
) {
  const shock = bullet.shock;
  if (!shock) return;
  const radius = shock.blastRadius * areaRadiusScale(world.player.modules);
  world.shockwaves.push({
    x,
    y,
    maxRadius: radius * 1.2,
    life: 0.5,
    maxLife: 0.5,
    color: bullet.color,
  });
  world.shake = Math.max(world.shake, 9);
  world.sfx.play('blast');
  spawnBurst(world, x, y, bullet.color, 26, 330, 0.6);
  spawnBurst(world, x, y, '#ffffff', 12, 220, 0.4);

  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    // Do not reach through a wall into the neighbouring room.
    if (outOfRoom(world, enemy.x, enemy.y, 0)) continue;
    const distance = dist(x, y, enemy.x, enemy.y);
    if (distance > radius + enemy.radius) continue;
    damageEnemy(
      world,
      enemy,
      shock.damage,
      enemy.x,
      enemy.y,
      true,
      round,
      plain,
    );
    const resistance = knockbackResistance(enemy);
    const falloff =
      1 - clamp(distance / (radius + enemy.radius), 0, 1) * 0.55;
    const angle =
      distance > 0.001 ? Math.atan2(enemy.y - y, enemy.x - x) : 0;
    const push = shock.knockback * falloff * resistance;
    enemy.knockX += Math.cos(angle) * push;
    enemy.knockY += Math.sin(angle) * push;
    spawnBurst(world, enemy.x, enemy.y, bullet.color, 4, 130, 0.25);
  }
}

/**
 * Fission burst: ten children evenly around the mother's own heading. The
 * children are ordinary shots that never split again, so one landed shell
 * can only ever produce this single ring.
 */
function spawnSplitBullets(world: GameWorld, bullet: Bullet, ignoreEnemyId?: number) {
  const split = bullet.split;
  if (!split) return;
  const base = Math.atan2(bullet.vy, bullet.vx);
  for (let i = 0; i < split.count; i++) {
    const angle = base + (i / split.count) * TAU;
    world.bullets.push({
      x: bullet.x,
      y: bullet.y,
      prevX: bullet.x,
      prevY: bullet.y,
      vx: Math.cos(angle) * split.speed,
      vy: Math.sin(angle) * split.speed,
      radius: split.radius,
      damage: split.damage,
      life: split.life,
      color: bullet.color,
      pierce: 0,
      hitIds: [],
      ignoreId: ignoreEnemyId,
      round: bullet.round,
      plain: bullet.plain,
    });
  }
  spawnBurst(world, bullet.x, bullet.y, bullet.color, 8, 170, 0.3);
  world.shake = Math.max(world.shake, 1.1);
}

export function updateEnemyBullets(world: GameWorld, dt: number) {
  for (let i = world.enemyBullets.length - 1; i >= 0; i--) {
    const bullet = world.enemyBullets[i];
    // Player death clears the bullet array mid-loop.
    if (!bullet) continue;
    bullet.prevX = bullet.x;
    bullet.prevY = bullet.y;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    bullet.life -= dt;

    // A scorcher bolt burns out the moment its third ring lands, before it can
    // also hit something on that same frame.
    if (bullet.scorch && advanceScorchDrops(world, bullet)) {
      world.enemyBullets.splice(i, 1);
      continue;
    }

    const player = world.player;
    let hit = false;
    if (
      !player.dead &&
      player.invuln <= 0 &&
      segmentCircleHit(
        bullet.prevX,
        bullet.prevY,
        bullet.x,
        bullet.y,
        player.x,
        player.y,
        player.radius + bullet.radius - 3,
      )
    ) {
      playerHit(world, bullet.damage);
      hit = true;
    }

    // Turrets are valid targets too, whether or not this shot was aimed at
    // one; they are what pulls enemy fire away from the player.
    if (!hit) {
      for (const turret of world.turrets) {
        if (
          segmentCircleHit(
            bullet.prevX,
            bullet.prevY,
            bullet.x,
            bullet.y,
            turret.x,
            turret.y,
            TURRET.radius + bullet.radius - 2,
          )
        ) {
          damageTurret(world, turret, bullet.damage);
          hit = true;
          break;
        }
      }
    }

    if (hit) {
      world.enemyBullets.splice(i, 1);
      continue;
    }

    // Ricochet shots bounce twice; on the next wall contact they break in
    // the same frame, so the last charge never shows a rebound frame.
    if (bullet.bouncesLeft !== undefined) {
      if (resolveRicochetWall(world, bullet)) {
        world.enemyBullets.splice(i, 1);
        continue;
      }
    }

    // Plain hostile shots stop on the inner wall face too, so none of them
    // can draw inside the wall band.
    if (hitWallFace(world, bullet)) {
      spawnBurst(world, bullet.x, bullet.y, bullet.color, 2, 70, 0.14);
      world.enemyBullets.splice(i, 1);
      continue;
    }

    if (bullet.life <= 0 || outOfRoom(world, bullet.x, bullet.y, 18)) {
      world.enemyBullets.splice(i, 1);
    }
  }
}

/**
 * Places the scorcher bolt's next fire rings once it has travelled far enough.
 * Distance is measured from the caster, so the caster-to-first-ring gap and
 * the gaps between rings stay equal even while the slow field drags the bolt.
 * Returns true when the bolt is spent (third ring placed or the wall cuts it).
 */
function advanceScorchDrops(world: GameWorld, bullet: EnemyBullet): boolean {
  const drop = bullet.scorch;
  if (!drop) return false;
  const travelled =
    (bullet.x - drop.originX) * drop.dirX +
    (bullet.y - drop.originY) * drop.dirY;
  while (drop.ringsLeft > 0 && travelled >= drop.nextRing) {
    const ringX = drop.originX + drop.dirX * drop.nextRing;
    const ringY = drop.originY + drop.dirY * drop.nextRing;
    drop.ringsLeft -= 1;
    drop.nextRing += SCORCH_RING_SPACING;
    // A wall would eat the rest of the line; stop seeding rings.
    if (outOfRoom(world, ringX, ringY, 0)) return true;
    spawnHostileFireRing(world, ringX, ringY, drop.ringDamage);
  }
  return drop.ringsLeft <= 0;
}

/**
 * Handles one wall contact for a ricochet shot: reflects it while a bounce is
 * banked, or returns true when the shot is spent and must vanish on the wall
 * face with no extra movement.
 */
function resolveRicochetWall(world: GameWorld, bullet: EnemyBullet): boolean {
  const bounds = roomBounds(world);
  const r = bullet.radius;
  const hitLeft = bullet.x < bounds.left + r && bullet.vx < 0;
  const hitRight = bullet.x > bounds.right - r && bullet.vx > 0;
  const hitTop = bullet.y < bounds.top + r && bullet.vy < 0;
  const hitBottom = bullet.y > bounds.bottom - r && bullet.vy > 0;
  if (!hitLeft && !hitRight && !hitTop && !hitBottom) return false;

  // Pin the shot to the inner wall face before either reflecting or breaking.
  bullet.x = clamp(bullet.x, bounds.left + r, bounds.right - r);
  bullet.y = clamp(bullet.y, bounds.top + r, bounds.bottom - r);
  if (hitLeft) bullet.vx = Math.abs(bullet.vx);
  else if (hitRight) bullet.vx = -Math.abs(bullet.vx);
  if (hitTop) bullet.vy = Math.abs(bullet.vy);
  else if (hitBottom) bullet.vy = -Math.abs(bullet.vy);

  // Out of bounces: the shot is already gone this frame, not next frame.
  if ((bullet.bouncesLeft ?? 0) <= 0) {
    spawnBurst(world, bullet.x, bullet.y, bullet.color, 4, 90, 0.2);
    return true;
  }
  bullet.bouncesLeft = (bullet.bouncesLeft ?? 1) - 1;
  spawnBurst(world, bullet.x, bullet.y, bullet.color, 4, 80, 0.2);
  return false;
}

/**
 * Ember module: the fire-ring bullet of every fifth firing drops its ring on
 * its first hit, sized from that bullet's damage. Only one bullet per firing
 * carries it, and a miss simply wastes the cycle.
 */
function maybeSpawnEmberRing(world: GameWorld, bullet: Bullet, enemy: Enemy) {
  if (!bullet.ember) return;
  bullet.ember = false;
  const ember = moduleEmber(world.player.modules);
  if (!ember) return;
  spawnEmberRing(world, enemy.x, enemy.y, bullet.damage, ember);
}
