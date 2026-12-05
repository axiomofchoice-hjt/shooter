import type { ModuleId } from './types';
import type { WeaponSpec } from './weapons';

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
  /** Adds one crit level; a weapon's crit chance is its rate times the level. */
  critLevel?: number;
  /** Adds one effect level; a weapon's effect chance is its rate times the level. */
  effectLevel?: number;
  /** Added crit damage bonus, as a 0..1 fraction (0.5 = +50%). */
  critDamage: number;
  /** Adds one range level; every level widens explosions and fire rings 20%. */
  rangeLevel?: number;
  /** Added reach for weapons that declare a range, in world px. */
  rangeBonus?: number;
  /** Circular burst triggered by every crit that lands. */
  aoe?: {
    /** Damage radius in world px. */
    radius: number;
    /** Fixed damage; the burst never uses player bonuses. */
    damage: number;
  };
  /** Dodge double-shot window, armed on the next shot after a dodge. */
  doubleShot?: {
    /** Seconds after the dodge during which the first shot doubles. */
    window: number;
    /** Delay between the two attacks. */
    interval: number;
    /** Weapons with a shorter cooldown do not get the second shot. */
    minCooldown: number;
  };
  /** Execute low-health minions on hit, with a shared cooldown. */
  execute?: {
    /** A minion left below this many hits' worth of HP is executed. */
    hitMultiplier: number;
    /** The boss cannot be finished, so its window is this much wider. */
    bossHitMultiplier: number;
  };
  /** Heavy round: the firing's bullets carry this fixed total damage. */
  heavyShot?: {
    /** Fixed damage per firing, split evenly across its bullets. */
    damage: number;
  };
  /** Crit bullets stop being consumed by enemies and gain wall bounces. */
  critPierce?: {
    /** Wall bounces a crit bullet is guaranteed, on top of any it already has. */
    bounces: number;
  };
  /**
   * Effect-type module: weapon-effect procs raise the effect level, and every
   * Nth proc copies that effect once more.
   */
  effectProc?: {
    /** Procs between one copied effect and one effect level. */
    every: number;
  };
  /** Every Nth firing carries one fire-ring bullet. */
  ember?: {
    /** Firings between fire-ring bullets. */
    every: number;
    /** Smallest ring radius, in world px. */
    radiusMin: number;
    /** Radius added per point of damage dealt by the carrier bullet. */
    radiusPerDamage: number;
    /** Largest ring radius, in world px. */
    radiusMax: number;
    /** Seconds the ring keeps burning. */
    life: number;
    /** Seconds between burn ticks. */
    tickInterval: number;
    /** Fixed damage per tick, applied without any player bonus. */
    tickDamage: number;
  };
}

/** Fixed scope reach, shared by the spec and its description. */
export const SCOPE_RANGE_BONUS = 80;

/**
 * Execute module: a hit finishes a minion left below this many hits' worth of
 * HP. The boss opens at twice the margin because it cannot be finished
 * outright, and instead takes a fixed chip of its max HP.
 */
export const EXECUTE_HIT_MULTIPLIER = 3;
export const EXECUTE_BOSS_HIT_MULTIPLIER = 6;

/** Circular-burst module: damage radius and fixed damage. */
export const AOE_RADIUS = 80;
export const AOE_DAMAGE = 4;

/** Heavy-round module: every firing's bullets carry the fixed damage. */
export const HEAVY_SHOT_DAMAGE = 8;
export const HEAVY_COLOR = '#ff6ad5';

/** Crit-pierce module: crit bullets keep flying and reflect off walls. */
export const CRIT_PIERCE_COLOR = '#c7ff5c';
export const CRIT_PIERCE_BOUNCES = 2;

/** Effect module: procs between a copied weapon effect and one effect level. */
export const EFFECT_COPY_EVERY = 4;
export const EFFECT_COLOR = '#ffb703';

/** Ember ring colour, shared by the module and its rings. */
export const EMBER_RING_COLOR = '#ff7a3c';

/** Ember module: ring size follows the damage of the crit that dropped it. */
/** Firings between fire-ring bullets. */
export const EMBER_EVERY = 5;
export const EMBER_RADIUS_MIN = 48;
export const EMBER_RADIUS_PER_DAMAGE = 3;
export const EMBER_RADIUS_MAX = 140;
export const EMBER_LIFE = 2.2;
export const EMBER_TICK_INTERVAL = 0.4;
export const EMBER_TICK_DAMAGE = 2;

/** Dodge module: window after the dash, burst gap, and the fast-gun cutoff. */
export const DOUBLE_SHOT_WINDOW = 1;
export const DOUBLE_SHOT_INTERVAL = 0.2;
export const DOUBLE_SHOT_MIN_COOLDOWN = 0.2;

export const MODULES: Record<ModuleId, ModuleSpec> = {
  crit: {
    id: 'crit',
    name: '暴击模块',
    tag: 'CRIT',
    color: '#ffd166',
    description: '暴击等级 +1（暴击率 = 武器暴击率 × 等级），暴击伤害 +50%',
    critLevel: 1,
    critDamage: 0.5,
  },
  pierce: {
    id: 'pierce',
    name: '穿透模块',
    tag: 'PIERCE',
    color: CRIT_PIERCE_COLOR,
    description: `暴击等级 +1，暴击的子弹可以无限穿透，并反弹 ${CRIT_PIERCE_BOUNCES} 次墙壁`,
    critLevel: 1,
    critDamage: 0,
    critPierce: {
      bounces: CRIT_PIERCE_BOUNCES,
    },
  },
  scope: {
    id: 'scope',
    name: '望远镜模块',
    tag: 'LENS',
    color: '#8fe3ff',
    description: `有射程武器的攻击范围 +${SCOPE_RANGE_BONUS}px`,
    critDamage: 0,
    rangeBonus: SCOPE_RANGE_BONUS,
  },
  dodge: {
    id: 'dodge',
    name: '闪避双发模块',
    tag: 'DASH',
    color: '#c8a2ff',
    description: `暴击等级 +1，闪避动作结束后 ${DOUBLE_SHOT_WINDOW} 秒内首次开火追加一次攻击（间隔 ${DOUBLE_SHOT_INTERVAL} 秒；武器冷却低于 ${DOUBLE_SHOT_MIN_COOLDOWN} 秒时无效）`,
    critLevel: 1,
    critDamage: 0,
    doubleShot: {
      window: DOUBLE_SHOT_WINDOW,
      interval: DOUBLE_SHOT_INTERVAL,
      minCooldown: DOUBLE_SHOT_MIN_COOLDOWN,
    },
  },
  ember: {
    id: 'ember',
    name: '火圈模块',
    tag: 'EMBER',
    color: EMBER_RING_COLOR,
    description: `每 ${EMBER_EVERY} 次开火，随机让一颗子弹成为火圈子弹；命中时在命中处留下火圈，半径随该子弹伤害提升（${EMBER_RADIUS_MIN}~${EMBER_RADIUS_MAX}px）；持续 ${EMBER_LIFE} 秒，每 ${EMBER_TICK_INTERVAL} 秒灼烧 ${EMBER_TICK_DAMAGE} 点（不吃任何加成）；范围等级 +1（所有玩家爆炸和火圈半径 +20%）`,
    critDamage: 0,
    rangeLevel: 1,
    ember: {
      every: EMBER_EVERY,
      radiusMin: EMBER_RADIUS_MIN,
      radiusPerDamage: EMBER_RADIUS_PER_DAMAGE,
      radiusMax: EMBER_RADIUS_MAX,
      life: EMBER_LIFE,
      tickInterval: EMBER_TICK_INTERVAL,
      tickDamage: EMBER_TICK_DAMAGE,
    },
  },
  heavy: {
    id: 'heavy',
    name: '重弹模块',
    tag: 'SLUG',
    color: HEAVY_COLOR,
    description: `主武器和副武器的子弹伤害改为固定 ${HEAVY_SHOT_DAMAGE} 点；一次开火有多颗子弹时，${HEAVY_SHOT_DAMAGE} 点平分后向下取整（子弹多于 ${HEAVY_SHOT_DAMAGE} 颗时每颗为 0）`,
    critDamage: 0,
    heavyShot: {
      damage: HEAVY_SHOT_DAMAGE,
    },
  },
  aoe: {
    id: 'aoe',
    name: '爆裂模块',
    tag: 'AOE',
    color: '#ffb454',
    description: `暴击命中时在命中处触发半径 ${AOE_RADIUS} 的圆形范围伤害，固定 ${AOE_DAMAGE} 点，不吃任何加成；范围等级 +1（所有玩家爆炸和火圈半径 +20%）`,
    critDamage: 0,
    rangeLevel: 1,
    aoe: {
      radius: AOE_RADIUS,
      damage: AOE_DAMAGE,
    },
  },
  effect: {
    id: 'effect',
    name: '特效模块',
    tag: 'PROC',
    color: EFFECT_COLOR,
    description: `特效等级 +1（实际武器特效触发率 = 武器特效触发率 × 特效等级，上限 100%）；每 ${EFFECT_COPY_EVERY} 次武器特效触发，复制一次该次特效，并使特效等级再 +1`,
    critDamage: 0,
    effectLevel: 1,
    effectProc: {
      every: EFFECT_COPY_EVERY,
    },
  },
  execute: {
    id: 'execute',
    name: '处决模块',
    tag: 'EXEC',
    color: '#ff5d6c',
    description: `暴击等级 +1，子弹命中后目标剩余血量低于该发伤害的 ${EXECUTE_HIT_MULTIPLIER} 倍就处决小怪（暴击后的伤害也算）；BOSS 放宽到 ${EXECUTE_BOSS_HIT_MULTIPLIER} 倍，同样直接处决`,
    critLevel: 1,
    critDamage: 0,
    execute: {
      hitMultiplier: EXECUTE_HIT_MULTIPLIER,
      bossHitMultiplier: EXECUTE_BOSS_HIT_MULTIPLIER,
    },
  },
};

export const ALL_MODULES: ModuleId[] = [
  'crit',
  'pierce',
  'scope',
  'execute',
  'dodge',
  'ember',
  'heavy',
  'aoe',
  'effect',
];

/** The dungeon and boss room carry no modules; the test room picks any. */
export const DUNGEON_MODULES: ModuleId[] = [];

export const BASE_CRIT_DAMAGE = 0.5;
/** Each consecutive non-crit adds this much crit chance (5 percentage points). */
export const CRIT_PITY_STEP = 0.05;
/** Pity only applies once the weapon's own chance reaches this floor. */
export const CRIT_PITY_MIN_CHANCE = 0.1;

/**
 * Crit chance comes from the weapon, not from a flat global rate: every gun
 * has its own level-1 rate (fast guns roll lower), the player starts at level
 * 1, and each crit-type module adds a level. Chance is rate times level,
 * capped at 100%, so a crit build pays off most on slow, heavy guns.
 */
/** Effective chance after the pity bank; low-rate guns skip pity entirely. */
export function critChanceWithPity(base: number, bank: number) {
  if (base < CRIT_PITY_MIN_CHANCE) return base;
  return Math.min(1, Math.max(0, base + bank));
}

/**
 * Move the pity bank by one roll. A miss adds one step; a crit pays back the
 * misses that would normally earn it (step x (1-base)/base), so the long-run
 * rate stays near the weapon's advertised chance instead of drifting up.
 * Low-rate guns carry no bank at all.
 */
export function advanceCritPity(base: number, bank: number, crit: boolean) {
  if (base < CRIT_PITY_MIN_CHANCE) return 0;
  if (crit) return bank - (CRIT_PITY_STEP * (1 - base)) / base;
  return bank + CRIT_PITY_STEP;
}

/**
 * Every module is pure data; helpers below read the selected list instead of
 * a single slot, so the test room can stack passives. Effects that only make
 * sense once (aoe, dodge, execute, heavy, ember, pierce, effect) return the
 * first module that declares them; numeric bonuses add up.
 */
function findModule<T>(
  modules: readonly ModuleId[],
  pick: (spec: ModuleSpec) => T | undefined,
): T | null {
  for (const id of modules) {
    const value = pick(MODULES[id]);
    if (value !== undefined) return value;
  }
  return null;
}

/** Crit chance and damage bonus for one weapon and the selected modules. */
export function critStats(
  weapon: WeaponSpec,
  modules: readonly ModuleId[],
) {
  let level = 1;
  let bonus = BASE_CRIT_DAMAGE;
  for (const id of modules) {
    const spec = MODULES[id];
    level += spec.critLevel ?? 0;
    bonus += spec.critDamage;
  }
  return {
    level,
    chance: Math.min(1, weapon.critRate * level),
    bonus,
  };
}

/**
 * Whether this weapon can use the dodge burst. Fast guns are explicitly
 * excluded, and call-ins / single-bolt / drone / sustained-burst weapons have
 * their own state that a second immediate shot would break.
 */
export function canDoubleShot(weapon: WeaponSpec, minCooldown: number): boolean {
  return (
    weapon.cooldown >= minCooldown &&
    !weapon.bomber &&
    !weapon.recycle &&
    !weapon.funnel &&
    // A second pull would restart a burst that is already paid for.
    !weapon.barrage
  );
}

/** Each range level widens every player explosion and fire ring by 20%. */
export const RANGE_LEVEL_STEP = 0.2;

/** Range levels the selected modules add (aoe and ember each add one). */
export function moduleRangeLevel(modules: readonly ModuleId[]) {
  return modules.reduce(
    (sum, id) => sum + (MODULES[id].rangeLevel ?? 0),
    0,
  );
}

/** Shared radius multiplier for player explosions and fire rings. */
export function areaRadiusScale(modules: readonly ModuleId[]) {
  return 1 + moduleRangeLevel(modules) * RANGE_LEVEL_STEP;
}

/** Circular-burst rules from the selected modules, or null. */
export function moduleAoe(modules: readonly ModuleId[]) {
  return findModule(modules, (spec) => spec.aoe);
}

/** Dodge double-shot rules from the selected modules, or null. */
export function moduleDoubleShot(modules: readonly ModuleId[]) {
  return findModule(modules, (spec) => spec.doubleShot);
}

/** Execute rules from the selected modules, or null when none has them. */
export function moduleExecute(modules: readonly ModuleId[]) {
  return findModule(modules, (spec) => spec.execute);
}

/** Heavy-round rules from the selected modules, or null. */
export function moduleHeavyShot(modules: readonly ModuleId[]) {
  return findModule(modules, (spec) => spec.heavyShot);
}

/** Crit-pierce rules from the selected modules, or null. */
export function moduleCritPierce(modules: readonly ModuleId[]) {
  return findModule(modules, (spec) => spec.critPierce);
}

/** Ember-ring rules from the selected modules, or null. */
export function moduleEmber(modules: readonly ModuleId[]) {
  return findModule(modules, (spec) => spec.ember);
}

/** Effect-level rules from the selected modules, or null. */
export function moduleEffectProc(modules: readonly ModuleId[]) {
  return findModule(modules, (spec) => spec.effectProc);
}

/**
 * Starting effect level: the base 1 plus every effect-type module's bonus.
 * The effect module's own proc mechanic then adds to it as the run goes.
 */
export function baseEffectLevel(modules: readonly ModuleId[]) {
  return modules.reduce(
    (sum, id) => sum + (MODULES[id].effectLevel ?? 0),
    1,
  );
}

/**
 * Actual weapon-effect trigger chance. The weapon's panel rate is its level-1
 * chance; the current effect level multiplies it, capped at 100%.
 */
export function effectChanceAtLevel(rate: number, level: number) {
  return Math.min(1, Math.max(0, rate * level));
}

/**
 * Scope-style reach increase. It only applies to weapons that declare their
 * own `range`; guns with no range cap (laser, arc, dart, ...) stay untouched.
 */
export function moduleRangeBonus(modules: readonly ModuleId[]): number {
  return modules.reduce(
    (sum, id) => sum + (MODULES[id].rangeBonus ?? 0),
    0,
  );
}
