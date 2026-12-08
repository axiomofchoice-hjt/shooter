/** Floor, walls, doors and room labels. */

import {
  DOOR_HALF,
  PLAYER_COLOR,
  WALL_PAD,
  WALL_THICK,
} from '../core/config';
import {
  NEIGHBOURS,
  ROOMS,
  isCurrentOrAdjacent,
  roomRect,
  type DoorDef,
  type RoomDef,
  type RoomRect,
} from '../core/dungeon';
import { TAU, withAlpha } from '../core/math';
import type { GameWorld } from '../core/world';
import { isArenaMode } from '../types';
import { isDoorOpen } from '../systems/world';
import { glow, roomAccent, roomBaseColor } from './shared';

/**
 * The dark gradient behind the world. The floor covers the view almost all
 * the time, so only the strips that fall outside the world are painted —
 * filling the whole canvas here was the most expensive pass of the frame on
 * high-DPI screens.
 */
export function drawBackdrop(world: GameWorld, width: number, height: number) {
  const ctx = world.ctx;
  const halfW = width / (2 * world.zoom);
  const halfH = height / (2 * world.zoom);
  // Screen shake reveals a few pixels of previously painted frame, so shrink
  // the world rect by the shake before deciding a strip is unnecessary. With
  // reduced motion the camera never moves, so there is nothing extra to pad.
  const pad = Math.ceil(world.reducedMotion ? 0 : world.shake) + 2;
  const viewLeft = world.camera.x - halfW;
  const viewRight = world.camera.x + halfW;
  const viewTop = world.camera.y - halfH;
  const viewBottom = world.camera.y + halfH;
  const leftIn = Math.max(viewLeft, pad);
  const rightIn = Math.min(viewRight, world.worldW - pad);
  const topIn = Math.max(viewTop, pad);
  const bottomIn = Math.min(viewBottom, world.worldH - pad);

  ctx.fillStyle = world.bgGradient ?? '#04070d';
  if (leftIn >= rightIn || topIn >= bottomIn) {
    ctx.fillRect(0, 0, width, height);
    return;
  }

  const leftPx = (leftIn - viewLeft) * world.zoom;
  const rightPx = (rightIn - viewLeft) * world.zoom;
  const topPx = (topIn - viewTop) * world.zoom;
  const bottomPx = (bottomIn - viewTop) * world.zoom;
  if (topPx > 0) ctx.fillRect(0, 0, width, topPx);
  if (bottomPx < height) ctx.fillRect(0, bottomPx, width, height - bottomPx);
  if (leftPx > 0) ctx.fillRect(0, topPx, leftPx, Math.max(0, bottomPx - topPx));
  if (rightPx < width) {
    ctx.fillRect(rightPx, topPx, width - rightPx, Math.max(0, bottomPx - topPx));
  }
}

interface SceneView {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function viewBounds(world: GameWorld): SceneView {
  const halfW = world.width / (2 * world.zoom);
  const halfH = world.height / (2 * world.zoom);
  return {
    left: world.camera.x - halfW,
    right: world.camera.x + halfW,
    top: world.camera.y - halfH,
    bottom: world.camera.y + halfH,
  };
}

function intersects(rect: RoomRect, view: SceneView) {
  return !(
    rect.right < view.left - 80 ||
    rect.left > view.right + 80 ||
    rect.bottom < view.top - 80 ||
    rect.top > view.bottom + 80
  );
}

export function drawFloor(world: GameWorld) {
  const view = viewBounds(world);
  drawWorldBase(world, view);

  if (isArenaMode(world.mode)) {
    const rect = { left: 0, top: 0, right: world.worldW, bottom: world.worldH };
    drawRoomFloor(world, ROOMS[0], rect, view);
  } else {
    for (const room of ROOMS) {
      // Only the room the player is in and its direct neighbours belong to
      // the scene; a room one door further stays unrendered.
      if (!isCurrentOrAdjacent(world.roomIndex, room.id)) continue;
      const rect = roomRect(room.id);
      if (!intersects(rect, view)) continue;
      drawRoomFloor(world, room, rect, view);
    }
  }
  drawWalls(world, view);
}

/**
 * Paints the part of the world under the camera with the wall colour. Rooms
 * and wall bands draw on top; empty grid cells (no room defined) stay as solid
 * wall, which is exactly what they are.
 */
function drawWorldBase(world: GameWorld, view: SceneView) {
  const left = Math.max(view.left, 0);
  const right = Math.min(view.right, world.worldW);
  const top = Math.max(view.top, 0);
  const bottom = Math.min(view.bottom, world.worldH);
  if (right <= left || bottom <= top) return;
  const ctx = world.ctx;
  ctx.fillStyle = '#0b141d';
  ctx.fillRect(left, top, right - left, bottom - top);
}

function drawRoomFloor(
  world: GameWorld,
  room: RoomDef,
  rect: RoomRect,
  view: SceneView,
) {
  const ctx = world.ctx;
  const accent = roomAccent(world, room.id);
  const inset = WALL_PAD;
  const x = rect.left + inset;
  const y = rect.top + inset;
  const w = rect.right - rect.left - WALL_THICK;
  const h = rect.bottom - rect.top - WALL_THICK;

  ctx.fillStyle = roomBaseColor(world, room.id);
  ctx.fillRect(x, y, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  drawFloorGrid(world, rect, accent, view, inset);
  drawShopMark(world, room, rect, accent);
  drawFloorMarks(world, rect, accent, view, inset);
  drawDebris(world, rect, view, inset);

  ctx.restore();
  drawRoomLabel(world, room, rect, accent);
}

/** Grid: one path per alpha instead of one stroke per line, so a room costs
 * two strokes no matter how many lines are on screen. */
function drawFloorGrid(
  world: GameWorld,
  rect: RoomRect,
  accent: string,
  view: SceneView,
  inset: number,
) {
  const ctx = world.ctx;
  const left = rect.left + inset;
  const top = rect.top + inset;
  const right = rect.right - inset;
  const bottom = rect.bottom - inset;
  const step = 80;

  ctx.lineWidth = 1 / world.zoom;
  ctx.strokeStyle = withAlpha(accent, 0.04);
  ctx.beginPath();
  for (let x = left + step; x < right; x += step) {
    if (x < view.left - step || x > view.right + step) continue;
    if ((x - rect.left) % 400 === 0) continue;
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = top + step; y < bottom; y += step) {
    if (y < view.top - step || y > view.bottom + step) continue;
    if ((y - rect.top) % 400 === 0) continue;
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.stroke();

  ctx.strokeStyle = withAlpha(accent, 0.1);
  ctx.beginPath();
  for (let x = left + step; x < right; x += step) {
    if (x < view.left - step || x > view.right + step) continue;
    if ((x - rect.left) % 400 !== 0) continue;
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
  }
  for (let y = top + step; y < bottom; y += step) {
    if (y < view.top - step || y > view.bottom + step) continue;
    if ((y - rect.top) % 400 !== 0) continue;
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
  }
  ctx.stroke();
}

/** Faint shop mark etched into the floor; ordinary rooms have no floor text. */
function drawShopMark(
  world: GameWorld,
  room: RoomDef,
  rect: RoomRect,
  accent: string,
) {
  if (isArenaMode(world.mode) || world.shopRoom !== room.id) return;
  const ctx = world.ctx;
  ctx.globalAlpha = 0.045;
  ctx.fillStyle = accent;
  ctx.font = '900 300px "Arial Narrow", "DIN Condensed", ui-sans-serif, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    '¥',
    (rect.left + rect.right) / 2,
    (rect.top + rect.bottom) / 2 + 8,
  );
  ctx.globalAlpha = 1;
}

function drawRoomLabel(
  world: GameWorld,
  room: RoomDef,
  rect: RoomRect,
  accent: string,
) {
  if (isArenaMode(world.mode)) return;
  const shop = world.shopRoom === room.id;
  const ctx = world.ctx;
  const x = (rect.left + rect.right) / 2;
  const y = rect.top + WALL_PAD + 34;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = withAlpha(accent, 0.75);
  ctx.fillText(
    shop ? 'SHOP · 商店' : `${room.code} · ${room.cn}`,
    x,
    y,
  );
  ctx.strokeStyle = withAlpha(accent, 0.28);
  ctx.lineWidth = 1.2 / world.zoom;
  const line = 92;
  ctx.beginPath();
  ctx.moveTo(x - line, y + 16);
  ctx.lineTo(x - 14, y + 16);
  ctx.moveTo(x + 14, y + 16);
  ctx.lineTo(x + line, y + 16);
  ctx.stroke();
  ctx.restore();
}

function drawFloorMarks(
  world: GameWorld,
  rect: RoomRect,
  accent: string,
  view: SceneView,
  inset: number,
) {
  const ctx = world.ctx;
  for (const mark of world.floorMarks) {
    if (
      mark.x < rect.left + inset ||
      mark.x > rect.right - inset ||
      mark.y < rect.top + inset ||
      mark.y > rect.bottom - inset
    ) {
      continue;
    }
    if (
      mark.x + mark.radius < view.left ||
      mark.x - mark.radius > view.right ||
      mark.y + mark.radius < view.top ||
      mark.y - mark.radius > view.bottom
    ) {
      continue;
    }
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.rotation);
    ctx.strokeStyle = withAlpha(accent, mark.alpha);
    ctx.lineWidth = 1.2 / world.zoom;
    ctx.beginPath();
    if (mark.kind === 'ring') {
      ctx.arc(0, 0, mark.radius, 0, TAU);
    } else if (mark.kind === 'cross') {
      ctx.moveTo(-mark.radius, 0);
      ctx.lineTo(mark.radius, 0);
      ctx.moveTo(0, -mark.radius);
      ctx.lineTo(0, mark.radius);
    } else {
      ctx.moveTo(0, -mark.radius);
      ctx.lineTo(mark.radius, 0);
      ctx.lineTo(0, mark.radius);
      ctx.lineTo(-mark.radius, 0);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();
  }
}

/** Sparse debris / stars. Their per-mote twinkle is quantised into a few alpha
 * buckets so a room costs a handful of fills instead of ~30. */
function drawDebris(
  world: GameWorld,
  rect: RoomRect,
  view: SceneView,
  inset: number,
) {
  const ctx = world.ctx;
  const left = rect.left + inset;
  const right = rect.right - inset;
  const top = rect.top + inset;
  const bottom = rect.bottom - inset;
  const bucketStep = 0.045;
  const buckets = 6;
  for (let bucket = 1; bucket <= buckets; bucket++) {
    const alpha = bucket * bucketStep;
    let any = false;
    ctx.beginPath();
    for (const decoration of world.decorations) {
      if (
        decoration.x < left ||
        decoration.x > right ||
        decoration.y < top ||
        decoration.y > bottom
      ) {
        continue;
      }
      if (decoration.x < view.left - 8 || decoration.x > view.right + 8) continue;
      if (decoration.y < view.top - 8 || decoration.y > view.bottom + 8) continue;
      const twinkle =
        0.55 + Math.sin(world.ambientTime * 0.8 + decoration.phase) * 0.35;
      const value = decoration.alpha * twinkle;
      const index = Math.min(buckets, Math.max(1, Math.round(value / bucketStep)));
      if (index !== bucket) continue;
      const size = decoration.size / world.zoom + 0.7;
      ctx.rect(decoration.x, decoration.y, size, size);
      any = true;
    }
    if (!any) continue;
    ctx.fillStyle = `rgba(126, 213, 232, ${alpha.toFixed(3)})`;
    ctx.fill();
  }
}

function drawWallSegment(
  world: GameWorld,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  if (w <= 0 || h <= 0) return;
  const ctx = world.ctx;
  ctx.fillStyle = '#0b141d';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(140, 210, 230, 0.16)';
  ctx.lineWidth = 1 / world.zoom;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = 'rgba(95, 246, 255, 0.07)';
  ctx.beginPath();
  if (h >= w) {
    for (let lineY = y + 60; lineY < y + h - 10; lineY += 80) {
      ctx.moveTo(x + 6, lineY);
      ctx.lineTo(x + w - 6, lineY);
    }
  } else {
    for (let lineX = x + 60; lineX < x + w - 10; lineX += 80) {
      ctx.moveTo(lineX, y + 6);
      ctx.lineTo(lineX, y + h - 6);
    }
  }
  ctx.stroke();
}

function drawWalls(world: GameWorld, view: SceneView) {
  drawOuterFrame(world);
  if (world.mode !== 'dungeon') return;

  // Each room owns its right and bottom edges. Its left/top edge is left to
  // the neighbour when that neighbour is rendered too; at the 3×3 boundary
  // (neighbour outside the visible set) this room draws it itself, so the
  // neighbourhood never loses the wall/door on its outer side.
  for (const room of ROOMS) {
    if (!isCurrentOrAdjacent(world.roomIndex, room.id)) continue;
    const rect = roomRect(room.id);
    const exits = NEIGHBOURS[room.id] ?? {};
    const leftInView =
      exits.left !== undefined &&
      isCurrentOrAdjacent(world.roomIndex, exits.left.room.id);
    if (!leftInView) {
      drawVWall(
        world,
        rect.left,
        rect.top,
        rect.bottom,
        exits.left?.door ?? null,
        view,
      );
    }
    drawVWall(world, rect.right, rect.top, rect.bottom, exits.right?.door ?? null, view);
    const upInView =
      exits.up !== undefined &&
      isCurrentOrAdjacent(world.roomIndex, exits.up.room.id);
    if (!upInView) {
      drawHWall(
        world,
        rect.top,
        rect.left,
        rect.right,
        exits.up?.door ?? null,
        view,
      );
    }
    drawHWall(world, rect.bottom, rect.left, rect.right, exits.down?.door ?? null, view);
  }
}

function drawVWall(
  world: GameWorld,
  x: number,
  y0: number,
  y1: number,
  door: DoorDef | null,
  view: SceneView,
) {
  if (x + WALL_PAD < view.left || x - WALL_PAD > view.right) return;
  if (y1 < view.top || y0 > view.bottom) return;
  const left = x - WALL_PAD;
  if (!door) {
    drawWallSegment(world, left, y0, WALL_THICK, y1 - y0);
    return;
  }
  const top = door.y - DOOR_HALF;
  const bottom = door.y + DOOR_HALF;
  drawWallSegment(world, left, y0, WALL_THICK, Math.max(0, top - y0));
  drawWallSegment(world, left, bottom, WALL_THICK, Math.max(0, y1 - bottom));
  drawDoor(world, door);
}

function drawHWall(
  world: GameWorld,
  y: number,
  x0: number,
  x1: number,
  door: DoorDef | null,
  view: SceneView,
) {
  if (y + WALL_PAD < view.top || y - WALL_PAD > view.bottom) return;
  if (x1 < view.left || x0 > view.right) return;
  const top = y - WALL_PAD;
  if (!door) {
    drawWallSegment(world, x0, top, x1 - x0, WALL_THICK);
    return;
  }
  const left = door.x - DOOR_HALF;
  const right = door.x + DOOR_HALF;
  drawWallSegment(world, x0, top, Math.max(0, left - x0), WALL_THICK);
  drawWallSegment(world, right, top, Math.max(0, x1 - right), WALL_THICK);
  drawDoor(world, door);
}

function drawOuterFrame(world: GameWorld) {
  const ctx = world.ctx;
  ctx.fillStyle = '#0b141d';
  ctx.beginPath();
  ctx.rect(0, 0, world.worldW, WALL_PAD);
  ctx.rect(0, world.worldH - WALL_PAD, world.worldW, WALL_PAD);
  ctx.rect(0, 0, WALL_PAD, world.worldH);
  ctx.rect(world.worldW - WALL_PAD, 0, WALL_PAD, world.worldH);
  ctx.fill();

  ctx.strokeStyle = 'rgba(120, 200, 220, 0.3)';
  ctx.lineWidth = 2 / world.zoom;
  ctx.strokeRect(
    WALL_PAD,
    WALL_PAD,
    world.worldW - WALL_THICK,
    world.worldH - WALL_THICK,
  );

  const bracket = 58;
  const corners: Array<[number, number, number, number]> = [
    [WALL_PAD, WALL_PAD, 1, 1],
    [world.worldW - WALL_PAD, WALL_PAD, -1, 1],
    [WALL_PAD, world.worldH - WALL_PAD, 1, -1],
    [world.worldW - WALL_PAD, world.worldH - WALL_PAD, -1, -1],
  ];
  ctx.strokeStyle = 'rgba(95, 246, 255, 0.6)';
  ctx.lineWidth = 4 / world.zoom;
  for (const [x, y, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + bracket * sx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + bracket * sy);
    ctx.stroke();
  }
}

/**
 * One gate, drawn around the origin with its long axis on y. Horizontal walls
 * rotate the whole gate a quarter turn so the same art serves both doorways.
 */
function drawDoor(world: GameWorld, door: DoorDef) {
  const ctx = world.ctx;
  const open = isDoorOpen(world);
  const top = -DOOR_HALF;
  const bottom = DOOR_HALF;
  const pulse = 0.5 + Math.sin(world.ambientTime * 6.5) * 0.2;

  ctx.save();
  ctx.translate(door.x, door.y);
  if (door.axis === 'h') ctx.rotate(Math.PI / 2);

  // The gate sits inside the wall band, which no room fill covers. It needs
  // an opaque base: the field below is translucent and would otherwise stack
  // on top of the previous frame's pixels.
  ctx.fillStyle = '#03060b';
  ctx.fillRect(-WALL_PAD, top, WALL_THICK, DOOR_HALF * 2);

  // Door posts
  ctx.fillStyle = '#16232f';
  ctx.fillRect(-WALL_PAD - 7, top - 16, WALL_THICK + 14, 16);
  ctx.fillRect(-WALL_PAD - 7, bottom, WALL_THICK + 14, 16);

  if (!open) {
    const field = ctx.createLinearGradient(-WALL_PAD, 0, WALL_PAD, 0);
    field.addColorStop(0, 'rgba(255, 77, 125, 0.04)');
    field.addColorStop(0.5, `rgba(255, 77, 125, ${0.18 + pulse * 0.16})`);
    field.addColorStop(1, 'rgba(255, 77, 125, 0.04)');
    ctx.fillStyle = field;
    ctx.fillRect(-WALL_PAD + 5, top, WALL_THICK - 10, DOOR_HALF * 2);

    ctx.strokeStyle = `rgba(255, 128, 152, ${0.3 * pulse})`;
    ctx.lineWidth = 1.4 / world.zoom;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const y = top + ((world.ambientTime * 46 + i * 44) % (DOOR_HALF * 2));
      ctx.moveTo(-WALL_PAD + 6, y);
      ctx.lineTo(WALL_PAD - 6, y);
    }
    ctx.stroke();

    // Lock glyph in the middle of the field.
    ctx.strokeStyle = `rgba(255, 190, 205, ${0.5 + pulse * 0.2})`;
    ctx.lineWidth = 2 / world.zoom;
    ctx.beginPath();
    ctx.arc(0, 0, 13, Math.PI, TAU);
    ctx.stroke();
    ctx.strokeRect(-14, 0, 28, 20);
  } else {
    ctx.strokeStyle = 'rgba(95, 246, 255, 0.32)';
    ctx.lineWidth = 1.6 / world.zoom;
    ctx.beginPath();
    ctx.moveTo(-WALL_PAD + 4, top + 4);
    ctx.lineTo(-WALL_PAD + 4, bottom - 4);
    ctx.moveTo(WALL_PAD - 4, top + 4);
    ctx.lineTo(WALL_PAD - 4, bottom - 4);
    ctx.stroke();

    ctx.strokeStyle = withAlpha(PLAYER_COLOR, 0.5);
    ctx.lineWidth = 2.4 / world.zoom;
    ctx.beginPath();
    ctx.moveTo(-10, -16);
    ctx.lineTo(8, 0);
    ctx.lineTo(-10, 16);
    ctx.stroke();
  }

  // Lamp on top of the frame: a cached glow instead of a blurred shadow.
  ctx.save();
  ctx.translate(0, top - 28);
  ctx.fillStyle = glow(world, open ? PLAYER_COLOR : '#ff4d7d', 0.75, 16);
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, TAU);
  ctx.fill();
  ctx.fillStyle = open ? PLAYER_COLOR : '#ff4d7d';
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}
