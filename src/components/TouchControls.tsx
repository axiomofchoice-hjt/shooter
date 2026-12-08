import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { ActiveModuleSpec } from '../game/activeModules';
import type { WeaponId } from '../game/types';
import { WEAPONS } from '../game/weapons';
import { BombIcon, DashIcon, RepairIcon, SwapIcon } from './Icons';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onFire: (active: boolean) => void;
  onCycleWeapon: () => void;
  onDodge: () => void;
  weapon: WeaponId;
  dodgeCooldown: number;
  interact: { action: 'take' | 'buy' | 'enter'; label: string } | null;
  /** Active module in the slot, or null when it is empty. */
  activeModule: ActiveModuleSpec | null;
  /** Uses left for a charge module. */
  activeCharges: number;
  /** Seconds left for a cooldown module; 0 when ready. */
  activeCooldown: number;
  onUseActiveModule: () => void;
}

// 视觉圆盘（.joystick-base）半径是 pad 宽度的 0.42 倍；
// 触摸感应半径是它的 2 倍（由 CSS 的 --joy-touch 决定），这里只控制旋钮能拉多远。
const MAX_KNOB_RATIO = 0.26;

export function TouchControls({
  onMove,
  onFire,
  onCycleWeapon,
  onDodge,
  weapon,
  dodgeCooldown,
  interact,
  activeModule,
  activeCharges,
  activeCooldown,
  onUseActiveModule,
}: TouchControlsProps) {
  const weaponSpec = WEAPONS[weapon];
  const interactLabel = interact
    ? interact.action === 'buy'
      ? '购买'
      : interact.action === 'enter'
        ? '传送'
        : '拾取'
    : 'FIRE';
  const padRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const stickPointer = useRef<number | null>(null);
  // Geometry is cached on touch-down: measuring the pad on every pointermove
  // forced a layout read per event, and moving the knob through React state
  // re-rendered the whole control cluster at the pointer rate (~120Hz), which
  // added input lag exactly when dodging needs to feel instant.
  const stickGeom = useRef({ centerX: 0, centerY: 0, max: 0 });
  const firePointer = useRef<number | null>(null);
  const [stickActive, setStickActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);

  useEffect(() => {
    return () => {
      onMove(0, 0);
      onFire(false);
    };
  }, [onMove, onFire]);

  const moveKnob = (x: number, y: number) => {
    const knob = knobRef.current;
    if (knob) {
      knob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
    }
  };

  const updateStick = (clientX: number, clientY: number) => {
    const { centerX, centerY, max } = stickGeom.current;
    if (max <= 0) return;
    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const length = Math.hypot(dx, dy);
    if (length > max) {
      dx = (dx / length) * max;
      dy = (dy / length) * max;
    }
    moveKnob(dx, dy);
    onMove(dx / max, dy / max);
  };

  const endStick = (pointerId?: number) => {
    if (pointerId !== undefined && stickPointer.current !== pointerId) return;
    stickPointer.current = null;
    setStickActive(false);
    moveKnob(0, 0);
    onMove(0, 0);
  };

  const endFire = (pointerId?: number) => {
    if (pointerId !== undefined && firePointer.current !== pointerId) return;
    firePointer.current = null;
    setFireActive(false);
    onFire(false);
  };

  return (
    <div className="touch-ui" aria-hidden="true">
      <div
        ref={padRef}
        className={`joystick-pad ${stickActive ? 'is-active' : ''}`}
        onPointerDown={(event) => {
          if (stickPointer.current !== null) return;
          stickPointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          const rect = event.currentTarget.getBoundingClientRect();
          stickGeom.current = {
            centerX: rect.left + rect.width / 2,
            centerY: rect.top + rect.height / 2,
            max: rect.width * MAX_KNOB_RATIO,
          };
          setStickActive(true);
          updateStick(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (stickPointer.current !== event.pointerId) return;
          updateStick(event.clientX, event.clientY);
        }}
        onPointerUp={(event) => endStick(event.pointerId)}
        onPointerCancel={(event) => endStick(event.pointerId)}
        onLostPointerCapture={(event) => endStick(event.pointerId)}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div className="joystick-base">
          <span className="joystick-tick tick-n" />
          <span className="joystick-tick tick-e" />
          <span className="joystick-tick tick-s" />
          <span className="joystick-tick tick-w" />
          <span className="joystick-ring" />
        </div>
        <div ref={knobRef} className="joystick-knob">
          <span />
        </div>
        <div className="joystick-label">MOVE</div>
      </div>

      <div className="fire-zone">
        <button
          type="button"
          tabIndex={-1}
          className={`fire-button ${fireActive ? 'is-active' : ''}`}
          onPointerDown={(event) => {
            event.preventDefault();
            if (firePointer.current !== null) return;
            firePointer.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            setFireActive(true);
            onFire(true);
          }}
          onPointerUp={(event) => endFire(event.pointerId)}
          onPointerCancel={(event) => endFire(event.pointerId)}
          onLostPointerCapture={(event) => endFire(event.pointerId)}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="fire-crosshair">
            <span />
          </span>
          <span className="fire-label">{interactLabel}</span>
          <span className="fire-sub">
            {interact ? '点按交互' : '按住连射'}
          </span>
        </button>

        {activeModule &&
          (() => {
            const charged = activeModule.charges !== undefined;
            const spent = charged && activeCharges === 0;
            const cooling =
              activeModule.cooldown !== undefined && activeCooldown > 0;
            const coolPercent = activeModule.cooldown
              ? Math.min(100, (activeCooldown / activeModule.cooldown) * 100)
              : 0;
            const status = spent
              ? '已用尽'
              : cooling
                ? `冷却 ${activeCooldown.toFixed(1)} 秒`
                : '可释放';
            return (
              <button
                type="button"
                tabIndex={-1}
                className={`ability-button ability-active ${spent ? 'is-spent' : ''} ${cooling ? 'is-cooling' : ''}`}
                style={
                  {
                    '--cool': `${coolPercent}%`,
                    '--active-color': activeModule.color,
                  } as CSSProperties
                }
                aria-label={`${activeModule.name}，${status}`}
                title={`${activeModule.name} · ${status}`}
                onPointerDown={(event) => {
                  event.preventDefault();
                  if (spent || cooling) return;
                  onUseActiveModule();
                }}
                onContextMenu={(event) => event.preventDefault()}
              >
                <span className="ability-icon">
                  {activeModule.carpet ? <BombIcon /> : <RepairIcon />}
                </span>
                <span className="ability-label">{activeModule.short}</span>
                {charged ? (
                  <span className="ability-count">{activeCharges}</span>
                ) : (
                  <span className="ability-cool" aria-hidden="true" />
                )}
              </button>
            );
          })()}

        <button
            type="button"
            tabIndex={-1}
            className="ability-button ability-switch"
          style={{ '--weapon-color': weaponSpec.color } as CSSProperties}
          aria-label={`切换武器，当前 ${weaponSpec.name}`}
          title={`切换武器（当前：${weaponSpec.name}）`}
          onPointerDown={(event) => {
            event.preventDefault();
            onCycleWeapon();
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="ability-icon">
            <SwapIcon />
          </span>
          <span className="ability-label">换枪</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          className={`ability-button ability-dodge ${dodgeCooldown > 0 ? 'is-cooling' : ''}`}
          style={{ '--cool': `${dodgeCooldown * 100}%` } as CSSProperties}
          aria-label="闪避：沿移动方向冲刺"
          title="闪避：沿移动方向冲刺"
          onPointerDown={(event) => {
            event.preventDefault();
            if (dodgeCooldown > 0) return;
            onDodge();
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="ability-icon">
            <DashIcon />
          </span>
          <span className="ability-label">闪避</span>
          <span className="ability-cool" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
