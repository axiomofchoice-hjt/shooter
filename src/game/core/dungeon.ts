/** Dungeon layout: the main line plus the special rooms hanging off it. */

import { ROOM_SIZE } from './config';
import type { RoomKind } from '../types';

export interface RoomDef {
  id: number;
  /** Grid column; world x starts at MIN_COL. */
  col: number;
  /** Grid row; the main line sits on MAIN_ROW. */
  row: number;
  kind: RoomKind;
  /** Short code shown on the floor label, e.g. COMBAT 02. */
  code: string;
  /** Chinese half of the floor label. */
  cn: string;
}

/**
 * The layout is a 7 × 3 grid. The five main rooms run left to right on the
 * middle row (start → three combat rooms → portal). Four empty special rooms
 * sit around them: left of the start room, above and below combat room 2 (two
 * special rooms on one main room), and right of the portal.
 */
export const MAIN_ROW = 1;
export const MIN_COL = -1;
export const GRID_COLS = 7;
export const GRID_ROWS = 3;

export const ROOMS: RoomDef[] = [
  { id: 0, col: 0, row: MAIN_ROW, kind: 'start', code: 'START', cn: '起始房' },
  { id: 1, col: 1, row: MAIN_ROW, kind: 'combat', code: 'COMBAT 01', cn: '战斗房' },
  { id: 2, col: 2, row: MAIN_ROW, kind: 'combat', code: 'COMBAT 02', cn: '战斗房' },
  { id: 3, col: 3, row: MAIN_ROW, kind: 'combat', code: 'COMBAT 03', cn: '战斗房' },
  { id: 4, col: 4, row: MAIN_ROW, kind: 'portal', code: 'PORTAL', cn: '传送门' },
  // Special rooms. They are deliberately empty for now: no encounter, no
  // reward, just a room to walk into (and later a place for shops/events).
  { id: 5, col: -1, row: MAIN_ROW, kind: 'special', code: 'SPECIAL 01', cn: '特殊房' },
  { id: 6, col: 2, row: 0, kind: 'special', code: 'SPECIAL 02', cn: '特殊房' },
  { id: 7, col: 2, row: 2, kind: 'special', code: 'SPECIAL 03', cn: '特殊房' },
  { id: 8, col: 5, row: MAIN_ROW, kind: 'special', code: 'SPECIAL 04', cn: '特殊房' },
];

export const ROOM_COUNT = ROOMS.length;
export const START_ROOM = 0;
export const PORTAL_ROOM = 4;
/** The rooms that must be cleared to open the portal, in main-line order. */
export const COMBAT_ROOMS = [1, 2, 3];
export const SPECIAL_ROOMS = ROOMS.filter((room) => room.kind === 'special').map(
  (room) => room.id,
);

export const DUNGEON_WIDTH = GRID_COLS * ROOM_SIZE;
export const DUNGEON_HEIGHT = GRID_ROWS * ROOM_SIZE;

export function roomAt(id: number) {
  return ROOMS[id];
}

export function roomKindAt(id: number): RoomKind {
  return ROOMS[id]?.kind ?? 'special';
}

export function isCombatRoom(id: number) {
  return ROOMS[id]?.kind === 'combat';
}

export function isSpecialRoom(id: number) {
  return ROOMS[id]?.kind === 'special';
}

export interface RoomRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Outer rectangle of a room in world pixels (its tile, walls included). */
export function roomRect(id: number): RoomRect {
  const room = ROOMS[id];
  const left = (room.col - MIN_COL) * ROOM_SIZE;
  const top = room.row * ROOM_SIZE;
  return { left, right: left + ROOM_SIZE, top, bottom: top + ROOM_SIZE };
}

export function roomCenterX(id: number) {
  const rect = roomRect(id);
  return (rect.left + rect.right) / 2;
}

export function roomCenterY(id: number) {
  const rect = roomRect(id);
  return (rect.top + rect.bottom) / 2;
}

/** Floor label number: main rooms use 00..04, special rooms S1..S4. */
export function roomNumber(id: number) {
  const special = SPECIAL_ROOMS.indexOf(id);
  if (special >= 0) return `S${special + 1}`;
  return String(id).padStart(2, '0');
}

// ------------------------------------------------------------------- doors
export type DoorAxis = 'v' | 'h';

export interface DoorDef {
  /** Room ids on the two sides. */
  a: number;
  b: number;
  /** 'v' = doorway through a vertical wall (rooms side by side). */
  axis: DoorAxis;
  /** Centre of the doorway, in world pixels. */
  x: number;
  y: number;
}

function buildDoors(): DoorDef[] {
  const doors: DoorDef[] = [];
  for (const a of ROOMS) {
    for (const b of ROOMS) {
      if (b.id <= a.id) continue;
      if (a.row === b.row && Math.abs(a.col - b.col) === 1) {
        const boundary = Math.max(a.col, b.col);
        doors.push({
          a: a.id,
          b: b.id,
          axis: 'v',
          x: (boundary - MIN_COL) * ROOM_SIZE,
          y: a.row * ROOM_SIZE + ROOM_SIZE / 2,
        });
      } else if (a.col === b.col && Math.abs(a.row - b.row) === 1) {
        const boundary = Math.max(a.row, b.row);
        doors.push({
          a: a.id,
          b: b.id,
          axis: 'h',
          x: (a.col - MIN_COL) * ROOM_SIZE + ROOM_SIZE / 2,
          y: boundary * ROOM_SIZE,
        });
      }
    }
  }
  return doors;
}

export const DOORS = buildDoors();

export type Direction = 'left' | 'right' | 'up' | 'down';

export interface Exit {
  room: RoomDef;
  door: DoorDef;
}

const DELTAS: Array<[Direction, number, number]> = [
  ['left', -1, 0],
  ['right', 1, 0],
  ['up', 0, -1],
  ['down', 0, 1],
];

function buildNeighbours() {
  const map = new Map(ROOMS.map((room) => [`${room.col},${room.row}`, room]));
  const doorByPair = new Map(
    DOORS.map((door) => [`${Math.min(door.a, door.b)}-${Math.max(door.a, door.b)}`, door]),
  );
  const neighbours: Record<number, Partial<Record<Direction, Exit>>> = {};
  for (const room of ROOMS) {
    const exits: Partial<Record<Direction, Exit>> = {};
    for (const [direction, dx, dy] of DELTAS) {
      const next = map.get(`${room.col + dx},${room.row + dy}`);
      if (!next) continue;
      const door = doorByPair.get(
        `${Math.min(room.id, next.id)}-${Math.max(room.id, next.id)}`,
      );
      if (!door) continue;
      exits[direction] = { room: next, door };
    }
    neighbours[room.id] = exits;
  }
  return neighbours;
}

/** Where each room's four open edges lead (missing entries are solid walls). */
export const NEIGHBOURS = buildNeighbours();

/** True for the current room and rooms directly through one of its doors. */
export function isCurrentOrAdjacent(current: number, room: number) {
  if (current === room) return true;
  const exits = NEIGHBOURS[current];
  if (!exits) return false;
  return Object.values(exits).some((exit) => exit?.room.id === room);
}

/** The room whose grid cell contains the point; -1 for a wall/void cell. */
export function roomAtPoint(x: number, y: number) {
  const col = Math.floor(x / ROOM_SIZE) + MIN_COL;
  const row = Math.floor(y / ROOM_SIZE);
  return ROOMS.find((room) => room.col === col && room.row === row)?.id ?? -1;
}

// -------------------------------------------------------- fixed room points
export const START_X = roomCenterX(START_ROOM);
export const START_Y = roomCenterY(START_ROOM);
export const PORTAL_X = roomCenterX(PORTAL_ROOM);
export const PORTAL_Y = roomCenterY(PORTAL_ROOM);
// Practice dummy: below the player, clear of the start banner and the door.
export const DUMMY_X = START_X;
export const DUMMY_Y = START_Y + 150;
