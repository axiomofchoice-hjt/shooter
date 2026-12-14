/** The off-hand gun: with the funnel module, a drone fires the other slot. */

import type { CoopDrone, Enemy, ShotRound } from '../core/entities';
import {
  DRONE_COLOR,
  DRONE_SPEED_SCALE,
  FLAME_TICK,
} from '../core/config';
import { TAU, clamp, rand } from '../core/math';
import type { GameWorld } from '../core/world';
import { moduleEscort, moduleRangeBonus } from '../modules';
import { WEAPONS, type WeaponSpec } from '../weapons';
import { spawnBurst } from './fx';
import {
  advanceShotFan,
  finishFiring,
  fireVolleyMissiles,
  fireWeapon,
  type ShotOrigin,
} from './weapons';
import { updateOrbit } from './orbit';
import {
  findNearestEnemy,
  playerMoveSpeed,
  recycleBoltInFlight,
  roomBounds,
} from './world';

const KEEP_DISTANCE = 64;
// Zero-cooldown guns (the flamer) keep firing on their own tick, not every
// frame; every other gun uses its own cooldown unchanged.
const MIN_FIRE_INTERVAL = FLAME_TICK;

/** The gun in the slot that is not in hand, or null with only one weapon. */
export function droneWeapon(world: GameWorld): WeaponSpec | null {
  if (world.weaponPool.length < 2) return null;
  const other = world.player.weaponSlot === 0 ? 1 : 0;
  const id = world.weaponPool[other];
  return id ? WEAPONS[id] : null;
}

/** Keep exactly one escort drone alive while a second weapon and the module. */
export function ensureCoopDrone(world: GameWorld): CoopDrone | null {
  const weapon = droneWeapon(world);
  if (!weapon || world.player.dead || !moduleEscort(world.player.modules)) {
    world.coopDrone = null;
    return null;
  }
  if (world.coopDrone) return world.coopDrone;
  const player = world.player;
  const bounds = roomBounds(world);
  // Spawn beside the player, not behind the aim or movement direction.
  const x = clamp(player.x - KEEP_DISTANCE, bounds.left + 18, bounds.right - 18);
  const y = clamp(player.y, bounds.top + 18, bounds.bottom - 18);
  const drone: CoopDrone = {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.atan2(player.y - y, player.x - x),
    seed: rand(0, TAU),
    muzzle: 0,
    cycle: world.droneCycle,
    weaponId: weapon.id,
    barrageTime: 0,
    barrageTick: 0,
    barrageAngle: 0,
    volleyShots: 0,
    laserCharge: 0,
    returning: false,
  };
  world.coopDrone = drone;
  return drone;
}

/**
 * The off-hand drone fights on its own. It may fire from as far as the
 * weapon's own reach: it does not need to close in first. The gun runs the
 * weapon's own attack speed for two seconds and then rests for six; it holds
 * still while the burst is firing, and uses the rest to close to the weapon's
 * set distance (always shorter than the firing range). The 2s/6s clock never
 * resets: losing or re-acquiring a target, leaving the room or running dry
 * all leave it running, so the six-second rest always finishes.
 */
export function updateCoopDrone(world: GameWorld, dt: number) {
  const weapon = droneWeapon(world);
  const player = world.player;
  // No funnel module, no funnel: the off-hand gun is only something to swap
  // into the hand, so it neither flies nor fires.
  const escort = moduleEscort(player.modules);
  if (!weapon || player.dead || !escort) {
    world.coopDrone = null;
    return;
  }

  // Orbit guards circle the player themselves: no escort is shown, and the
  // off-hand orbit simply idles around the player (never spins out).
  if (weapon.orbit) {
    world.coopDrone = null;
    if (!WEAPONS[player.weapon].orbit) updateOrbit(world, dt, false, weapon);
    return;
  }

  const drone = ensureCoopDrone(world);
  if (!drone) return;
  // The escort cruises at 90% of the hull's current speed, so the
  // out-of-combat travel boost carries over to the drone too.
  const speed = playerMoveSpeed(world) * DRONE_SPEED_SCALE;
  // A Tab swap changes the off-hand gun between frames. Per-gun state (the
  // committed burst, the assault-rifle count, the laser charge) resets; the
  // 2s/6s clock and the drone's position deliberately do not.
  if (drone.weaponId !== weapon.id) {
    drone.weaponId = weapon.id;
    drone.barrageTime = 0;
    drone.barrageTick = 0;
    drone.volleyShots = 0;
    drone.laserCharge = 0;
  }
  drone.muzzle = Math.max(0, drone.muzzle - dt);
  world.droneCooldown = Math.max(0, world.droneCooldown - dt);
  // The laser's charge meter belongs to the off-hand too: it builds once the
  // gun's own cooldown is back, and firing spends it.
  if (weapon.laser && world.droneCooldown <= 0) {
    drone.laserCharge = Math.min(
      1,
      drone.laserCharge + dt / weapon.laser.chargeTime,
    );
  } else if (!weapon.laser) {
    drone.laserCharge = 0;
  }
  // The clock runs every frame and is never reset by events: a lost lock, an
  // empty room or a room change still has to finish the current rest.
  const period = escort.burnTime + escort.restTime;
  const phaseBefore = drone.cycle % period;
  const burning = advanceCycle(drone, dt, escort);
  const phaseAfter = drone.cycle % period;
  const burnEnded =
    phaseBefore < escort.burnTime && phaseAfter >= escort.burnTime;
  world.droneCycle = drone.cycle;

  const bounds = roomBounds(world);
  const outside =
    drone.x < bounds.left ||
    drone.x > bounds.right ||
    drone.y < bounds.top ||
    drone.y > bounds.bottom;
  if (!drone.returning && outside) drone.returning = true;
  if (drone.returning) {
    // Left behind in another room: keep flying straight through walls to the
    // player without shooting. The flag only clears once the drone is close to
    // the player, so the room wall cannot stop it at the boundary.
    if (Math.hypot(player.x - drone.x, player.y - drone.y) <= KEEP_DISTANCE) {
      drone.returning = false;
    } else {
      if (burnEnded) drone.volleyShots = 0;
      escortPlayer(world, drone, dt, 0, speed);
      return;
    }
  }

  // The assault rifle's attack window ends where the player would release the
  // trigger: that is when the tracking rounds leave, if enough shots landed.
  if (burnEnded) releaseDroneVolley(world, weapon, drone);

  // The suppression cannon's burst is committed: the rest of its rounds keep
  // coming on the locked heading, even if the target moves or dies.
  if (drone.barrageTime > 0) {
    if (burning) updateDroneBarrage(world, weapon, drone, dt);
    else drone.barrageTime = 0;
  }

  const target = findNearestEnemy(world, drone.x, drone.y, Infinity);
  if (!target) {
    escortPlayer(world, drone, dt, KEEP_DISTANCE, speed);
  } else {
    const fireRange =
      weapon.range === undefined
        ? Infinity
        : weapon.range + moduleRangeBonus(world.player.modules);
    const distance = Math.hypot(target.x - drone.x, target.y - drone.y);
    drone.angle = Math.atan2(target.y - drone.y, target.x - drone.x);
    if (distance > fireRange) {
      // Out of reach: close in, but let the rest clock keep running.
      approachTarget(drone, target, weapon.droneStandoff, dt, speed);
    } else if (burning) {
      // Planted while firing: no movement during the two-second burst.
      drone.vx = 0;
      drone.vy = 0;
      if (
        world.droneCooldown <= 0 &&
        !(weapon.recycle && recycleBoltInFlight(world))
      ) {
        fireDroneWeapon(world, weapon, drone, drone.angle, target);
        // The gun's own attack speed; no off-hand penalty changes it.
        world.droneCooldown = Math.max(weapon.cooldown, MIN_FIRE_INTERVAL);
      }
    } else {
      // Resting: no shots, so drift in to the set distance instead.
      approachTarget(drone, target, weapon.droneStandoff, dt, speed);
    }
  }

  // No wall clamp: the escort is a flying unit and is deliberately free to
  // cross room walls. The catch-up branch above already handles re-entering
  // the current room through a wall without firing.
}

/** Advance the module's fire / rest clock; true while the burst is firing. */
function advanceCycle(
  drone: CoopDrone,
  dt: number,
  escort: { burnTime: number; restTime: number },
) {
  drone.cycle += dt;
  return drone.cycle % (escort.burnTime + escort.restTime) < escort.burnTime;
}

/** Move straight at a point, stopping `keep` px short; true when it moved. */
function moveToward(
  drone: CoopDrone,
  targetX: number,
  targetY: number,
  keep: number,
  dt: number,
  speed: number,
) {
  const dx = targetX - drone.x;
  const dy = targetY - drone.y;
  const d = Math.hypot(dx, dy);
  if (d <= keep) {
    drone.vx = 0;
    drone.vy = 0;
    return false;
  }
  const step = Math.min(d - keep, speed * dt);
  const nx = dx / d;
  const ny = dy / d;
  drone.vx = nx * speed;
  drone.vy = ny * speed;
  drone.x += nx * step;
  drone.y += ny * step;
  return true;
}

/** Close to `standoff` from the target, never overshooting it. */
function approachTarget(
  drone: CoopDrone,
  target: Enemy,
  standoff: number,
  dt: number,
  speed: number,
) {
  moveToward(drone, target.x, target.y, standoff, dt, speed);
}

/** Trail the player, stopping `keep` px short unless already that close. */
function escortPlayer(
  world: GameWorld,
  drone: CoopDrone,
  dt: number,
  keep: number,
  speed: number,
) {
  const player = world.player;
  if (moveToward(drone, player.x, player.y, keep, dt, speed)) {
    drone.angle = Math.atan2(drone.vy, drone.vx);
  } else {
    drone.angle = player.angle;
  }
}

/** Launch the assault rifle's tracking rounds when the burn window ends. */
function releaseDroneVolley(
  world: GameWorld,
  weapon: WeaponSpec,
  drone: CoopDrone,
) {
  if (weapon.volley && drone.volleyShots >= weapon.volley.shots) {
    const round: ShotRound = { bulletRound: true, weapon: weapon.id };
    const origin: ShotOrigin = {
      x: drone.x,
      y: drone.y,
      angle: drone.angle,
      target: findNearestEnemy(world, drone.x, drone.y, Infinity),
      rangeBonus: moduleRangeBonus(world.player.modules),
      radius: 10,
      laserCharge: 0,
      consumeLaserCharge: false,
    };
    fireVolleyMissiles(world, weapon, origin, round);
    drone.muzzle = 0.12;
  }
  drone.volleyShots = 0;
}

/** Deliver the remaining rounds of a committed suppression burst. */
function updateDroneBarrage(
  world: GameWorld,
  weapon: WeaponSpec,
  drone: CoopDrone,
  dt: number,
) {
  const spec = weapon.barrage;
  if (!spec) {
    drone.barrageTime = 0;
    return;
  }
  drone.barrageTime = Math.max(0, drone.barrageTime - dt);
  drone.barrageTick -= dt;
  while (drone.barrageTick <= 0 && drone.barrageTime > 0) {
    drone.barrageTick += spec.interval;
    fireDroneWeapon(
      world,
      weapon,
      drone,
      drone.barrageAngle,
      findNearestEnemy(world, drone.x, drone.y, Infinity),
    );
  }
}

/**
 * Fire the off-hand weapon exactly like the main hand: the same `fireWeapon`
 * dispatcher, from the drone's position, with its own locked target. The round
 * names this gun so crit and every roll use its rate plus the player's
 * modules; the 2s/6s cycle is the only off-hand-only rule left. That covers
 * bubbles, homing bolts, darts, bouncing rings, splits, summons, shock shells,
 * mines, beams, chains, rams, the flamer cone, the bomber and the storm dart.
 */
function fireDroneWeapon(
  world: GameWorld,
  weapon: WeaponSpec,
  drone: CoopDrone,
  angle: number,
  target: Enemy | null,
) {
  const start = world.bullets.length;
  const round: ShotRound = {
    bulletRound: !weapon.ram && !weapon.laser && !weapon.chain,
    weapon: weapon.id,
  };
  const origin: ShotOrigin = {
    x: drone.x,
    y: drone.y,
    angle,
    target,
    rangeBonus: moduleRangeBonus(world.player.modules),
    radius: 10,
    // The off-hand keeps its own charge; never touch the player's meter.
    laserCharge: weapon.laser ? drone.laserCharge : 0,
    consumeLaserCharge: false,
  };
  // The drone fires the other slot's gun, so it advances that slot's periodic
  // cadence (the same counter the player would use when holding it).
  const otherSlot = world.player.weaponSlot === 0 ? 1 : 0;
  origin.fan = advanceShotFan(world, weapon, otherSlot);
  fireWeapon(world, weapon, 12, round, origin);
  if (weapon.laser) drone.laserCharge = 0;
  if (weapon.volley) drone.volleyShots += 1;
  // A suppression pull commits the whole burst; the first round is already
  // out, the continuation is advanced by `updateDroneBarrage`.
  if (weapon.barrage && drone.barrageTime <= 0) {
    drone.barrageTime = weapon.barrage.duration;
    drone.barrageTick = weapon.barrage.interval;
    drone.barrageAngle = angle;
  }
  // Same post-shot bookkeeping as the main hand: every new bullet knows its
  // gun, and the fire-ring module gets the same chance to mark a carrier.
  finishFiring(world, weapon, round, start);
  drone.angle = angle;
  drone.muzzle =
    weapon.laser || weapon.ram || (origin.fan?.pellets ?? weapon.pellets) > 1
      ? 0.12
      : 0.09;
  world.sfx.play('funnel');
  spawnBurst(world, drone.x, drone.y, DRONE_COLOR, 4, 120, 0.2);
}
