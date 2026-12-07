/** Room-clear rewards, kill gold and pickup collection. */

import { GOLD_DROP, ROOM_REWARD } from '../core/config';
import type { Pickup } from '../core/entities';
import { clamp, dist, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import type { WeaponId } from '../types';
import { ALL_WEAPONS, WEAPONS } from '../weapons';
import { spawnBurst } from './fx';
import { healPlayer } from './heal';
import { emitHud } from './hud';
import { roomBounds } from './world';

// ------------------------------------------------------------- room reward
type RoomRewardKind = 'weapon' | 'medkit' | 'none';

/**
 * Drops the reward for finishing a combat room: a new gun, a medkit or
 * nothing. Called at the death spot of the room's last enemy, so the loot lies
 * where the fight ended.
 */
export function dropRoomReward(world: GameWorld, x: number, y: number) {
  const kind = rollRewardKind();
  if (kind === 'none') return;
  const bounds = roomBounds(world);
  const pickup: Pickup = {
    kind,
    x: clamp(x, bounds.left + 24, bounds.right - 24),
    y: clamp(y, bounds.top + 24, bounds.bottom - 24),
    age: 0,
  };
  if (kind === 'weapon') pickup.weapon = rollRewardWeapon();
  world.pickups.push(pickup);
  // A soft burst marks the spot so the reward is noticed after the last kill.
  spawnBurst(world, pickup.x, pickup.y, pickupColor(pickup), 14, 130, 0.5);
}

/**
 * Any gun in the game can be the reward, including one the run already
 * carries. The carry cap decides what happens on pickup: a new gun joins the
 * loadout while there is room, otherwise it takes the slot of the gun in hand.
 */
function rollRewardWeapon(): WeaponId {
  return ALL_WEAPONS[Math.floor(Math.random() * ALL_WEAPONS.length)];
}

function rollRewardKind(): RoomRewardKind {
  const roll = Math.random();
  if (roll < ROOM_REWARD.weaponChance) return 'weapon';
  if (roll < ROOM_REWARD.weaponChance + ROOM_REWARD.medkitChance) {
    return 'medkit';
  }
  return 'none';
}

/**
 * Rolls the independent coin drop every dungeon kill gets, including the one
 * that clears the room. Test-room and boss-room kills never pay out.
 */
export function maybeDropKillGold(world: GameWorld, x: number, y: number) {
  if (world.mode !== 'dungeon') return;
  if (Math.random() >= GOLD_DROP.chance) return;
  const amount =
    GOLD_DROP.min +
    Math.floor(rand(0, GOLD_DROP.max - GOLD_DROP.min + 1));
  const pickup: Pickup = {
    kind: 'gold',
    x: x + rand(-9, 9),
    y: y + rand(-9, 9),
    age: 0,
    amount,
  };
  world.pickups.push(pickup);
  spawnBurst(world, pickup.x, pickup.y, '#ffd166', 7, 100, 0.35);
}

/** Accent colour of a pickup, shared by the drop burst and the renderer. */
export function pickupColor(pickup: Pickup) {
  if (pickup.kind === 'weapon' && pickup.weapon) {
    return WEAPONS[pickup.weapon].color;
  }
  if (pickup.kind === 'gold') return '#ffd166';
  return '#7dff9b';
}

// ------------------------------------------------------------------ pickups
export function updatePickups(world: GameWorld, dt: number) {
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const pickup = world.pickups[i];
    pickup.age += dt;
    // Guns wait for the fire key (now an interact key) to be pressed.
    if (pickup.kind === 'weapon') continue;
    if (pickup.kind === 'gold') {
      // Coins rest for a moment, then fly to the player on their own.
      if (pickup.age < GOLD_DROP.delay) continue;
      updateFlyingGold(world, pickup, dt, i);
      continue;
    }
    // Medkits are still collected on touch.
    const reach = ROOM_REWARD.radius + world.player.radius;
    if (dist(pickup.x, pickup.y, world.player.x, world.player.y) < reach) {
      collectMedkit(world, pickup);
      world.pickups.splice(i, 1);
    }
  }
}

function updateFlyingGold(
  world: GameWorld,
  pickup: Pickup,
  dt: number,
  index: number,
) {
  const dx = world.player.x - pickup.x;
  const dy = world.player.y - pickup.y;
  const distance = Math.hypot(dx, dy);
  const reach = ROOM_REWARD.radius + world.player.radius;
  if (distance <= reach) {
    collectGold(world, pickup);
    world.pickups.splice(index, 1);
    return;
  }
  const step = Math.min(distance, GOLD_DROP.speed * dt);
  pickup.x += (dx / distance) * step;
  pickup.y += (dy / distance) * step;
}

/**
 * Drops a gun at an exact spot. Used when a pick-up swaps out the held gun:
 * the old gun lands exactly where the new one was, so the swap is reversible.
 */
export function dropWeaponPickup(
  world: GameWorld,
  weapon: WeaponId,
  x: number,
  y: number,
) {
  world.pickups.push({
    kind: 'weapon',
    weapon,
    x,
    y,
    age: 0,
  });
}

function collectMedkit(world: GameWorld, pickup: Pickup) {
  // Overheal is handled inside healPlayer; the floater only shows what the
  // hull actually regained, so a full-health medkit never lies about HP.
  const heal = healPlayer(world, ROOM_REWARD.medkitHeal);
  world.healFlash = 1;
  if (heal.healed > 0) {
    world.floaters.push({
      x: world.player.x,
      y: world.player.y - 34,
      text: `+${heal.healed} HP`,
      color: '#7dff9b',
      life: 1,
      maxLife: 1,
      size: 18,
    });
  }
  spawnBurst(world, pickup.x, pickup.y, '#7dff9b', 16, 160, 0.5);
  world.sfx.play('pickup');
  emitHud(world, true);
}

function collectGold(world: GameWorld, pickup: Pickup) {
  const amount = pickup.amount ?? 0;
  world.gold += amount;
  world.floaters.push({
    x: world.player.x,
    y: world.player.y - 34,
    text: `+${amount} 金币`,
    color: '#ffd166',
    life: 1,
    maxLife: 1,
    size: 17,
  });
  spawnBurst(world, pickup.x, pickup.y, '#ffd166', 18, 170, 0.5);
  world.sfx.play('coin');
  emitHud(world, true);
}
