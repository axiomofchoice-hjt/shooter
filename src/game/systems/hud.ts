/** Builds the HUD snapshot for React. */

import { DODGE_COOLDOWN } from '../core/config';
import { roomKindAt } from '../core/dungeon';
import { clamp } from '../core/math';
import type { GameWorld } from '../core/world';
import type { EnemyKind, HudSnapshot, TestEnemyKind } from '../types';
import { countCleared, portalUnlocked } from './world';
import { critChanceWithPity, critStats, effectChanceAtLevel } from '../modules';
import { WEAPONS } from '../weapons';

// ------------------------------------------------------------------ helpers
export function emitHud(world: GameWorld, force = false) {
  if (!force && world.hudTimer > 0) return;
  const crit = critStats(WEAPONS[world.player.weapon], world.player.modules);
  const boss = world.boss;
  const bossHp = boss ? Math.max(0, Math.ceil(boss.hp)) : 0;
  // Test-room roster: one pass over the live enemies, then read the counts in
  // the configured order so the HUD names exactly what the player picked.
  const testRoster: { kind: TestEnemyKind; count: number }[] = [];
  if (world.mode === 'test') {
    const counts = new Map<EnemyKind, number>();
    for (const enemy of world.enemies) {
      if (enemy.dead || enemy.kind === 'boss') continue;
      counts.set(enemy.kind, (counts.get(enemy.kind) ?? 0) + 1);
    }
    for (const kind of world.testEnemies) {
      const count = counts.get(kind) ?? 0;
      if (count > 0) testRoster.push({ kind, count });
    }
  }
  const hud: HudSnapshot = {
    mode: world.mode,
    weapon: world.player.weapon,
    hp: Math.ceil(world.player.hp),
    maxHp: world.player.maxHp,
    shield: Math.ceil(world.player.shield),
    shieldMax: world.player.shieldMax,
    armor: world.player.armor,
    modules: world.player.modules,
    activeModule: world.player.activeModule,
    activeCharges: world.player.activeCharges,
    activeCooldown: world.player.activeCooldown,
    interact: world.interactTarget
      ? {
          action: world.interactTarget.action,
          label: world.interactTarget.label,
        }
      : null,
    offhand: (() => {
      const pool = world.weaponPool;
      if (pool.length < 2) return null;
      const other = world.player.weaponSlot === 0 ? 1 : 0;
      return pool[other] ?? null;
    })(),
    critChance: critChanceWithPity(crit.chance, world.player.critBank),
    critLevel: crit.level,
    critMult: 1 + crit.bonus,
    effectLevel: world.player.effectLevel,
    effectChance: effectChanceAtLevel(
      WEAPONS[world.player.weapon].effectChance,
      world.player.effectLevel,
    ),
    dodgeWindow: world.player.dodgeShotWindow,
    guardUp: world.player.guardUp,
    slowCount: world.player.fieldCount,
    maxHpBonus: world.player.healBonus,
    score: world.score,
    floor: world.floor,
    room: world.roomIndex,
    roomKind: roomKindAt(world.roomIndex),
    roomsCleared: countCleared(world),
    enemiesRemaining:
      world.enemies.length +
      world.telegraphs.length +
      world.spawnQueue.length -
      (world.dummy && !world.dummy.dead ? 1 : 0),
    encounterActive: world.encounterActive,
    portalActive: portalUnlocked(world),
    combo: world.combo,
    comboTime: world.comboTimer,
    kills: world.kills,
    gold: world.gold,
    shopRoom: world.shopRoom,
    shopRemaining: world.shopStock.filter((item) => !item.sold).length,
    muted: world.sfx.muted,
    dodgeCooldown: clamp(world.dodgeCooldown / DODGE_COOLDOWN, 0, 1),
    bossHp,
    bossMaxHp: boss?.maxHp ?? 0,
    bossPhase: boss && boss.hp <= boss.maxHp * 0.5 ? 2 : 1,
    wave: world.testWave,
    testRoster,
    weaponCount: world.weaponPool.length,
    fps: world.fps,
  };
  world.callbacks.onHud(hud);
}
