import type { CSSProperties } from 'react';
import type {
  ActiveModuleId,
  ArmorId,
  GameStats,
  HudSnapshot,
  ModuleId,
  TestEnemyKind,
  TestRoomConfig,
  WeaponId,
} from '../game/types';
import { ENEMY_LABELS, TEST_ENEMY_KINDS } from '../game/types';
import { ACTIVE_MODULES, ALL_ACTIVE_MODULES } from '../game/activeModules';
import { ALL_ARMORS, ARMORS } from '../game/armors';
import { ALL_MODULES, MODULES } from '../game/modules';
import { ALL_WEAPONS, WEAPON_CAP, WEAPONS } from '../game/weapons';
import {
  ArrowIcon,
  BossIcon,
  CrosshairIcon,
  FullscreenExitIcon,
  FullscreenIcon,
  KeyboardIcon,
  PlayIcon,
  TestIcon,
  TouchIcon,
} from './Icons';
import { press } from './press';

interface StartScreenProps {
  isTouch: boolean;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  testWeaponCount: number;
  testEnemyCount: number;
  onToggleFullscreen: () => void;
  onStart: () => void;
  onOpenTest: () => void;
  onStartBoss: () => void;
}

export function StartScreen({
  isTouch,
  isFullscreen,
  fullscreenSupported,
  testWeaponCount,
  testEnemyCount,
  onToggleFullscreen,
  onStart,
  onOpenTest,
  onStartBoss,
}: StartScreenProps) {
  return (
    <div className="overlay menu-overlay">
      <div className="menu-glow menu-glow-a" />
      <div className="menu-glow menu-glow-b" />
      <main className="menu-panel">
        <div className="menu-topline">
          <span className="eyebrow">
            <i className="status-dot" />
            SHOOTER / PROTOTYPE 01
          </span>
          <div className="menu-topline-right">
            <span className="build-tag">CANVAS 2D · 双端适配</span>
            {fullscreenSupported && (
              <button
                type="button"
                tabIndex={-1}
                className="fullscreen-button"
                {...press(onToggleFullscreen)}
                aria-label={isFullscreen ? '退出全屏' : '进入全屏'}
                title={isFullscreen ? '退出全屏' : '进入全屏'}
              >
                {isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
                <span>{isFullscreen ? '退出全屏' : '全屏'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="menu-content">
          <section className="hero-copy">
            <p className="hero-kicker">地牢 · 房间推进</p>
            <h1 className="menu-title">SHOOTER</h1>
            <p className="hero-lead">
              禁区信号失控。从起始房出发，清空三个战斗房，走到最右侧的传送门上按开火 /
              交互键继续下潜；也可以直接进入 BOSS 房单挑压制核心。
            </p>

            <button
              type="button"
              tabIndex={-1}
              className="start-button"
              {...press(onStart)}
            >
              <span className="start-button-icon">
                <PlayIcon />
              </span>
              <span className="start-button-copy">
                <strong>进入地牢</strong>
                <small>START RUN</small>
              </span>
              <span className="start-button-key">
                {isTouch ? 'TAP' : 'ENTER'}
                <ArrowIcon />
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              className="mode-button test-button"
              {...press(onOpenTest)}
              title="测试房设置（选择武器与敌人）"
            >
              <span className="mode-button-icon">
                <TestIcon />
              </span>
              <span className="mode-button-copy">
                <strong>进入测试房</strong>
                <small>
                  TEST ROOM · 已选 {testWeaponCount} 把武器 / {testEnemyCount} 种敌人
                </small>
              </span>
              <span className="mode-button-key">
                {isTouch ? 'TAP' : 'T'}
                <ArrowIcon />
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              className="mode-button boss-button"
              {...press(onStartBoss)}
              title="直接进入 BOSS 房，单挑压制核心"
            >
              <span className="mode-button-icon">
                <BossIcon />
              </span>
              <span className="mode-button-copy">
                <strong>进入 BOSS 房</strong>
                <small>BOSS ARENA · 单房间决战</small>
              </span>
              <span className="mode-button-key">
                {isTouch ? 'TAP' : 'B'}
                <ArrowIcon />
              </span>
            </button>

            <p className="hero-note">
              <CrosshairIcon />
              清空房间 · 闸门开启 · 传送门下层
            </p>
          </section>

          <aside className="controls-stack" aria-label="操作说明">
            <article className={`control-card ${!isTouch ? 'is-current' : ''}`}>
              <header>
                <span className="control-icon">
                  <KeyboardIcon />
                </span>
                <div>
                  <h2>键盘操作</h2>
                  <p>DESKTOP</p>
                </div>
                {!isTouch && <span className="control-current">当前</span>}
              </header>
              <div className="control-row">
                <span>移动</span>
                <div className="key-group">
                  <kbd>W</kbd>
                  <kbd>A</kbd>
                  <kbd>S</kbd>
                  <kbd>D</kbd>
                </div>
              </div>
              <div className="control-row">
                <span>瞄准</span>
                <span className="virtual-key">自动锁定</span>
                <em>最近敌人</em>
              </div>
              <div className="control-row">
                <span>开火</span>
                <kbd className="key-wide accent">J</kbd>
                <em>按住连射</em>
              </div>
              <div className="control-row">
                <span>闪避</span>
                <kbd className="key-wide">L</kbd>
                <em>朝移动方向冲刺</em>
              </div>
              <div className="control-row">
                <span>换武器</span>
                <kbd className="key-wide">TAB</kbd>
                <em>Shift 反向</em>
              </div>
              <div className="control-row">
                <span>清空房间</span>
                <kbd className="key-wide">F1</kbd>
                <em>击杀当前房间敌人</em>
              </div>
              <div className="control-row">
                <span>主动模块</span>
                <kbd className="key-wide">I</kbd>
                <em>回满血，整局 2 次</em>
              </div>
              <div className="control-row">
                <span>局内装备</span>
                <kbd className="key-wide">F2</kbd>
                <em>暂停调整武器 / 装甲 / 模块</em>
              </div>
            </article>

            <article className={`control-card mobile-card ${isTouch ? 'is-current' : ''}`}>
              <header>
                <span className="control-icon">
                  <TouchIcon />
                </span>
                <div>
                  <h2>触屏操作</h2>
                  <p>MOBILE</p>
                </div>
                {isTouch && <span className="control-current">当前</span>}
              </header>
              <div className="control-row">
                <span>移动</span>
                <span className="virtual-key">左摇杆</span>
                <em>全向移动</em>
              </div>
              <div className="control-row">
                <span>开火</span>
                <span className="virtual-key accent">右侧按钮</span>
                <em>按住连射</em>
              </div>
              <div className="control-row">
                <span>瞄准</span>
                <span className="virtual-key">自动锁定</span>
                <em>最近敌人</em>
              </div>
              <div className="control-row">
                <span>换武器</span>
                <span className="virtual-key">右上按钮</span>
                <em>点按切换</em>
              </div>
              <div className="control-row">
                <span>主动模块</span>
                <span className="virtual-key">FIRE 上方</span>
                <em>回满血，显示剩余次数</em>
              </div>
              <div className="control-row">
                <span>闪避</span>
                <span className="virtual-key">右侧按钮</span>
                <em>沿移动方向</em>
              </div>
            </article>

            <div className="feature-tags">
              <span>地牢楼层</span>
              <span>3 个战斗房</span>
              <span>BOSS 房</span>
            </div>
          </aside>
        </div>

        <footer className="menu-footer">
          <span>SECTOR 07 · SIGNAL LOST</span>
          <span>WASD 移动 &nbsp;·&nbsp; J 开火 &nbsp;·&nbsp; L 闪避 &nbsp;·&nbsp; I 主动模块 &nbsp;·&nbsp; TAB 换武器 &nbsp;·&nbsp; F1 清空 &nbsp;·&nbsp; F2 局内装备 &nbsp;·&nbsp; T 测试房 &nbsp;·&nbsp; B BOSS 房</span>
        </footer>
      </main>
    </div>
  );
}

interface TestRoomSetupProps {
  config: TestRoomConfig;
  onToggleWeapon: (id: WeaponId) => void;
  onToggleEnemy: (kind: TestEnemyKind) => void;
  onSelectArmor: (id: ArmorId) => void;
  onToggleModule: (id: ModuleId) => void;
  onSelectActiveModule: (id: ActiveModuleId | null) => void;
  onStart: () => void;
  onClose: () => void;
}

interface SetupChipProps {
  name: string;
  tag: string;
  selected: boolean;
  onClick: () => void;
  /** Chip accent; omitted for the enemy chips, which use the shared style. */
  color?: string;
  className?: string;
}

/** One selectable chip in the test-room setup lists. */
function SetupChip({
  name,
  tag,
  selected,
  onClick,
  color,
  className,
}: SetupChipProps) {
  const classes = ['setup-chip', className, selected ? 'is-on' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      type="button"
      tabIndex={0}
      aria-pressed={selected}
      className={classes}
      style={color ? ({ '--chip-color': color } as CSSProperties) : undefined}
      {...press(onClick)}
    >
      <span className="setup-chip-copy">
        <strong>{name}</strong>
        <em>{tag}</em>
      </span>
    </button>
  );
}

/** The three picker groups shared by the test-room setup and the F2 panel. */
type LoadoutSelection = Pick<
  TestRoomConfig,
  'weapons' | 'armor' | 'modules' | 'activeModule'
>;

interface LoadoutPickerProps {
  selection: LoadoutSelection;
  onToggleWeapon: (id: WeaponId) => void;
  onSelectArmor: (id: ArmorId) => void;
  onToggleModule: (id: ModuleId) => void;
  onSelectActiveModule: (id: ActiveModuleId | null) => void;
}

function LoadoutPicker({
  selection,
  onToggleWeapon,
  onSelectArmor,
  onToggleModule,
  onSelectActiveModule,
}: LoadoutPickerProps) {
  const modules = selection.modules ?? [];
  const activeModule = selection.activeModule ?? null;
  return (
    <>
      <div className="setup-group">
        <div className="setup-group-head">
          <h3>
            武器 <span>{selection.weapons.length} / {WEAPON_CAP}</span>
          </h3>
          <span>最多 2 把：一把在手里，另一把在副武器槽；带浮游炮模块时副武器自主作战；TAB 切换</span>
        </div>
        <div className="setup-chips">
          {ALL_WEAPONS.map((id) => {
            const spec = WEAPONS[id];
            const selected = selection.weapons.includes(id);
            return (
              <SetupChip
                key={id}
                name={spec.name}
                tag={spec.tag}
                selected={selected}
                color={spec.color}
                onClick={() => onToggleWeapon(id)}
              />
            );
          })}
        </div>
      </div>

      <div className="setup-group">
        <div className="setup-group-head">
          <h3>装甲 <span>1 件</span></h3>
          <span>单选 · 同一时间只能装备一件</span>
        </div>
        <div className="setup-chips">
          {ALL_ARMORS.map((id) => {
            const spec = ARMORS[id];
            const selected = (selection.armor ?? 'shield') === id;
            return (
              <SetupChip
                key={id}
                name={spec.name}
                tag={spec.tag}
                selected={selected}
                color={spec.color}
                onClick={() => onSelectArmor(id)}
              />
            );
          })}
        </div>
      </div>

      <div className="setup-group">
        <div className="setup-group-head">
          <h3>被动模块 <span>{modules.length} 件</span></h3>
          <span>多选 · 再点一次取消，可以一个都不选</span>
        </div>
        <div className="setup-chips">
          {ALL_MODULES.map((id) => {
            const spec = MODULES[id];
            const selected = modules.includes(id);
            return (
              <SetupChip
                key={id}
                name={spec.name}
                tag={spec.tag}
                selected={selected}
                color={spec.color}
                onClick={() => onToggleModule(id)}
              />
            );
          })}
        </div>
        {modules.length > 0 ? (
          modules.map((id) => (
            <p className="setup-note" key={id}>
              {MODULES[id].name}：{MODULES[id].description}
            </p>
          ))
        ) : (
          <p className="setup-note">
            不带被动模块：暴击按武器自身暴击率计算，也没有浮游炮
          </p>
        )}
      </div>

      <div className="setup-group">
        <div className="setup-group-head">
          <h3>主动模块 <span>{activeModule ? '1 / 1' : '0 / 1'}</span></h3>
          <span>单选 · 同时只能带一个 · 按次数或冷却释放</span>
        </div>
        <div className="setup-chips">
          {ALL_ACTIVE_MODULES.map((id) => {
            const spec = ACTIVE_MODULES[id];
            const selected = activeModule === id;
            return (
              <SetupChip
                key={id}
                name={spec.name}
                tag={spec.tag}
                selected={selected}
                color={spec.color}
                onClick={() => onSelectActiveModule(selected ? null : id)}
              />
            );
          })}
        </div>
        <p className="setup-note">
          {activeModule
            ? `${ACTIVE_MODULES[activeModule].name}：${ACTIVE_MODULES[activeModule].description}`
            : '不带主动模块：局内没有可用的主动技能'}
        </p>
      </div>
    </>
  );
}

export function TestRoomSetup({
  config,
  onToggleWeapon,
  onToggleEnemy,
  onSelectArmor,
  onToggleModule,
  onSelectActiveModule,
  onStart,
  onClose,
}: TestRoomSetupProps) {
  return (
    <div className="overlay modal-overlay setup-overlay">
      <section
        className="modal-panel setup-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
      >
        <span className="modal-eyebrow">TEST ROOM · LOADOUT</span>
        <h2 id="setup-title" className="modal-title">
          测试房设置
        </h2>
        <p className="modal-copy">
          勾选要带进测试房的武器和要刷新的敌人；可以全部取消，但各至少选一项才能开始。
          清空一波后 1.6 秒自动续波；装甲只能选一件，被动模块可以多选，主动模块最多一个。
        </p>

        <LoadoutPicker
          selection={config}
          onToggleWeapon={onToggleWeapon}
          onSelectArmor={onSelectArmor}
          onToggleModule={onToggleModule}
          onSelectActiveModule={onSelectActiveModule}
        />

        <div className="setup-group">
          <div className="setup-group-head">
            <h3>
              敌人 <span>{config.enemies.length} / {TEST_ENEMY_KINDS.length}</span>
            </h3>
            <span>每波按勾选顺序轮换出场</span>
          </div>
          <div className="setup-chips">
            {TEST_ENEMY_KINDS.map((kind) => {
              const selected = config.enemies.includes(kind);
              return (
                <SetupChip
                  key={kind}
                  name={ENEMY_LABELS[kind]}
                  tag={kind.toUpperCase()}
                  selected={selected}
                  className="setup-chip-enemy"
                  onClick={() => onToggleEnemy(kind)}
                />
              );
            })}
          </div>
        </div>

        <div className="modal-actions row-actions">
          <button
            type="button"
            tabIndex={-1}
            className="primary-button"
            {...press(onStart)}
            disabled={config.weapons.length === 0 || config.enemies.length === 0}
          >
            <PlayIcon />
            开始测试
          </button>
          <button
            type="button"
            tabIndex={-1}
            className="ghost-button"
            {...press(onClose)}
          >
            返回主界面
          </button>
        </div>
        <span className="modal-hint">
          Enter 开始 · Esc / B 返回 · 手柄 A 开始 / B 返回 · 武器和敌人各至少选一项
        </span>
      </section>
    </div>
  );
}

interface RunLoadoutOverlayProps {
  loadout: LoadoutSelection;
  onToggleWeapon: (id: WeaponId) => void;
  onSelectArmor: (id: ArmorId) => void;
  onToggleModule: (id: ModuleId) => void;
  onSelectActiveModule: (id: ActiveModuleId | null) => void;
  onApply: () => void;
  onCancel: () => void;
}

/** F2 panel: rewrite the gear of the run that is currently paused. */
export function RunLoadoutOverlay({
  loadout,
  onToggleWeapon,
  onSelectArmor,
  onToggleModule,
  onSelectActiveModule,
  onApply,
  onCancel,
}: RunLoadoutOverlayProps) {
  return (
    <div className="overlay modal-overlay setup-overlay">
      <section
        className="modal-panel setup-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="run-loadout-title"
      >
        <span className="modal-eyebrow">FIELD LOADOUT · PAUSED</span>
        <h2 id="run-loadout-title" className="modal-title">
          局内装备
        </h2>
        <p className="modal-copy">
          战斗已冻结。勾选本局携带的武器、装甲、被动模块与主动模块，应用后立即生效并继续战斗；
          同名武器会合并成一个枪位；换上一个新的主动模块会重置其次数。
        </p>

        <LoadoutPicker
          selection={loadout}
          onToggleWeapon={onToggleWeapon}
          onSelectArmor={onSelectArmor}
          onToggleModule={onToggleModule}
          onSelectActiveModule={onSelectActiveModule}
        />

        <div className="modal-actions row-actions">
          <button
            type="button"
            tabIndex={-1}
            className="primary-button"
            {...press(onApply)}
            disabled={loadout.weapons.length === 0}
          >
            <PlayIcon />
            应用并继续
          </button>
          <button
            type="button"
            tabIndex={-1}
            className="ghost-button"
            {...press(onCancel)}
          >
            取消
          </button>
        </div>
        <span className="modal-hint">
          Enter 应用 · Esc / F2 取消 · 武器至少选 1 把
        </span>
      </section>
    </div>
  );
}

interface PauseOverlayProps {
  onResume: () => void;
  onLoadout: () => void;
  onBackpack: () => void;
  onMenu: () => void;
}

export function PauseOverlay({
  onResume,
  onLoadout,
  onBackpack,
  onMenu,
}: PauseOverlayProps) {
  return (
    <div className="overlay modal-overlay">
      <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="pause-title">
        <span className="modal-eyebrow">SYSTEM HOLD</span>
        <h2 id="pause-title" className="modal-title">
          暂停
        </h2>
        <p className="modal-copy">战斗已冻结。喘口气，然后继续。</p>
        <div className="modal-actions">
          <button
            type="button"
            tabIndex={-1}
            className="primary-button"
            {...press(onResume)}
          >
            <PlayIcon />
            继续战斗
          </button>
          <button
            type="button"
            tabIndex={-1}
            className="ghost-button"
            {...press(onLoadout)}
          >
            更换装备
          </button>
          <button
            type="button"
            tabIndex={-1}
            className="ghost-button"
            {...press(onBackpack)}
          >
            背包
          </button>
          <button
            type="button"
            tabIndex={-1}
            className="ghost-button"
            {...press(onMenu)}
          >
            返回主界面
          </button>
        </div>
        <span className="modal-hint">点击继续 · 按 P / ESC 也可恢复 · F2 更换装备 · 背包查看本局装备</span>
      </section>
    </div>
  );
}

interface GameOverOverlayProps {
  stats: GameStats;
  victory: boolean;
  onRetry: () => void;
  onMenu: () => void;
}

function formatTime(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function GameOverOverlay({
  stats,
  victory,
  onRetry,
  onMenu,
}: GameOverOverlayProps) {
  const rank =
    stats.score >= 5000
      ? 'S'
      : stats.score >= 2500
        ? 'A'
        : stats.score >= 1200
          ? 'B'
          : stats.score >= 500
            ? 'C'
            : 'D';
  const isTest = stats.mode === 'test';
  const isBoss = stats.mode === 'boss';
  const eyebrow = victory
    ? 'THREAT NEUTRALIZED'
    : isTest
      ? 'TEST RUN OVER'
      : isBoss
        ? 'THREAT PERSISTS'
        : 'RUN TERMINATED';
  const title = victory
    ? 'BOSS 已击破'
    : isTest
      ? '测试结束'
      : isBoss
        ? '挑战失败'
        : '探索终止';
  const copy = victory
    ? '压制核心沉默，小房间里的威胁暂时清空。'
    : isTest
      ? `你倒在第 ${stats.wave} 波。追踪弹只在锁定期内咬人，锁一松就只走直线。`
      : isBoss
        ? '压制核心仍在运转。看清前摇，绕着它的弹幕再试一次。'
        : `你倒在了第 ${stats.floor} 层，传送门还在更深处。`;

  return (
    <div className={`overlay modal-overlay ${victory ? 'is-victory' : ''}`}>
      <section className="modal-panel game-over-panel" role="dialog" aria-modal="true" aria-labelledby="gameover-title">
        <div className="game-over-head">
          <span className={`modal-eyebrow ${victory ? 'success' : 'danger'}`}>{eyebrow}</span>
          {victory ? (
            <span className="rank-badge rank-clear">CLEAR</span>
          ) : (
            <span className={`rank-badge rank-${rank}`}>RANK {rank}</span>
          )}
        </div>
        <h2 id="gameover-title" className="modal-title">
          {title}
        </h2>
        <p className="modal-copy">{copy}</p>

        <div className="stats-grid">
          <div className="stat-block stat-main">
            <span>最终得分</span>
            <strong>{String(stats.score).padStart(6, '0')}</strong>
            {stats.gold > 0 && (
              <span className="stat-sub">本局金币 {stats.gold}</span>
            )}
          </div>
          <div className="stat-block">
            <span>{isTest ? '测试波次' : isBoss ? '挑战目标' : '抵达楼层'}</span>
            <strong>
              {isTest
                ? `WAVE ${String(stats.wave).padStart(2, '0')}`
                : isBoss
                  ? 'BOSS'
                  : `FLOOR ${String(stats.floor).padStart(2, '0')}`}
            </strong>
          </div>
          <div className="stat-block">
            <span>击杀</span>
            <strong>{stats.kills}</strong>
          </div>
          <div className="stat-block">
            <span>存活时间</span>
            <strong>{formatTime(stats.time)}</strong>
          </div>
        </div>

        <div className="modal-actions row-actions">
          <button
            type="button"
            tabIndex={-1}
            className="primary-button"
            {...press(onRetry)}
          >
            <PlayIcon />
            {isTest ? '再来一轮' : isBoss ? '再战 BOSS' : '再次下潜'}
          </button>
          <button
            type="button"
            tabIndex={-1}
            className="ghost-button"
            {...press(onMenu)}
          >
            返回主界面
          </button>
        </div>
      </section>
    </div>
  );
}

interface BackpackOverlayProps {
  hud: HudSnapshot;
  onClose: () => void;
}

/** Read-only inventory over the paused run: what the loadout is carrying. */
export function BackpackOverlay({ hud, onClose }: BackpackOverlayProps) {
  const weapon = WEAPONS[hud.weapon];
  const offhand = hud.offhand ? WEAPONS[hud.offhand] : null;
  const armor = ARMORS[hud.armor];
  const activeSpec = hud.activeModule ? ACTIVE_MODULES[hud.activeModule] : null;
  const activeCharged = activeSpec?.charges !== undefined;
  const spent = activeCharged && hud.activeCharges === 0;
  const cooling =
    activeSpec?.cooldown !== undefined && hud.activeCooldown > 0;
  const activeStatus = !activeSpec
    ? ''
    : activeCharged
      ? `剩余 ${hud.activeCharges} / ${activeSpec.charges} 次`
      : `冷却 ${activeSpec.cooldown} 秒 · ${
          cooling ? `剩余 ${hud.activeCooldown.toFixed(1)} 秒` : '就绪'
        }`;

  return (
    <div className="overlay modal-overlay">
      <section
        className="modal-panel backpack-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="backpack-title"
      >
        <span className="modal-eyebrow">INVENTORY · PAUSED</span>
        <h2 id="backpack-title" className="modal-title">
          背包
        </h2>
        <p className="modal-copy">
          本局携带的装备。战斗已冻结，关闭后回到暂停弹层。
        </p>

        <div className="backpack-grid">
          <div className="backpack-card">
            <span className="backpack-label">WEAPON</span>
            <span className="backpack-line">
              <strong style={{ color: weapon.color }}>{weapon.name}</strong>
              <em>{weapon.tag} · 主手</em>
            </span>
            {offhand && (
              <span className="backpack-line">
                <strong style={{ color: offhand.color }}>{offhand.name}</strong>
                <em>{offhand.tag} · 副手</em>
              </span>
            )}
          </div>

          <div className="backpack-card">
            <span className="backpack-label">ARMOR</span>
            <span className="backpack-line">
              <strong style={{ color: armor.color }}>{armor.name}</strong>
              <em>{armor.tag}</em>
            </span>
          </div>

          <div className="backpack-card">
            <span className="backpack-label">MODULE</span>
            {hud.modules.length > 0 ? (
              hud.modules.map((id) => (
                <span className="backpack-line" key={id}>
                  <strong style={{ color: MODULES[id].color }}>
                    {MODULES[id].name}
                  </strong>
                  <em>{MODULES[id].tag}</em>
                </span>
              ))
            ) : (
              <em className="backpack-empty">未携带被动模块</em>
            )}
          </div>

          <div className={`backpack-card backpack-active ${spent ? 'is-spent' : ''}`}>
            <span className="backpack-label">ACTIVE</span>
            {activeSpec ? (
              <>
                <span className="backpack-active-head">
                  <strong style={{ color: activeSpec.color }}>
                    {activeSpec.name}
                  </strong>
                  <b
                    className={`backpack-uses ${spent ? 'is-spent' : ''}`}
                    style={
                      activeSpec.cooldown !== undefined && cooling
                        ? { color: activeSpec.color }
                        : undefined
                    }
                  >
                    {activeCharged
                      ? hud.activeCharges
                      : cooling
                        ? hud.activeCooldown.toFixed(1)
                        : '0'}
                  </b>
                </span>
                <em>{activeStatus}</em>
                <p>{activeSpec.description}</p>
                {spent && (
                  <p className="backpack-spent">
                    已用尽：模块仍保留，数字停在 0。
                  </p>
                )}
              </>
            ) : (
              <em className="backpack-empty">未携带主动模块</em>
            )}
          </div>
        </div>

        <div className="modal-actions row-actions">
          <button
            type="button"
            tabIndex={-1}
            className="primary-button"
            {...press(onClose)}
          >
            返回暂停
          </button>
        </div>
        <span className="modal-hint">Esc 关闭 · 只读，不会改变本局装备</span>
      </section>
    </div>
  );
}

interface RotateOverlayProps {
  /** The browser can enter fullscreen and lock the orientation. */
  canAutoRotate: boolean;
  /** The last auto-rotate attempt was refused; fall back to a manual hint. */
  rotateBlocked: boolean;
  onEnterLandscape: () => void;
}

export function RotateOverlay({
  canAutoRotate,
  rotateBlocked,
  onEnterLandscape,
}: RotateOverlayProps) {
  return (
    <div className="rotate-overlay" role="alertdialog" aria-modal="true" aria-labelledby="rotate-title">
      <div className="rotate-panel">
        <p className="rotate-eyebrow">
          <span className="status-dot" />
          LANDSCAPE REQUIRED
        </p>
        <div className="rotate-graphic" aria-hidden="true">
          <svg viewBox="0 0 160 140" fill="none">
            <circle cx="80" cy="70" r="53" stroke="rgba(95, 246, 255, 0.16)" strokeDasharray="3 9" />
            <rect x="62" y="26" width="36" height="66" rx="8" stroke="#5ff6ff" strokeWidth="1.6" />
            <rect x="72" y="32" width="16" height="2" rx="1" fill="rgba(95, 246, 255, 0.6)" />
            <circle cx="80" cy="83" r="2" fill="#5ff6ff" />
            <path
              d="M31 95a53 53 0 0 1 18-69"
              stroke="rgba(95, 246, 255, 0.7)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="m43 21 10 6-10 7"
              stroke="#5ff6ff"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M129 45a53 53 0 0 1-18 69"
              stroke="rgba(255, 77, 125, 0.45)"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="3 6"
            />
          </svg>
        </div>
        <h2 id="rotate-title" className="rotate-title">
          请旋转至横屏
        </h2>
        <p className="rotate-copy">
          {canAutoRotate
            ? '点下面的按钮，直接切到横屏全屏；也可以手动把手机横过来。'
            : '这个浏览器不支持自动横屏，请手动把手机横过来。'}
        </p>

        {canAutoRotate && (
          <button
            type="button"
            tabIndex={-1}
            className="primary-button rotate-action"
            {...press(onEnterLandscape)}
          >
            <FullscreenIcon />
            横屏 + 全屏
          </button>
        )}

        {canAutoRotate && rotateBlocked && (
          <p className="rotate-warning">
            浏览器没有允许自动横屏，请手动把手机横过来。
          </p>
        )}

        <div className="rotate-controls">
          <span>左摇杆移动</span>
          <span>右侧开火</span>
          <span>自动锁定</span>
        </div>
        <p className="rotate-hint">横屏后提示自动消失</p>
      </div>
    </div>
  );
}
