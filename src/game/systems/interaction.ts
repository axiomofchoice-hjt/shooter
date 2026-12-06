/** Fire-key interactions: pick up a gun, buy a shop item or enter the portal. */

import { PORTAL_RADIUS, ROOM_REWARD, SHOP } from '../core/config';
import { PORTAL_ROOM, PORTAL_X, PORTAL_Y } from '../core/dungeon';
import type { InteractTarget } from '../core/entities';
import { dist } from '../core/math';
import type { GameWorld } from '../core/world';
import type { WeaponId } from '../types';
import { WEAPONS } from '../weapons';
import { spawnBurst } from './fx';
import { emitHud } from './hud';
import { dropWeaponPickup } from './pickups';
import { grantWeapon } from './player';
import { nextFloor } from './rooms';
import { tryBuyShopItem } from './shop';
import { portalUnlocked } from './world';

/**
 * While the player stands on a gun, a shop pedestal or the active portal, the
 * fire key becomes an interact key: holding it only offers the prompt, one
 * press takes the item or carries the run to the next floor. Taking a gun
 * swaps it with the held gun; when the loadout is full the old gun is dropped
 * exactly where the new one was.
 */
export function updateInteraction(world: GameWorld) {
  const down =
    world.input.fireKey || world.input.touchFire || world.input.padFire;
  const pressed = down && !world.interactDown;
  world.interactDown = down;
  if (!down) world.interactConsumed = false;
  world.interactTarget = world.player.dead ? null : findTarget(world);
  if (!pressed || !world.interactTarget) return;

  // This press belongs to the interaction. When the prompt is removed (a
  // pickup, a purchase or a floor change), the still-held key must not fall
  // through to the weapon.
  world.interactConsumed = true;
  const target = world.interactTarget;
  if (target.kind === 'weapon' && target.pickup) {
    const pickup = target.pickup;
    const index = world.pickups.indexOf(pickup);
    if (index < 0) return;
    world.pickups.splice(index, 1);
    takeWeapon(world, pickup.x, pickup.y, pickup.weapon);
  } else if (target.kind === 'shop' && target.item) {
    tryBuyShopItem(world, target.item);
  } else if (target.kind === 'portal') {
    nextFloor(world);
  }
  // Re-resolve: a swap leaves the old gun at the same spot, so the prompt can
  // immediately offer to swap back.
  world.interactTarget = findTarget(world);
}

function findTarget(world: GameWorld): InteractTarget | null {
  const player = world.player;
  let best: InteractTarget | null = null;
  let bestDist = Infinity;

  for (const pickup of world.pickups) {
    if (pickup.kind !== 'weapon' || !pickup.weapon) continue;
    const d = dist(pickup.x, pickup.y, player.x, player.y);
    if (d > ROOM_REWARD.radius + player.radius || d >= bestDist) continue;
    best = {
      kind: 'weapon',
      action: 'take',
      label: `拾取 ${WEAPONS[pickup.weapon].name}`,
      x: pickup.x,
      y: pickup.y,
      pickup,
    };
    bestDist = d;
  }

  if (
    world.mode === 'dungeon' &&
    world.roomIndex === PORTAL_ROOM &&
    portalUnlocked(world)
  ) {
    const d = dist(PORTAL_X, PORTAL_Y, player.x, player.y);
    if (d <= PORTAL_RADIUS + player.radius && d < bestDist) {
      best = {
        kind: 'portal',
        action: 'enter',
        label: `传送至第 ${world.floor + 1} 层`,
        x: PORTAL_X,
        y: PORTAL_Y,
      };
      bestDist = d;
    }
  }

  if (world.mode === 'dungeon' && world.shopRoom === world.roomIndex) {
    for (const item of world.shopStock) {
      if (item.sold) continue;
      const d = dist(item.x, item.y, player.x, player.y);
      if (d > SHOP.radius + player.radius || d >= bestDist) continue;
      const name =
        item.kind === 'weapon' && item.weapon
          ? WEAPONS[item.weapon].name
          : '血包';
      best = {
        kind: 'shop',
        action: 'buy',
        label: `购买 ${name} · ${item.price} 金币`,
        x: item.x,
        y: item.y,
        item,
      };
      bestDist = d;
    }
  }
  return best;
}

function takeWeapon(
  world: GameWorld,
  x: number,
  y: number,
  weapon: WeaponId | undefined,
) {
  if (!weapon) return;
  const dropped = grantWeapon(world, weapon);
  if (dropped) dropWeaponPickup(world, dropped, x, y);
  spawnBurst(world, x, y, WEAPONS[weapon].color, 18, 170, 0.5);
  world.sfx.play('pickup');
  emitHud(world, true);
}
