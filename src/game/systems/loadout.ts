/** Mid-run loadout changes: the F2 panel rewrites the live run's gear. */

import { ACTIVE_MODULES } from '../activeModules';
import { armorOf } from '../armors';
import type { GameWorld } from '../core/world';
import { ALL_MODULES, baseEffectLevel, moduleEscort, modulePhantom } from '../modules';
import type { ModuleId, RunLoadout } from '../types';
import { ALL_WEAPONS, WEAPON_CAP } from '../weapons';
import { emitHud } from './hud';
import { cancelBarrage } from './weapons';

function sameModules(a: readonly ModuleId[], b: readonly ModuleId[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** The live loadout, with weapons deduped into canonical picker order. */
export function currentLoadout(world: GameWorld): RunLoadout {
  return {
    weapons: ALL_WEAPONS.filter((id) => world.weaponPool.includes(id)),
    armor: world.player.armor,
    modules: [...world.player.modules],
    activeModule: world.player.activeModule,
  };
}

/**
 * Rewrite the loadout of the run in progress. The panel keeps the game paused
 * while it is open, so the caller resumes afterwards; the run phase is still
 * `playing` throughout.
 */
export function applyLoadout(world: GameWorld, loadout: RunLoadout) {
  if (world.phase !== 'playing') return;
  const player = world.player;
  const weapons = ALL_WEAPONS.filter((id) =>
    loadout.weapons.includes(id),
  ).slice(0, WEAPON_CAP);
  // The hand can never be empty: an empty pick keeps the current pool.
  if (weapons.length === 0) return;

  const previousPool = world.weaponPool;
  const previousCooldowns = player.weaponCooldowns;
  const previousShotCounts = player.shotCounts;
  const held = player.weapon;
  const heldCooldown = previousCooldowns[player.weaponSlot] ?? 0;
  const heldShotCount = previousShotCounts[player.weaponSlot] ?? 0;
  // Keep the held gun whenever it is still carried; otherwise fall back to
  // the first slot so the player is never left with a removed gun.
  const heldSlot = weapons.indexOf(held);
  const slot = heldSlot >= 0 ? heldSlot : 0;
  world.weaponPool = weapons;
  player.weaponCooldowns = weapons.map((id, index) => {
    // An unchanged slot keeps its remaining cooldown; every other gun arrives
    // ready. The held gun keeps its own timer even when it changes slots.
    if (previousPool[index] === id) return previousCooldowns[index] ?? 0;
    return id === held && heldSlot >= 0 ? heldCooldown : 0;
  });
  player.shotCounts = weapons.map((id, index) => {
    // The periodic shot cadence follows the gun just like its cooldown: an
    // unchanged slot keeps it, and the held gun carries its own with it.
    if (previousPool[index] === id) return previousShotCounts[index] ?? 0;
    return id === held && heldSlot >= 0 ? heldShotCount : 0;
  });
  player.weaponSlot = slot;
  player.weapon = weapons[slot];
  if (weapons[slot] !== held) {
    // Same housekeeping as a normal swap: a burst belongs to the old gun, and
    // the off-hand drone re-reads its weapon on the next update.
    world.volleyShots = 0;
    world.volleyFiring = false;
    cancelBarrage(world);
  }

  const armor = armorOf(loadout.armor);
  world.armor = armor.id;
  if (player.armor !== armor.id) {
    player.armor = armor.id;
    // A swapped armor starts with its own shield pool. Hull HP, banked
    // overflow HP and any status the armor does not own stay untouched.
    player.shield = armor.shield;
    player.shieldMax = armor.shield;
    player.shieldRegenTimer = 0;
    player.shieldFlash = 0;
    player.guardUp = false;
    player.fieldCount = 0;
  }

  const modules = ALL_MODULES.filter((id) => loadout.modules.includes(id));
  const modulesChanged = !sameModules(player.modules, modules);
  player.modules = [...modules];
  world.modules = [...modules];
  if (modulesChanged) {
    // Proc counters, the grown effect level and the crit pity bank belong to
    // the build that was just replaced.
    player.effectProcCount = 0;
    player.effectLevel = baseEffectLevel(modules);
    player.critBank = 0;
    player.dodgeShotWindow = 0;
    player.pendingDoubleShot = 0;
    player.pendingDoubleWeapon = null;
    // A copied burst still in flight belongs to the build being replaced.
    world.effectCopies = [];
    // Dropping the funnel module takes the escort off the field at once
    // instead of waiting for the next update tick.
    if (!moduleEscort(modules)) world.coopDrone = null;
    if (!modulePhantom(modules)) world.phantom = null;
  }

  // The active module is its own slot. Re-applying the same module keeps its
  // remaining uses; swapping in a different one starts a fresh pair.
  const activeModule = loadout.activeModule ?? null;
  if (player.activeModule !== activeModule) {
    player.activeModule = activeModule;
    player.activeCharges = activeModule
      ? (ACTIVE_MODULES[activeModule].charges ?? 0)
      : 0;
    player.activeCooldown = 0;
  }
  world.activeModule = activeModule;

  emitHud(world, true);
}
