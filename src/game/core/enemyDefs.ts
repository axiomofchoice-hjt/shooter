/** Enemy stats, attack definitions and behaviour tables. */

import type { EnemyKind } from '../types';
import {
  BOSS_COLOR,
  BOSS_CONTACT_DAMAGE,
  BOSS_HP,
  BOSS_RADIUS,
  BOSS_SCORE,
  BOUNCE_COLOR,
  ENEMY_LASER_COLOR,
  HOMING_COLOR,
  RING_COLOR,
  SCORCH_COLOR,
  SCORCH_RING_COUNT,
  TEST_COLOR,
} from './config';

interface EnemyDef {
  radius: number;
  hp: number;
  speed: number;
  damage: number;
  score: number;
  color: string;
}

export type EnemyAction = 'move' | 'attack' | 'idle';
export const ENEMY_ACTIONS: EnemyAction[] = ['move', 'attack', 'idle', 'idle'];

export type AttackPhase = 'windup' | 'active' | 'recover';

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: { radius: 16, hp: 4, speed: 86, damage: 12, score: 10, color: '#ff4d7d' },
  runner: { radius: 12, hp: 3, speed: 154, damage: 8, score: 15, color: '#ffc857' },
  tank: { radius: 26, hp: 16, speed: 52, damage: 22, score: 35, color: '#b48cff' },
  spitter: { radius: 16, hp: 6, speed: 66, damage: 10, score: 25, color: '#7dff9b' },
  splitter: { radius: 18, hp: 9, speed: 62, damage: 10, score: 30, color: TEST_COLOR },
  homing: { radius: 17, hp: 10, speed: 64, damage: 10, score: 35, color: HOMING_COLOR },
  ring: { radius: 14, hp: 5, speed: 74, damage: 8, score: 20, color: RING_COLOR },
  lancer: { radius: 15, hp: 8, speed: 70, damage: 10, score: 30, color: ENEMY_LASER_COLOR },
  bounce: { radius: 14.5, hp: 7, speed: 70, damage: 8, score: 25, color: BOUNCE_COLOR },
  scorch: { radius: 16, hp: 9, speed: 62, damage: 8, score: 30, color: SCORCH_COLOR },
  boss: {
    radius: BOSS_RADIUS,
    hp: BOSS_HP,
    speed: 60,
    damage: BOSS_CONTACT_DAMAGE,
    score: BOSS_SCORE,
    color: BOSS_COLOR,
  },
};

export interface EnemyAttackDef {
  /**
   * sweep = a line segment spinning once around the enemy, shot = direct
   * bullets, shell = one lobbed projectile that splits into a ring,
   * homing = missiles that chase for a while and then fly straight,
   * ring = one full circle of bullets fired at independent random angles,
   * laser = one charged beam locked along the aim line,
   * bounce = a three-shot fan whose bullets ricochet off walls twice,
   * scorch = three burning zones laid along the line to the target.
   */
  mode: 'sweep' | 'shot' | 'shell' | 'homing' | 'ring' | 'laser' | 'bounce' | 'scorch';
  /** 前摇: telegraph before the hit lands. */
  windup: number;
  /** 判定: sweep duration / burst window. */
  active: number;
  /** 后摇: recovery before the next action. */
  recovery: number;
  /** Blade length, or max firing range for shots. */
  reach: number;
  damage: number;
  shots: number;
  interval: number;
}

interface EnemyBehaviorDef {
  /** Preferred distance to the player: melee hugs, ranged keeps its space. */
  range: number;
  /** Deliberately slow shuffle speed (px/s) for the straight-line hops. */
  moveSpeed: number;
  attack: EnemyAttackDef;
}

export const ENEMY_BEHAVIOR: Record<EnemyKind, EnemyBehaviorDef> = {
  grunt: {
    range: 105,
    moveSpeed: 70,
    attack: {
      mode: 'sweep',
      windup: 0.55,
      active: 0.5,
      recovery: 0.4,
      reach: 120,
      damage: 12,
      shots: 1,
      interval: 0,
    },
  },
  runner: {
    range: 85,
    moveSpeed: 112,
    attack: {
      mode: 'sweep',
      windup: 0.32,
      active: 0.36,
      recovery: 0.26,
      reach: 96,
      damage: 8,
      shots: 1,
      interval: 0,
    },
  },
  tank: {
    range: 138,
    moveSpeed: 46,
    attack: {
      mode: 'sweep',
      windup: 0.85,
      active: 0.9,
      recovery: 0.6,
      reach: 172,
      damage: 22,
      shots: 1,
      interval: 0,
    },
  },
  spitter: {
    range: 430,
    moveSpeed: 60,
    attack: {
      mode: 'shot',
      windup: 0.6,
      active: 0.52,
      recovery: 0.45,
      reach: 640,
      damage: 9,
      shots: 3,
      interval: 0.18,
    },
  },
  splitter: {
    range: 400,
    moveSpeed: 62,
    attack: {
      mode: 'shell',
      windup: 0.75,
      active: 0.12,
      recovery: 0.6,
      reach: 900,
      damage: 12,
      shots: 1,
      interval: 0,
    },
  },
  homing: {
    range: 460,
    moveSpeed: 60,
    attack: {
      mode: 'homing',
      windup: 0.8,
      active: 0.5,
      recovery: 0.7,
      reach: 900,
      damage: 10,
      shots: 2,
      interval: 0.34,
    },
  },
  ring: {
    range: 340,
    moveSpeed: 74,
    attack: {
      mode: 'ring',
      windup: 0.62,
      active: 0.16,
      recovery: 0.6,
      reach: 900,
      damage: 8,
      shots: 1,
      interval: 0,
    },
  },
  lancer: {
    range: 380,
    moveSpeed: 70,
    attack: {
      mode: 'laser',
      windup: 0.85,
      active: 0.36,
      recovery: 0.7,
      reach: 900,
      damage: 13,
      shots: 1,
      interval: 0,
    },
  },
  bounce: {
    range: 400,
    moveSpeed: 68,
    attack: {
      mode: 'bounce',
      windup: 0.6,
      active: 0.14,
      recovery: 0.55,
      reach: 900,
      damage: 8,
      shots: 3,
      interval: 0,
    },
  },
  scorch: {
    range: 360,
    moveSpeed: 62,
    attack: {
      mode: 'scorch',
      windup: 0.8,
      active: 0.2,
      recovery: 0.65,
      reach: 420,
      damage: 5,
      shots: SCORCH_RING_COUNT,
      interval: 0,
    },
  },
  // The boss keeps its own scripted pattern; this entry is only a fallback.
  boss: {
    range: 300,
    moveSpeed: 60,
    attack: {
      mode: 'sweep',
      windup: 0.6,
      active: 0.5,
      recovery: 0.4,
      reach: 120,
      damage: BOSS_CONTACT_DAMAGE,
      shots: 1,
      interval: 0,
    },
  },
};
