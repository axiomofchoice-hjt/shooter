/** The active module's button: one spendable use per press. */

import { ACTIVE_MODULES } from '../activeModules';
import type { GameWorld } from '../core/world';
import { spawnBurst } from './fx';
import { emitHud } from './hud';
import { launchBomber } from './weaponItems';

/**
 * Fires the equipped active module. Charge modules only spend a use when they
 * actually do something (a full hull keeps the charge), while cooldown modules
 * simply refuse to fire until their timer runs out.
 */
export function useActiveModule(world: GameWorld) {
  if (world.phase !== 'playing' || world.paused) return;
  const player = world.player;
  const id = player.activeModule;
  if (!id || player.dead) return;
  const spec = ACTIVE_MODULES[id];

  if (spec.carpet) {
    if (player.activeCooldown > 0) return;
    launchBomber(world, spec.carpet, spec.color);
    player.activeCooldown = spec.cooldown ?? 0;
    world.sfx.play('airstrike');
    emitHud(world, true);
    return;
  }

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
    color: spec.color,
    life: 1,
    maxLife: 1,
    size: 18,
  });
  spawnBurst(world, player.x, player.y, spec.color, 18, 180, 0.55);
  world.sfx.play('pickup');
  emitHud(world, true);
}
