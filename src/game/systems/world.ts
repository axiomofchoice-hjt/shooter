/** Camera, room geometry, decorations and targeting helpers. */

import {
  CAMERA,
  ROOM_SIZE,
  TRAVEL_SPEED_SCALE,
  VIEW_MAX_ZOOM,
  VIEW_MIN_ZOOM,
  VIEW_WORLD_H,
  WALL_PAD,
} from '../core/config';
import { COMBAT_ROOMS, ROOMS, roomRect } from '../core/dungeon';
import type { Enemy, FloorMark } from '../core/entities';
import { TAU, clamp, dist, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { isArenaMode } from '../types';

export function resetCameraBias(world: GameWorld) {
  world.cameraBiasX = 0;
  world.cameraBiasY = 0;
  world.cameraLeadX = 0;
  world.cameraLeadY = 0;
}

export function updateCamera(world: GameWorld, dt: number) {
  const player = world.player;
  const stepDt = Math.min(dt, 0.05);
  const bossFight =
    world.mode === 'boss' && !!world.boss && !world.boss.dead;

  // Combat mode: every living enemy within range contributes one equal vote
  // to the centroid. The framing target is the midpoint of the player and
  // that centroid; the movement lead is dropped.
  let count = 0;
  let sumX = 0;
  let sumY = 0;
  if (!bossFight) {
    for (const enemy of world.enemies) {
      if (enemy.dead || enemy.dummy) continue;
      if (
        dist(player.x, player.y, enemy.x, enemy.y) > CAMERA.combatRange
      ) {
        continue;
      }
      sumX += enemy.x;
      sumY += enemy.y;
      count += 1;
    }
  }
  const inCombat = count > 0;

  // No enemy in range: look ahead in the movement direction. The lead grows
  // with speed up to a cap, and is itself eased so a direction change does
  // not snap the frame.
  const speed = Math.hypot(player.vx, player.vy);
  let desiredLeadX = 0;
  let desiredLeadY = 0;
  if (!inCombat && speed > 1) {
    const lead = Math.min(CAMERA.maxLead, speed * CAMERA.leadTime);
    desiredLeadX = (player.vx / speed) * lead;
    desiredLeadY = (player.vy / speed) * lead;
  }
  const leadK = 1 - Math.exp(-CAMERA.leadRate * stepDt);
  world.cameraLeadX += (desiredLeadX - world.cameraLeadX) * leadK;
  world.cameraLeadY += (desiredLeadY - world.cameraLeadY) * leadK;

  // In combat the offset is half-way from the player toward the centroid, so
  // the target is their midpoint. It is eased separately to keep centroid
  // changes (especially a kill) from snapping the frame.
  let desiredBiasX = 0;
  let desiredBiasY = 0;
  if (inCombat) {
    desiredBiasX = (sumX / count - player.x) * 0.5;
    desiredBiasY = (sumY / count - player.y) * 0.5;
  }
  const biasK = 1 - Math.exp(-CAMERA.biasRate * stepDt);
  world.cameraBiasX += (desiredBiasX - world.cameraBiasX) * biasK;
  world.cameraBiasY += (desiredBiasY - world.cameraBiasY) * biasK;

  let targetX = player.x + world.cameraLeadX + world.cameraBiasX;
  let targetY = player.y + world.cameraLeadY + world.cameraBiasY;

  if (bossFight && world.boss) {
    targetX += (world.boss.x - targetX) * 0.28;
    targetY += (world.boss.y - targetY) * 0.28;
  }

  // Ease toward the target. Out of combat, feed the player's own step forward
  // so the camera actually reaches the look-ahead point instead of trailing
  // behind it. In combat movement must not influence the framing, so that
  // term is disabled. Step time is capped only so a long frame cannot turn
  // the follow into a teleport.
  const k = 1 - Math.exp(-CAMERA.followRate * stepDt);
  const feedForward = inCombat ? 0 : 1;
  world.camera.x +=
    (targetX - world.camera.x) * k + player.vx * stepDt * feedForward;
  world.camera.y +=
    (targetY - world.camera.y) * k + player.vy * stepDt * feedForward;
  clampCamera(world);
}

export function updateZoom(world: GameWorld) {
  const maxZoom = isArenaMode(world.mode) ? 1.08 : VIEW_MAX_ZOOM;
  // Height sets the scale (same slice of world everywhere), the width term
  // keeps the whole room on screen on narrower viewports.
  world.zoom = clamp(
    Math.min(world.height / VIEW_WORLD_H, world.width / ROOM_SIZE),
    VIEW_MIN_ZOOM,
    maxZoom,
  );
  clampCamera(world);
}

export function clampCamera(world: GameWorld) {
  // Keep the camera near the dungeon, but do not stop at the outer wall: the
  // player can see the void beyond the start room's left edge. The generous
  // pad is only a runaway guard, not a framing limit.
  world.camera.x = clamp(
    world.camera.x,
    -CAMERA.outsidePad,
    world.worldW + CAMERA.outsidePad,
  );
  world.camera.y = clamp(
    world.camera.y,
    -CAMERA.outsidePad,
    world.worldH + CAMERA.outsidePad,
  );
}

export function countCleared(world: GameWorld) {
  let cleared = 0;
  for (const room of COMBAT_ROOMS) {
    if (world.roomCleared[room]) cleared += 1;
  }
  return cleared;
}

/** The portal wakes up once every combat room on the main line is cleared. */
export function portalUnlocked(world: GameWorld) {
  return countCleared(world) >= COMBAT_ROOMS.length;
}

/**
 * A fight seals every door in the floor until the encounter is cleared. Out of
 * combat every edge with a neighbouring room is passable, including the doors
 * into the empty special rooms.
 */
export function isDoorOpen(world: GameWorld) {
  return !world.encounterActive;
}

/** The hull's current walk speed: 1.5x out of combat, base speed otherwise. */
export function playerMoveSpeed(world: GameWorld) {
  const base = world.player.speed;
  return world.mode === 'dungeon' && !world.encounterActive
    ? base * TRAVEL_SPEED_SCALE
    : base;
}

export interface RoomBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function roomBounds(world: GameWorld): RoomBounds {
  // The arena modes use a single 1000×1000 world at the origin, not a room
  // from the dungeon grid.
  if (isArenaMode(world.mode)) {
    return {
      left: WALL_PAD,
      right: world.worldW - WALL_PAD,
      top: WALL_PAD,
      bottom: world.worldH - WALL_PAD,
    };
  }
  const rect = roomRect(world.roomIndex);
  return {
    left: rect.left + WALL_PAD,
    right: rect.right - WALL_PAD,
    top: rect.top + WALL_PAD,
    bottom: rect.bottom - WALL_PAD,
  };
}

export function outOfRoom(world: GameWorld, x: number, y: number, pad: number) {
  const bounds = roomBounds(world);
  return (
    x < bounds.left - pad ||
    x > bounds.right + pad ||
    y < bounds.top - pad ||
    y > bounds.bottom + pad
  );
}

/** True while a salvage bolt is still flying; only one can be out at a time. */
export function recycleBoltInFlight(world: GameWorld) {
  for (const bullet of world.bullets) {
    if (bullet.recycle) return true;
  }
  return false;
}

export function findNearestEnemy(
  world: GameWorld,
  x: number,
  y: number,
  maxDistance: number,
  visibleOnly = false,
): Enemy | null {
  let nearest: Enemy | null = null;
  let nearestDist = maxDistance;
  const viewHalfW = world.width / (2 * world.zoom) + 30;
  const viewHalfH = world.height / (2 * world.zoom) + 30;
  const bounds = roomBounds(world);
  for (const enemy of world.enemies) {
    if (enemy.dead) continue;
    // Static room props (the training dummy) can stay visible in a previous
    // room; only current-room enemies are valid targets.
    if (
      enemy.x < bounds.left ||
      enemy.x > bounds.right ||
      enemy.y < bounds.top ||
      enemy.y > bounds.bottom
    ) {
      continue;
    }
    if (
      visibleOnly &&
      (Math.abs(enemy.x - world.camera.x) > viewHalfW ||
        Math.abs(enemy.y - world.camera.y) > viewHalfH)
    ) {
      continue;
    }
    const d = dist(x, y, enemy.x, enemy.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = enemy;
    }
  }
  return nearest;
}

export function resize(world: GameWorld) {
  const rect = world.canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (
    Math.abs(world.width - width) < 0.5 &&
    Math.abs(world.height - height) < 0.5 &&
    world.dpr === dpr
  ) {
    return;
  }
  world.width = width;
  world.height = height;
  world.dpr = dpr;
  world.canvas.width = Math.round(width * dpr);
  world.canvas.height = Math.round(height * dpr);
  updateZoom(world);

  const bg = world.ctx.createRadialGradient(
    width * 0.5,
    height * 0.44,
    0,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78,
  );
  bg.addColorStop(0, '#0a1626');
  bg.addColorStop(0.55, '#060c16');
  bg.addColorStop(1, '#03060b');
  world.bgGradient = bg;

  const danger = world.ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.32,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );
  danger.addColorStop(0, 'rgba(255, 20, 60, 0)');
  danger.addColorStop(1, 'rgba(255, 20, 60, 1)');
  world.dangerGlow = danger;
}

export function buildDecorations(world: GameWorld) {
  const arena = isArenaMode(world.mode);
  const rects = arena
    ? [{ left: 0, top: 0, right: world.worldW, bottom: world.worldH }]
    : ROOMS.map((room) => roomRect(room.id));
  const debris = arena ? 90 : 26;

  world.decorations = [];
  for (const rect of rects) {
    for (let i = 0; i < debris; i++) {
      world.decorations.push({
        x: rand(rect.left + 70, rect.right - 70),
        y: rand(rect.top + 70, rect.bottom - 70),
        size: rand(1, 3.4),
        alpha: rand(0.06, 0.28),
        phase: rand(0, TAU),
      });
    }
  }

  world.floorMarks = [];
  const kinds: FloorMark['kind'][] = ['ring', 'cross', 'diamond'];
  for (const rect of rects) {
    for (let i = 0; i < 9; i++) {
      world.floorMarks.push({
        x: rand(rect.left + 120, rect.right - 120),
        y: rand(rect.top + 120, rect.bottom - 120),
        radius: rand(28, 120),
        rotation: rand(0, TAU),
        alpha: rand(0.025, 0.075),
        kind: kinds[i % kinds.length],
      });
    }
  }

  world.motes = [];
  for (let i = 0; i < 26; i++) {
    world.motes.push({
      x: Math.random(),
      y: Math.random(),
      size: rand(0.7, 2.1),
      drift: rand(1.5, 8),
      phase: rand(0, TAU),
      color: i % 7 === 0 ? '#ff7d9e' : '#8feaff',
    });
  }
}
