/** Armor behaviours that live outside the hull: the guard arc and the slow field. */

import { armorOf } from '../armors';
import type { ArmorSpec } from '../armors';
import { angleDelta } from '../core/math';
import type { GameWorld } from '../core/world';
import { shakeFor } from './feedback';
import { spawnBurst } from './fx';

type ThreatKind = 'bullet' | 'shell' | 'homing';

/**
 * Guard armor: an arc on the leading side of the hull. It is always up while
 * the fire button is released and faces the last travel direction — the aim
 * direction is irrelevant. Standing still keeps it where the player last
 * moved; moving again swings it to the new direction. Hostile bullets, homing
 * missiles and lobbed shells that touch it are erased. There is no turn lock
 * or overheat.
 */
export function updateArmor(world: GameWorld, dt: number) {
  const player = world.player;
  if (player.dead) {
    player.guardUp = false;
    return;
  }
  const spec = armorOf(player.armor);
  player.guardFlash = Math.max(0, player.guardFlash - dt * 4);
  player.guardSound = Math.max(0, player.guardSound - dt);

  const guard = spec.guard;
  const firing =
    world.input.fireKey || world.input.touchFire || world.input.padFire;
  player.guardUp = guard !== undefined && !firing;
  if (!player.guardUp || !guard) return;

  // The arc holds the last travel direction while the player stands still and
  // swings to the new one as soon as movement resumes. It does not track
  // projectiles, and it does not follow the aim/facing direction.
  player.guardAngle = Math.atan2(player.lastMoveY, player.lastMoveX);

  let broken = 0;
  broken += sweepList(world, guard, spec, 'bullet');
  broken += sweepList(world, guard, spec, 'shell');
  broken += sweepList(world, guard, spec, 'homing');
  if (broken === 0) return;
  player.guardFlash = 1;
  shakeFor(world, 'small');
  if (player.guardSound <= 0) {
    player.guardSound = 0.16;
    world.sfx.play('shield');
  }
}

/**
 * Sweeps one projectile list against the arc. Returns how many were erased.
 * The test walks the segment from the shot's previous position to its current
 * one, so a fast projectile (or a slow frame) cannot tunnel between frames.
 */
function sweepList(
  world: GameWorld,
  guard: NonNullable<ArmorSpec['guard']>,
  spec: ArmorSpec,
  kind: ThreatKind,
) {
  const list =
    kind === 'bullet'
      ? world.enemyBullets
      : kind === 'shell'
        ? world.shells
        : world.homings;
  const player = world.player;
  let broken = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const shot = list[i];
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(shot.x - shot.prevX, shot.y - shot.prevY) / 6),
    );
    let hit = false;
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const x = shot.prevX + (shot.x - shot.prevX) * t;
      const y = shot.prevY + (shot.y - shot.prevY) * t;
      const dx = x - player.x;
      const dy = y - player.y;
      const distance = Math.hypot(dx, dy);
      if (Math.abs(distance - guard.radius) > guard.width / 2 + shot.radius) {
        continue;
      }
      const reach = guard.halfAngle + shot.radius / Math.max(1, distance);
      if (Math.abs(angleDelta(player.guardAngle, Math.atan2(dy, dx))) > reach) {
        continue;
      }
      hit = true;
      break;
    }
    if (!hit) continue;
    list.splice(i, 1);
    spawnBurst(world, shot.x, shot.y, spec.color, 4, 120, 0.22);
    broken += 1;
  }
  return broken;
}

/**
 * Slow-field armor: nothing is erased, incoming fire just crawls. It scales
 * the distance each hostile projectile actually travelled this frame, which
 * covers bullets, lobbed shells and homing missiles alike — homings rebuild
 * vx/vy from HOMING_SPEED every frame, so editing their velocity would be
 * undone on the next tick. Projectiles are slowed while their centre is
 * inside the ring and return to full speed once they leave it.
 */
export function updateSlowField(world: GameWorld) {
  const player = world.player;
  const field = armorOf(player.armor).field;
  if (!field || player.dead) {
    player.fieldCount = 0;
    return;
  }
  const radiusSq = field.radius * field.radius;
  const inside = (shot: { x: number; y: number }) => {
    const dx = shot.x - player.x;
    const dy = shot.y - player.y;
    return dx * dx + dy * dy <= radiusSq;
  };
  // Returns how many px of motion the field took away, so the shell travel
  // counter can stay honest.
  const slow = (shot: { x: number; y: number; prevX: number; prevY: number }) => {
    const mx = shot.x - shot.prevX;
    const my = shot.y - shot.prevY;
    shot.x = shot.prevX + mx * field.factor;
    shot.y = shot.prevY + my * field.factor;
    return Math.hypot(mx, my) * (1 - field.factor);
  };

  let count = 0;
  for (const bullet of world.enemyBullets) {
    if (!inside(bullet)) continue;
    slow(bullet);
    count += 1;
  }
  for (const shell of world.shells) {
    if (!inside(shell)) continue;
    // travelled decides when the shell bursts; keep it in step with the
    // motion it actually made, or a slowed shell would split early.
    shell.traveled = Math.max(0, shell.traveled - slow(shell));
    count += 1;
  }
  for (const missile of world.homings) {
    if (!inside(missile)) continue;
    slow(missile);
    count += 1;
  }
  player.fieldCount = count;
}
