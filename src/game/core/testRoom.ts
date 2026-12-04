/** Validates the weapon / enemy selections for the test room. */

import type {
  ArmorId,
  ModuleId,
  SecondaryId,
  TestEnemyKind,
  WeaponId,
} from '../types';
import { TEST_ENEMY_KINDS } from '../types';
import { ALL_ARMORS, DUNGEON_ARMOR } from '../armors';
import { ALL_MODULES } from '../modules';
import { ALL_SECONDARIES } from '../secondaries';
import { ALL_WEAPONS } from '../weapons';

// The test room can carry any subset of the implemented guns and grunts.
// Filtering through the canonical orders both validates the config and keeps
// the starting weapon / spawn rotation predictable.
export const pickTestWeapons = (list?: WeaponId[]): WeaponId[] => {
  const selected = list ?? [];
  const pool = ALL_WEAPONS.filter((id) => selected.includes(id));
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

/** Modules are a single slot; "none" is a valid test-room pick. */
export const pickTestModule = (id?: ModuleId | null): ModuleId | null => {
  return id && ALL_MODULES.includes(id) ? id : null;
};

/** Secondary weapons are a single slot; "none" is a valid pick. */
export const pickTestSecondary = (
  id?: SecondaryId | null,
): SecondaryId | null => {
  return id && ALL_SECONDARIES.includes(id) ? id : null;
};
