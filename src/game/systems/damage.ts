/** Damage application, deaths, pickups and player hits. */

import { armorOf } from '../armors';
import {
  advanceCritPity,
  areaRadiusScale,
  critChanceWithPity,
  critStats,
  MODULES,
  moduleAoe,
  moduleCoop,
  moduleEmber,
  moduleExecute,
} from '../modules';
import { PLAYER_COLOR } from '../core/config';
import type { Enemy, ShotRound, Turret } from '../core/entities';
import { rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { bossDefeated } from './boss';
import { spawnBurst } from './fx';
import { clearFunnels } from './funnels';
import { fireCoopShot } from './coopModule';
import { emitHud } from './hud';
import { resetInputState } from './input';
import { dropRoomReward } from './pickups';
import { spawnEmberRing } from './hazards';
import { WEAPONS } from '../weapons';
import { countCleared } from './world';

/**
 * Incoming player damage: the armor shield eats it first, and only the
 * overflow reaches the hull. Any hit (even a fully absorbed one) restarts the
 * shield recharge delay, so hiding behind the bubble is not free.
 */
export function playerHit(world: GameWorld, damage: number) {
  const player = world.player;
  if (player.dead || player.invuln > 0) return;
  const armor = armorOf(player.armor);
  const absorbed = Math.min(player.shield, damage);
  if (absorbed > 0) {
    player.shield -= absorbed;
    player.shieldFlash = 1;
    spawnBurst(world, player.x, player.y, armor.color, 14, 200, 0.4);
    world.floaters.push({
      x: player.x,
      y: player.y - 46,
      text: `-${Math.round(absorbed * 10) / 10}`,
      color: armor.color,
      life: 0.8,
      maxLife: 0.8,
      size: 15,
    });
    world.sfx.play('shield');
  }
  damage = Math.max(0, damage - absorbed);
  player.shieldRegenTimer = armor.regenDelay;
  player.invuln = 0.95;
  world.combo = 0;
  world.comboTimer = 0;

  if (damage <= 0) {
    // The bubble took all of it: no hull flash, just a lighter shake.
    world.shake = Math.max(world.shake, 5);
    emitHud(world, true);
    return;
  }

  player.hp -= damage;
  world.hurtFlash = 1;
  world.shake = Math.max(world.shake, 12);
  world.sfx.play('hurt');
  spawnBurst(world, player.x, player.y, '#ff4d7d', 18, 220, 0.5);
  world.floaters.push({
    x: player.x,
    y: player.y - 30,
    text: `-${damage}`,
    color: '#ff6f91',
    life: 0.8,
    maxLife: 0.8,
    size: 18,
  });

  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = true;
    world.phase = 'gameover';
    resetInputState(world);
    world.shake = 24;
    spawnBurst(world, player.x, player.y, PLAYER_COLOR, 70, 420, 1.1);
    spawnBurst(world, player.x, player.y, '#ffffff', 26, 260, 0.8);
    world.enemyBullets = [];
    world.shells = [];
    world.homings = [];
    world.enemyLasers = [];
    world.blasts = [];
    world.arcs = [];
    world.shockwaves = [];
    world.ramBlasts = [];
    world.stormDarts = [];
    world.mines = [];
    world.bombers = [];
    world.bombs = [];
    world.fireRings = [];
    world.laserBeams = [];
    world.laserCharge = 0;
    clearFunnels(world);
    world.sfx.play('death');
    emitHud(world, true);
    world.callbacks.onGameOver(
      {
        mode: world.mode,
        score: world.score,
        kills: world.kills,
        time: world.elapsed,
        floor: world.floor,
        roomsCleared: countCleared(world),
        gold: world.gold,
        wave: world.testWave,
      },
      false,
    );
  } else {
    emitHud(world, true);
  }
}

export function damageTurret(world: GameWorld, turret: Turret, damage: number) {
  turret.hp -= damage;
  turret.hitFlash = 0.1;
  spawnBurst(world, turret.x, turret.y, turret.color, 4, 110, 0.25);
  if (turret.hp > 0) return;
  if (turret.partner) {
    world.partnerRespawn =
      WEAPONS[world.player.weapon].partner?.respawnTime ?? 6;
  }
  const index = world.turrets.indexOf(turret);
  if (index >= 0) world.turrets.splice(index, 1);
  spawnBurst(world, turret.x, turret.y, turret.color, 16, 220, 0.45);
  spawnBurst(world, turret.x, turret.y, '#ffffff', 8, 160, 0.3);
  world.shake = Math.max(world.shake, 3);
}

function killShake(enemy: Enemy) {
  if (enemy.kind === 'boss') return 20;
  if (enemy.kind === 'tank') return 7;
  return 3.2;
}

function killBurstCount(enemy: Enemy) {
  if (enemy.kind === 'boss') return 60;
  if (enemy.kind === 'tank') return 34;
  return 18;
}

/**
 * The cooperative funnel answers the armed hit: every Nth projectile-firing
 * attack charges it, and the first real projectile hit after that calls the
 * drone.
 * Later pellets in the same hit are already past the cleared charge, and
 * blast-only damage does not call this.
 */
export function triggerCoopAnswer(
  world: GameWorld,
  enemy: Enemy,
  round?: ShotRound,
  plain = false,
) {
  if (plain || enemy.dummy || !round || round.bulletRound === false) return;
  if (!world.player.coopCharged) return;
  if (!moduleCoop(world.player.module)) return;
  world.player.coopCharged = false;
  fireCoopShot(world, enemy);
}

/**
 * The circular burst carried by one bullet of a firing. The damage is fixed
 * and applied through `plain`, so crit, execute, range and every other player
 * bonus stay out of it. It also cannot retrigger itself.
 */
export function triggerAoe(world: GameWorld, enemy: Enemy) {
  const aoe = moduleAoe(world.player.module);
  if (!aoe) return;
  if (enemy.dummy) return;

  const x = enemy.x;
  const y = enemy.y;
  const color = MODULES.aoe.color;
  const radius = aoe.radius * areaRadiusScale(world.player.module);
  world.shockwaves.push({
    x,
    y,
    maxRadius: radius * 1.12,
    life: 0.36,
    maxLife: 0.36,
    color,
  });
  world.shake = Math.max(world.shake, 3.4);
  world.sfx.play('blast');
  spawnBurst(world, x, y, color, 10, 190, 0.4);
  spawnBurst(world, x, y, '#ffffff', 4, 120, 0.25);

  for (const other of world.enemies) {
    if (other.dead) continue;
    if (Math.hypot(other.x - x, other.y - y) > radius + other.radius) {
      continue;
    }
    damageEnemy(
      world,
      other,
      aoe.damage,
      other.x,
      other.y,
      true,
      undefined,
      true,
    );
  }
}

export function damageEnemy(
  world: GameWorld,
  enemy: Enemy,
  damage: number,
  hitX: number,
  hitY: number,
  quiet = false,
  round?: ShotRound,
  plain = false,
) {
  // A corpse can be clipped by several effects in the same frame; only the
  // first hit that kills it may award the kill (and the room reward).
  if (enemy.dead) return;
  const critInfo = critStats(WEAPONS[world.player.weapon], world.player.module);
  let crit = false;
  if (!plain) {
    const player = world.player;
    const chance = critChanceWithPity(critInfo.chance, player.critBank);
    crit = Math.random() < chance;
    player.critBank = advanceCritPity(critInfo.chance, player.critBank, crit);
  }
  const dealt = crit ? damage * (1 + critInfo.bonus) : damage;
  // Ember module: a crit leaves a burning ring where it landed. The ring is
  // sized from this hit's damage (so heavier and doubled crits burn wider),
  // and the shared cooldown keeps a fast gun from carpeting the floor.
  // Module effects come in `plain`, so their own damage never drops a ring.
  if (!plain && crit) {
    const ember = moduleEmber(world.player.module);
    if (ember && world.player.emberCooldown <= 0) {
      world.player.emberCooldown = ember.cooldown;
      spawnEmberRing(world, hitX, hitY, dealt, ember);
    }
  }
  if (enemy.dummy) {
    damageDummy(world, enemy, dealt, hitX, hitY, quiet, crit);
    return;
  }
  triggerCoopAnswer(world, enemy, round, plain);
  enemy.hp -= dealt;
  enemy.hitFlash = 0.09;
  if (!quiet) {
    spawnBurst(world, hitX, hitY, enemy.color, 5, 130, 0.28);
    world.sfx.play('hit');
  }
  if (crit && !quiet) {
    // Crits get their own gold number so a burst of normal hits cannot hide
    // them; the normal hit sound stays the same to avoid audio spam.
    world.floaters.push({
      x: hitX,
      y: hitY - 12,
      text: `暴击 ${Math.round(dealt)}`,
      color: '#ffd166',
      life: 0.7,
      maxLife: 0.7,
      size: 16,
    });
    spawnBurst(world, hitX, hitY, '#ffd166', 7, 160, 0.3);
    world.shake = Math.max(world.shake, 2);
  }

  // Execute: the window is measured in hits, not in the target's max HP. A
  // hit that leaves a minion below `3x` its own damage finishes it, so heavy
  // single shots can close out bigger targets while a stream of small ones
  // only finishes what it almost killed anyway. A boss is never instant-killed;
  // its window is twice as wide (6x) and the trigger chips a small percentage
  // of its max HP instead. One execution or boss chip per 1.5s, shared.
  const execute = moduleExecute(world.player.module);
  if (!plain && execute && enemy.hp > 0 && world.player.executeCooldown <= 0) {
    const boss = enemy.kind === 'boss';
    const window =
      dealt * (boss ? execute.bossHitMultiplier : execute.hitMultiplier);
    if (enemy.hp < window) {
      const chip = boss ? enemy.maxHp * execute.bossDamage : 0;
      if (boss) enemy.hp -= chip;
      else enemy.hp = 0;
      world.player.executeCooldown = execute.cooldown;
      world.floaters.push({
        x: enemy.x,
        y: enemy.y - enemy.radius - 10,
        text: boss ? `处决 -${Math.round(chip)}` : '处决',
        color: '#ff5d6c',
        life: 0.8,
        maxLife: 0.8,
        size: 18,
      });
      spawnBurst(world, enemy.x, enemy.y, '#ff5d6c', 18, 220, 0.5);
      world.shake = Math.max(world.shake, boss ? 4 : 6);
    }
  }

  if (enemy.hp <= 0) {
    enemy.dead = true;
    // Missiles already in the air keep their locked target; they get the
    // death spot as their final waypoint and never pick a new enemy.
    for (const bullet of world.bullets) {
      const missile = bullet.missile;
      if (missile && !missile.dead && missile.targetId === enemy.id) {
        missile.dead = true;
        missile.x = enemy.x;
        missile.y = enemy.y;
      }
    }
    world.kills += 1;
    world.combo += 1;
    world.comboTimer = 3;
    const multiplier = 1 + Math.min(20, world.combo - 1) * 0.1;
    const points = Math.round(enemy.score * multiplier);
    world.score += points;
    world.killFlash = Math.max(world.killFlash, 0.35);
    world.shake = Math.max(world.shake, killShake(enemy));
    world.sfx.play('kill');
    spawnBurst(
      world,
      enemy.x,
      enemy.y,
      enemy.color,
      killBurstCount(enemy),
      250,
      0.65,
    );
    spawnBurst(world, enemy.x, enemy.y, '#ffffff', 5, 160, 0.35);
    world.floaters.push({
      x: enemy.x,
      y: enemy.y - enemy.radius - 4,
      text: `+${points}`,
      color: enemy.color,
      life: 0.9,
      maxLife: 0.9,
      size: 15,
    });
    if (enemy.kind === 'boss') {
      bossDefeated(world, enemy);
    } else if (endsCombatRoom(world, enemy)) {
      // The last enemy of a combat room drops the room reward where it fell.
      dropRoomReward(world, enemy.x, enemy.y);
    }
  }
}

/**
 * True when this kill finishes the encounter: no other enemy is still alive,
 * nothing is waiting in the spawn queue and no telegraph is about to release.
 * Only dungeon combat rooms hand out a room reward.
 */
function endsCombatRoom(world: GameWorld, enemy: Enemy) {
  if (world.mode !== 'dungeon' || !world.encounterActive) return false;
  if (world.spawnQueue.length > 0 || world.telegraphs.length > 0) return false;
  return !world.enemies.some(
    (other) => other !== enemy && !other.dead && !other.dummy,
  );
}

/**
 * Training dummy: an indestructible practice target. Hits still flash, burst
 * and print damage numbers, but it never loses health, never dies, never
 * awards kills, score or combo, and never drops loot.
 */
function damageDummy(
  world: GameWorld,
  enemy: Enemy,
  damage: number,
  hitX: number,
  hitY: number,
  quiet: boolean,
  crit: boolean,
) {
  if (enemy.dead) return;
  enemy.hitFlash = 0.09;
  if (!quiet) {
    spawnBurst(world, hitX, hitY, enemy.color, 5, 130, 0.28);
    world.sfx.play('hit');
  }
  if (world.dummyFloatTimer <= 0) {
    world.dummyFloatTimer = 0.12;
    world.floaters.push({
      x: enemy.x + rand(-10, 10),
      y: enemy.y + enemy.radius + 18,
      text: `${damage >= 10 ? Math.round(damage) : damage.toFixed(1)}${crit ? '!' : ''}`,
      color: crit ? '#ffd166' : '#ffe6c0',
      life: crit ? 0.7 : 0.55,
      maxLife: crit ? 0.7 : 0.55,
      size: crit ? 16 : 12,
    });
  }
}
