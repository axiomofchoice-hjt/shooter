/** The heavy-round module: one upgraded bullet every few firings. */

import { rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { MODULES, effectTriggerEvery, moduleHeavyShot } from '../modules';
import { spawnBurst } from './fx';

/**
 * Upgrade one random bullet of this firing to a fixed damage. Runs before the
 * multi-shot arrows are appended, so only the weapon's own pellets can carry
 * the round; a firing that produced no bullets never advances the counter, and
 * a bullet that already hits at least as hard is left untouched.
 */
export function advanceHeavyShot(world: GameWorld, bulletStart: number) {
  const heavy = moduleHeavyShot(world.player.module);
  if (!heavy) return;
  const count = world.bullets.length - bulletStart;
  if (count <= 0) return;
  const player = world.player;
  player.heavyShotCount += 1;
  if (player.heavyShotCount < effectTriggerEvery(heavy.every, player.module)) {
    return;
  }
  player.heavyShotCount = 0;
  const bullet = world.bullets[bulletStart + Math.floor(rand(0, count))];
  if (!bullet || bullet.damage >= heavy.damage) return;
  bullet.damage = heavy.damage;
  bullet.heavy = true;
  bullet.color = MODULES.heavy.color;
  spawnBurst(world, bullet.x, bullet.y, MODULES.heavy.color, 5, 110, 0.22);
}
