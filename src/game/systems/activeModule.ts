/** The active module's button: one spendable charge per press. */

import { ACTIVE_MODULES } from '../activeModules';
import type { GameWorld } from '../core/world';
import { spawnBurst } from './fx';
import { emitHud } from './hud';

/**
 * Fires the equipped active module. The charge is only spent when it actually
 * does something: a full hull (or an empty slot) leaves the count untouched,
 * so the player never loses a use by mashing the key.
 */
export function useActiveModule(world: GameWorld) {
  if (world.phase !== 'playing' || world.paused) return;
  const player = world.player;
  if (!player.activeModule || player.dead) return;
  if (player.activeCharges <= 0) return;

  const missing = Math.max(0, player.maxHp - player.hp);
  if (missing <= 0) return;

  player.activeCharges -= 1;
  player.hp = player.maxHp;
  world.healFlash = 1;
  world.floaters.push({
    x: player.x,
    y: player.y - 34,
    text: `+${missing} HP`,
    color: ACTIVE_MODULES[player.activeModule].color,
    life: 1,
    maxLife: 1,
    size: 18,
  });
  spawnBurst(
    world,
    player.x,
    player.y,
    ACTIVE_MODULES[player.activeModule].color,
    18,
    180,
    0.55,
  );
  world.sfx.play('pickup');
  emitHud(world, true);
}
