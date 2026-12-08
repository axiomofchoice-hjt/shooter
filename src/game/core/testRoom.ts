/** Validates the weapon / enemy selections for the test room. */

import type {
  ActiveModuleId,
  ArmorId,
  ModuleId,
  TestEnemyKind,
  WeaponId,
} from '../types';
import { TEST_ENEMY_KINDS } from '../types';
import { ALL_ARMORS, DUNGEON_ARMOR } from '../armors';
import { ALL_ACTIVE_MODULES } from '../activeModules';
import { ALL_MODULES } from '../modules';
import { ALL_WEAPONS, WEAPON_CAP } from '../weapons';

// The test room can carry any subset of the implemented guns and grunts.
// Filtering through the canonical orders both validates the config and keeps
// the starting weapon / spawn rotation predictable.
export const pickTestWeapons = (list?: WeaponId[]): WeaponId[] => {
  const selected = list ?? [];
  // A run carries at most two guns: one in hand, one on the escort drone.
  const pool = ALL_WEAPONS.filter((id) => selected.includes(id)).slice(
    0,
    WEAPON_CAP,
  );
  return pool.length > 0 ? pool : ['pulse'];
};

export const pickTestEnemies = (list?: TestEnemyKind[]): TestEnemyKind[] => {
  const selected = list ?? [];
  const pool = TEST_ENEMY_KINDS.filter((kind) => selected.includes(kind));
  return pool.length > 0 ? pool : ['grunt'];
};

/** Armor is a single slot: the pick is one id, never a list. */
export const pickTestArmor = (id?: ArmorId): ArmorId => {
  return id && ALL_ARMORS.includes(id) ? id : DUNGEON_ARMOR;
};

/** The active module is a single slot; "none" is a valid test-room pick. */
export const pickTestActiveModule = (
  id?: ActiveModuleId | null,
): ActiveModuleId | null => {
  return id && ALL_ACTIVE_MODULES.includes(id) ? id : null;
};

/** Several modules can be carried at once; "none" is a valid test-room pick. */
export const pickTestModules = (list?: ModuleId[]): ModuleId[] => {
  const selected = list ?? [];
  return ALL_MODULES.filter((id) => selected.includes(id));
};
