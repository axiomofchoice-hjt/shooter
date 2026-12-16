/** Phantom module: a decoy that cycles the four L-shaped wall sections. */

import type { Phantom } from '../core/entities';
import { dist, rand, segmentCircleHit } from '../core/math';
import type { GameWorld } from '../core/world';
import {
  PHANTOM_COLOR,
  PHANTOM_RADIUS,
  modulePhantom,
} from '../modules';
import { spawnBurst } from './fx';
import type { RoomBounds } from './world';
import { roomBounds } from './world';

const CORNER_COUNT = 4;

/**
 * Combat means a live hostile is on the floor, or a dungeon encounter is
 * underway (its enemies may still be telegraphing in). The training dummy and
 * the gaps between test-room waves do not count.
 */
export function phantomCombatActive(world: GameWorld) {
  if (world.phase !== 'playing') return false;
  if (world.mode === 'dungeon') return world.encounterActive;
  return world.enemies.some((enemy) => !enemy.dead && !enemy.dummy);
}

export function updatePhantom(world: GameWorld, dt: number) {
  const spec = modulePhantom(world.player.modules);
  if (!spec || !phantomCombatActive(world)) {
    world.phantom = null;
    return;
  }
  let phantom = world.phantom;
  if (!phantom) {
    phantom = createPhantom(world);
    world.phantom = phantom;
  }
  phantom.hitFlash = Math.max(0, phantom.hitFlash - dt * 5);

  const dx = phantom.targetX - phantom.x;
  const dy = phantom.targetY - phantom.y;
  const span = Math.hypot(dx, dy);
  const step = spec.speed * dt;
  if (span <= step) {
    phantom.x = phantom.targetX;
    phantom.y = phantom.targetY;
    // Reaching the point is what advances the clockwise corner rotation.
    phantom.corner = (phantom.corner + 1) % CORNER_COUNT;
    chooseTarget(world, phantom, spec.fractionMin, spec.fractionMax);
    return;
  }
  if (span > 0.001) {
    phantom.x += (dx / span) * step;
    phantom.y += (dy / span) * step;
    phantom.angle = Math.atan2(dy, dx);
  }
}

function createPhantom(world: GameWorld): Phantom {
  const bounds = roomBounds(world);
  const phantom: Phantom = {
    x: (bounds.left + bounds.right) / 2,
    y: (bounds.top + bounds.bottom) / 2,
    targetX: 0,
    targetY: 0,
    corner: 0,
    angle: 0,
    hitFlash: 0,
  };
  const spec = modulePhantom(world.player.modules);
  if (spec) chooseTarget(world, phantom, spec.fractionMin, spec.fractionMax);
  return phantom;
}

/**
 * Pick a random point on the current corner's two half-walls, then take a
 * point partway along the line from the phantom to it. The phantom moves to
 * that inner point, never onto the wall itself.
 */
function chooseTarget(
  world: GameWorld,
  phantom: Phantom,
  fractionMin: number,
  fractionMax: number,
) {
  const bounds = roomBounds(world);
  let wall = pickWallPoint(bounds, phantom.corner);
  // A point right on top of the phantom would stall it; re-roll a few times.
  for (let attempt = 0; attempt < 6 && dist(wall.x, wall.y, phantom.x, phantom.y) < 8; attempt++) {
    wall = pickWallPoint(bounds, phantom.corner);
  }
  const spanX = wall.x - phantom.x;
  const spanY = wall.y - phantom.y;
  const fraction = rand(fractionMin, fractionMax);
  phantom.targetX = phantom.x + spanX * fraction;
  phantom.targetY = phantom.y + spanY * fraction;
  phantom.angle = Math.atan2(spanY, spanX);
}

interface WallSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * The four L sections, clockwise from the top-left corner. Each covers the
 * two half-walls that meet at that corner.
 */
function cornerArms(bounds: RoomBounds, corner: number): WallSegment[] {
  const midX = (bounds.left + bounds.right) / 2;
  const midY = (bounds.top + bounds.bottom) / 2;
  switch (corner) {
    case 0:
      return [
        { x1: bounds.left, y1: bounds.top, x2: midX, y2: bounds.top },
        { x1: bounds.left, y1: bounds.top, x2: bounds.left, y2: midY },
      ];
    case 1:
      return [
        { x1: midX, y1: bounds.top, x2: bounds.right, y2: bounds.top },
        { x1: bounds.right, y1: bounds.top, x2: bounds.right, y2: midY },
      ];
    case 2:
      return [
        { x1: bounds.right, y1: midY, x2: bounds.right, y2: bounds.bottom },
        { x1: bounds.right, y1: bounds.bottom, x2: midX, y2: bounds.bottom },
      ];
    default:
      return [
        { x1: bounds.left, y1: midY, x2: bounds.left, y2: bounds.bottom },
        { x1: midX, y1: bounds.bottom, x2: bounds.left, y2: bounds.bottom },
      ];
  }
}

/** Uniform pick along the two arms, weighted by their lengths. */
function pickWallPoint(bounds: RoomBounds, corner: number) {
  const arms = cornerArms(bounds, corner);
  const lengths = arms.map((arm) => Math.hypot(arm.x2 - arm.x1, arm.y2 - arm.y1));
  const total = lengths[0] + lengths[1];
  let roll = rand(0, total);
  const second = roll > lengths[0];
  if (second) roll -= lengths[0];
  const arm = second ? arms[1] : arms[0];
  const length = second ? lengths[1] : lengths[0];
  const t = length > 0 ? roll / length : 0;
  return {
    x: arm.x1 + (arm.x2 - arm.x1) * t,
    y: arm.y1 + (arm.y2 - arm.y1) * t,
  };
}

/** True when a hostile projectile segment touches the phantom's body. */
export function phantomHitSegment(
  world: GameWorld,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  shotRadius: number,
) {
  const phantom = world.phantom;
  if (!phantom) return false;
  return segmentCircleHit(
    x1,
    y1,
    x2,
    y2,
    phantom.x,
    phantom.y,
    PHANTOM_RADIUS + shotRadius - 2,
  );
}

/** Small flash and spark when a projectile is soaked by the phantom. */
export function absorbWithPhantom(world: GameWorld, x: number, y: number) {
  const phantom = world.phantom;
  if (!phantom) return;
  phantom.hitFlash = 1;
  spawnBurst(world, x, y, PHANTOM_COLOR, 3, 80, 0.18);
}
