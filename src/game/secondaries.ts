/** Secondary weapons: fire alongside the main gun on the same trigger. */

import type { SecondaryId } from './types';

export interface SecondarySpec {
  id: SecondaryId;
  name: string;
  tag: string;
  color: string;
  description: string;
  /** Base seconds between shots; effect levels shorten it. */
  cooldown: number;
  /** Fixed damage per shot, applied as `plain` (no crit or execute). */
  damage: number;
  /** Projectile speed, radius and lifetime. */
  speed: number;
  radius: number;
  life: number;
  /** Multi-shot: angle of each side arrow off the aim line. */
  spread: number;
  /** Coop escort: how far it trails the player and how fast it closes. */
  keepDistance: number;
  droneSpeed: number;
}

export const SECONDARIES: Record<SecondaryId, SecondarySpec> = {
  multi: {
    id: 'multi',
    name: '多重箭',
    tag: 'MULTI',
    color: '#a3ff5c',
    description:
      '副武器：与主武器同时开火，朝瞄准方向左右各约 10° 发射一支固定 3 点伤害的直线箭；箭矢不吃暴击、处决、射程等任何加成',
    cooldown: 0.5,
    damage: 3,
    speed: 950,
    radius: 3,
    life: 0.9,
    spread: 0.18,
    keepDistance: 0,
    droneSpeed: 0,
  },
  coop: {
    id: 'coop',
    name: '协同浮游炮',
    tag: 'COOP',
    color: '#7ef0d0',
    description:
      '副武器：身边跟随一架浮游炮，与主武器同时开火时向最近的敌人发射一颗固定 1 点伤害的子弹；子弹不吃暴击、处决等任何加成',
    cooldown: 0.7,
    damage: 1,
    speed: 1000,
    radius: 3,
    life: 1.4,
    spread: 0,
    keepDistance: 64,
    droneSpeed: 340,
  },
};

export const ALL_SECONDARIES: SecondaryId[] = ['multi', 'coop'];

/** The dungeon starts without a secondary; the test room can pick one. */
export const DUNGEON_SECONDARY: SecondaryId | null = null;
