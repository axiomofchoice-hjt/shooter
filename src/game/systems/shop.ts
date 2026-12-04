/** Floor shops: one special room per floor sells a medkit and two guns. */

import { ROOM_SIZE, SHOP } from '../core/config';
import { SPECIAL_ROOMS, roomRect } from '../core/dungeon';
import type { ShopItem } from '../core/entities';
import { dist } from '../core/math';
import type { GameWorld } from '../core/world';
import { ALL_WEAPONS, WEAPONS } from '../weapons';
import { armorOf } from '../armors';
import { spawnBurst } from './fx';
import { healPlayer } from './heal';
import { emitHud } from './hud';
import { dropWeaponPickup } from './pickups';
import { grantWeapon } from './player';

/**
 * Picks the floor's shop room and restocks it: one medkit plus two distinct
 * guns the run does not carry yet. Called when a run or a floor starts, so the
 * stock (and sold-out state) lasts until the next floor.
 */
export function refreshShop(world: GameWorld) {
  const room =
    SPECIAL_ROOMS[Math.floor(Math.random() * SPECIAL_ROOMS.length)];
  const rect = roomRect(room);
  const centerX = (rect.left + rect.right) / 2;
  const y = rect.top + ROOM_SIZE * 0.38;

  // Shop guns are always new: exclude the current loadout, then take two
  // different guns from the rest. The carry cap still applies on purchase.
  const candidates = ALL_WEAPONS.filter(
    (id) => !world.weaponPool.includes(id),
  );
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const slots = [centerX - 220, centerX, centerX + 220];
  const stock: ShopItem[] = [
    { kind: 'medkit', price: SHOP.medkitPrice, x: slots[0], y, sold: false },
  ];
  for (let i = 0; i < 2; i++) {
    const weapon = candidates[i];
    stock.push(
      weapon
        ? {
            kind: 'weapon',
            weapon,
            price: SHOP.weaponPrice,
            x: slots[i + 1],
            y,
            sold: false,
          }
        : {
            kind: 'medkit',
            price: SHOP.medkitPrice,
            x: slots[i + 1],
            y,
            sold: false,
          },
    );
  }

  world.shopRoom = room;
  world.shopStock = stock;
  world.shopDenyTimer = 0;
}

/** Only runs the deny-message timer; purchases happen on an interact press. */
export function updateShop(world: GameWorld, dt: number) {
  world.shopDenyTimer = Math.max(0, world.shopDenyTimer - dt);
}

/**
 * Buys one pedestal after the player presses the fire/interact key while
 * standing on it. Refusals (full hull, not enough coins) show a floater
 * instead of taking the coins.
 */
export function tryBuyShopItem(world: GameWorld, item: ShopItem) {
  if (item.sold) return;
  if (world.mode !== 'dungeon' || world.shopRoom !== world.roomIndex) return;
  const player = world.player;
  if (
    dist(item.x, item.y, player.x, player.y) >
    SHOP.radius + player.radius
  ) {
    return;
  }
  if (item.kind === 'medkit') {
    // A full hull would buy nothing unless the overflow armor can bank the
    // spill; refuse instead of silently taking the coins.
    const canBank = (armorOf(player.armor).overheal?.ratio ?? 0) > 0;
    if (player.hp >= player.maxHp && !canBank) {
      deny(world, '血量已满', item);
      return;
    }
  }
  if (world.gold < item.price) {
    deny(world, '金币不足', item);
    return;
  }
  buy(world, item);
}

function deny(world: GameWorld, text: string, item: ShopItem) {
  if (world.shopDenyTimer > 0) return;
  world.shopDenyTimer = 0.9;
  world.floaters.push({
    x: world.player.x,
    y: world.player.y - 34,
    text,
    color: '#ff8a8a',
    life: 0.9,
    maxLife: 0.9,
    size: 16,
  });
  spawnBurst(world, item.x, item.y, '#ff8a8a', 8, 90, 0.35);
}

function buy(world: GameWorld, item: ShopItem) {
  item.sold = true;
  world.gold -= item.price;
  const color =
    item.kind === 'weapon' && item.weapon
      ? WEAPONS[item.weapon].color
      : '#7dff9b';
  world.floaters.push({
    x: item.x,
    y: item.y - 58,
    text: `-${item.price} 金币`,
    color: '#ffd166',
    life: 1,
    maxLife: 1,
    size: 15,
  });
  spawnBurst(world, item.x, item.y, color, 18, 170, 0.5);
  world.sfx.play('coin');

  if (item.kind === 'weapon' && item.weapon) {
    // grantWeapon equips the gun; when the loadout is full it returns the gun
    // that was in hand, which is put down exactly on this pedestal.
    const dropped = grantWeapon(world, item.weapon);
    if (dropped) dropWeaponPickup(world, dropped, item.x, item.y);
  } else {
    const heal = healPlayer(world, SHOP.medkitHeal);
    if (heal.healed > 0) {
      world.healFlash = 1;
      world.floaters.push({
        x: world.player.x,
        y: world.player.y - 36,
        text: `+${heal.healed} HP`,
        color: '#7dff9b',
        life: 1,
        maxLife: 1,
        size: 17,
      });
    }
  }
  emitHud(world, true);
}
