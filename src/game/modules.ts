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
  /** Added crit damage bonus, as a 0..1 fraction (0.5 = +50%). */
  critDamage: number;
  /** Flat attack speed, as a 0..1 fraction; the effect modules use 2%. */
  attackSpeed?: number;
  /** Added reach for weapons that declare a range, in world px. */
  rangeBonus?: number;
  /** Circular burst carried by one bullet of a firing. */
  aoe?: {
    /** Chance per firing that one bullet carries the burst. */
    chance: number;
    /** Damage radius in world px. */
    radius: number;
    /** Fixed damage; the burst never uses player bonuses. */
    damage: number;
  };
  /** Cooperative funnel: one escort that answers player hits. */
  coop?: {
    /** Projectile-firing attacks between drone answers. */
    every: number;
    /** Distance from the player at which the drone stops moving. */
    keepDistance: number;
    /** Travel speed when closing the distance to the player. */
    droneSpeed: number;
    /** Straight bullet speed, damage, radius and lifetime. */
    bulletSpeed: number;
    damage: number;
    radius: number;
    life: number;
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
  /** Electric shock on charged bullets: struck target plus its neighbour. */
  shock?: {
    /** Chance per firing that one bullet carries the charge. */
    chance: number;
    /** Radius around the struck target in which a neighbour is found. */
    radius: number;
    /** Fixed damage dealt to each target. */
    damage: number;
  };
  /** Extra straight arrows every Nth attack, angled off the aim line. */
  multiShot?: {
    /** Attacks between volleys (the module's 2% attack speed is separate). */
    every: number;
    /** Angle of each arrow to the left and right of the aim direction. */
    spread: number;
    /** Arrow speed, damage, radius and lifetime. */
    speed: number;
    damage: number;
    radius: number;
    life: number;
  };
  /** Execute low-health minions on hit, with a shared cooldown. */
  execute?: {
    /** A minion left below this many hits' worth of HP is executed. */
    hitMultiplier: number;
    /** The boss cannot be finished, so its window is this much wider. */
    bossHitMultiplier: number;
    /** Seconds between executions. */
    cooldown: number;
    /** Boss chip damage as a fraction of the boss's max HP. */
    bossDamage: number;
  };
  /** Heavy round: every Nth firing upgrades one of its bullets to a fixed damage. */
  heavyShot?: {
    /** Firings between heavy rounds. */
    every: number;
    /** Damage the chosen bullet is raised to; tougher bullets are left alone. */
    damage: number;
  };
  /** Burning ring left where a crit landed; its size follows the hit. */
  ember?: {
    /** Seconds between rings. */
    cooldown: number;
    /** Smallest ring radius, in world px. */
    radiusMin: number;
    /** Radius added per point of damage dealt by the crit. */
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

/** Flat attack speed shared by the effect modules (shock, multi, coop, aoe). */
export const MODULE_ATTACK_SPEED = 0.02;

/** Fixed scope reach, shared by the spec and its description. */
export const SCOPE_RANGE_BONUS = 80;

/**
 * Execute module: a hit finishes a minion left below this many hits' worth of
 * HP. The boss opens at twice the margin because it cannot be finished
 * outright, and instead takes a fixed chip of its max HP.
 */
export const EXECUTE_HIT_MULTIPLIER = 3;
export const EXECUTE_BOSS_HIT_MULTIPLIER = 6;
export const EXECUTE_COOLDOWN = 1.5;
export const EXECUTE_BOSS_DAMAGE = 0.02;

/** Cooperative funnel module: fixed, bonus-free escort shot. */
export const COOP_EVERY = 5;
export const COOP_KEEP_DISTANCE = 64;
export const COOP_DRONE_SPEED = 340;
export const COOP_BULLET_SPEED = 1000;
export const COOP_BULLET_DAMAGE = 1;
export const COOP_BULLET_RADIUS = 3;
export const COOP_BULLET_LIFE = 1.4;

/** Circular-burst module: per-firing carrier chance and fixed damage. */
export const AOE_CHANCE = 0.2;
export const AOE_RADIUS = 80;
export const AOE_DAMAGE = 4;

/** Shock module: charge chance, chain radius and fixed damage. */
export const SHOCK_CHANCE = 0.2;
export const SHOCK_RADIUS = 220;
export const SHOCK_DAMAGE = 3;

/** Multi-shot module: volley cadence, spread and the fixed arrow profile. */
export const MULTI_SHOT_EVERY = 5;
export const MULTI_SHOT_SPREAD = 0.18;
export const MULTI_SHOT_SPEED = 950;
export const MULTI_SHOT_DAMAGE = 3;
export const MULTI_SHOT_RADIUS = 3;
export const MULTI_SHOT_LIFE = 0.9;

/** Heavy-round module: cadence, fixed damage and the round's colour. */
export const HEAVY_SHOT_EVERY = 5;
export const HEAVY_SHOT_DAMAGE = 8;
export const HEAVY_COLOR = '#ff6ad5';

/** Ember ring colour, shared by the module and its rings. */
export const EMBER_RING_COLOR = '#ff7a3c';

/** Ember module: ring size follows the damage of the crit that dropped it. */
export const EMBER_COOLDOWN = 1;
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
    description: `暴击命中时在命中处留下火圈，半径随本次伤害提升（${EMBER_RADIUS_MIN}~${EMBER_RADIUS_MAX}px）；持续 ${EMBER_LIFE} 秒，每 ${EMBER_TICK_INTERVAL} 秒灼烧 ${EMBER_TICK_DAMAGE} 点（不吃任何加成），冷却 ${EMBER_COOLDOWN} 秒`,
    critDamage: 0,
    ember: {
      cooldown: EMBER_COOLDOWN,
      radiusMin: EMBER_RADIUS_MIN,
      radiusPerDamage: EMBER_RADIUS_PER_DAMAGE,
      radiusMax: EMBER_RADIUS_MAX,
      life: EMBER_LIFE,
      tickInterval: EMBER_TICK_INTERVAL,
      tickDamage: EMBER_TICK_DAMAGE,
    },
  },
  shock: {
    id: 'shock',
    name: '感电模块',
    tag: 'ZAP',
    color: '#7ddcff',
    description: `每次开火 ${Math.round(SHOCK_CHANCE * 100)}% 概率让一颗子弹带电；命中后目标与 ${SHOCK_RADIUS}px 内最近的敌人同时受到 ${SHOCK_DAMAGE} 点感电伤害并连起电流，没有邻近敌人时只电击命中的目标`,
    critDamage: 0,
    attackSpeed: MODULE_ATTACK_SPEED,
    shock: {
      chance: SHOCK_CHANCE,
      radius: SHOCK_RADIUS,
      damage: SHOCK_DAMAGE,
    },
  },
  multi: {
    id: 'multi',
    name: '多重箭',
    tag: 'MULTI',
    color: '#a3ff5c',
    description: `每 ${MULTI_SHOT_EVERY} 次开火，朝攻击方向左右各约 ${Math.round((MULTI_SHOT_SPREAD * 180) / Math.PI)}° 追加一支直线箭（固定 ${MULTI_SHOT_DAMAGE} 点伤害，箭矢不吃任何加成）`,
    critDamage: 0,
    attackSpeed: MODULE_ATTACK_SPEED,
    multiShot: {
      every: MULTI_SHOT_EVERY,
      spread: MULTI_SHOT_SPREAD,
      speed: MULTI_SHOT_SPEED,
      damage: MULTI_SHOT_DAMAGE,
      radius: MULTI_SHOT_RADIUS,
      life: MULTI_SHOT_LIFE,
    },
  },
  heavy: {
    id: 'heavy',
    name: '重弹模块',
    tag: 'SLUG',
    color: HEAVY_COLOR,
    description: `每 ${HEAVY_SHOT_EVERY} 次开火，随机让这一轮的一颗子弹伤害提升到 ${HEAVY_SHOT_DAMAGE} 点（子弹伤害已不低于 ${HEAVY_SHOT_DAMAGE} 时不生效；多弹丸武器随机挑一颗），重弹变大并带粉色光环`,
    critDamage: 0,
    attackSpeed: MODULE_ATTACK_SPEED,
    heavyShot: {
      every: HEAVY_SHOT_EVERY,
      damage: HEAVY_SHOT_DAMAGE,
    },
  },
  aoe: {
    id: 'aoe',
    name: '爆裂模块',
    tag: 'AOE',
    color: '#ffb454',
    description: `每次开火 ${Math.round(AOE_CHANCE * 100)}% 概率让一颗子弹携带爆裂；该子弹命中时在命中位置触发半径 ${AOE_RADIUS} 的圆形范围伤害；固定 ${AOE_DAMAGE} 点，不吃任何加成`,
    critDamage: 0,
    attackSpeed: MODULE_ATTACK_SPEED,
    aoe: {
      chance: AOE_CHANCE,
      radius: AOE_RADIUS,
      damage: AOE_DAMAGE,
    },
  },
  coop: {
    id: 'coop',
    name: '协同浮游炮',
    tag: 'COOP',
    color: '#7ef0d0',
    description: `1 架圆形浮游炮在附近，近停远追；每 ${COOP_EVERY} 轮攻击后的第一次子弹命中触发一次，发射一颗无加成子弹；仅限弹丸`,
    critDamage: 0,
    attackSpeed: MODULE_ATTACK_SPEED,
    coop: {
      every: COOP_EVERY,
      keepDistance: COOP_KEEP_DISTANCE,
      droneSpeed: COOP_DRONE_SPEED,
      bulletSpeed: COOP_BULLET_SPEED,
      damage: COOP_BULLET_DAMAGE,
      radius: COOP_BULLET_RADIUS,
      life: COOP_BULLET_LIFE,
    },
  },
  execute: {
    id: 'execute',
    name: '处决模块',
    tag: 'EXEC',
    color: '#ff5d6c',
    description: `暴击等级 +1，子弹命中后目标剩余血量低于该发伤害的 ${EXECUTE_HIT_MULTIPLIER} 倍就处决小怪（暴击后的伤害也算）；BOSS 放宽到 ${EXECUTE_BOSS_HIT_MULTIPLIER} 倍，但改为扣 ${Math.round(EXECUTE_BOSS_DAMAGE * 100)}% 最大生命（冷却 ${EXECUTE_COOLDOWN} 秒）`,
    critLevel: 1,
    critDamage: 0,
    execute: {
      hitMultiplier: EXECUTE_HIT_MULTIPLIER,
      bossHitMultiplier: EXECUTE_BOSS_HIT_MULTIPLIER,
      cooldown: EXECUTE_COOLDOWN,
      bossDamage: EXECUTE_BOSS_DAMAGE,
    },
  },
};

export const ALL_MODULES: ModuleId[] = [
  'crit',
  'scope',
  'execute',
  'dodge',
  'ember',
  'shock',
  'multi',
  'heavy',
  'coop',
  'aoe',
];

/** The dungeon and boss room start without a module; the test room picks one. */
export const DUNGEON_MODULE: ModuleId | null = null;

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

/** Crit chance and damage bonus for one weapon and module slot. */
export function critStats(
  weapon: WeaponSpec,
  module: ModuleId | null | undefined,
) {
  const spec = module ? MODULES[module] : null;
  const level = 1 + (spec?.critLevel ?? 0);
  return {
    level,
    chance: Math.min(1, weapon.critRate * level),
    bonus: BASE_CRIT_DAMAGE + (spec?.critDamage ?? 0),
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
    !weapon.partner &&
    // A second pull would restart a burst that is already paid for.
    !weapon.barrage
  );
}

/** Flat attack speed declared by this module, or 0 when it has none. */
export function moduleAttackSpeed(module: ModuleId | null | undefined) {
  return module ? (MODULES[module].attackSpeed ?? 0) : 0;
}

/** Setup copy with the flat module attack-speed line appended where relevant. */
export function moduleDescription(module: ModuleId | null | undefined) {
  if (!module) return '';
  const spec = MODULES[module];
  const speed = moduleAttackSpeed(module);
  return speed > 0
    ? `${spec.description}；攻速 +${Math.round(speed * 100)}%`
    : spec.description;
}

/** Circular-burst rules for the equipped module, or null. */
export function moduleAoe(module: ModuleId | null | undefined) {
  const spec = module ? MODULES[module] : null;
  return spec?.aoe ?? null;
}

/** Cooperative-funnel rules for the equipped module, or null. */
export function moduleCoop(module: ModuleId | null | undefined) {
  return module ? MODULES[module].coop ?? null : null;
}

/** Shock rules for the equipped module, or null. */
export function moduleShock(module: ModuleId | null | undefined) {
  return module ? MODULES[module].shock ?? null : null;
}

/** Multi-shot rules for the equipped module, or null. */
export function moduleMultiShot(module: ModuleId | null | undefined) {
  return module ? MODULES[module].multiShot ?? null : null;
}

/** Dodge double-shot rules for the equipped module, or null. */
export function moduleDoubleShot(module: ModuleId | null | undefined) {
  return module ? MODULES[module].doubleShot ?? null : null;
}

/** Execute rules for the equipped module, or null when it has none. */
export function moduleExecute(module: ModuleId | null | undefined) {
  return module ? MODULES[module].execute ?? null : null;
}

/** Heavy-round rules for the equipped module, or null. */
export function moduleHeavyShot(module: ModuleId | null | undefined) {
  return module ? MODULES[module].heavyShot ?? null : null;
}

/** Ember-ring rules for the equipped module, or null. */
export function moduleEmber(module: ModuleId | null | undefined) {
  return module ? MODULES[module].ember ?? null : null;
}

/**
 * Scope-style reach increase. It only applies to weapons that declare their
 * own `range`; guns with no range cap (laser, arc, dart, ...) stay untouched.
 */
export function moduleRangeBonus(module: ModuleId | null | undefined): number {
  return module ? (MODULES[module].rangeBonus ?? 0) : 0;
}
