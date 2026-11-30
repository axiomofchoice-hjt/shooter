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
  /** Added reach for weapons that declare a range, in world px. */
  rangeBonus?: number;
  /** Execute low-health minions on hit, with a shared cooldown. */
  execute?: {
    /** Fraction of max HP the target must be below after the hit. */
    hpThreshold: number;
    /** Seconds between executions. */
    cooldown: number;
    /** Boss chip damage as a fraction of the boss's max HP. */
    bossDamage: number;
  };
}

/** Fixed scope reach, shared by the spec and its description. */
export const SCOPE_RANGE_BONUS = 80;

/** Execute module: threshold, shared cooldown and boss chip damage. */
export const EXECUTE_HP_THRESHOLD = 0.5;
export const EXECUTE_COOLDOWN = 1.5;
export const EXECUTE_BOSS_DAMAGE = 0.02;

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
  scope: {
    id: 'scope',
    name: '瞄准镜模块',
    tag: 'SCOPE',
    color: '#8fe3ff',
    description: `暴击率 +25%，有射程武器的攻击范围 +${SCOPE_RANGE_BONUS}px`,
    critChance: 0.25,
    critDamage: 0,
    rangeBonus: SCOPE_RANGE_BONUS,
  },
  execute: {
    id: 'execute',
    name: '处决模块',
    tag: 'EXEC',
    color: '#ff5d6c',
    description: `暴击率 +25%，处决半血以下小怪；对半血以下 BOSS 造成 ${Math.round(EXECUTE_BOSS_DAMAGE * 100)}% 最大生命伤害（冷却 ${EXECUTE_COOLDOWN} 秒）`,
    critChance: 0.25,
    critDamage: 0,
    execute: {
      hpThreshold: EXECUTE_HP_THRESHOLD,
      cooldown: EXECUTE_COOLDOWN,
      bossDamage: EXECUTE_BOSS_DAMAGE,
    },
  },
};

export const ALL_MODULES: ModuleId[] = ['crit', 'scope', 'execute'];

/** The dungeon and boss room start without a module; the test room picks one. */
export const DUNGEON_MODULE: ModuleId | null = null;

export const BASE_CRIT_CHANCE = 0.25;
export const BASE_CRIT_DAMAGE = 0.5;

/** Each consecutive non-crit adds this much crit chance (5 percentage points). */
export const CRIT_PITY_STEP = 0.05;

/** Crit chance and damage bonus for a module slot, including the base layer. */
export function critStats(module: ModuleId | null | undefined) {
  const spec = module ? MODULES[module] : null;
  return {
    chance: Math.min(1, BASE_CRIT_CHANCE + (spec?.critChance ?? 0)),
    bonus: BASE_CRIT_DAMAGE + (spec?.critDamage ?? 0),
  };
}

/**
 * Crit is not a flat independent roll: every miss raises the next chance, and
 * a crit clears the streak. That keeps a 25% gun from going ten hits dry while
 * still averaging close to its advertised rate.
 */
export function critChanceWithPity(
  baseChance: number,
  misses: number,
): number {
  return Math.min(1, baseChance + Math.max(0, misses) * CRIT_PITY_STEP);
}

/** Execute rules for the equipped module, or null when it has none. */
export function moduleExecute(module: ModuleId | null | undefined) {
  return module ? MODULES[module].execute ?? null : null;
}

/**
 * Scope-style reach increase. It only applies to weapons that declare their
 * own `range`; guns with no range cap (laser, arc, dart, ...) stay untouched.
 */
export function moduleRangeBonus(module: ModuleId | null | undefined): number {
  return module ? (MODULES[module].rangeBonus ?? 0) : 0;
}
