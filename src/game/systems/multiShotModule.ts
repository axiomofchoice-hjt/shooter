/** Multi-shot module: every Nth attack adds two straight side arrows. */

import type { GameWorld } from '../core/world';
import { MODULES, effectTriggerEvery, moduleMultiShot } from '../modules';
import { spawnBurst } from './fx';

/**
 * Counts one main-weapon attack and, on every Nth, launches a pair of arrows
 * straight out at a small angle to either side of the aim line. The arrows are
 * fixed `plain` shots with their own damage, speed, radius and lifetime: no
 * crit, execute, range, attack-speed scaling or other module/weapon bonuses,
 * so the arrows cannot double-dip into the rest of the loadout.
 */
export function advanceMultiShot(world: GameWorld, offset: number) {
  const multi = moduleMultiShot(world.player.module);
  if (!multi) return;
  const player = world.player;
  player.multiShotCount += 1;
  if (player.multiShotCount < effectTriggerEvery(multi.every, player.module)) {
    return;
  }
  player.multiShotCount = 0;

  const color = MODULES.multi.color;
  for (const side of [-1, 1]) {
    const angle = player.angle + side * multi.spread;
    const x = player.x + Math.cos(angle) * offset;
    const y = player.y + Math.sin(angle) * offset;
    world.bullets.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: Math.cos(angle) * multi.speed,
      vy: Math.sin(angle) * multi.speed,
      radius: multi.radius,
      damage: multi.damage,
      life: multi.life,
      color,
      pierce: 0,
      hitIds: [],
      plain: true,
    });
  }
  world.sfx.play('scatter');
  spawnBurst(world, player.x, player.y, color, 8, 150, 0.3);
  world.shake = Math.max(world.shake, 1.2);
}
