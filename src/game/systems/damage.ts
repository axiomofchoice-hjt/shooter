/** Damage application, deaths, pickups and player hits. */

import { armorOf } from '../armors';
import {
  advanceCritPity,
  critChanceWithPity,
  critStats,
  MODULES,
  moduleAoe,
  moduleExecute,
} from '../modules';
import { PLAYER_COLOR } from '../core/config';
import type { Enemy, ShotRound, Turret } from '../core/entities';
import { rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { bossDefeated } from './boss';
import { spawnBurst } from './fx';
import { clearFunnels } from './funnels';
import { emitHud } from './hud';
import { resetInputState } from './input';
import { dropRoomReward } from './pickups';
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
 * The circular burst carried by one bullet of a firing. The damage is fixed
 * and applied through `plain`, so crit, execute and every other player
 * bonus stay out of it. It also cannot retrigger itself.
 */
export function triggerAoe(world: GameWorld, enemy: Enemy) {
  const aoe = moduleAoe(world.player.modules);
  if (!aoe) return;

  const x = enemy.x;
  const y = enemy.y;
  const color = MODULES.aoe.color;
  const radius = aoe.radius;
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
  forcedCrit?: boolean,
): boolean {
  // A corpse can be clipped by several effects in the same frame; only the
  // first hit that kills it may award the kill (and the room reward).
  if (enemy.dead) return false;
  // A round that names its gun (every bullet and direct attack, including the
  // off-hand drone's) crits on that gun's rate; the held gun is the fallback.
  // Bullets carry a fire-time result, so their hits reuse it; direct attacks
  // and area damage leave it undefined and roll here.
  const critInfo = critStats(
    WEAPONS[round?.weapon ?? world.player.weapon],
    world.player.modules,
  );
  let crit = false;
  if (!plain) {
    if (forcedCrit !== undefined) {
      // Bullets roll their crit once at fire; every hit reuses that result.
      crit = forcedCrit;
    } else {
      const player = world.player;
      const chance = critChanceWithPity(critInfo.chance, player.critBank);
      crit = Math.random() < chance;
      player.critBank = advanceCritPity(critInfo.chance, player.critBank, crit);
    }
  }
  const dealt = crit ? damage * (1 + critInfo.bonus) : damage;
  if (enemy.dummy) {
    damageDummy(world, enemy, dealt, hitX, hitY, quiet, crit);
    // The dummy never dies, but crit-driven effects still go off on it so the
    // practice target can show what a build does.
    if (crit && !plain) {
      const aoe = moduleAoe(world.player.modules);
      if (aoe) triggerAoe(world, enemy);
    }
    return crit;
  }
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
  // only finishes what it almost killed anyway. A boss is not exempt: its
  // window is twice as wide (6x) and a qualifying hit finishes it too. Every
  // qualifying hit triggers.
  const execute = moduleExecute(world.player.modules);
  if (!plain && execute && enemy.hp > 0) {
    const boss = enemy.kind === 'boss';
    const window =
      dealt * (boss ? execute.bossHitMultiplier : execute.hitMultiplier);
    if (enemy.hp < window) {
      enemy.hp = 0;
      world.floaters.push({
        x: enemy.x,
        y: enemy.y - enemy.radius - 10,
        text: '处决',
        color: '#ff5d6c',
        life: 0.8,
        maxLife: 0.8,
        size: 18,
      });
      spawnBurst(world, enemy.x, enemy.y, '#ff5d6c', 18, 220, 0.5);
      world.shake = Math.max(world.shake, boss ? 8 : 6);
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

  // Circular-burst module: every crit explodes where it lands. The burst is
  // plain damage, so it never rolls its own crit and cannot chain.
  if (crit && !plain) {
    const aoe = moduleAoe(world.player.modules);
    if (aoe) triggerAoe(world, enemy);
  }

  // Returned so a bullet can react to its own hit; fire-time crit-pierce
  // bullets are already armed, and this also covers the fallback path.
  return crit;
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
