/** Enemy AI, movement and attack actions. */

import {
  BOUNCE_BOUNCES,
  BOUNCE_BULLET_LIFE,
  BOUNCE_BULLET_RADIUS,
  BOUNCE_BULLET_SPEED,
  BOUNCE_SPREAD,
  ENEMY_APPROACH_CHANCE,
  ENEMY_IDLE_JITTER,
  ENEMY_LANE_PAD,
  ENEMY_LASER_LIFE,
  ENEMY_LASER_RANGE,
  ENEMY_LASER_WIDTH,
  ENEMY_LEGS_MAX,
  ENEMY_LEGS_MIN,
  ENEMY_LEG_TIMEOUT,
  ENEMY_RING_MAX,
  ENEMY_RING_MIN,
  SWEEP_ARC_HALF,
  HOMING_LIFE,
  HOMING_RADIUS,
  HOMING_SEEK_TIME,
  HOMING_SPEED,
  RING_BULLET_LIFE,
  RING_BULLET_RADIUS,
  RING_BULLET_SPEED,
  RING_SHOTS,
  SCORCH_BOLT_DAMAGE,
  SCORCH_BOLT_LIFE,
  SCORCH_BOLT_RADIUS,
  SCORCH_BOLT_SPEED,
  SCORCH_RING_COUNT,
  SCORCH_RING_SPACING,
  SHELL_FLIGHT_TIME,
  SHELL_RADIUS,
  SHELL_SPEED,
} from '../core/config';
import type { EnemyAction, EnemyAttackDef } from '../core/enemyDefs';
import { ENEMY_ACTIONS, ENEMY_BEHAVIOR } from '../core/enemyDefs';
import type { Enemy } from '../core/entities';
import {
  TAU,
  angleDelta,
  clamp,
  dist,
  rand,
  segmentCircleHit,
  turnTowards,
} from '../core/math';
import type { GameWorld } from '../core/world';
import { TURRET } from '../weapons';
import { updateBossAttack } from './boss';
import { compactEnemies } from './combat';
import { damageTurret, playerHit } from './damage';
import { tickEnemyStun } from './flashbang';
import { spawnBurst } from './fx';
import { enemyAttackPoint, findNearestTurret, turretById } from './turrets';
import type { RoomBounds } from './world';
import { roomBounds } from './world';

// ------------------------------------------------------------------ enemies
export function updateEnemies(world: GameWorld, dt: number) {
  const bounds = roomBounds(world);
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    enemy.age += dt;
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    tickEnemyStun(enemy, dt);
    if (enemy.dummy) continue;
    if (enemy.stunTime > 0) {
      // Dazed: no steering, no attack, no contact damage. The action queue,
      // wind-up and attack cooldowns are simply not advanced, so every action
      // resumes where it stopped once the flash wears off.
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.desiredX = 0;
      enemy.desiredY = 0;
      enemy.desiredSpeed = 0;
      continue;
    }
    updateEnemy(world, enemy, bounds, dt);
  }
  separateEnemies(world);
  compactEnemies(world);
}

function updateEnemy(
  world: GameWorld,
  enemy: Enemy,
  bounds: RoomBounds,
  dt: number,
) {
  const player = world.player;
  enemy.attackTimer -= dt;

  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const nx = dx / distance;
  const ny = dy / distance;

  enemy.desiredX = 0;
  enemy.desiredY = 0;
  enemy.desiredSpeed = 0;
  enemy.turnRate = 4;
  let aimAtPlayer = true;

  if (enemy.kind === 'boss') {
    moveBoss(world, enemy, nx, ny, distance, dt);
  } else {
    aimAtPlayer = updateEnemyBrain(world, enemy, dt, distance);
  }

  const desiredLen = Math.hypot(enemy.desiredX, enemy.desiredY);
  if (desiredLen > 0.001) {
    enemy.desiredX /= desiredLen;
    enemy.desiredY /= desiredLen;
  } else {
    enemy.desiredX = 0;
    enemy.desiredY = 0;
  }
  applyEnemyMotion(enemy, bounds, dt);
  faceEnemy(world, enemy, aimAtPlayer, dt);
  hitPlayerOnContact(world, enemy, nx, ny, distance);
}

function moveBoss(
  world: GameWorld,
  enemy: Enemy,
  nx: number,
  ny: number,
  distance: number,
  dt: number,
) {
  enemy.angle = Math.atan2(world.player.y - enemy.y, world.player.x - enemy.x);
  if (distance > 300) {
    enemy.desiredX = nx;
    enemy.desiredY = ny;
  } else if (distance < 185) {
    enemy.desiredX = -nx;
    enemy.desiredY = -ny;
  } else {
    const strafe = Math.sin(world.elapsed * 0.9 + enemy.seed) > 0 ? 1 : -1;
    enemy.desiredX = -ny * strafe * 0.85 + nx * 0.1;
    enemy.desiredY = nx * strafe * 0.85 + ny * 0.1;
  }
  const phase2 = enemy.hp <= enemy.maxHp * 0.5;
  enemy.desiredSpeed = enemy.speed * (phase2 ? 1.32 : 1);
  if (!world.player.dead) updateBossAttack(world, enemy, dt);
}

function applyEnemyMotion(
  enemy: Enemy,
  bounds: RoomBounds,
  dt: number,
) {
  const turn = 1 - Math.exp(-enemy.turnRate * dt);
  enemy.vx += (enemy.desiredX * enemy.desiredSpeed - enemy.vx) * turn;
  enemy.vy += (enemy.desiredY * enemy.desiredSpeed - enemy.vy) * turn;
  enemy.x += (enemy.vx + enemy.knockX) * dt;
  enemy.y += (enemy.vy + enemy.knockY) * dt;
  const knockDecay = Math.exp(-5 * dt);
  enemy.knockX *= knockDecay;
  enemy.knockY *= knockDecay;
  if (Math.abs(enemy.knockX) < 0.5) enemy.knockX = 0;
  if (Math.abs(enemy.knockY) < 0.5) enemy.knockY = 0;
  enemy.x = clamp(enemy.x, bounds.left + 18, bounds.right - 18);
  enemy.y = clamp(enemy.y, bounds.top + 18, bounds.bottom - 18);
}

function faceEnemy(world: GameWorld, enemy: Enemy, aimAtPlayer: boolean, dt: number) {
  if (enemy.kind === 'boss') return;
  // The lancer locks its beam direction when the wind-up starts: it must not
  // turn while charging, so moving during the telegraph can dodge the line.
  if (isLaserAttack(enemy)) {
    enemy.angle = enemy.brain.lockAngle;
    return;
  }
  if (aimAtPlayer) {
    const target = enemyAttackPoint(world, enemy);
    enemy.angle = turnTowards(
      enemy.angle,
      Math.atan2(target.y - enemy.y, target.x - enemy.x),
      1 - Math.exp(-10 * dt),
    );
  } else if (Math.hypot(enemy.vx, enemy.vy) > 26) {
    enemy.angle = turnTowards(
      enemy.angle,
      Math.atan2(enemy.vy, enemy.vx),
      1 - Math.exp(-6 * dt),
    );
  }
}

/** True from the start of a laser wind-up through its recovery. */
function isLaserAttack(enemy: Enemy): boolean {
  const brain = enemy.brain;
  return (
    brain.started &&
    brain.queue[brain.index] === 'attack' &&
    ENEMY_BEHAVIOR[enemy.kind].attack.mode === 'laser'
  );
}

function hitPlayerOnContact(
  world: GameWorld,
  enemy: Enemy,
  nx: number,
  ny: number,
  distance: number,
) {
  const player = world.player;
  if (
    enemy.age <= 0.18 ||
    enemy.dummy ||
    player.dead ||
    distance >= enemy.radius + player.radius - 2
  ) {
    return;
  }
  if (player.invuln > 0) return;
  playerHit(world, enemy.damage);
  const push = 140;
  enemy.vx -= nx * push;
  enemy.vy -= ny * push;
  // Impact force is an external impulse, so it still shoves the player
  // even though normal movement has no inertia.
  player.knockX += nx * 240;
  player.knockY += ny * 240;
}

/** Soft separation keeps the horde readable. */
function separateEnemies(world: GameWorld) {
  for (let i = 0; i < world.enemies.length; i++) {
    const a = world.enemies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < world.enemies.length; j++) {
      const b = world.enemies[j];
      if (b.dead || a.kind === 'boss' || b.kind === 'boss') continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = (a.radius + b.radius) * 0.88;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.001 && d2 < minDist * minDist) {
        const d = Math.sqrt(d2);
        const overlap = (minDist - d) * 0.5;
        const px = (dx / d) * overlap;
        const py = (dy / d) * overlap;
        a.x -= px;
        a.y -= py;
        b.x += px;
        b.y += py;
      }
    }
  }
}

/**
 * Advances the enemy's move / attack / idle rotation. Returns true while the
 * enemy is attacking, which makes it face the player instead of its heading
 * (laser enemies hold their locked aim instead).
 */
function updateEnemyBrain(
  world: GameWorld,
  enemy: Enemy,
  dt: number,
  distance: number,
): boolean {
  const brain = enemy.brain;
  let guard = 0;
  while (guard++ < 8) {
    if (brain.index >= brain.queue.length) {
      brain.queue = rollEnemyActions();
      brain.index = 0;
      brain.started = false;
    }
    if (!brain.started) {
      brain.started = true;
      beginEnemyAction(world, enemy, brain.queue[brain.index]);
    }
    if (tickEnemyAction(world, enemy, dt, distance)) {
      return brain.queue[brain.index] === 'attack';
    }
    brain.index += 1;
    brain.started = false;
  }
  return false;
}

/** One move, one attack and two idle actions in a random order. */
function rollEnemyActions(): EnemyAction[] {
  const queue = ENEMY_ACTIONS.slice();
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const swap = queue[i];
    queue[i] = queue[j];
    queue[j] = swap;
  }
  return queue;
}

function beginEnemyAction(world: GameWorld, enemy: Enemy, action: EnemyAction) {
  if (action === 'move') {
    beginEnemyMove(world, enemy);
    return;
  }
  if (action === 'attack') {
    // Pick the nearest target among the player and sentry turrets.
    const turret = findNearestTurret(world, enemy);
    const player = world.player;
    const playerDist = player.dead
      ? Infinity
      : dist(enemy.x, enemy.y, player.x, player.y);
    const turretDist = turret
      ? dist(enemy.x, enemy.y, turret.x, turret.y)
      : Infinity;
    enemy.brain.turretId =
      turret && turretDist < playerDist ? turret.id : undefined;
    const atk = ENEMY_BEHAVIOR[enemy.kind].attack;
    enemy.brain.phase = 'windup';
    enemy.brain.timer = atk.windup * rand(0.9, 1.1);
    if (atk.mode === 'laser') {
      // Snapshot the aim now and keep it fixed for the whole attack: the
      // warning line and the beam both use this angle, never the live target.
      const target = enemyAttackPoint(world, enemy);
      enemy.brain.lockAngle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
      enemy.angle = enemy.brain.lockAngle;
    }
    return;
  }
  // Idle: random duration whose expectation matches one straight-line hop.
  const brain = enemy.brain;
  const def = ENEMY_BEHAVIOR[enemy.kind];
  const mean =
    brain.lastLegTime > 0.05
      ? brain.lastLegTime
      : (brain.ringRadius > 0 ? brain.ringRadius : (ENEMY_RING_MIN + ENEMY_RING_MAX) / 2) /
        Math.max(1, def.moveSpeed);
  brain.idleTimer = clamp(
    mean * rand(1 - ENEMY_IDLE_JITTER, 1 + ENEMY_IDLE_JITTER),
    0.35,
    2.6,
  );
}

function beginEnemyMove(world: GameWorld, enemy: Enemy) {
  const brain = enemy.brain;
  brain.legsLeft =
    ENEMY_LEGS_MIN + Math.floor(Math.random() * (ENEMY_LEGS_MAX - ENEMY_LEGS_MIN + 1));
  beginEnemyLeg(world, enemy, dist(enemy.x, enemy.y, world.player.x, world.player.y));
}

function beginEnemyLeg(world: GameWorld, enemy: Enemy, distance: number) {
  const brain = enemy.brain;
  const def = ENEMY_BEHAVIOR[enemy.kind];
  const bounds = roomBounds(world);
  const player = world.player;

  // Each hop starts where the previous one ended; the ring is built around
  // that spot and a bigger enemy paces a wider ring.
  brain.anchorX = enemy.x;
  brain.anchorY = enemy.y;
  brain.ringRadius =
    rand(ENEMY_RING_MIN, ENEMY_RING_MAX) * clamp(enemy.radius / 16, 0.8, 1.5);

  // Random point on the ring around the anchor. The player-facing direction
  // is the one that corrects the distance to the preferred range; 80% of the
  // hops take it, 20% take the same vector reversed, away from the range.
  const toPlayer = Math.atan2(player.y - brain.anchorY, player.x - brain.anchorX);
  const tooFar = distance > def.range;
  const corrective = tooFar ? toPlayer : toPlayer + Math.PI;
  const reversed = Math.random() >= ENEMY_APPROACH_CHANCE;
  let angle = reversed ? corrective + Math.PI : corrective;
  // Do not overshoot the preferred range and barge into the player.
  const hopLen =
    tooFar !== reversed
      ? Math.min(brain.ringRadius, Math.max(26, distance - def.range))
      : brain.ringRadius;
  // Still a ring pick, not a pure radial line.
  angle += rand(-0.6, 0.6);

  // Never aim outside the room: swing the hop toward the room centre until
  // the ring point fits, instead of clamping it onto the wall.
  const pad = ENEMY_LANE_PAD + enemy.radius;
  const fits = (a: number) => {
    const x = brain.anchorX + Math.cos(a) * hopLen;
    const y = brain.anchorY + Math.sin(a) * hopLen;
    return (
      x >= bounds.left + pad &&
      x <= bounds.right - pad &&
      y >= bounds.top + pad &&
      y <= bounds.bottom - pad
    );
  };
  if (!fits(angle)) {
    const toCentre = Math.atan2(
      (bounds.top + bounds.bottom) / 2 - brain.anchorY,
      (bounds.left + bounds.right) / 2 - brain.anchorX,
    );
    const delta = ((((toCentre - angle + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
    for (let step = 1; step <= 8; step++) {
      const probe = angle + delta * (step / 8);
      if (fits(probe)) {
        angle = probe;
        break;
      }
    }
  }

  brain.targetX = clamp(
    brain.anchorX + Math.cos(angle) * hopLen,
    bounds.left + pad,
    bounds.right - pad,
  );
  brain.targetY = clamp(
    brain.anchorY + Math.sin(angle) * hopLen,
    bounds.top + pad,
    bounds.bottom - pad,
  );

  const hop = Math.max(12, dist(brain.targetX, brain.targetY, enemy.x, enemy.y));
  brain.legSpeed = def.moveSpeed * rand(0.9, 1.15);
  brain.legTime = hop / brain.legSpeed;
  brain.legTimer = brain.legTime * ENEMY_LEG_TIMEOUT + 0.3;
  brain.lastLegTime = brain.legTime;
}

function tickEnemyAction(
  world: GameWorld,
  enemy: Enemy,
  dt: number,
  distance: number,
): boolean {
  const brain = enemy.brain;
  const action = brain.queue[brain.index];

  if (action === 'move') {
    const dx = brain.targetX - enemy.x;
    const dy = brain.targetY - enemy.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      enemy.desiredX = dx / d;
      enemy.desiredY = dy / d;
      // Ease into the ring point instead of overshooting it.
      enemy.desiredSpeed = brain.legSpeed * clamp(d / 34, 0.35, 1);
    }
    brain.legTimer -= dt;
    if (d <= 8 || brain.legTimer <= 0) {
      brain.legsLeft -= 1;
      if (brain.legsLeft <= 0) return false;
      beginEnemyLeg(world, enemy, distance);
    }
    return true;
  }

  if (action === 'attack') {
    const atk = ENEMY_BEHAVIOR[enemy.kind].attack;
    enemy.turnRate = 10;
    if (brain.phase === 'windup') {
      brain.timer -= dt;
      if (brain.timer <= 0) {
        brain.phase = 'active';
        brain.timer = atk.active;
        if (atk.mode === 'sweep') {
          // Start the blade behind the enemy and sweep one full turn.
          brain.sweepFrom = enemy.angle - Math.PI;
          brain.sweepAngle = brain.sweepFrom;
          brain.sweepHit = false;
          world.sfx.play('sweep');
        } else if (atk.mode === 'laser') {
          // A laser is a line, not a projectile: spawn the whole beam at
          // once, outside the bullet burst loop.
          fireEnemyLaser(world, enemy, atk);
          brain.shotsLeft = 0;
        } else if (atk.mode === 'bounce') {
          // The three ricochet shots leave together in one fan.
          fireBounceVolley(world, enemy, atk);
          brain.shotsLeft = 0;
        } else if (atk.mode === 'scorch') {
          // One bolt seeds the three fire zones as it flies.
          fireScorchBolt(world, enemy, atk);
          brain.shotsLeft = 0;
        } else {
          brain.shotsLeft = atk.shots;
          brain.fireTimer = 0;
        }
      }
      return true;
    }
    if (brain.phase === 'active') {
      brain.timer -= dt;
      if (atk.mode === 'sweep') {
        const progress = 1 - clamp(brain.timer / Math.max(0.001, atk.active), 0, 1);
        brain.sweepAngle = brain.sweepFrom + TAU * progress;
        enemySweepHit(world, enemy, atk);
      } else if (
        atk.mode !== 'laser' &&
        atk.mode !== 'bounce' &&
        atk.mode !== 'scorch'
      ) {
        brain.fireTimer -= dt;
        if (brain.shotsLeft > 0 && brain.fireTimer <= 0) {
          fireEnemyShot(world, enemy, atk);
          brain.shotsLeft -= 1;
          brain.fireTimer = atk.interval;
        }
      }
      if (brain.timer <= 0) {
        brain.phase = 'recover';
        brain.timer = atk.recovery;
      }
      return true;
    }
    brain.timer -= dt;
    return brain.timer > 0;
  }

  brain.idleTimer -= dt;
  enemy.turnRate = 6;
  return brain.idleTimer > 0;
}

/**
 * The spinning strike is an arc on the edge of the attack circle: it hits when
 * that arc passes over a target. Returns the contact point, or null.
 */
function sweepContact(
  enemy: Enemy,
  reach: number,
  angle: number,
  x: number,
  y: number,
  radius: number,
) {
  const dx = x - enemy.x;
  const dy = y - enemy.y;
  if (dx === 0 && dy === 0) return null;
  const target = Math.atan2(dy, dx);
  // Clamp the target's bearing into the arc's span; the nearest point on the
  // arc is then either under it or at one of its two ends.
  const offset = clamp(angleDelta(angle, target), -SWEEP_ARC_HALF, SWEEP_ARC_HALF);
  const a = angle + offset;
  const px = enemy.x + Math.cos(a) * reach;
  const py = enemy.y + Math.sin(a) * reach;
  return Math.hypot(x - px, y - py) <= radius ? { x: px, y: py } : null;
}

function enemySweepHit(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  const brain = enemy.brain;
  if (brain.sweepHit) return;
  const player = world.player;
  const tipX = enemy.x + Math.cos(brain.sweepAngle) * atk.reach;
  const tipY = enemy.y + Math.sin(brain.sweepAngle) * atk.reach;
  let contact: { x: number; y: number } | null = null;
  if (!player.dead && player.invuln <= 0) {
    // The strike covers the radial segment (blade path) and the rim arc.
    const arc = sweepContact(
      enemy,
      atk.reach,
      brain.sweepAngle,
      player.x,
      player.y,
      player.radius + 9,
    );
    const onBlade = segmentCircleHit(
      enemy.x,
      enemy.y,
      tipX,
      tipY,
      player.x,
      player.y,
      player.radius + 9,
    );
    if (arc || onBlade) {
      playerHit(world, atk.damage);
      contact = arc ?? { x: tipX, y: tipY };
    }
  }
  // A taunted sweep bites the turret instead of reaching for the player.
  const turret = turretById(world, brain.turretId);
  if (turret) {
    const turretArc = sweepContact(
      enemy,
      atk.reach,
      brain.sweepAngle,
      turret.x,
      turret.y,
      TURRET.radius + 9,
    );
    const turretOnBlade = segmentCircleHit(
      enemy.x,
      enemy.y,
      tipX,
      tipY,
      turret.x,
      turret.y,
      TURRET.radius + 9,
    );
    if (turretArc || turretOnBlade) {
      damageTurret(world, turret, atk.damage);
      contact ??= turretArc ?? { x: tipX, y: tipY };
    }
  }
  if (!contact) return;
  brain.sweepHit = true;
  world.shake = Math.max(world.shake, 6);
  spawnBurst(world, contact.x, contact.y, enemy.color, 8, 150, 0.3);
}

function fireEnemyShot(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  if (atk.mode === 'shell') {
    fireShell(world, enemy, atk);
    return;
  }
  if (atk.mode === 'homing') {
    fireHoming(world, enemy, atk);
    return;
  }
  if (atk.mode === 'ring') {
    fireRing(world, enemy, atk);
    return;
  }
  const target = enemyAttackPoint(world, enemy);
  const angle =
    Math.atan2(target.y - enemy.y, target.x - enemy.x) + rand(-0.05, 0.05);
  const x = enemy.x + Math.cos(angle) * (enemy.radius + 5);
  const y = enemy.y + Math.sin(angle) * (enemy.radius + 5);
  world.enemyBullets.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * 300,
    vy: Math.sin(angle) * 300,
    radius: 6.5,
    damage: atk.damage,
    life: 4,
    color: enemy.color,
  });
  spawnBurst(world, x, y, enemy.color, 4, 90, 0.25);
  world.sfx.play('spit');
}

/**
 * Fires a full circle of bullets, each at its own random angle. The crowd is
 * still all around the enemy, but the gaps and clumps change every volley.
 */
function fireRing(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  for (let i = 0; i < RING_SHOTS; i++) {
    const angle = rand(0, TAU);
    const x = enemy.x + Math.cos(angle) * (enemy.radius + 6);
    const y = enemy.y + Math.sin(angle) * (enemy.radius + 6);
    world.enemyBullets.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(angle) * RING_BULLET_SPEED,
      vy: Math.sin(angle) * RING_BULLET_SPEED,
      radius: RING_BULLET_RADIUS,
      damage: atk.damage,
      life: RING_BULLET_LIFE,
      color: enemy.color,
    });
  }
  spawnBurst(world, enemy.x, enemy.y, enemy.color, 12, 160, 0.35);
  world.sfx.play('ring');
  world.shake = Math.max(world.shake, 3);
}

/**
 * Three-shot ricochet fan. The middle bullet is aimed straight at the attack
 * target and the two side shots are fanned around it; all three bounce off
 * the room walls twice before they run out.
 */
function fireBounceVolley(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  const target = enemyAttackPoint(world, enemy);
  const base = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const shots = Math.max(1, atk.shots);
  for (let i = 0; i < shots; i++) {
    const angle = base + (i - (shots - 1) / 2) * BOUNCE_SPREAD;
    const x = enemy.x + Math.cos(angle) * (enemy.radius + 6);
    const y = enemy.y + Math.sin(angle) * (enemy.radius + 6);
    world.enemyBullets.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(angle) * BOUNCE_BULLET_SPEED,
      vy: Math.sin(angle) * BOUNCE_BULLET_SPEED,
      radius: BOUNCE_BULLET_RADIUS,
      damage: atk.damage,
      life: BOUNCE_BULLET_LIFE,
      color: enemy.color,
      bouncesLeft: BOUNCE_BOUNCES,
    });
  }
  spawnBurst(world, enemy.x, enemy.y, enemy.color, 8, 130, 0.28);
  world.sfx.play('spit');
}

/**
 * Fires the scorcher bolt. It is a normal enemy projectile: it can hit the
 * player or a sentry, be erased by the guard / orbit, and be slowed.
 * While it flies it drops a fire ring every SCORCH_RING_SPACING px from the
 * caster; the third ring consumes the bolt.
 */
function fireScorchBolt(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  const target = enemyAttackPoint(world, enemy);
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const x = enemy.x + dirX * (enemy.radius + 6);
  const y = enemy.y + dirY * (enemy.radius + 6);
  world.enemyBullets.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: dirX * SCORCH_BOLT_SPEED,
    vy: dirY * SCORCH_BOLT_SPEED,
    radius: SCORCH_BOLT_RADIUS,
    damage: SCORCH_BOLT_DAMAGE,
    life: SCORCH_BOLT_LIFE,
    color: enemy.color,
    scorch: {
      originX: enemy.x,
      originY: enemy.y,
      dirX,
      dirY,
      nextRing: SCORCH_RING_SPACING,
      ringsLeft: SCORCH_RING_COUNT,
      ringDamage: atk.damage,
    },
  });
  spawnBurst(world, x, y, '#ff8a3d', 7, 130, 0.28);
  world.sfx.play('flame');
}

/**
 * Locks a beam along the angle snapshotted at wind-up and clips it to the
 * room. The beam is a separate hostile line, not a projectile, so no
 * defensive system can erase it; damage is resolved while it is alive.
 */
function fireEnemyLaser(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  // Guard a world that was created before hot-reload added this array.
  if (!world.enemyLasers) world.enemyLasers = [];
  const angle = enemy.brain.lockAngle;
  const end = enemyLaserEnd(world, enemy.x, enemy.y, angle);

  const x1 = enemy.x;
  const y1 = enemy.y;
  world.enemyLasers.push({
    x1,
    y1,
    x2: end.x,
    y2: end.y,
    width: ENEMY_LASER_WIDTH,
    damage: atk.damage,
    life: ENEMY_LASER_LIFE,
    maxLife: ENEMY_LASER_LIFE,
    color: enemy.color,
    seed: rand(0, 100),
    hitIds: [],
  });
  world.shake = Math.max(world.shake, 4);
  world.sfx.play('enemyLaser');
}

/** Where a beam fired from this point at this angle stops at the room wall. */
export function enemyLaserEnd(
  world: GameWorld,
  x: number,
  y: number,
  angle: number,
): { x: number; y: number } {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const bounds = roomBounds(world);
  let length = ENEMY_LASER_RANGE;
  if (dirX > 0.00001) length = Math.min(length, (bounds.right - x) / dirX);
  else if (dirX < -0.00001) length = Math.min(length, (bounds.left - x) / dirX);
  if (dirY > 0.00001) length = Math.min(length, (bounds.bottom - y) / dirY);
  else if (dirY < -0.00001) length = Math.min(length, (bounds.top - y) / dirY);
  length = Math.max(16, length);
  return { x: x + dirX * length, y: y + dirY * length };
}

/** Lobs one shell at where its target stands right now. */
function fireShell(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  const target = enemyAttackPoint(world, enemy);
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const x = enemy.x + Math.cos(angle) * (enemy.radius + SHELL_RADIUS + 6);
  const y = enemy.y + Math.sin(angle) * (enemy.radius + SHELL_RADIUS + 6);
  const travel = Math.max(1, dist(x, y, target.x, target.y));
  world.shells.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * SHELL_SPEED,
    vy: Math.sin(angle) * SHELL_SPEED,
    radius: SHELL_RADIUS,
    damage: atk.damage,
    // Fixed aim point: if the target moves, the shell still lands here.
    targetX: target.x,
    targetY: target.y,
    traveled: 0,
    total: travel,
    life: SHELL_FLIGHT_TIME,
    color: enemy.color,
    spin: rand(0, TAU),
  });
  spawnBurst(world, x, y, enemy.color, 6, 110, 0.3);
  world.sfx.play('shell');
}

/**
 * Launches a missile that starts out aimed at the player and then chases at
 * a capped turn rate. The lock only lasts HOMING_SEEK_TIME, after which the
 * missile keeps whatever heading it had and flies straight.
 */
function fireHoming(world: GameWorld, enemy: Enemy, atk: EnemyAttackDef) {
  const target = enemyAttackPoint(world, enemy);
  const angle =
    Math.atan2(target.y - enemy.y, target.x - enemy.x) + rand(-0.1, 0.1);
  const x = enemy.x + Math.cos(angle) * (enemy.radius + 9);
  const y = enemy.y + Math.sin(angle) * (enemy.radius + 9);
  world.homings.push({
    x,
    y,
    prevX: x,
    prevY: y,
    vx: Math.cos(angle) * HOMING_SPEED,
    vy: Math.sin(angle) * HOMING_SPEED,
    angle,
    radius: HOMING_RADIUS,
    damage: atk.damage,
    seek: HOMING_SEEK_TIME,
    life: HOMING_LIFE,
    color: enemy.color,
    spin: rand(0, TAU),
    trail: [{ x, y }],
    turretId: turretById(world, enemy.brain.turretId)?.id,
  });
  spawnBurst(world, x, y, enemy.color, 5, 100, 0.28);
  world.sfx.play('lock');
}
