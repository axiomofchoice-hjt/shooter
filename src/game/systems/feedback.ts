/** Single entry point for camera-shake feedback. */

import { SHAKE, type ShakeTier } from '../core/config';
import type { GameWorld } from '../core/world';

/** Raise the camera shake to an event tier, never cutting a stronger shake short. */
export function shakeFor(world: GameWorld, tier: ShakeTier) {
  world.shake = Math.max(world.shake, SHAKE[tier]);
}

/**
 * Graded impact (multi-hit sweep, charged laser): the tier supplies the base
 * and the event adds its own intensity on top.
 */
export function shakeAtLeast(world: GameWorld, amount: number) {
  world.shake = Math.max(world.shake, amount);
}
