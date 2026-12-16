/** Data shapes for the entities, projectiles and effects in GameWorld. */

import type {
  ActiveModuleId,
  ArmorId,
  EnemyKind,
  ModuleId,
  WeaponId,
} from '../types';
import type { CarpetSpec } from '../activeModules';
import type { AttackPhase, EnemyAction } from './enemyDefs';

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  knockX: number;
  knockY: number;
  radius: number;
  hp: number;
  maxHp: number;
  /** Single armor slot; only one armor can be worn at a time. */
  armor: ArmorId;
  /** Passive modules carried this run; empty in the dungeon and boss room. */
  modules: ModuleId[];
  /** The single active module slot; `null` means none is carried. */
  activeModule: ActiveModuleId | null;
  /** Uses left on a charge module. 0 keeps it equipped but spent. */
  activeCharges: number;
  /** Seconds until a cooldown module is ready again; 0 means ready. */
  activeCooldown: number;
  /** Remaining dodge double-shot window, in seconds; 0 means inactive. */
  dodgeShotWindow: number;
  /** Effect level: base 1 + effect-type module bonuses + copied-effect levels. */
  effectLevel: number;
  /** Original weapon-effect procs since the last copied effect (0..N-1). */
  effectProcCount: number;
  /** Crit pity bank, in chance points; positive after misses, negative after a crit. */
  critBank: number;
  /** Seconds until the queued second shot; 0 means no queued shot. */
  pendingDoubleShot: number;
  /** Weapon captured when the queued second shot was armed. */
  pendingDoubleWeapon: WeaponId | null;
  /** Shield pool granted by the armor. */
  shield: number;
  shieldMax: number;
  /** Seconds of not being hit before the shield starts recharging. */
  shieldRegenTimer: number;
  /** Brief visual flash when the shield eats a hit. */
  shieldFlash: number;
  /** Movement-direction guard arc: facing, up state and block flash. */
  guardAngle: number;
  guardFlash: number;
  guardUp: boolean;
  /** Throttles the block sound while bullets keep hitting the guard. */
  guardSound: number;
  /** Slow field: how many hostile projectiles are inside it right now. */
  fieldCount: number;
  /** Extra max HP banked by the overflow armor (starts at 0 each run). */
  healBonus: number;
  speed: number;
  angle: number;
  /** Unit vector of the last actual travel direction; dodges follow it. */
  lastMoveX: number;
  lastMoveY: number;
  /**
   * Per-slot attack cooldowns, indexed like world.weaponPool. Every weapon
   * counts down independently, so switching never inherits the previous
   * weapon's cooldown and two copies of the same gun cool separately.
   */
  weaponCooldowns: number[];
  /**
   * Trigger pulls per slot, for weapons with a periodic shot pattern. Kept on
   * the slot like the cooldown, so two copies of one gun stay independent.
   */
  shotCounts: number[];
  /** Index into world.weaponPool; identifies the equipped copy. */
  weaponSlot: number;
  invuln: number;
  muzzle: number;
  muzzleColor: string;
  trailTimer: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  weapon: WeaponId;
  dead: boolean;
}

interface EnemyBrain {
  /** Current rotation of actions, re-rolled once it is played through. */
  queue: EnemyAction[];
  index: number;
  started: boolean;

  // move action
  legsLeft: number;
  anchorX: number;
  anchorY: number;
  ringRadius: number;
  targetX: number;
  targetY: number;
  legSpeed: number;
  legTime: number;
  legTimer: number;
  lastLegTime: number;

  // attack action
  phase: AttackPhase;
  timer: number;
  sweepFrom: number;
  sweepAngle: number;
  sweepHit: boolean;
  /** Laser: aim angle snapshotted when the wind-up starts; it never tracks. */
  lockAngle: number;
  shotsLeft: number;
  fireTimer: number;

  // idle action
  idleTimer: number;

  /** Turret this attack is aimed at; cleared back to the player when it dies. */
  turretId?: number;
  /** Attack is aimed at the phantom instead of the player or a turret. */
  phantomTarget: boolean;
}

export function createEnemyBrain(): EnemyBrain {
  return {
    queue: [],
    index: 0,
    started: false,
    legsLeft: 0,
    anchorX: 0,
    anchorY: 0,
    ringRadius: 0,
    targetX: 0,
    targetY: 0,
    legSpeed: 0,
    legTime: 0,
    legTimer: 0,
    lastLegTime: 0,
    phase: 'windup',
    timer: 0,
    sweepFrom: 0,
    sweepAngle: 0,
    sweepHit: false,
    lockAngle: 0,
    shotsLeft: 0,
    fireTimer: 0,
    idleTimer: 0,
    phantomTarget: false,
  };
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** External shove from a shockwave, separate from steering. */
  knockX: number;
  knockY: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  score: number;
  color: string;
  angle: number;
  attackTimer: number;
  hitFlash: number;
  /** Flashbang daze left, in seconds; while positive the enemy cannot act. */
  stunTime: number;
  /** Seconds until this enemy can be dazed again (also covers the daze). */
  stunImmune: number;
  /** Seconds until the orbit weapon can hit this enemy again. */
  orbitCooldown: number;
  /** Hive-gun hits landed since the last turret summon. */
  summonHits: number;
  age: number;
  seed: number;
  brain: EnemyBrain;
  desiredX: number;
  desiredY: number;
  desiredSpeed: number;
  turnRate: number;
  /** Training dummy: stationary, no attacks, no rewards, respawns on death. */
  dummy?: boolean;
  dead: boolean;
}

/**
 * Decoy body from the phantom module. It exists only while a fight is on, has
 * no HP, and cycles the room's four corner L sections clockwise.
 */
export interface Phantom {
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  /** Current corner L, starting at top-left and moving clockwise. */
  corner: number;
  /** Last travel heading, so the ghost ship faces its motion. */
  angle: number;
  /** Brief flash after soaking an enemy projectile. */
  hitFlash: number;
}

/** One trigger pull; every pellet in it shares this record. */
export interface ShotRound {
  /** True for rounds made of player weapon projectiles, false for direct attacks. */
  bulletRound?: boolean;
  /** Gun that fired the round; crit stats come from this instead of the held gun. */
  weapon?: WeaponId;
}

export interface Bullet {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  /** Pulse round: draw it as an elongated bar along the flight heading. */
  longBullet?: boolean;
  /** Square round: draw it as a box instead of a round head. */
  squareBullet?: boolean;
  pierce: number;
  hitIds: number[];
  /**
   * Homing shot: the id and point are snapshotted when the trigger is pulled.
   * A dead target keeps its death position here, so the missile flies on to
   * that spot instead of switching to somebody else.
   */
  missile?: {
    targetId: number;
    x: number;
    y: number;
    dead: boolean;
    angle: number;
    turnRate: number;
  };
  /** Short curved trail, so the visual offset reads as a homing turn. */
  trail?: Array<{ x: number; y: number }>;
  /**
   * Distance flown since the muzzle. The drawn streak is capped by it, so a
   * freshly fired shot never trails back behind the shooter — with the
   * off-hand drone's short muzzle offset a piercing rail streak used to poke
   * out from behind the hull for the first frame.
   */
  traveled?: number;
  /** Trigger pull shared by every projectile from one attack. */
  round?: ShotRound;
  /**
   * Crit result, rolled once when this bullet is fired. Every hit from the
   * same bullet reuses it; absent means the hit rolls for itself (contact
   * damage and bullets spawned outside the normal firing path).
   */
  crit?: boolean;
  /** Cooperative-funnel shot: fixed damage, no crit, execute or other bonuses. */
  plain?: boolean;
  /** Chance for this weapon's hit proc; 0 or absent means it never procs. */
  effectChance?: number;
  /**
   * Salvage bolt: the gun cannot fire again until this shot is back at the
   * player. It flies out to its lock (or straight ahead), then turns around and
   * flies home; a shot without a live lock stops at a wall. The launch cooldown
   * is the minimum interval. Any removal also clears it, so a room change can
   * never lock the weapon up.
   */
  recycle?: boolean;
  /** Salvage bolt only: true once it has hit its mark (or a wall) and is flying home. */
  returning?: boolean;
  /** Detonates on the first enemy or wall it touches. */
  shock?: {
    blastRadius: number;
    damage: number;
    knockback: number;
  };
  /** Volley missile: a small blast where it lands or expires. */
  blast?: {
    radius: number;
    damage: number;
  };
  /** Ricochet shot: wall bounces left before it breaks on the wall. */
  bounce?: {
    left: number;
  };
  /**
   * Crit-pierce module: this bullet rolled a crit at fire, so enemy contacts
   * no longer consume it and it keeps the wall bounce granted at fire.
   */
  critPierce?: boolean;
  /** Mother shot: bursts into children on the first enemy or wall it hits. */
  split?: {
    count: number;
    damage: number;
    speed: number;
    life: number;
    radius: number;
  };
  /** Split child: the mother's victim is skipped so the ring can spread. */
  ignoreId?: number;
  /** Hive shot: hits per turret summon, carried so mid-flight swaps are safe. */
  summonEvery?: number;
  /**
   * Bubble shot: `drag` bleeds speed exponentially every frame, and `seed`
   * drives the gentle visual wobble of the soap film.
   */
  bubble?: {
    drag: number;
    seed: number;
  };
  /**
   * Grinding dart: the blade keeps a `tick` timer that pays `tickDamage` to
   * every enemy touching its cutting area. It travels at `speed` — its launch
   * speed while free, `slowSpeed` while `cutting`. It is removed by the first
   * wall it touches.
   */
  dart?: {
    slowSpeed: number;
    tickInterval: number;
    tickDamage: number;
    bladeRadius: number;
    /** Seconds until the next grind tick; starts partly charged. */
    tick: number;
    /** Blade rotation in radians, and its spin rate in rad/s. */
    spin: number;
    /** Current travel speed; also the speed it returns to after a cut. */
    speed: number;
    fastSpeed: number;
    freeSpin: number;
    grindSpin: number;
    cutting: boolean;
    /** Seconds the crawl is held after the last contact, so the blade does
     * not snap back to full speed between two ticks of a moving target. */
    hold: number;
  };
  /**
   * Mine-layer shot: on the first enemy it hits it marks a ring of mine spots
   * around that impact point, and each mine surfaces one `spawnDelay` later.
   * The bullet itself is then spent.
   */
  minefield?: {
    count: number;
    ringRadius: number;
    spawnDelay: number;
    life: number;
    triggerRadius: number;
    blastRadius: number;
    blastDamage: number;
    radius: number;
  };
}

export interface EnemyBullet {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  /** Ricochet shots: how many more wall bounces are left. */
  bouncesLeft?: number;
  /**
   * Scorcher bolt: drops fire rings at fixed distances measured from the
   * caster, so the spacing stays equal even when the slow field drags on it.
   * The bolt is spent when the last ring is placed.
   */
  scorch?: {
    originX: number;
    originY: number;
    dirX: number;
    dirY: number;
    /** Distance from the origin at which the next ring appears. */
    nextRing: number;
    ringsLeft: number;
    ringDamage: number;
  };
}

// Lobbed projectile that bursts into a ring where it lands.
export interface EnemyShell {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  targetX: number;
  targetY: number;
  traveled: number;
  total: number;
  life: number;
  color: string;
  spin: number;
}

// Missile that chases the player for a while, then locks its heading.
export interface EnemyHoming {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  /** Heading in radians; the missile always travels along it. */
  angle: number;
  radius: number;
  damage: number;
  /** Seconds of steering left. At zero it flies straight. */
  seek: number;
  life: number;
  color: string;
  spin: number;
  trail: Array<{ x: number; y: number }>;
  /** Turret this missile is chasing instead of the player, when set. */
  turretId?: number;
  /** Missile is chasing the phantom while it exists, instead of the player. */
  phantomTarget?: boolean;
}

// Sentry turret summoned by the hive gun. It shoots for a few seconds, pulls
// enemy attacks, and has enough HP to soak a hit or two.
export interface Turret {
  id: number;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  cooldown: number;
  life: number;
  maxLife: number;
  muzzle: number;
  color: string;
  seed: number;
}

// Autonomous escort drone. It has no HP and is never an enemy target: enemies
// pick the player (or a sentry turret), and enemy bullets only test the player
// and turrets. It fires on its own and is not bound to the trigger.
export interface Funnel {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  cooldown: number;
  muzzle: number;
  /** Live target, or null while escorting the player. */
  targetId: number | null;
  /** Fly to a spot, wind up, fire, recover, or hold ready at the spot. */
  phase: 'chase' | 'brace' | 'recover' | 'ready';
  /** Seconds left in the brace or recover phase. */
  timer: number;
  seed: number;
}

// One cooperative-funnel drone: a single round escort that stays near the player.
export interface CoopDrone {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  seed: number;
  /** Muzzle-flash timer, in seconds. */
  muzzle: number;
  /** Seconds into the off-hand gun's 2s fire / 6s rest cycle. */
  cycle: number;
  /** The gun this drone state belongs to; per-gun state resets on a swap. */
  weaponId: WeaponId;
  /** Remaining seconds of the suppression cannon's burst (0 = not bursting). */
  barrageTime: number;
  /** Seconds until the next round of the suppression burst. */
  barrageTick: number;
  /** Heading locked in by the suppression burst. */
  barrageAngle: number;
  /** Assault-rifle shots since the last release salvo. */
  volleyShots: number;
  /** Charge built up since the off-hand laser last fired (0..1). */
  laserCharge: number;
  /**
   * Left behind in another room: fly straight through walls to the player
   * until close, then resume fighting (rather than stopping at the wall).
   */
  returning: boolean;
}

// Small round blast left where a homing missile breaks.
export interface Blast {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
}

// Decelerating lightning dart that keeps zapping the area around its resting point.
export interface StormDart {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  x: number;
  y: number;
  age: number;
  life: number;
  totalDistance: number;
  fastTime: number;
  fastDistance: number;
  startSpeed: number;
  glideSpeed: number;
  pulseInterval: number;
  pulseCount: number;
  aoeRadius: number;
  damage: number;
  color: string;
  dirX: number;
  dirY: number;
  seed: number;
  /** Trigger pull shared by this player-weapon dart's pulses. */
  round?: ShotRound;
}

// Mine spot marked by the mine-layer gun. The mine is not there yet until
// `age` reaches `delay`; in the meantime the renderer draws a moving short
// line from `originX`/`originY` to the spot. Once it surfaces it explodes when
// an enemy touches its trigger radius and expires `life` seconds later.
export interface Mine {
  id: number;
  x: number;
  y: number;
  originX: number;
  originY: number;
  /** Seconds since the shot landed. */
  age: number;
  /** Seconds until the mine surfaces. */
  delay: number;
  /** Seconds the surfaced mine lives. */
  life: number;
  /** True once the mine has surfaced and can be triggered. */
  surfaced: boolean;
  triggerRadius: number;
  blastRadius: number;
  blastDamage: number;
  radius: number;
  color: string;
  seed: number;
}

// Expanding blast ring; damage is applied at detonation, this is the visual.
export interface Shockwave {
  x: number;
  y: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

// Effect module's copied weapon-effect burst: the proc fires at once and this
// record lands the same burst a beat later, so the two read as two.
export interface EffectCopy {
  x: number;
  y: number;
  color: string;
  /** Seconds left before the copied burst goes off. */
  delay: number;
}

// Rectangular shove from the impact cannon: the area is resolved instantly,
// this record only keeps the flash alive for a couple of frames.
export interface RamBlast {
  x: number;
  y: number;
  angle: number;
  length: number;
  halfWidth: number;
  life: number;
  maxLife: number;
  color: string;
}

// Plane called in by the carpet bomber. It crosses the room along the aim line
// and drops bombs the whole way.
export interface Bomber {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  dirX: number;
  dirY: number;
  length: number;
  elapsed: number;
  callIn: number;
  speed: number;
  dropTimer: number;
  seed: number;
  color: string;
  spec: CarpetSpec;
}

// Bomb falling from the plane toward its ground impact point.
export interface Bomb {
  startX: number;
  startY: number;
  x: number;
  y: number;
  age: number;
  fuse: number;
  color: string;
  spec: CarpetSpec;
}

// Burning ring left on the floor by an airstrike bomb. It damages enemies in
// fixed ticks, like the flamer, so damage does not depend on frame rate.
// A hostile ring comes from the scorcher enemy and burns the player and
// sentries instead, using the same tick timing and visuals.
export interface FireRing {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tickTimer: number;
  tickInterval: number;
  tickDamage: number;
  pulse: number;
  seed: number;
  color: string;
  /** True for enemy fire: ticks damage the player and sentries, not enemies. */
  hostile?: boolean;
}

// One chain-lightning zap, kept briefly so the bolt can be drawn.
export interface ArcBolt {
  /** Player muzzle followed by every enemy the chain reached. */
  nodes: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
  color: string;
  seed: number;
}

// One piercing hitscan beam, kept briefly so the shot can be drawn.
export interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  life: number;
  maxLife: number;
  color: string;
  seed: number;
}

/**
 * A hostile laser line. It is deliberately not an EnemyBullet: the orbit
 * balls, the guard arc and the slow field only look at projectile lists,
 * so this beam cannot be erased or slowed by them.
 */
export interface EnemyLaser {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  damage: number;
  life: number;
  maxLife: number;
  color: string;
  seed: number;
  /** Turrets already burned by this beam: each takes the hit once. */
  hitIds: number[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  drag: number;
}

// Dash afterimage: a frozen copy of the ship that fades out behind the slide.
export interface DashGhost {
  x: number;
  y: number;
  angle: number;
  dirX: number;
  dirY: number;
  life: number;
  maxLife: number;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

/** What a dropped pickup can be: a medkit, a new gun or a pile of coins. */
export type PickupKind = 'medkit' | 'weapon' | 'gold';

export interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  age: number;
  /** Gun a weapon drop grants; only set when `kind` is 'weapon'. */
  weapon?: WeaponId;
  /** Coins a gold drop grants; only set when `kind` is 'gold'. */
  amount?: number;
}

export interface Telegraph {
  x: number;
  y: number;
  kind: EnemyKind;
  timer: number;
  duration: number;
}

export interface Banner {
  title: string;
  sub: string;
  time: number;
  duration: number;
  color: string;
}

export interface Decoration {
  x: number;
  y: number;
  size: number;
  alpha: number;
  phase: number;
}

/** One shelf slot in a special-room shop. */
export interface ShopItem {
  kind: 'medkit' | 'weapon';
  /** Coins taken when the player steps up to the pedestal. */
  price: number;
  /** Pedestal position in world pixels. */
  x: number;
  y: number;
  /** Gun on the shelf; absent for the medkit. */
  weapon?: WeaponId;
  sold: boolean;
}

/**
 * What the fire key would interact with while the player stands on it. The
 * key turns into a take/buy/enter button until the player walks away.
 */
export interface InteractTarget {
  kind: 'weapon' | 'shop' | 'portal';
  action: 'take' | 'buy' | 'enter';
  label: string;
  x: number;
  y: number;
  pickup?: Pickup;
  item?: ShopItem;
}

export interface FloorMark {
  x: number;
  y: number;
  radius: number;
  rotation: number;
  alpha: number;
  kind: 'ring' | 'cross' | 'diamond';
}

export interface Mote {
  x: number;
  y: number;
  size: number;
  drift: number;
  phase: number;
  color: string;
}

export type Phase = 'idle' | 'playing' | 'gameover';
export type BossAttack = 'radial' | 'aimed' | 'summon';

export interface InputState {
  keys: Set<string>;
  touchX: number;
  touchY: number;
  touchFire: boolean;
  padX: number;
  padY: number;
  padFire: boolean;
  fireKey: boolean;
}
