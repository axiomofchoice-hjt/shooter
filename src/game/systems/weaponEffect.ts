/** Per-weapon hit procedure: the default effect is a circular burst. */

import type { Bullet, Enemy } from '../core/entities';
import { rand } from '../core/math';
import type { GameWorld } from '../core/world';
import {
  areaRadiusScale,
  effectChanceAtLevel,
  moduleEffectProc,
} from '../modules';
import { WEAPON_EFFECT_DAMAGE, WEAPON_EFFECT_RADIUS } from '../weapons';
import { damageEnemy } from './damage';
import { spawnBurst } from './fx';

/**
 * Each weapon carries a hit-proc chance. When a bullet rolls it, a circular
 * burst of fixed damage goes off at the impact point (the weapon's own colour
 * draws it). The burst is plain damage: it cannot crit, execute or proc again.
 *
 * The effect module adds its level on equip, scales the roll by that level,
 * and on every Nth proc bursts a second time at the same spot while raising
 * the level by one.
 */
export function maybeTriggerWeaponEffect(
  world: GameWorld,
  bullet: Bullet,
  enemy: Enemy,
) {
  const rate = bullet.effectChance ?? 0;
  if (rate <= 0 || enemy.dummy) return;

  const player = world.player;
  const effect = moduleEffectProc(player.modules);
  const chance = effectChanceAtLevel(rate, player.effectLevel);
  if (rand(0, 1) >= chance) return;

  let copied = false;
  if (effect) {
    player.effectProcCount += 1;
    if (player.effectProcCount >= effect.every) {
      player.effectProcCount = 0;
      player.effectLevel += 1;
      copied = true;
    }
  }

  burst(world, bullet, enemy.x, enemy.y);
  if (copied) burst(world, bullet, enemy.x, enemy.y);
}

/** One burst of the weapon's default effect at the impact point. */
function burst(world: GameWorld, bullet: Bullet, x: number, y: number) {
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
