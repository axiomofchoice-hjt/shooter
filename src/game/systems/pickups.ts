/** Room-clear rewards and pickup collection. */

import { ROOM_REWARD } from '../core/config';
import type { Pickup, PickupKind } from '../core/entities';
import { clamp, dist, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import type { WeaponId } from '../types';
import { ALL_WEAPONS, WEAPONS } from '../weapons';
import { spawnBurst } from './fx';
import { healPlayer } from './heal';
import { emitHud } from './hud';
import { roomBounds } from './world';

// ------------------------------------------------------------- room reward
/**
 * Drops the one reward for finishing a combat room: a new gun, a medkit or a
 * pile of coins. Called at the death spot of the room's last enemy, so the
 * loot lies where the fight ended.
 */
export function dropRoomReward(world: GameWorld, x: number, y: number) {
  const kind = rollRewardKind();
  const bounds = roomBounds(world);
  const pickup: Pickup = {
    kind,
    x: clamp(x, bounds.left + 24, bounds.right - 24),
    y: clamp(y, bounds.top + 24, bounds.bottom - 24),
    age: 0,
    life: ROOM_REWARD.life,
  };
  if (kind === 'weapon') pickup.weapon = rollRewardWeapon();
  if (kind === 'gold') {
    pickup.amount = Math.round(
      ROOM_REWARD.goldBase +
        world.floor * ROOM_REWARD.goldPerFloor +
        rand(0, ROOM_REWARD.goldSpread),
    );
  }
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

function rollRewardKind(): PickupKind {
  const roll = Math.random();
  if (roll < ROOM_REWARD.weaponChance) return 'weapon';
  if (roll < ROOM_REWARD.weaponChance + ROOM_REWARD.medkitChance) {
    return 'medkit';
  }
  return 'gold';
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
    pickup.life -= dt;
    if (pickup.life <= 0) {
      world.pickups.splice(i, 1);
      continue;
    }
    // Guns wait for the fire key (now an interact key) to be pressed; coins
    // and medkits are still collected on touch.
    if (pickup.kind === 'weapon') continue;
    const reach = ROOM_REWARD.radius + world.player.radius;
    if (dist(pickup.x, pickup.y, world.player.x, world.player.y) < reach) {
      collectPickup(world, pickup);
      world.pickups.splice(i, 1);
    }
  }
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
    life: ROOM_REWARD.life,
  });
}

function collectPickup(world: GameWorld, pickup: Pickup) {
  if (pickup.kind === 'gold') {
    collectGold(world, pickup);
    return;
  }
  collectMedkit(world, pickup);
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
