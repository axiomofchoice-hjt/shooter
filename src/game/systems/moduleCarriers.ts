/** Per-firing module carriers: one bullet carries shock or circular burst. */

import type { GameWorld } from '../core/world';
import { moduleAoe, moduleShock } from '../modules';

/**
 * Mark at most one bullet from the current firing as the carrier of each
 * equipped module. The roll happens once per firing, so pellet count does not
 * multiply the chance; it only decides which bullet of the volley carries it.
 * Darts are excluded: the modules are defined for actual bullets, not blades.
 */
export function markModuleCarriers(world: GameWorld, start: number) {
  const bullets = world.bullets.slice(start).filter((bullet) => !bullet.dart);
  if (bullets.length === 0) return;

  const pick = () =>
    bullets[Math.floor(Math.random() * bullets.length)] ?? null;

  const shock = moduleShock(world.player.module);
  if (shock && Math.random() < shock.chance) {
    const bullet = pick();
    if (bullet) bullet.voltaic = true;
  }

  const aoe = moduleAoe(world.player.module);
  if (aoe && Math.random() < aoe.chance) {
    const bullet = pick();
    if (bullet) bullet.aoeCarrier = true;
  }
}
