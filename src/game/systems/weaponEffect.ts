/** Per-weapon hit procedure: the default effect is a circular burst. */

import type { Bullet, Enemy } from '../core/entities';
import { rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { areaRadiusScale } from '../modules';
import { WEAPON_EFFECT_DAMAGE, WEAPON_EFFECT_RADIUS } from '../weapons';
import { damageEnemy } from './damage';
import { spawnBurst } from './fx';

/**
 * Each weapon carries a hit-proc chance. When a bullet rolls it, a circular
 * burst of fixed damage goes off at the impact point (the weapon's own colour
 * draws it). The burst is plain damage: it cannot crit, execute or proc again.
 */
export function maybeTriggerWeaponEffect(
  world: GameWorld,
  bullet: Bullet,
  enemy: Enemy,
) {
  const chance = bullet.effectChance ?? 0;
  if (chance <= 0 || enemy.dummy) return;
  if (rand(0, 1) >= chance) return;

  const x = enemy.x;
  const y = enemy.y;
  const radius = WEAPON_EFFECT_RADIUS * areaRadiusScale(world.player.modules);
  world.shockwaves.push({
    x,
    y,
    maxRadius: radius * 1.12,
    life: 0.32,
    maxLife: 0.32,
    color: bullet.color,
  });
  world.shake = Math.max(world.shake, 2.6);
  world.sfx.play('blast');
  spawnBurst(world, x, y, bullet.color, 8, 170, 0.35);

  for (const other of world.enemies) {
    if (other.dead) continue;
    if (Math.hypot(other.x - x, other.y - y) > radius + other.radius) continue;
    damageEnemy(
      world,
      other,
      WEAPON_EFFECT_DAMAGE,
      other.x,
      other.y,
      true,
      undefined,
      true,
    );
  }
}
