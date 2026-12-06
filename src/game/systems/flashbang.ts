/** Flashbang module: weapon-effect bursts daze everything they touch. */

import type { Enemy } from '../core/entities';
import type { GameWorld } from '../core/world';
import { FLASHBANG_COLOR, moduleFlashbang } from '../modules';
import { spawnBurst } from './fx';

/**
 * Land the flashbang daze on one enemy hit by a weapon effect. The daze is a
 * full action freeze (movement, wind-up, active attack, cooldowns), so every
 * enemy runs its own immunity clock: the daze itself blocks a refresh, and
 * once it ends another 0.5s passes before the next flash can land. A boss is
 * far too heavy for the full flash and only takes a quarter of a second.
 */
export function applyFlashbang(world: GameWorld, enemy: Enemy) {
  if (enemy.dead || enemy.stunImmune > 0) return;
  const flash = moduleFlashbang(world.player.modules);
  if (!flash) return;

  const duration = enemy.kind === 'boss' ? flash.bossStun : flash.stun;
  enemy.stunTime = duration;
  // Start the immunity clock together with the daze and run it past the end,
  // so the gap after the daze is exactly `immunity` seconds.
  enemy.stunImmune = duration + flash.immunity;
  spawnBurst(world, enemy.x, enemy.y, FLASHBANG_COLOR, 5, 90, 0.25);
}

/** Tick this enemy's daze and immunity clocks. */
export function tickEnemyStun(enemy: Enemy, dt: number) {
  if (enemy.stunTime > 0) enemy.stunTime = Math.max(0, enemy.stunTime - dt);
  if (enemy.stunImmune > 0) enemy.stunImmune = Math.max(0, enemy.stunImmune - dt);
}
