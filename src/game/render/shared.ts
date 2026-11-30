/** Cached glow and room palette helpers. */

import { BOSS_COLOR, TEST_COLOR } from '../core/config';
import { ROOMS } from '../core/dungeon';
import { withAlpha } from '../core/math';
import type { GameWorld } from '../core/world';

export function roomAccent(world: GameWorld, room: number) {
  if (world.mode === 'test') return TEST_COLOR;
  if (world.mode === 'boss') return BOSS_COLOR;
  const kind = ROOMS[room]?.kind;
  if (kind === 'start') return '#5ff6ff';
  if (kind === 'portal') return '#c08bff';
  if (kind === 'special') return '#ffd166';
  return world.roomCleared[room] ? '#7dff9b' : '#ff5f7d';
}

export function roomBaseColor(world: GameWorld, room: number) {
  if (world.mode === 'test') return '#140e07';
  if (world.mode === 'boss') return '#12060d';
  const kind = ROOMS[room]?.kind;
  if (kind === 'start') return '#071119';
  if (kind === 'portal') return '#0c0817';
  if (kind === 'special') return '#100d07';
  return world.roomCleared[room] ? '#08140f' : '#0c0c17';
}

/** Cached point glow: draw around (0,0) after translating to the spot. */
export function glow(world: GameWorld, color: string, core: number, radius: number) {
  const key = `${color}|${core}|${radius}`;
  const cached = world.glowCache.get(key);
  if (cached) return cached;
  const gradient = world.ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  gradient.addColorStop(0, withAlpha(color, core));
  gradient.addColorStop(0.45, withAlpha(color, core * 0.45));
  gradient.addColorStop(1, withAlpha(color, 0));
  world.glowCache.set(key, gradient);
  return gradient;
}
