import { SoundFX } from '../audio';
import type {
  ActiveModuleId,
  ArmorId,
  ModuleId,
  EnemyKind,
  GameCallbacks,
  GameMode,
  TestEnemyKind,
  WeaponId,
} from '../types';
import { DUNGEON_ARMOR } from '../armors';
import type { ShopItem } from './entities';
import { DUNGEON_LOADOUT } from '../weapons';
import { PLAYER_START_ANGLE } from './config';
import {
  DUNGEON_HEIGHT,
  DUNGEON_WIDTH,
  ROOM_COUNT,
  START_X,
  START_Y,
} from './dungeon';
import type {
  ArcBolt,
  Banner,
  Blast,
  Bomb,
  Bomber,
  BossAttack,
  Bullet,
  DashGhost,
  Decoration,
  EffectCopy,
  Enemy,
  EnemyBullet,
  EnemyHoming,
  EnemyLaser,
  EnemyShell,
  FireRing,
  Floater,
  FloorMark,
  CoopDrone,
  InteractTarget,
  Funnel,
  InputState,
  LaserBeam,
  Mine,
  Mote,
  Particle,
  Phase,
  Pickup,
  Phantom,
  Player,
  RamBlast,
  Shockwave,
  StormDart,
  Telegraph,
  Turret,
} from './entities';

/** Shared mutable game state. Systems read and write this directly. */
export class GameWorld {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly callbacks: GameCallbacks;
  dpr = 1;
  width = 1;
  height = 1;

  phase: Phase = 'idle';
  mode: GameMode = 'dungeon';
  worldW = DUNGEON_WIDTH;
  worldH = DUNGEON_HEIGHT;
  paused = false;
  elapsed = 0;
  ambientTime = 0;
  hudTimer = 0;
  fps = 0;
  fpsFrames = 0;
  fpsElapsed = 0;

  player!: Player;
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  enemyBullets: EnemyBullet[] = [];
  shells: EnemyShell[] = [];
  homings: EnemyHoming[] = [];
  enemyLasers: EnemyLaser[] = [];
  blasts: Blast[] = [];
  arcs: ArcBolt[] = [];
  // Flat x/y pairs for the bolt polyline, reused every frame: a zap lives for
  // ~11 frames and allocating a fresh point list each one was pure GC churn.
  arcPoints: number[] = [];
  shockwaves: Shockwave[] = [];
  /** Copied weapon-effect bursts still waiting out their short delay. */
  effectCopies: EffectCopy[] = [];
  ramBlasts: RamBlast[] = [];
  stormDarts: StormDart[] = [];
  mines: Mine[] = [];
  nextMineId = 1;
  bombers: Bomber[] = [];
  bombs: Bomb[] = [];
  fireRings: FireRing[] = [];
  laserBeams: LaserBeam[] = [];
  turrets: Turret[] = [];
  nextTurretId = 1;
  /** Phantom module decoy; null outside combat or without the module. */
  phantom: Phantom | null = null;
  funnels: Funnel[] = [];
  /** Fire-key interaction offered this frame (pickup or shop pedestal). */
  interactTarget: InteractTarget | null = null;
  /** Rising-edge state for the interaction, so holding fire never repeats. */
  interactDown = false;
  /**
   * True after a fire press was spent on an interaction; keeps the same hold
   * from also firing a shot until the key is released.
   */
  interactConsumed = false;
  /** The off-hand weapon's escort drone, when two weapons are carried. */
  coopDrone: CoopDrone | null = null;
  particles: Particle[] = [];
  ghosts: DashGhost[] = [];
  dashGhostTimer = 0;
  // Expanding ring left at the launch point so a dodge reads even at a glance.
  readonly dashRing = { x: 0, y: 0, life: 0, maxLife: 0.36 };
  // Light streak left behind by the finished slide, fading for a moment so the
  // dash stays readable even after it ends.
  readonly dashTrail = { x1: 0, y1: 0, x2: 0, y2: 0, life: 0, maxLife: 0.34 };
  floaters: Floater[] = [];
  pickups: Pickup[] = [];
  telegraphs: Telegraph[] = [];
  decorations: Decoration[] = [];
  floorMarks: FloorMark[] = [];
  motes: Mote[] = [];
  banner: Banner | null = null;
  boss: Enemy | null = null;
  bossWindup = 0;
  bossAttackKind: BossAttack = 'radial';
  victoryTimer = 0;
  // Test room (the old boss arena): endless waves of whichever enemies the
  // player picked on the start screen.
  testWave = 0;
  testWaveTimer = 0;
  testEnemies: TestEnemyKind[] = ['grunt'];
  weaponPool: WeaponId[] = [...DUNGEON_LOADOUT];
  /** The single armor slot; a run only ever wears one. */
  armor: ArmorId = DUNGEON_ARMOR;
  modules: ModuleId[] = [];
  /** The single active module slot; set when a run starts. */
  activeModule: ActiveModuleId | null = null;

  readonly input: InputState = {
    keys: new Set(),
    touchX: 0,
    touchY: 0,
    touchFire: false,
    padX: 0,
    padY: 0,
    padFire: false,
    fireKey: false,
  };

  readonly camera = { x: START_X, y: START_Y };
  // Enemy-derived camera offset is kept separately so a kill does not snap
  // the framing back to the player.
  cameraBiasX = 0;
  cameraBiasY = 0;
  cameraLeadX = 0;
  cameraLeadY = 0;
  zoom = 1;
  shake = 0;
  /** Mirrors the OS "reduce motion" setting; refreshed once per frame in render. */
  reducedMotion = false;
  hurtFlash = 0;
  healFlash = 0;
  killFlash = 0;

  score = 0;
  /** Coins banked this run; dungeon kills are the source. */
  gold = 0;
  /** Special room turned into this floor's shop (null outside a dungeon). */
  shopRoom: number | null = null;
  shopStock: ShopItem[] = [];
  /** Throttles the "not enough coins" / "HP full" floaters. */
  shopDenyTimer = 0;
  kills = 0;
  combo = 0;
  comboTimer = 0;
  floor = 1;
  roomIndex = 0;
  roomCleared: boolean[] = Array.from({ length: ROOM_COUNT }, () => false);
  encounterActive = false;
  spawnQueue: EnemyKind[] = [];
  spawnTimer = 0;
  // Seconds between spawn telegraphs in the current encounter (count-based).
  spawnInterval = 0;
  nextEnemyId = 1;
  autoTarget: Enemy | null = null;
  dodgeCooldown = 0;
  /** Seconds until the escort drone's off-hand gun fires again. */
  droneCooldown = 0;
  /** Seconds into the off-hand 2s fire / 6s rest clock; survives swaps. */
  droneCycle = 0;
  flameTick = 0;
  laserCharge = 0;
  // Suppression cannon: seconds left in the committed burst, the heading it
  // locked at the pull, and seconds until the next bullet inside that burst.
  barrageTime = 0;
  barrageAngle = PLAYER_START_ANGLE;
  barrageTick = 0;
  // Assault rifle: primary shots landed during the current trigger hold, and
  // whether the trigger was held last frame so a release salvo can be fired.
  volleyShots = 0;
  volleyFiring = false;
  // Training dummy in the dungeon start room: the live body plus a throttle
  // for its damage numbers. It cannot be destroyed.
  dummy: Enemy | null = null;
  dummyFloatTimer = 0;
  // Orbit weapon: current spin/radius, how far it is spun out (0..1), and the
  // remaining seconds of the timed spin-up started by a trigger press.
  orbitAngle = 0;
  orbitRadius = 0;
  orbitExpand = 0;
  orbitActive = 0;
  readonly sfx = new SoundFX();

  bgGradient: CanvasGradient | null = null;
  dangerGlow: CanvasGradient | null = null;
  // Small glows for static props, built once and reused with a translate
  // instead of paying for a blurred shadow on every frame.
  readonly glowCache = new Map<string, CanvasGradient>();

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not available');
    this.ctx = ctx;
    this.callbacks = callbacks;
  }
}
