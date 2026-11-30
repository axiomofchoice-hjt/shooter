import type { ArmorId } from './types';

export interface ArmorSpec {
  id: ArmorId;
  name: string;
  tag: string;
  color: string;
  /** Shield points this armor adds on top of the hull. */
  shield: number;
  /** Damage taken recharges nothing until this many seconds have passed. */
  regenDelay: number;
  /** Shield points restored per second once the delay is over. */
  regenRate: number;
  /**
   * Movement-direction guard. While the fire button is released, an arc sits
   * on the leading side of the hull — along the last travel direction, not the
   * aim direction — and erases hostile projectiles it touches. Standing still
   * keeps the last direction; moving swings the arc to the new one. It has no
   * steering or overheat.
   */
  guard?: {
    /** Distance of the arc from the hull centre, in world px. */
    radius: number;
    /** Half-angle of the arc, in radians. */
    halfAngle: number;
    /** Radial thickness used for hit tests and drawing. */
    width: number;
  };
  /**
   * Slow-field aura. It never erases anything: every hostile projectile
   * inside the radius keeps only `factor` of its normal speed, so incoming
   * fire crawls through the ring and gives the player time to step aside.
   * The field is centred on the hull and moves with it.
   */
  field?: {
    /** Radius of the aura, in world px. */
    radius: number;
    /** Speed a projectile keeps inside the field, as a 0..1 fraction. */
    factor: number;
  };
  /**
   * Overflow healing. A heal that would spill past the current max HP is
   * normally wasted; this armor banks part of the spill as extra max HP, so
   * a pickup grabbed at full health still makes the hull permanently bigger.
   */
  overheal?: {
    /** Share of the overflow that becomes extra max HP (0..1). */
    ratio: number;
  };
}

/**
 * The armor slot: exactly one armor can be equipped at a time (`Player.armor`
 * holds a single id). Each armor owns its shield pool and its own recharge
 * numbers, so tuning one never leaks into another.
 */
export const ARMORS: Record<ArmorId, ArmorSpec> = {
  shield: {
    id: 'shield',
    name: '护盾装甲',
    tag: 'SHIELD',
    color: '#7fd8ff',
    shield: 60,
    regenDelay: 2,
    regenRate: 7.5,
  },
  // Travel guard: no HP pool. The arc is up whenever the player is not
  // firing, holds the last movement direction when standing still, and swings
  // to the new direction when the player moves.
  guard: {
    id: 'guard',
    name: '行进装甲',
    tag: 'VANGUARD',
    color: '#ffb26b',
    shield: 0,
    regenDelay: 0,
    regenRate: 0,
    guard: {
      radius: 52,
      halfAngle: 0.55,
      width: 12,
    },
  },
  // No shield pool at all: the field only buys time. Melee enemies ignore it,
  // so it trades raw defence for reaction time against shooters.
  slowfield: {
    id: 'slowfield',
    name: '减速场装甲',
    tag: 'SLOWFIELD',
    color: '#b0a4ff',
    shield: 0,
    regenDelay: 0,
    regenRate: 0,
    field: {
      radius: 150,
      factor: 0.35,
    },
  },
  // No shield pool: every pickup at full health grows the hull instead. Slow
  // to come online, but the extra max HP is permanent for the run.
  overheal: {
    id: 'overheal',
    name: '溢流装甲',
    tag: 'OVERFLOW',
    color: '#8dffc0',
    shield: 0,
    regenDelay: 0,
    regenRate: 0,
    overheal: {
      ratio: 0.5,
    },
  },
};

export const ALL_ARMORS: ArmorId[] = ['shield', 'guard', 'slowfield', 'overheal'];

/** What a dungeon run wears. There is no armor cycle: one slot, one pick. */
export const DUNGEON_ARMOR: ArmorId = 'shield';

export function armorOf(id: ArmorId | undefined): ArmorSpec {
  return ARMORS[id ?? DUNGEON_ARMOR] ?? ARMORS[DUNGEON_ARMOR];
}
