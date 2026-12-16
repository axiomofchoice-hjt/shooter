export type GameMode = 'dungeon' | 'test' | 'boss';

/** The test room and the boss room both run in the single-room arena. */
export function isArenaMode(mode: GameMode) {
  return mode !== 'dungeon';
}

export type EnemyKind =
  | 'grunt'
  | 'runner'
  | 'tank'
  | 'spitter'
  | 'splitter'
  | 'homing'
  | 'ring'
  | 'lancer'
  | 'bounce'
  | 'scorch'
  | 'boss';

export type WeaponId =
  | 'pulse'
  | 'twinpulse'
  | 'cube'
  | 'smg'
  | 'gatling'
  | 'scatter'
  | 'rail'
  | 'seeker'
  | 'flamer'
  | 'arc'
  | 'storm'
  | 'laser'
  | 'carom'
  | 'orbit'
  | 'fission'
  | 'summoner'
  | 'recycler'
  | 'shock'
  | 'barrage'
  | 'volley'
  | 'ram'
  | 'bubble'
  | 'dart'
  | 'minefield';

/** Armor slot. The player carries exactly one of these at a time. */
export type ArmorId = 'shield' | 'guard' | 'slowfield' | 'overheal';

/** Active module slot. At most one can be carried, and it grants a button. */
export type ActiveModuleId = 'repair' | 'carpet';

/** Passive module pick. The test room can select several at once. */
export type ModuleId =
  | 'heavy'
  | 'pierce'
  | 'scope'
  | 'execute'
  | 'dodge'
  | 'missile'
  | 'effect'
  | 'flashbang'
  | 'radius'
  | 'drone'
  | 'phantom';

/** Everything the test room can spawn; the dungeon boss stays out of it. */
export type TestEnemyKind = Exclude<EnemyKind, 'boss'>;

/** Canonical order for the enemy picker and the HUD roster. */
export const TEST_ENEMY_KINDS: TestEnemyKind[] = [
  'grunt',
  'runner',
  'tank',
  'spitter',
  'splitter',
  'homing',
  'ring',
  'lancer',
  'bounce',
  'scorch',
];

export const ENEMY_LABELS: Record<EnemyKind, string> = {
  grunt: '突击者',
  runner: '疾行者',
  tank: '重甲',
  spitter: '喷吐者',
  splitter: '分裂者',
  homing: '追踪者',
  ring: '环射者',
  lancer: '灼光者',
  bounce: '跳弹者',
  scorch: '焚圈者',
  boss: '压制核心',
};

/** What a test-room run carries: weapons, enemies and the single armor. */
export interface TestRoomConfig {
  weapons: WeaponId[];
  enemies: TestEnemyKind[];
  /** One armor slot; omitted means the default shield. */
  armor?: ArmorId;
  /** Modules to carry; omitted or empty means none. */
  modules?: ModuleId[];
  /** The single active module slot; omitted means none. */
  activeModule?: ActiveModuleId | null;
}

/** The gear a live run carries; the F2 panel rewrites this mid-run. */
export interface RunLoadout {
  weapons: WeaponId[];
  armor: ArmorId;
  modules: ModuleId[];
  activeModule: ActiveModuleId | null;
}

/** The main line is start ↔ combat ↔ portal; special rooms hang off it. */
export type RoomKind = 'start' | 'combat' | 'portal' | 'special';

export interface HudSnapshot {
  mode: GameMode;
  weapon: WeaponId;
  hp: number;
  maxHp: number;
  /** Shield points left; `shieldMax` is 0 when no armor is equipped. */
  shield: number;
  shieldMax: number;
  /** Armor in the single slot, so the HUD can name it. */
  armor: ArmorId;
  /** Passive modules currently carried; empty in the dungeon and boss room. */
  modules: ModuleId[];
  /** Active module in its single slot, if any. */
  activeModule: ActiveModuleId | null;
  /** Uses left on a charge module; 0 means spent but still equipped. */
  activeCharges: number;
  /** Seconds until a cooldown module is ready again; 0 means ready. */
  activeCooldown: number;
  /** The gun in the other slot (the escort's when a funnel is equipped). */
  offhand: WeaponId | null;
  /** Interaction the fire key offers right now (gun, shop item or portal). */
  interact: { action: 'take' | 'buy' | 'enter'; label: string } | null;
  /** Current crit chance as a 0..1 fraction (weapon rate x crit level). */
  critChance: number;
  /** Crit level: 1 by default, +1 per crit-type module. */
  critLevel: number;
  /** Crit damage multiplier (2 means a crit deals 200%). */
  critMult: number;
  /** Effect level: base 1 + effect-type module bonuses + copied-effect levels. */
  effectLevel: number;
  /** Actual weapon-effect trigger chance for the held gun (rate x level). */
  effectChance: number;
  /** Remaining dodge double-shot window, in seconds. */
  dodgeWindow: number;
  /** Movement-direction guard is currently up (guard armor only). */
  guardUp: boolean;
  /** Hostile projectiles currently crawling inside the slow field. */
  slowCount: number;
  /** Extra max HP the overflow armor has banked this run. */
  maxHpBonus: number;
  score: number;
  combo: number;
  comboTime: number;
  kills: number;
  /** Coins picked up from room rewards this run. */
  gold: number;
  /** Special room holding this floor's shop, or null outside the dungeon. */
  shopRoom: number | null;
  /** Shop slots not sold yet. */
  shopRemaining: number;
  muted: boolean;
  dodgeCooldown: number;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  /** Test-room wave counter (boss mode only). */
  wave: number;
  /** Live test-room roster, so the HUD can name what is left. */
  testRoster: { kind: TestEnemyKind; count: number }[];
  /** Main weapons reachable with the switch button in the current mode. */
  weaponCount: number;
  floor: number;
  room: number;
  roomKind: RoomKind;
  roomsCleared: number;
  enemiesRemaining: number;
  encounterActive: boolean;
  portalActive: boolean;
  /** Render frame rate, sampled over a short window (0 until the first sample). */
  fps: number;
}

export interface GameStats {
  mode: GameMode;
  score: number;
  kills: number;
  time: number;
  floor: number;
  roomsCleared: number;
  /** Coins collected during the run. */
  gold: number;
  /** Test-room wave reached (boss mode only). */
  wave: number;
}

export interface GameCallbacks {
  onHud: (hud: HudSnapshot) => void;
  onGameOver: (stats: GameStats, victory: boolean) => void;
}

export const INITIAL_HUD: HudSnapshot = {
  mode: 'dungeon',
  weapon: 'pulse',
  offhand: null,
  interact: null,
  hp: 100,
  maxHp: 100,
  shield: 0,
  shieldMax: 0,
  armor: 'shield',
  modules: [],
  activeModule: null,
  activeCharges: 0,
  activeCooldown: 0,
  critChance: 0.1,
  critLevel: 1,
  critMult: 2,
  effectLevel: 1,
  effectChance: 0.1,
  dodgeWindow: 0,
  guardUp: false,
  slowCount: 0,
  maxHpBonus: 0,
  score: 0,
  combo: 0,
  comboTime: 0,
  kills: 0,
  gold: 0,
  shopRoom: null,
  shopRemaining: 0,
  muted: false,
  dodgeCooldown: 0,
  bossHp: 0,
  bossMaxHp: 0,
  bossPhase: 1,
  wave: 0,
  testRoster: [],
  weaponCount: 1,
  floor: 1,
  room: 0,
  roomKind: 'start',
  roomsCleared: 0,
  enemiesRemaining: 0,
  encounterActive: false,
  portalActive: false,
  fps: 0,
};
