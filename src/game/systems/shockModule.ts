/** Shock module: charged bullets and their two-target electric zap. */

import type { Enemy } from '../core/entities';
import { rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { MODULES, moduleShock } from '../modules';
import type { ModuleId } from '../types';
import { damageEnemy } from './damage';
import { spawnBurst } from './fx';

/**
 * Every player bullet rolls the module's charge when it is created. Marking
 * the shot (instead of rolling again on every hit) means one bullet can only
 * ever zap once and the charged rounds can be drawn as such.
 */
export function rollShockCharge(module: ModuleId | null | undefined): boolean {
  const shock = moduleShock(module);
  return !!shock && Math.random() < shock.chance;
}

/**
 * The zap damages the struck enemy and the closest live enemy within the
 * module radius. A bolt is drawn between the two whenever a neighbour exists;
 * a lone target still takes the damage. The shock damage is `plain`: no crit,
 * execute, range or other module bonuses, and it cannot retrigger itself.
 */
export function triggerShockModule(world: GameWorld, enemy: Enemy) {
  const shock = moduleShock(world.player.module);
  if (!shock) return;
  const color = MODULES.shock.color;

  // Use the struck enemy's position as the anchor even if the bullet already
  // killed it: the bolt can still jump from its death spot to a neighbour.
  let neighbour: Enemy | null = null;
  let nearestDistance = shock.radius;
  for (const other of world.enemies) {
    if (other.dead || other === enemy) continue;
    const distance = Math.hypot(other.x - enemy.x, other.y - enemy.y);
    if (distance <= nearestDistance) {
      nearestDistance = distance;
      neighbour = other;
    }
  }

  if (enemy.dead && !neighbour) return;

  world.sfx.play('arc');
  world.shake = Math.max(world.shake, 2.2);
  if (!enemy.dead) {
    damageEnemy(
      world,
      enemy,
      shock.damage,
      enemy.x,
      enemy.y,
      true,
      undefined,
      true,
    );
    spawnBurst(world, enemy.x, enemy.y, color, 7, 170, 0.28);
  }

  if (neighbour) {
    world.arcs.push({
      nodes: [
        { x: enemy.x, y: enemy.y },
        { x: neighbour.x, y: neighbour.y },
      ],
      life: 0.18,
      maxLife: 0.18,
      color,
      seed: rand(0, 100),
    });
    damageEnemy(
      world,
      neighbour,
      shock.damage,
      neighbour.x,
      neighbour.y,
      true,
      undefined,
      true,
    );
    spawnBurst(world, neighbour.x, neighbour.y, color, 7, 170, 0.28);
    spawnBurst(world, neighbour.x, neighbour.y, '#ffffff', 3, 120, 0.22);
  }
}
