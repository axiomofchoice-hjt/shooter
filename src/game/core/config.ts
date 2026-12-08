/** Gameplay tuning and visual constants. */

// Dungeon layout lives in `core/dungeon.ts`: a 7 × 3 grid whose middle row is
// the five-room main line, with special rooms above, below and beside it.
export const ROOM_SIZE = 1000;
export const BOSS_SIZE = 1000;
export const WALL_THICK = 52;
export const WALL_PAD = WALL_THICK / 2;
export const DOOR_HALF = 118;
export const PORTAL_RADIUS = 46;
export const CLEAR_HEAL = 12;
export const FLOOR_HEAL = 18;

// Room-clear reward: the enemy that ends a combat room drops at most one
// pickup — a new gun or a medkit. The rest of the table leaves no reward.
export const ROOM_REWARD = {
  /** Relative odds of each reward. */
  weaponChance: 0.32,
  medkitChance: 0.34,
  /** HP restored by a medkit drop. */
  medkitHeal: 25,
  /** Pickup radius, in world px. */
  radius: 40,
} as const;

// Every dungeon enemy can leave a small pile of coins. The pile rests where it
// fell for a couple of seconds, then flies to the player and is collected on
// arrival, so coins need no pickup key and cannot be walked past.
export const GOLD_DROP = {
  /** Chance that a kill leaves a coin pile. */
  chance: 0.3,
  /** Coins per pile, inclusive. */
  min: 1,
  max: 2,
  /** Seconds the pile rests before it starts moving. */
  delay: 2.5,
  /** Flight speed toward the player, in world px. */
  speed: 950,
} as const;

export const SHOP = {
  /** HP restored by the medkit on the shelf. */
  medkitHeal: 25,
  /** Prices are flat; the shop stocks one medkit and two random guns. */
  medkitPrice: 10,
  weaponPrice: 18,
  /** How close the hull must be to a pedestal to buy it. */
  radius: 42,
} as const;

export const AUTOAIM_RANGE = 1400;

// Camera framing is the same on every device: the view keeps roughly one
// screen-height of world (VIEW_WORLD_H) visible vertically, and never shows
// less than the full 1000-wide room. Phones used to see ~518 world pixels of
// height against a desktop's 672, which made them read as much harder simply
// because threats appeared later, so the height target now drives the zoom.
export const VIEW_WORLD_H = 660;
export const VIEW_MIN_ZOOM = 0.62;
export const VIEW_MAX_ZOOM = 1.28;

// Camera has two framing modes. With no enemy in range it looks ahead of the
// player's movement; with enemies in range it frames the midpoint between the
// player and the centroid of every in-range enemy. It is not locked to one
// room, so the edge of the view can show the neighbouring room.
export const CAMERA = {
  /** Exponential follow rate; higher is snappier. */
  followRate: 2.5,
  /** How quickly the movement lead itself eases. */
  leadRate: 4,
  /** Seconds of travel to look ahead at the current speed. */
  leadTime: 0.4,
  /** Maximum look-ahead distance, in world px. */
  maxLead: 140,
  /** How quickly the combat framing offset itself eases. */
  biasRate: 1.2,
  /** Enemies within this radius count for the combat centroid. */
  combatRange: AUTOAIM_RANGE,
  /** How far past the world edge the camera centre may travel. */
  outsidePad: 240,
} as const;

// Camera shake is grouped by how much the event matters, not by which system
// fired it. A crit and a blocked bullet should not disagree about how hard the
// screen moves, and one table makes the whole game easier to tune. Weapon
// recoil is the exception: it is part of each gun's character, so it stays in
// `shotShake()` instead of snapping to these tiers.
export const SHAKE = {
  /** Routine: a hit, a block, a small kill. */
  small: 2,
  /** Notable: dodge, explosion, enemy attack. */
  medium: 4,
  /** Heavy: hull damage, a big blast, an execution. */
  large: 9,
  /** Run-ending: player death or boss defeat. */
  fatal: 24,
} as const;
export type ShakeTier = keyof typeof SHAKE;

export const PLAYER_COLOR = '#5ff6ff';
/** Half-angle of a sweep attack's arc, in radians. */
export const SWEEP_ARC_HALF = 0.3;

/** Escort drone colour (the off-hand weapon's mount). */
export const DRONE_COLOR = '#7ef0d0';
export const ENEMY_GLOW = 0.16;

export const PLAYER_SPEED = 270;
// Walking between fights is pure traversal: outside a dungeon encounter the
// ship moves at 1.5x its combat speed. Dodging keeps its own fixed speed.
export const TRAVEL_SPEED_SCALE = 1.5;
export const PLAYER_START_ANGLE = -Math.PI / 2;

// Splitter: lobs one shell at where the player stood when it fired. The shell
// bursts into a ring of faster, long-range bullets where it lands, or early if
// it touches anything of the player's.
export const SHELL_SPEED = 250;
export const SHELL_RADIUS = 9;
export const SHELL_FLIGHT_TIME = 5;
export const SPLIT_RING_COUNT = 20;
export const SPLIT_BULLET_SPEED = 430;
export const SPLIT_BULLET_LIFE = 999;
export const SPLIT_BULLET_DAMAGE = 8;

// Homing: the missile steers after the player for a short window, then loses
// its lock and flies straight. Touching a wall or the player sets off a small
// blast; after running out of life it just fizzles out.
export const HOMING_COLOR = '#ff5bd0';
export const HOMING_SPEED = 255;
// Steering is capped, so a well-timed dodge breaks the lock instead of the
// missile simply outrunning the player.
export const HOMING_TURN_RATE = 2.2;
export const HOMING_SEEK_TIME = 2.2;
export const HOMING_LIFE = 7;
export const HOMING_RADIUS = 7;
export const HOMING_BLAST_RADIUS = 34;
export const HOMING_BLAST_DAMAGE = 6;
export const HOMING_TRAIL_POINTS = 9;

// Ring gunner: one full circle of bullets, each fired at its own random angle.
export const RING_COLOR = '#6f8dff';
export const RING_SHOTS = 20;
export const RING_BULLET_SPEED = 235;
export const RING_BULLET_LIFE = 5.2;
export const RING_BULLET_RADIUS = 6;

// Bouncer: a three-shot fan with the middle shot aimed straight at the
// target. Every bullet ricochets off the room walls twice before it is spent.
export const BOUNCE_COLOR = '#b9ff4d';
export const BOUNCE_SPREAD = 0.26;
export const BOUNCE_BULLET_SPEED = 300;
export const BOUNCE_BULLET_LIFE = 6;
export const BOUNCE_BULLET_RADIUS = 5.5;
export const BOUNCE_BOUNCES = 2;

// Scorcher: fires one bolt down the line to its target. The bolt leaves a
// fire ring every SCORCH_RING_SPACING px of travel (measured from the caster),
// so the caster-to-first-ring gap and the gaps between rings stay equal. The
// third ring consumes the bolt.
export const SCORCH_COLOR = '#ff5e1a';
export const SCORCH_RING_COLOR = '#ff4a24';
export const SCORCH_RING_COUNT = 3;
export const SCORCH_RING_SPACING = 120;
export const SCORCH_RING_RADIUS = 50;
export const SCORCH_RING_LIFE = 2.6;
export const SCORCH_TICK_INTERVAL = 0.4;
export const SCORCH_BOLT_SPEED = 300;
export const SCORCH_BOLT_RADIUS = 7;
export const SCORCH_BOLT_DAMAGE = 8;
export const SCORCH_BOLT_LIFE = 6;

// Lancer: a small beam emitter. The beam is a hostile line, not a projectile,
// so the orbit balls and the guard arc have nothing to erase.
export const ENEMY_LASER_COLOR = '#ff6a3d';
export const ENEMY_LASER_WIDTH = 5;
export const ENEMY_LASER_LIFE = 0.36;
export const ENEMY_LASER_RANGE = 1000;

// Flamer damage is applied on fixed ticks so its DPS does not depend on fps.
export const FLAME_TICK = 0.05;

// Off-hand drone duty cycle: two seconds of fire, then six seconds of rest.
export const DRONE_BURN_TIME = 2;
export const DRONE_REST_TIME = 6;
/** The escort flies at 90% of the player's current walk speed. */
export const DRONE_SPEED_SCALE = 0.9;

// Storm dart zaps at 90%, 95%, 100%, 105% and 110% of the target distance.
export const STORM_PULSE_COUNT = 5;

// Dodge: a fixed 170px slide covered in 0.33s (~515px/s, 1.91x the walk
// speed). The 0.6s cooldown only starts counting once the slide is over.
export const DODGE_COOLDOWN = 0.6;
export const DASH_DISTANCE = 170;
export const DASH_TIME = 0.33;
export const DASH_SPEED = DASH_DISTANCE / DASH_TIME;

export const BOSS_HP = 320;
export const BOSS_RADIUS = 58;
export const BOSS_COLOR = '#ff3860';
export const TEST_COLOR = '#ff9f43';
export const BOSS_CONTACT_DAMAGE = 28;
export const BOSS_SCORE = 1600;
export const BOSS_VICTORY_DELAY = 1.6;

// Enemy behaviour timer: every enemy replays a shuffled rotation of one move,
// one attack and two idle actions, then rolls a fresh rotation.
export const ENEMY_LEGS_MIN = 3;
export const ENEMY_LEGS_MAX = 5;
// Each hop lands on a ring around the position the move action started from.
export const ENEMY_RING_MIN = 58;
export const ENEMY_RING_MAX = 108;
// 80% of the hops correct the distance to the enemy's preferred range.
export const ENEMY_APPROACH_CHANCE = 0.8;
export const ENEMY_IDLE_JITTER = 0.5;
export const ENEMY_LEG_TIMEOUT = 1.8;
export const ENEMY_LANE_PAD = 20;
