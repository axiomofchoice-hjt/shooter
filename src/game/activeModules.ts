import type { ActiveModuleId } from './types';

/**
 * Carpet bombing payload. The plane runs along the player→lock line and drops
 * bombs that blast enemies and leave burning rings on the floor.
 */
export interface CarpetSpec {
  /** Seconds between the call-in and the plane entering the room. */
  callIn: number;
  /** Plane speed across the room, in world px/s. */
  planeSpeed: number;
  /** How far outside the room the run starts and ends. */
  margin: number;
  /** Seconds between bomb drops. */
  dropInterval: number;
  /** Half-width of the carpet band, in world px. */
  spread: number;
  /** Seconds from drop to impact. */
  fuse: number;
  blastRadius: number;
  blastDamage: number;
  /** Burning ring left at each impact. */
  ringRadius: number;
  ringLife: number;
  ringTickInterval: number;
  ringTickDamage: number;
}

/**
 * An active module lives in its own single slot and grants one button-driven
 * ability. Unlike the passive modules in `modules.ts`, it is not a stat layer:
 * it does nothing until the player presses its key.
 *
 * A module is limited either by per-run charges (repair) or by a cooldown
 * (carpet bombing); the two are never mixed on one module.
 */
export interface ActiveModuleSpec {
  id: ActiveModuleId;
  name: string;
  tag: string;
  color: string;
  description: string;
  /** Short label for the touch button. */
  short: string;
  /** Uses per run. Charge modules spend one per press and stay at 0. */
  charges?: number;
  /** Seconds between uses. Cooldown modules can be reused forever. */
  cooldown?: number;
  /** Carpet bombing payload (only the carpet module has one). */
  carpet?: CarpetSpec;
}

/** Uses the repair module carries at the start of a run. */
export const ACTIVE_MODULE_CHARGES = 2;

/** Seconds between carpet bombing call-ins. */
export const CARPET_COOLDOWN = 6.5;

export const ACTIVE_MODULES: Record<ActiveModuleId, ActiveModuleSpec> = {
  repair: {
    id: 'repair',
    name: '应急修复模块',
    tag: 'REPAIR',
    color: '#7dff9b',
    short: '修复',
    description: `主动：立刻回满舰体血量（HP）；整局限用 ${ACTIVE_MODULE_CHARGES} 次，用完后模块仍在并显示 0`,
    charges: ACTIVE_MODULE_CHARGES,
  },
  carpet: {
    id: 'carpet',
    name: '地毯轰炸模块',
    tag: 'CARPET',
    color: '#ff9f1c',
    short: '轰炸',
    description: `主动：沿瞄准方向呼叫轰炸机横穿房间，投下炸弹并留下火圈；冷却 ${CARPET_COOLDOWN} 秒`,
    cooldown: CARPET_COOLDOWN,
    carpet: {
      callIn: 0.55,
      planeSpeed: 540,
      margin: 170,
      dropInterval: 0.22,
      spread: 40,
      fuse: 0.16,
      blastRadius: 95,
      blastDamage: 8,
      ringRadius: 80,
      ringLife: 3,
      ringTickInterval: 0.5,
      ringTickDamage: 2.5,
    },
  },
};

export const ALL_ACTIVE_MODULES: ActiveModuleId[] = ['repair', 'carpet'];

/** The dungeon and boss room do not hand out an active module yet. */
export const DUNGEON_ACTIVE_MODULE: ActiveModuleId | null = null;
