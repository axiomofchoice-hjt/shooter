/** Per-weapon hit procedure: the default effect is a circular burst. */

import type { Bullet, Enemy } from '../core/entities';
import { rand } from '../core/math';
import type { GameWorld } from '../core/world';
import {
  EFFECT_COPY_DELAY,
  effectChanceAtLevel,
  moduleEffectProc,
  moduleEffectRadius,
} from '../modules';
import { WEAPON_EFFECT_DAMAGE, WEAPON_EFFECT_RADIUS } from '../weapons';
import { damageEnemy } from './damage';
import { shakeFor } from './feedback';
import { applyFlashbang } from './flashbang';
import { spawnBurst } from './fx';

/**
 * Each weapon carries a hit-proc chance. When a bullet rolls it, a circular
 * burst of fixed damage goes off at the impact point (the weapon's own colour
 * draws it). The burst is plain damage: it cannot crit, execute or proc again.
 *
 * The effect module adds its level on equip, scales the roll by that level,
 * and on every Nth proc copies that effect once more while raising the level
 * by one. The copy is queued a beat later, otherwise both bursts would land in
 * the same frame and read as one. The flashbang module keeps the same burst
 * but also dazes every enemy it touches (see systems/flashbang.ts), while the
 * radius module widens that same burst.
 */
export function maybeTriggerWeaponEffect(
  world: GameWorld,
  bullet: Bullet,
  enemy: Enemy,
) {
  const rate = bullet.effectChance ?? 0;
  if (rate <= 0) return;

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

  burst(world, bullet.color, enemy.x, enemy.y);
  if (!copied) return;
  world.effectCopies.push({
    x: enemy.x,
    y: enemy.y,
    color: bullet.color,
    delay: EFFECT_COPY_DELAY,
  });
}

/** Land every copied burst whose delay has run out. */
export function updateEffectCopies(world: GameWorld, dt: number) {
  const copies = world.effectCopies;
  for (let i = copies.length - 1; i >= 0; i--) {
    const copy = copies[i];
    copy.delay -= dt;
    if (copy.delay > 0) continue;
    copies.splice(i, 1);
    burst(world, copy.color, copy.x, copy.y);
  }
}

/** One burst of the weapon's default effect at the impact point. */
function burst(world: GameWorld, color: string, x: number, y: number) {
  const radius =
    WEAPON_EFFECT_RADIUS + moduleEffectRadius(world.player.modules);
  world.shockwaves.push({
    x,
    y,
    maxRadius: radius * 1.12,
    life: 0.32,
    maxLife: 0.32,
    color,
  });
  shakeFor(world, 'small');
  world.sfx.play('blast');
  spawnBurst(world, x, y, color, 8, 170, 0.35);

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
    applyFlashbang(world, other);
  }
}
