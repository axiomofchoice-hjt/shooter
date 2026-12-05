/** Dungeon rooms, encounters, portal, test-room waves and the boss room. */

import {
  BOSS_COLOR,
  BOSS_HP,
  CLEAR_HEAL,
  FLOOR_HEAL,
  PLAYER_COLOR,
  PLAYER_SPEED,
  PLAYER_START_ANGLE,
  PORTAL_RADIUS,
  TEST_COLOR,
} from '../core/config';
import {
  COMBAT_ROOMS,
  PORTAL_ROOM,
  PORTAL_X,
  PORTAL_Y,
  ROOM_COUNT,
  START_ROOM,
  START_X,
  START_Y,
  isCombatRoom,
} from '../core/dungeon';
import { armorOf } from '../armors';
import type { Player } from '../core/entities';
import { TAU, clamp, dist, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { baseEffectLevel } from '../modules';
import type { EnemyKind } from '../types';
import { ENEMY_LABELS, isArenaMode } from '../types';
import { damageEnemy } from './damage';
import { spawnBurst } from './fx';
import { refreshShop, updateShop } from './shop';
import { clearFunnels } from './funnels';
import { emitHud } from './hud';
import { resetInputState } from './input';
import { pickSpawnPoint, spawnDummy, spawnEnemy, updateDummy } from './spawn';
import {
  buildDecorations,
  clampCamera,
  countCleared,
  resetCameraBias,
} from './world';

export function resetWorld(world: GameWorld) {
  world.player = createPlayer(world);
  world.camera.x = world.player.x;
  world.camera.y = world.player.y;
  resetCameraBias(world);
  resetCombatState(world);
  resetRunState(world);
  world.hudTimer = 0;
  resetInputState(world);
}

function createPlayer(world: GameWorld): Player {
  const armor = armorOf(world.armor);
  const arena = isArenaMode(world.mode);
  return {
    x: arena ? world.worldW / 2 : START_X,
    y: arena ? world.worldH / 2 : START_Y,
    vx: 0,
    vy: 0,
    knockX: 0,
    knockY: 0,
    radius: 17,
    hp: 100,
    maxHp: 100,
    armor: armor.id,
    modules: [...world.modules],
    dodgeShotWindow: 0,
    emberShotCount: 0,
    effectLevel: baseEffectLevel(world.modules),
    effectProcCount: 0,
    critBank: 0,
    pendingDoubleShot: 0,
    pendingDoubleWeapon: null,
    shield: armor.shield,
    shieldMax: armor.shield,
    shieldRegenTimer: 0,
    shieldFlash: 0,
    guardAngle: PLAYER_START_ANGLE,
    guardFlash: 0,
    guardUp: false,
    guardSound: 0,
    fieldCount: 0,
    healBonus: 0,
    speed: PLAYER_SPEED,
    angle: PLAYER_START_ANGLE,
    // A dodge before the player ever moves follows the starting facing (up).
    lastMoveX: Math.cos(PLAYER_START_ANGLE),
    lastMoveY: Math.sin(PLAYER_START_ANGLE),
    weaponCooldowns: [],
    weaponSlot: 0,
    invuln: 0,
    muzzle: 0,
    muzzleColor: PLAYER_COLOR,
    trailTimer: 0,
    dashTime: 0,
    dashDirX: 0,
    dashDirY: 0,
    weapon: arena ? (world.weaponPool[0] ?? 'pulse') : 'pulse',
    dead: false,
  };
}

/** Clear every projectile, effect and summon from the previous run. */
function resetCombatState(world: GameWorld) {
  world.enemies = [];
  world.dummy = null;
  world.dummyFloatTimer = 0;
  world.bullets = [];
  world.enemyBullets = [];
  world.shells = [];
  world.homings = [];
  world.enemyLasers = [];
  world.blasts = [];
  world.arcs = [];
  world.shockwaves = [];
  world.effectCopies = [];
  world.ramBlasts = [];
  world.stormDarts = [];
  world.mines = [];
  world.nextMineId = 1;
  world.bombers = [];
  world.bombs = [];
  world.fireRings = [];
  world.laserBeams = [];
  world.laserCharge = 0;
  world.volleyShots = 0;
  world.volleyFiring = false;
  world.turrets = [];
  world.nextTurretId = 1;
  clearFunnels(world);
  world.orbitAngle = 0;
  world.orbitRadius = 0;
  world.orbitExpand = 0;
  world.orbitActive = 0;
  world.barrageTime = 0;
  world.barrageTick = 0;
  world.particles = [];
  world.ghosts = [];
  world.dashGhostTimer = 0;
  world.dashRing.life = 0;
  world.dashTrail.life = 0;
  world.floaters = [];
  world.pickups = [];
  world.telegraphs = [];
  world.banner = null;
  world.boss = null;
  world.bossWindup = 0;
  world.bossAttackKind = 'radial';
  world.victoryTimer = 0;
}

/** Reset score, floor progress and screen-effect timers for a new run. */
function resetRunState(world: GameWorld) {
  world.score = 0;
  world.gold = 0;
  world.kills = 0;
  world.combo = 0;
  world.comboTimer = 0;
  world.floor = 1;
  world.roomIndex = 0;
  world.roomCleared = Array.from({ length: ROOM_COUNT }, () => false);
  world.shopRoom = null;
  world.shopStock = [];
  world.shopDenyTimer = 0;
  world.encounterActive = false;
  world.spawnQueue = [];
  world.spawnTimer = 0;
  world.elapsed = 0;
  world.shake = 0;
  world.hurtFlash = 0;
  world.healFlash = 0;
  world.killFlash = 0;
  world.autoTarget = null;
  world.dodgeCooldown = 0;
  world.bomberCooldown = 0;
  world.droneCooldown = 0;
  world.droneCycle = 0;
  world.interactTarget = null;
  world.interactDown = false;
  world.interactConsumed = false;
  world.flameTick = 0;
}

export function beginBossRoom(world: GameWorld) {
  world.spawnQueue = [];
  world.spawnTimer = 0;
  world.bossWindup = 0;
  world.bossAttackKind = 'radial';

  // Same opening as the original boss arena: the core waits just off centre
  // and gives the player a moment before its first attack.
  const x = world.worldW / 2 + 250;
  const y = world.worldH / 2;
  spawnEnemy(world, 'boss', x, y);
  const boss = world.enemies[world.enemies.length - 1];
  boss.hp = boss.maxHp = BOSS_HP;
  boss.attackTimer = 2.2;
  world.boss = boss;

  world.banner = {
    title: 'BOSS',
    sub: '压制核心 · 击破威胁',
    time: 2.2,
    duration: 2.2,
    color: BOSS_COLOR,
  };
  world.sfx.play('bossIntro');
  spawnBurst(world, x, y, BOSS_COLOR, 40, 320, 0.9);
  emitHud(world, true);
}

export function beginTestRoom(world: GameWorld) {
  world.spawnQueue = [];
  world.spawnTimer = 0;
  world.bossWindup = 0;
  world.boss = null;
  world.testWave = 0;
  world.testWaveTimer = 0;
  spawnTestWave(world);
  const roster = world.testEnemies.map((kind) => ENEMY_LABELS[kind]).join(' · ');
  world.banner = {
    title: 'TEST ROOM',
    sub:
      world.testEnemies.length <= 3
        ? `${roster} · 清空自动续波`
        : `测试场 · 已选 ${world.testEnemies.length} 种敌人 · 清空自动续波`,
    time: 2,
    duration: 2,
    color: TEST_COLOR,
  };
  world.sfx.play('wave');
  emitHud(world, true);
}

function spawnTestWave(world: GameWorld) {
  world.testWave += 1;
  // Wave 1 opens with two, then one more per wave up to a ceiling.
  const count = Math.min(6, world.testWave + 1);
  const cx = world.worldW / 2;
  const cy = world.worldH / 2;
  for (let i = 0; i < count; i++) {
    const angle = (TAU * i) / count + world.testWave * 0.45 + rand(-0.12, 0.12);
    const radius = 280 + rand(0, 90);
    // Round-robin the picked enemies so a wave always shows the mix.
    const kind = world.testEnemies[i % world.testEnemies.length];
    spawnEnemy(world,
      kind,
      clamp(cx + Math.cos(angle) * radius, 80, world.worldW - 80),
      clamp(cy + Math.sin(angle) * radius, 80, world.worldH - 80),
    );
  }
  world.testWaveTimer = 1.6;
  emitHud(world, true);
}

export function updateTestRoom(world: GameWorld, dt: number) {
  if (world.phase !== 'playing') return;
  if (world.enemies.some((enemy) => !enemy.dead)) {
    world.testWaveTimer = 1.6;
    return;
  }
  world.testWaveTimer -= dt;
  if (world.testWaveTimer <= 0) spawnTestWave(world);
}

// ------------------------------------------------------------- dungeon logic
// Every encounter should be fully on the floor within this many seconds. The
// per-enemy telegraph still plays in full (SPAWN_TELEGRAPH); only the gap
// between telegraphs shrinks, and that gap depends on the head count alone.
const SPAWN_WINDOW = 3;
const SPAWN_FIRST_DELAY = 0.2;
const SPAWN_TELEGRAPH = 0.65;

export function beginRun(world: GameWorld) {
  world.floor = 1;
  world.roomIndex = 0;
  world.roomCleared = Array.from({ length: ROOM_COUNT }, () => false);
  world.shopRoom = null;
  world.shopStock = [];
  world.shopDenyTimer = 0;
  world.encounterActive = false;
  world.spawnQueue = [];
  world.spawnTimer = 0;
  world.spawnInterval = 0;
  world.banner = {
    title: 'FLOOR 01',
    sub: '起始房 · 沿右侧闸门深入',
    time: 2.4,
    duration: 2.4,
    color: PLAYER_COLOR,
  };
  world.sfx.play('wave');
  spawnDummy(world);
  refreshShop(world);
  emitHud(world, true);
}

export function updateDungeon(world: GameWorld, dt: number) {
  updateShop(world, dt);
  if (world.roomIndex === START_ROOM) updateDummy(world, dt);
  if (world.encounterActive) {
    updateEncounter(world, dt);
  } else if (
    isCombatRoom(world.roomIndex) &&
    !world.roomCleared[world.roomIndex]
  ) {
    startEncounter(world, world.roomIndex);
  }
  updatePortal(world);
}

function startEncounter(world: GameWorld, room: number) {
  world.encounterActive = true;
  world.spawnQueue = buildEncounter(world.floor, room);
  world.spawnTimer = SPAWN_FIRST_DELAY;
  world.spawnInterval =
    (SPAWN_WINDOW - SPAWN_FIRST_DELAY - SPAWN_TELEGRAPH) /
    Math.max(1, world.spawnQueue.length - 1);
  world.telegraphs = [];
  world.banner = {
    title: `ROOM 0${room}`,
    sub:
      room === 1
        ? '敌对信号锁定 · 闸门闭合'
        : `第 ${world.floor} 层 · 战斗房 ${room}/3`,
    time: 1.9,
    duration: 1.9,
    color: '#ff5f7d',
  };
  world.sfx.play('wave');
  emitHud(world, true);
}

function buildEncounter(floor: number, room: number): EnemyKind[] {
  const count = Math.min(
    32,
    6 + (floor - 1) * 3 + room * 2 + Math.floor(Math.random() * 3),
  );
  const list: EnemyKind[] = [];
  const spitters = floor >= 2 || room >= 3;
  const tanks = floor >= 3 || (floor >= 2 && room >= 3);
  const splitters = floor >= 2 || room >= 3;
  const homings = floor >= 2 && room >= 2;
  const rings = floor >= 2 || room >= 2;
  const lancers = floor >= 2 && room >= 2;
  const bouncers = floor >= 2 && room >= 2;
  const scorchers = floor >= 3 || (floor >= 2 && room >= 3);
  for (let i = 0; i < count; i++) {
    let kind: EnemyKind = 'grunt';
    if (bouncers && i % 8 === 1) kind = 'bounce';
    else if (scorchers && i % 10 === 4) kind = 'scorch';
    else if (tanks && i % 7 === 3) kind = 'tank';
    else if (homings && i % 8 === 6) kind = 'homing';
    else if (splitters && i % 6 === 4) kind = 'splitter';
    else if (spitters && i % 5 === 2) kind = 'spitter';
    else if (rings && i % 6 === 5) kind = 'ring';
    else if (room >= 2 || floor >= 2 ? i % 3 === 1 : i % 5 === 3) kind = 'runner';
    list.push(kind);
  }
  if (spitters && !list.includes('spitter')) list[Math.min(2, list.length - 1)] = 'spitter';
  if (splitters && !list.includes('splitter')) {
    list[Math.min(3, list.length - 1)] = 'splitter';
  }
  if (homings && !list.includes('homing')) {
    list[Math.min(5, list.length - 1)] = 'homing';
  }
  if (tanks && !list.includes('tank')) list[Math.min(4, list.length - 1)] = 'tank';
  if (lancers && !list.includes('lancer')) {
    list[Math.min(6, list.length - 1)] = 'lancer';
  }
  if (bouncers && !list.includes('bounce')) {
    list[Math.min(7, list.length - 1)] = 'bounce';
  }
  if (scorchers && !list.includes('scorch')) {
    list[Math.min(8, list.length - 1)] = 'scorch';
  }

  // Shuffle so every room opens a little differently.
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function updateEncounter(world: GameWorld, dt: number) {
  world.spawnTimer -= dt;
  if (world.spawnQueue.length > 0 && world.spawnTimer <= 0) {
    const kind = world.spawnQueue.shift();
    if (kind) {
      const point = pickSpawnPoint(world);
      world.telegraphs.push({
        x: point.x,
        y: point.y,
        kind,
        timer: SPAWN_TELEGRAPH,
        duration: SPAWN_TELEGRAPH,
      });
    }
    world.spawnTimer = world.spawnInterval;
  }

  for (let i = world.telegraphs.length - 1; i >= 0; i--) {
    const telegraph = world.telegraphs[i];
    telegraph.timer -= dt;
    if (telegraph.timer <= 0) {
      spawnEnemy(world, telegraph.kind, telegraph.x, telegraph.y);
      world.telegraphs.splice(i, 1);
    }
  }

  if (
    world.spawnQueue.length === 0 &&
    world.telegraphs.length === 0 &&
    world.enemies.every((enemy) => enemy.dummy)
  ) {
    clearRoom(world);
  }
}

function clearRoom(world: GameWorld) {
  world.encounterActive = false;
  world.roomCleared[world.roomIndex] = true;
  const cleared = countCleared(world);
  const bonus = 80 + world.floor * 25 + world.roomIndex * 15;
  world.score += bonus;
  world.player.hp = Math.min(world.player.maxHp, world.player.hp + CLEAR_HEAL);
  world.healFlash = Math.max(world.healFlash, 0.45);
  const allCleared = cleared >= COMBAT_ROOMS.length;
  world.banner = {
    title: allCleared ? 'FLOOR CLEAR' : 'ROOM CLEAR',
    sub: allCleared
      ? `传送门已激活 · 房间奖励 +${bonus}`
      : `战斗房 ${cleared}/3 · 闸门开启 · +${bonus}`,
    time: 2.7,
    duration: 2.7,
    color: '#7dff9b',
  };
  world.sfx.play('clear');
  emitHud(world, true);
}

/**
 * Clear the current room on demand: drop this encounter's pending spawns, then
 * finish every live enemy. Kills still run through `damageEnemy`, so score,
 * combo, room rewards and the boss victory flow behave exactly as if the
 * player had killed them. The training dummy is indestructible and stays.
 */
export function clearCurrentRoom(world: GameWorld) {
  // Pausing freezes the run; a dev clear must not edit it behind the overlay.
  if (world.phase !== 'playing' || world.paused) return;
  const room = world.roomIndex;
  const clearingCombatRoom =
    world.mode === 'dungeon' && isCombatRoom(room) && !world.roomCleared[room];
  // F1 can be pressed during the spawn window, before the first enemy of the
  // room is on the floor. Keep one pending spawn so the encounter still has a
  // last kill that can drop the room reward at a normal spawn spot; the rest
  // of the queue is cancelled.
  const pending: EnemyKind[] = [
    ...world.telegraphs.map((telegraph) => telegraph.kind),
    ...world.spawnQueue,
  ];
  const rewardsBefore = world.pickups.length;
  // Empty the queue first: otherwise the last kill would not count as a room
  // clear and the reward drop (and gate opening) would have to wait for the
  // rest of the encounter to spawn.
  world.spawnQueue = [];
  world.telegraphs = [];
  for (const enemy of world.enemies) {
    if (enemy.dead || enemy.dummy) continue;
    damageEnemy(
      world,
      enemy,
      Math.max(1, enemy.hp + 1),
      enemy.x,
      enemy.y,
      true,
      undefined,
      true,
    );
  }
  if (!clearingCombatRoom) return;
  // Nothing alive produced the room reward: settle the encounter with one
  // random queued enemy as the final kill, so the reward drops where it would
  // have fallen naturally.
  if (world.pickups.length === rewardsBefore && pending.length > 0) {
    const kind = pending[Math.floor(Math.random() * pending.length)];
    const point = pickSpawnPoint(world);
    spawnEnemy(world, kind, point.x, point.y);
    const lastKill = world.enemies[world.enemies.length - 1];
    if (lastKill) {
      damageEnemy(
        world,
        lastKill,
        Math.max(1, lastKill.hp + 1),
        lastKill.x,
        lastKill.y,
        true,
        undefined,
        true,
      );
    }
  }
  // Finish the room right here instead of waiting for the next encounter tick,
  // so a second F1 press cannot hand out another reward.
  clearRoom(world);
}

function updatePortal(world: GameWorld) {
  if (countCleared(world) < COMBAT_ROOMS.length) return;
  if (world.roomIndex !== PORTAL_ROOM) return;
  const reach = PORTAL_RADIUS + world.player.radius;
  if (dist(world.player.x, world.player.y, PORTAL_X, PORTAL_Y) <= reach) {
    nextFloor(world);
  }
}

function nextFloor(world: GameWorld) {
  world.floor += 1;
  world.roomCleared = Array.from({ length: ROOM_COUNT }, () => false);
  world.roomIndex = 0;
  world.encounterActive = false;
  world.spawnQueue = [];
  world.spawnInterval = 0;
  world.telegraphs = [];
  world.enemies = [];
  world.dummy = null;
  world.dummyFloatTimer = 0;
  world.enemyBullets = [];
  world.shells = [];
  world.homings = [];
  world.enemyLasers = [];
  world.blasts = [];
  world.arcs = [];
  world.shockwaves = [];
  world.effectCopies = [];
  world.ramBlasts = [];
  world.stormDarts = [];
  world.mines = [];
  world.bombers = [];
  world.bombs = [];
  world.fireRings = [];
  world.laserBeams = [];
  world.laserCharge = 0;
  world.turrets = [];
  clearFunnels(world);
  world.orbitActive = 0;
  world.orbitExpand = 0;
  world.bullets = [];
  world.pickups = [];
  world.player.x = START_X;
  world.player.y = START_Y;
  world.player.invuln = 1.2;
  // Nothing from the previous floor should linger at the old coordinates.
  world.ghosts = [];
  world.dashTrail.life = 0;
  world.dashRing.life = 0;
  world.player.hp = Math.min(world.player.maxHp, world.player.hp + FLOOR_HEAL);
  world.camera.x = world.player.x;
  world.camera.y = world.player.y;
  resetCameraBias(world);
  clampCamera(world);
  world.score += 150 * world.floor;
  world.healFlash = 1;
  spawnBurst(world, world.player.x, world.player.y, '#c08bff', 42, 300, 0.9);
  world.banner = {
    title: `FLOOR ${String(world.floor).padStart(2, '0')}`,
    sub: `传送完成 · 装甲修复 +${FLOOR_HEAL}`,
    time: 2.4,
    duration: 2.4,
    color: '#c08bff',
  };
  buildDecorations(world);
  refreshShop(world);
  // Every floor's start room gets its own practice dummy.
  spawnDummy(world);
  world.sfx.play('clear');
  emitHud(world, true);
}
