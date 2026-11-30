import type { ModuleId } from './types';

/**
 * A module is a passive talent in the same single slot as the armor. Modules
 * add flat stat layers rather than active buttons, so they can be swapped
 * without touching the weapon or armor rules.
 */
export interface ModuleSpec {
  id: ModuleId;
  name: string;
  tag: string;
  color: string;
  description: string;
  /** Added crit chance, as a 0..1 fraction. */
  critChance: number;
  /** Added crit damage bonus, as a 0..1 fraction (0.5 = +50%). */
  critDamage: number;
}

export const MODULES: Record<ModuleId, ModuleSpec> = {
  crit: {
    id: 'crit',
    name: '暴击模块',
    tag: 'CRIT',
    color: '#ffd166',
    description: '暴击率 +25%，暴击伤害 +50%',
    critChance: 0.25,
    critDamage: 0.5,
  },
};

export const ALL_MODULES: ModuleId[] = ['crit'];

/** The dungeon and boss room start without a module; the test room picks one. */
export const DUNGEON_MODULE: ModuleId | null = null;

export const BASE_CRIT_CHANCE = 0.25;
export const BASE_CRIT_DAMAGE = 0.5;

/** Crit chance and damage bonus for a module slot, including the base layer. */
export function critStats(module: ModuleId | null | undefined) {
  const spec = module ? MODULES[module] : null;
  return {
    chance: Math.min(1, BASE_CRIT_CHANCE + (spec?.critChance ?? 0)),
    bonus: BASE_CRIT_DAMAGE + (spec?.critDamage ?? 0),
  };
}
