/** Ember module: every fifth firing carries one fire-ring bullet. */

import type { GameWorld } from '../core/world';
import { moduleEmber } from '../modules';

/**
 * Counts one main-weapon firing and, on every fifth, marks one random bullet
 * (darts excluded) as the fire-ring carrier. Runs before the multi-shot arrows
 * are appended, so the fixed arrows can never carry the ring.
 */
export function advanceEmberShot(world: GameWorld, bulletStart: number) {
  const ember = moduleEmber(world.player.modules);
  if (!ember) return;
  const bullets = world.bullets
    .slice(bulletStart)
    .filter((bullet) => !bullet.dart);
  if (bullets.length === 0) return;
  const player = world.player;
  player.emberShotCount += 1;
  if (player.emberShotCount < ember.every) return;
  player.emberShotCount = 0;
  const bullet = bullets[Math.floor(Math.random() * bullets.length)];
  if (!bullet) return;
  bullet.ember = true;
}
