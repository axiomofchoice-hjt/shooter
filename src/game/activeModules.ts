import type { ActiveModuleId } from './types';

/**
 * An active module lives in its own single slot and grants one button-driven
 * ability. Unlike the passive modules in `modules.ts`, it is not a stat layer:
 * it does nothing until the player presses its key, and it carries a limited
 * number of uses per run.
 */
export interface ActiveModuleSpec {
  id: ActiveModuleId;
  name: string;
  tag: string;
  color: string;
  description: string;
}

/** Uses an active module carries at the start of a run. */
export const ACTIVE_MODULE_CHARGES = 2;

export const ACTIVE_MODULES: Record<ActiveModuleId, ActiveModuleSpec> = {
  repair: {
    id: 'repair',
    name: '应急修复模块',
    tag: 'REPAIR',
    color: '#7dff9b',
    description: `主动：立刻回满舰体血量（HP）；整局限用 ${ACTIVE_MODULE_CHARGES} 次，用完后模块仍在并显示 0`,
  },
};

export const ALL_ACTIVE_MODULES: ActiveModuleId[] = ['repair'];

/** The dungeon and boss room do not hand out an active module yet. */
export const DUNGEON_ACTIVE_MODULE: ActiveModuleId | null = null;
