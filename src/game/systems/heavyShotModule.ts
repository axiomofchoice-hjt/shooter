/** The heavy-round module: fixed damage split across one firing's bullets. */

import type { GameWorld } from '../core/world';
import { moduleHeavyShot } from '../modules';

/**
 * Rewrite this firing's bullet damage to a fixed total, split evenly across
 * the bullets and rounded down. One bullet carries the whole value; a
 * multi-pellet firing divides it (and a firing with more bullets than damage
 * points ends up at 0 per bullet).
 */
export function applyHeavyRound(world: GameWorld, bulletStart: number) {
  const heavy = moduleHeavyShot(world.player.modules);
  if (!heavy) return;
  const count = world.bullets.length - bulletStart;
  if (count <= 0) return;
  const share = Math.floor(heavy.damage / count);
  for (let i = bulletStart; i < world.bullets.length; i++) {
    const bullet = world.bullets[i];
    if (!bullet) continue;
    bullet.damage = share;
  }
}
