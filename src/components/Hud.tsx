import type { ComponentProps } from 'react';
import { ACTIVE_MODULES } from '../game/activeModules';
import { ARMORS } from '../game/armors';
import { MODULES, canDoubleShot } from '../game/modules';
import { ENEMY_LABELS, type HudSnapshot } from '../game/types';
import { WEAPONS } from '../game/weapons';
import { PauseIcon, SoundOffIcon, SoundOnIcon } from './Icons';
import { Minimap } from './Minimap';

interface HudProps {
  hud: HudSnapshot;
  onPause: () => void;
  onMute: () => void;
}

/**
 * The HUD buttons must answer on `pointerdown`: a tap with a second finger
 * (the first one is still holding the joystick) never turns into a `click`,
 * so an `onClick` pause button is dead while the player is moving.
 */
const press = (
  handler: () => void,
): Pick<
  ComponentProps<'button'>,
  'onPointerDown' | 'onContextMenu'
> => ({
  onPointerDown: (event) => {
    event.preventDefault();
    event.stopPropagation();
    handler();
  },
  onContextMenu: (event) => event.preventDefault(),
});

export function Hud({ hud, onPause, onMute }: HudProps) {
  const hpPercent = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const critical = hpPercent <= 30;
  const shieldPercent =
    hud.shieldMax > 0
      ? Math.max(0, Math.min(100, (hud.shield / hud.shieldMax) * 100))
      : 0;
  const shieldUp = hud.shieldMax > 0 && hud.shield >= hud.shieldMax;
  const armor = ARMORS[hud.armor];
  const moduleSpecs = hud.modules.map((id) => MODULES[id]);
  const activeSpec = hud.activeModule ? ACTIVE_MODULES[hud.activeModule] : null;
  const activeCharged = activeSpec?.charges !== undefined;
  const activeSpent = activeCharged && hud.activeCharges === 0;
  const activeCooling =
    activeSpec?.cooldown !== undefined && hud.activeCooldown > 0;
  const activeText = !activeSpec
    ? ''
    : activeCharged
      ? `×${hud.activeCharges}`
      : activeCooling
        ? `${hud.activeCooldown.toFixed(1)}s`
        : '就绪';
  const activeTitle = !activeSpec
    ? ''
    : activeCharged
      ? `剩余 ${hud.activeCharges} 次`
      : activeCooling
        ? `冷却 ${hud.activeCooldown.toFixed(1)} 秒`
        : '可释放';
  const moduleNames = moduleSpecs.map((spec) => spec.name).join(' · ');
  const moduleColor = moduleSpecs[0]?.color ?? 'rgba(151, 209, 222, 0.55)';
  const moduleRange = moduleSpecs.reduce(
    (sum, spec) => sum + (spec.rangeBonus ?? 0),
    0,
  );
  const showRange = moduleRange > 0 && WEAPONS[hud.weapon].range !== undefined;
  const effectText = moduleSpecs.some((spec) => spec.effectLevel !== undefined)
    ? ` · 特效 Lv${hud.effectLevel} ${Math.round(hud.effectChance * 100)}%`
    : '';
  const doubleShot = moduleSpecs.find((spec) => spec.doubleShot)?.doubleShot;
  const dodgeEligible =
    doubleShot !== undefined &&
    canDoubleShot(WEAPONS[hud.weapon], doubleShot.minCooldown);
  const dodgeText =
    doubleShot && dodgeEligible && hud.dodgeWindow > 0
      ? ` · 连击 ${hud.dodgeWindow.toFixed(1)}s`
      : '';
  // Guard, field and overflow armors have no shield bar; their HUD line
  // reports what they are doing instead (guard up, slowed shots, banked HP).
  const showArmorLine =
    armor.guard !== undefined ||
    armor.field !== undefined ||
    armor.overheal !== undefined;
  const armorStatus = armor.guard
    ? hud.guardUp
      ? '举盾'
      : '收盾'
    : armor.field
      ? hud.slowCount > 0
        ? `${hud.slowCount} 发减速`
        : '待机'
      : hud.maxHpBonus > 0
        ? `MAX +${hud.maxHpBonus}`
        : '待机';
  const multiplier = 1 + Math.min(20, Math.max(0, hud.combo - 1)) * 0.1;
  const isTest = hud.mode === 'test';
  const isBoss = hud.mode === 'boss';
  const weapon = WEAPONS[hud.weapon];
  const bossDown = hud.bossMaxHp > 0 && hud.bossHp <= 0;
  const bossPercent =
    hud.bossMaxHp > 0
      ? Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100))
      : 0;

  const status = (() => {
    if (hud.roomKind === 'start') return '起始房 · 准备';
    if (hud.roomKind === 'portal') {
      return hud.portalActive ? '传送门已激活' : '传送门锁定';
    }
    if (hud.room === hud.shopRoom) {
      return hud.shopRemaining > 0 ? '商店 · 靠近商品购买' : '商店 · 已售罄';
    }
    if (hud.roomKind === 'special') return '特殊房 · 空置';
    if (hud.encounterActive) return `敌人 ${hud.enemiesRemaining}`;
    return `已清 ${hud.roomsCleared}/3 · 门已开`;
  })();

  // The meter is colour-coded so a drop is readable at a glance while playing:
  // green down to 55, amber below that, red once it is closer to 30.
  const fpsTone =
    hud.fps > 0 && hud.fps < 30 ? 'is-bad' : hud.fps > 0 && hud.fps < 55 ? 'is-warn' : '';
  const frameMs = hud.fps > 0 ? (1000 / hud.fps).toFixed(1) : null;

  // Test room names what is still alive for the selected enemy types. Keep it
  // compact once several types are mixed in the same wave.
  const testTotal = hud.testRoster.reduce((sum, entry) => sum + entry.count, 0);
  const testStatus =
    testTotal === 0
      ? '下一波准备中'
      : hud.testRoster.length <= 2
        ? hud.testRoster
            .map((entry) => `${ENEMY_LABELS[entry.kind]} ${entry.count}`)
            .join(' · ')
        : `敌人 ${testTotal} · ${ENEMY_LABELS[hud.testRoster[0].kind]} ${hud.testRoster[0].count} 等 ${hud.testRoster.length} 种`;

  const bossStatus = bossDown
    ? '压制核心已沉默'
    : `压制核心 · 第 ${hud.bossPhase} 阶段`;

  // The badge doubles as a mode readout: TEST shows the wave, BOSS the phase,
  // the dungeon the floor plus the room pips.
  const waveLabel = isTest ? 'TEST' : isBoss ? 'BOSS' : 'FLOOR';
  const waveValue = isTest
    ? String(hud.wave).padStart(2, '0')
    : isBoss
      ? `P${hud.bossPhase}`
      : String(hud.floor).padStart(2, '0');
  const waveStatus = isTest ? testStatus : isBoss ? bossStatus : status;
  const waveStatusTone = isTest
    ? hud.enemiesRemaining > 0
      ? 'danger'
      : 'waiting'
    : isBoss
      ? bossDown
        ? 'waiting'
        : 'danger'
      : hud.encounterActive
        ? 'danger'
        : hud.roomKind === 'portal' && hud.portalActive
          ? 'waiting'
          : '';

  return (
    <>
      <div className="hud">
        <div className="hud-left">
          <div className={`hp-row ${critical ? 'critical' : ''}`}>
            <span className="hud-label">HULL</span>
            <div className="hp-track">
              <div className="hp-fill" style={{ width: `${hpPercent}%` }} />
              <div className="hp-segments" />
            </div>
            <span className="hp-value">
              {hud.hp}
              <em>/{hud.maxHp}</em>
            </span>
          </div>
          {showArmorLine && (
            <div className="armor-row">
              <span className="hud-label">ARMOR</span>
              <strong style={{ color: armor.color }}>{armor.name}</strong>
              <em className={hud.guardUp ? 'is-guard' : ''}>{armorStatus}</em>
            </div>
          )}
          {hud.shieldMax > 0 && (
            <div className={`shield-row ${shieldUp ? 'is-full' : ''}`}>
              <span className="hud-label">SHIELD</span>
              <div className="shield-track">
                <div className="shield-fill" style={{ width: `${shieldPercent}%` }} />
                <div className="shield-segments" />
              </div>
              <span className="shield-value">
                {Math.ceil(hud.shield)}
                <em>/{hud.shieldMax}</em>
              </span>
            </div>
          )}
          <div className="armor-row module-row">
            <span className="hud-label">MODULE</span>
            <strong
              style={{ color: moduleColor }}
              title={moduleNames || undefined}
            >
              {moduleNames || '空'}
            </strong>
            <em>{`暴击 Lv${hud.critLevel} ${Math.round(hud.critChance * 100)}% · x${hud.critMult.toFixed(1)}${showRange ? ` · 射程 +${moduleRange}` : ''}${effectText}${dodgeText}`}</em>
          </div>
          {activeSpec && (
            <div className="armor-row active-row">
              <span className="hud-label">ACTIVE</span>
              <strong style={{ color: activeSpec.color }}>{activeSpec.name}</strong>
              <em
                className={`active-count ${
                  activeSpent ? 'is-spent' : activeCooling ? 'is-cooling' : 'is-ready'
                }`}
                title={activeTitle}
              >
                {activeText}
              </em>
            </div>
          )}
          <div className="score-row">
            <span className="hud-label">SCORE</span>
            <strong>{String(hud.score).padStart(6, '0')}</strong>
            {hud.mode === 'dungeon' && (
              <span className="gold-chip" title="本局金币">
                <i className="gold-dot" />
                {hud.gold}
              </span>
            )}
            {hud.combo >= 2 && (
              <span className="combo-tag" key={hud.combo}>
                x{multiplier.toFixed(1)} <em>{hud.combo} 连杀</em>
              </span>
            )}
          </div>
          <div className="weapon-row">
            <span className="hud-label">WEAPON</span>
            <strong style={{ color: weapon.color }}>{weapon.name}</strong>
            <em>
              {weapon.tag}
              {hud.offhand ? ` · 副 ${WEAPONS[hud.offhand].name}` : ''}
            </em>
          </div>
          {hud.interact && (
            <div className="weapon-row interact-row">
              <span className="hud-label">INTERACT</span>
              <strong style={{ color: '#ffd166' }}>{hud.interact.label}</strong>
              <em>按 J / 点按钮</em>
            </div>
          )}
        </div>

        <div className={`wave-badge ${isTest ? 'is-test' : isBoss ? 'is-boss' : 'is-dungeon'}`}>
          <span className="wave-label">{waveLabel}</span>
          <strong>{waveValue}</strong>
          <span className={`wave-status ${waveStatusTone}`}>{waveStatus}</span>
          {!isTest && !isBoss && (
            <span className="room-pips" aria-hidden="true">
              {[1, 2, 3].map((room) => (
                <i
                  key={room}
                  className={
                    hud.roomsCleared >= room
                      ? 'done'
                      : hud.room === room && hud.encounterActive
                        ? 'active'
                        : hud.room === room
                          ? 'current'
                          : ''
                  }
                />
              ))}
            </span>
          )}
        </div>

        <div className="hud-right">
          <div className="hud-actions">
            <button
              type="button"
              tabIndex={-1}
              className="icon-button"
              {...press(onMute)}
              aria-label={hud.muted ? '打开音效' : '关闭音效'}
              title={hud.muted ? '打开音效' : '关闭音效'}
            >
              {hud.muted ? <SoundOffIcon /> : <SoundOnIcon />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              className="icon-button"
              {...press(onPause)}
              aria-label="暂停游戏"
              title="暂停游戏"
            >
              <PauseIcon />
            </button>
          </div>
          <span
            className={`fps-meter ${fpsTone}`}
            title={frameMs ? `约 ${frameMs} ms/帧` : '帧率采样中'}
          >
            <span className="fps-value">{hud.fps > 0 ? hud.fps : '--'}</span>
            <span className="fps-unit">FPS</span>
          </span>
          <Minimap hud={hud} />
        </div>
      </div>

      {hud.bossMaxHp > 0 && (
        <div className={`boss-hud ${bossDown ? 'is-down' : ''}`}>
          <div className="boss-hud-head">
            <span className="boss-name">
              <i className="boss-dot" />
              压制核心
            </span>
            <span className="boss-hp-text">
              {hud.bossHp} / {hud.bossMaxHp}
            </span>
          </div>
          <div className="boss-track">
            <div className="boss-fill" style={{ width: `${bossPercent}%` }} />
            <div className="boss-segments" />
          </div>
        </div>
      )}
    </>
  );
}
