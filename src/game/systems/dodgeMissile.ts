/** Dodge-missile module: a six-bolt homing salvo that fires when a dash ends. */

import type { Enemy } from '../core/entities';
import { TAU, dist } from '../core/math';
import type { GameWorld } from '../core/world';
import { MODULES, moduleDodgeMissiles } from '../modules';
import { WEAPONS } from '../weapons';
import { shakeFor } from './feedback';
import { spawnBurst } from './fx';
import { roomBounds } from './world';

/**
 * Launch the module's salvo from the point where the dash ends.
 *
 * Targets are split as evenly as the enemies allow: the nearest live enemies
 * in the room are taken in order and the bolts cycle through them, so six
 * bolts become 2/2/1/1 against four enemies instead of six bolts on one body.
 * The launch headings themselves are also evenly spread around the full
 * circle, so a salvo reads as a ring rather than a fan. Each bolt snapshots
 * one target and keeps it; the shared missile lock already turns a dead
 * target into a final waypoint rather than a new lock.
 *
 * The bolt carries the held gun's colour and an effect chance of 1, so every
 * hit fires that weapon's effect regardless of the weapon's own rate. The
 * direct damage is fixed (`plain`): the proc is the salvo's bonus, not a crit
 * or execute vehicle.
 */
export function launchDodgeMissiles(world: GameWorld) {
  const spec = moduleDodgeMissiles(world.player.modules);
  if (!spec) return;
  const player = world.player;
  const weapon = WEAPONS[player.weapon];
  const color = weapon.color;
  const targets = pickTargets(world, spec.count);
  const speed = spec.speed;

  for (let i = 0; i < spec.count; i++) {
    const target = targets.length > 0 ? targets[i % targets.length] : null;
    // The six bolts open on evenly spaced headings all the way around the
    // hull (60 degrees apart), not a fan in front: every direction is covered
    // before each bolt bends toward the target it locked.
    const launchAngle = player.angle + (i / spec.count) * TAU;
    const x = player.x + Math.cos(launchAngle) * 18;
    const y = player.y + Math.sin(launchAngle) * 18;
    const targetDistance = target ? dist(x, y, target.x, target.y) : 0;
    const life = target
      ? Math.min(spec.maxLife, Math.max(0.45, targetDistance / speed + 0.8))
      : 0.9;
    world.bullets.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(launchAngle) * speed,
      vy: Math.sin(launchAngle) * speed,
      radius: spec.radius,
      damage: spec.damage,
      life,
      color,
      pierce: 0,
      hitIds: [],
      trail: [{ x, y }],
      plain: true,
      effectChance: 1,
      missile: target
        ? {
            targetId: target.id,
            x: target.x,
            y: target.y,
            dead: false,
            angle: launchAngle,
            turnRate: spec.turnRate,
          }
        : undefined,
    });
  }

  player.muzzle = 0.12;
  player.muzzleColor = color;
  shakeFor(world, 'small');
  world.sfx.play('volley');
  spawnBurst(world, player.x, player.y, MODULES.missile.color, 10, 150, 0.32);
}

/** Nearest live enemies in this room, at most one per bolt. */
function pickTargets(world: GameWorld, count: number): Enemy[] {
  const bounds = roomBounds(world);
  const nearby: Array<{ enemy: Enemy; distance: number }> = [];
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    // A retained training dummy can sit in another room; it is not a target
    // from the room the player just dashed through.
    if (
      enemy.x < bounds.left ||
      enemy.x > bounds.right ||
      enemy.y < bounds.top ||
      enemy.y > bounds.bottom
    ) {
      continue;
    }
    nearby.push({
      enemy,
      distance: dist(world.player.x, world.player.y, enemy.x, enemy.y),
    });
  }
  nearby.sort((a, b) => a.distance - b.distance);
  return nearby.slice(0, count).map((entry) => entry.enemy);
}
