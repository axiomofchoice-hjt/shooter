import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { ShooterGame } from './game/Game';
import { createGamepadPoller, PAD_BUTTON } from './game/gamepad';
import {
  TEST_ENEMY_KINDS,
  INITIAL_HUD,
  type ActiveModuleId,
  type ArmorId,
  type GameStats,
  type ModuleId,
  type HudSnapshot,
  type RunLoadout,
  type TestEnemyKind,
  type TestRoomConfig,
  type WeaponId,
} from './game/types';
import { Hud } from './components/Hud';
import { TouchControls } from './components/TouchControls';
import { WeaponSwitch } from './components/WeaponSwitch';
import { ALL_WEAPONS, WEAPON_CAP } from './game/weapons';
import { ALL_MODULES } from './game/modules';
import { ACTIVE_MODULES } from './game/activeModules';
import {
  BackpackOverlay,
  GameOverOverlay,
  PauseOverlay,
  RotateOverlay,
  RunLoadoutOverlay,
  StartScreen,
  TestRoomSetup,
} from './components/Overlays';

type Phase = 'menu' | 'playing' | 'paused' | 'gameover';

function nextWeaponPick(selected: WeaponId[], id: WeaponId): WeaponId[] {
  if (selected.includes(id)) {
    return selected.filter((weapon) => weapon !== id);
  }
  // Two slots: one in hand, one on the escort drone.
  if (selected.length >= WEAPON_CAP) return selected;
  return ALL_WEAPONS.filter(
    (weapon) => weapon === id || selected.includes(weapon),
  );
}

function nextModulePick(selected: ModuleId[], id: ModuleId): ModuleId[] {
  if (selected.includes(id)) {
    return selected.filter((module) => module !== id);
  }
  // Any number of modules can be active; store them in canonical order.
  return ALL_MODULES.filter(
    (module) => module === id || selected.includes(module),
  );
}

function detectTouchDevice() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    navigator.maxTouchPoints > 0
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<ShooterGame | null>(null);
  const phaseRef = useRef<Phase>('menu');
  // One poller for the whole session so button edges survive re-renders.
  const [gamepad] = useState(createGamepadPoller);

  const [phase, setPhase] = useState<Phase>('menu');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [stats, setStats] = useState<GameStats | null>(null);
  const [victory, setVictory] = useState(false);
  const [isTouch, setIsTouch] = useState(detectTouchDevice);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // The test room opens with just the pulse rifle checked; every weapon is
  // listed and can be checked, so this is a selection, not a hidden state.
  const [testConfig, setTestConfig] = useState<TestRoomConfig>(() => ({
    weapons: ['pulse'],
    enemies: ['grunt'],
    armor: 'shield',
    modules: [],
    activeModule: null,
  }));
  const [testSetupOpen, setTestSetupOpen] = useState(false);
  // The F2 panel edits the run in progress, so this is its own draft rather
  // than the test-room config that seeds future runs.
  const [loadoutOpen, setLoadoutOpen] = useState(false);
  const [loadoutDraft, setLoadoutDraft] = useState<RunLoadout>(() => ({
    weapons: ['pulse'],
    armor: 'shield',
    modules: [],
    activeModule: null,
  }));
  const [backpackOpen, setBackpackOpen] = useState(false);
  const [fullscreenSupported] = useState(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as Document & { webkitFullscreenEnabled?: boolean };
    return Boolean(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
  });
  const [isPortrait, setIsPortrait] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(orientation: portrait)').matches;
  });
  // Both APIs are required for the portrait gate's one-tap rotate button.
  const [canAutoRotate] = useState(() => {
    if (typeof document === 'undefined' || typeof screen === 'undefined') {
      return false;
    }
    const doc = document as Document & { webkitFullscreenEnabled?: boolean };
    const fullscreen = Boolean(doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled);
    return fullscreen && Boolean(screen.orientation?.lock);
  });
  const [rotateBlocked, setRotateBlocked] = useState(false);
  const requiresLandscape = isTouch && isPortrait;

  const commitPhase = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new ShooterGame(canvas, {
      onHud: setHud,
      onGameOver: (nextStats, won) => {
        setStats(nextStats);
        setVictory(won);
        commitPhase('gameover');
      },
    });
    gameRef.current = game;
    return () => {
      game.dispose();
      gameRef.current = null;
    };
  }, [commitPhase]);

  const startGame = useCallback(() => {
    if (phaseRef.current === 'playing' || phaseRef.current === 'paused') return;
    setStats(null);
    setVictory(false);
    setTestSetupOpen(false);
    gameRef.current?.start('dungeon');
    commitPhase('playing');
  }, [commitPhase]);

  const startTestGame = useCallback(() => {
    if (phaseRef.current === 'playing' || phaseRef.current === 'paused') return;
    // The picker may be left completely empty; starting needs one of each.
    if (testConfig.weapons.length === 0 || testConfig.enemies.length === 0) return;
    setStats(null);
    setVictory(false);
    setTestSetupOpen(false);
    gameRef.current?.start('test', testConfig);
    commitPhase('playing');
  }, [commitPhase, testConfig]);

  const startBossRoom = useCallback(() => {
    if (phaseRef.current === 'playing' || phaseRef.current === 'paused') return;
    setStats(null);
    setVictory(false);
    setTestSetupOpen(false);
    gameRef.current?.start('boss');
    commitPhase('playing');
  }, [commitPhase]);

  const openTestSetup = useCallback(() => {
    if (phaseRef.current !== 'menu') return;
    setTestSetupOpen(true);
  }, []);

  const closeTestSetup = useCallback(() => {
    setTestSetupOpen(false);
  }, []);

  const toggleTestWeapon = useCallback((id: WeaponId) => {
    setTestConfig((prev) => ({
      ...prev,
      weapons: nextWeaponPick(prev.weapons, id),
    }));
  }, []);

  const selectTestArmor = useCallback((id: ArmorId) => {
    // One slot: picking an armor replaces the previous one.
    setTestConfig((prev) => ({ ...prev, armor: id }));
  }, []);

  const toggleTestModule = useCallback((id: ModuleId) => {
    setTestConfig((prev) => ({
      ...prev,
      modules: nextModulePick(prev.modules ?? [], id),
    }));
  }, []);

  const selectTestActiveModule = useCallback((id: ActiveModuleId | null) => {
    // One slot: picking again clears it, picking another replaces it.
    setTestConfig((prev) => ({ ...prev, activeModule: id }));
  }, []);

  const toggleTestEnemy = useCallback((kind: TestEnemyKind) => {
    setTestConfig((prev) => {
      if (prev.enemies.includes(kind)) {
        return { ...prev, enemies: prev.enemies.filter((enemy) => enemy !== kind) };
      }
      return {
        ...prev,
        enemies: TEST_ENEMY_KINDS.filter(
          (enemy) => enemy === kind || prev.enemies.includes(enemy),
        ),
      };
    });
  }, []);

  const retryGame = useCallback(() => {
    if (stats?.mode === 'test') startTestGame();
    else if (stats?.mode === 'boss') startBossRoom();
    else startGame();
  }, [stats, startBossRoom, startTestGame, startGame]);

  const resumeGame = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    gameRef.current?.setPaused(false);
    commitPhase('playing');
  }, [commitPhase]);

  const pauseGame = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    gameRef.current?.setPaused(true);
    commitPhase('paused');
  }, [commitPhase]);

  const openLoadout = useCallback(() => {
    const game = gameRef.current;
    if (!game) return;
    if (phaseRef.current === 'playing') pauseGame();
    else if (phaseRef.current !== 'paused') return;
    const current = game.getLoadout();
    setBackpackOpen(false);
    setLoadoutDraft({
      weapons: ALL_WEAPONS.filter((id) => current.weapons.includes(id)),
      armor: current.armor,
      modules: [...current.modules],
      activeModule: current.activeModule,
    });
    setLoadoutOpen(true);
  }, [pauseGame]);

  /** Close the panel without touching the run; it is still paused. */
  const closeLoadout = useCallback(() => {
    setLoadoutOpen(false);
  }, []);

  const toggleLoadoutWeapon = useCallback((id: WeaponId) => {
    setLoadoutDraft((prev) => ({
      ...prev,
      weapons: nextWeaponPick(prev.weapons, id),
    }));
  }, []);

  const selectLoadoutArmor = useCallback((id: ArmorId) => {
    setLoadoutDraft((prev) => ({ ...prev, armor: id }));
  }, []);

  const toggleLoadoutModule = useCallback((id: ModuleId) => {
    setLoadoutDraft((prev) => ({
      ...prev,
      modules: nextModulePick(prev.modules, id),
    }));
  }, []);

  const selectLoadoutActiveModule = useCallback(
    (id: ActiveModuleId | null) => {
      setLoadoutDraft((prev) => ({ ...prev, activeModule: id }));
    },
    [],
  );

  /** Open the read-only backpack, pausing the run first if needed. */
  const openBackpack = useCallback(() => {
    const phase = phaseRef.current;
    if (phase === 'playing') pauseGame();
    else if (phase !== 'paused') return;
    setBackpackOpen(true);
  }, [pauseGame]);

  const closeBackpack = useCallback(() => setBackpackOpen(false), []);

  const useActiveModule = useCallback(() => {
    gameRef.current?.useActiveModule();
  }, []);

  const applyLoadout = useCallback(() => {
    if (phaseRef.current !== 'paused') return;
    if (loadoutDraft.weapons.length === 0) return;
    gameRef.current?.applyLoadout(loadoutDraft);
    setLoadoutOpen(false);
    resumeGame();
  }, [loadoutDraft, resumeGame]);

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'playing') pauseGame();
    else if (phaseRef.current === 'paused') resumeGame();
  }, [pauseGame, resumeGame]);

  const returnToMenu = useCallback(() => {
    gameRef.current?.toMenu();
    setStats(null);
    setVictory(false);
    setLoadoutOpen(false);
    setBackpackOpen(false);
    commitPhase('menu');
  }, [commitPhase]);

  const toggleMute = useCallback(() => {
    gameRef.current?.toggleMute();
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (doc.fullscreenElement ?? doc.webkitFullscreenElement) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
        return;
      }
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      else await root.webkitRequestFullscreen?.();
      if (isTouch && screen.orientation?.lock) {
        try {
          await screen.orientation.lock('landscape');
        } catch {
          // Orientation lock is best-effort; some browsers reject it.
        }
      }
    } catch {
      // The browser may deny fullscreen (e.g. it is disabled in an iframe).
    }
  }, [isTouch]);

  /**
   * The portrait gate's action: one tap asks for fullscreen, then locks the
   * screen to landscape. Chrome on Android allows the lock only while the page
   * is fullscreen, so the two requests go together; browsers that refuse either
   * one keep the manual-rotate hint instead of failing silently.
   */
  const enterLandscapeFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    setRotateBlocked(false);
    let locked = false;
    try {
      if (!(doc.fullscreenElement ?? doc.webkitFullscreenElement)) {
        if (root.requestFullscreen) {
          await root.requestFullscreen({ navigationUI: 'hide' });
        } else {
          await root.webkitRequestFullscreen?.();
        }
      }
    } catch {
      // Fullscreen can be denied; still try the orientation lock.
    }
    try {
      await screen.orientation.lock('landscape');
      locked = true;
    } catch {
      // Safari and desktop browsers reject the lock.
    }
    if (!locked) {
      // A manual rotation during the awaits also counts as success.
      const stillPortrait =
        window.matchMedia('(orientation: portrait)').matches ||
        window.innerHeight > window.innerWidth;
      if (stillPortrait) setRotateBlocked(true);
    }
  }, []);

  useEffect(() => {
    if (!isPortrait) setRotateBlocked(false);
  }, [isPortrait]);

  useEffect(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const onChange = () => {
      setIsFullscreen(Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    onChange();
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const handleTouchMove = useCallback((x: number, y: number) => {
    gameRef.current?.setTouchMove(x, y);
  }, []);

  const handleTouchFire = useCallback((active: boolean) => {
    gameRef.current?.setTouchFire(active);
  }, []);

  const handleTouchDodge = useCallback(() => {
    gameRef.current?.triggerDodge();
  }, []);

  const cycleWeapon = useCallback(() => {
    gameRef.current?.cycleWeapon();
  }, []);

  useEffect(() => {
    // Buttons are game controls, not form fields: a click should not leave one
    // focused, or the next Enter/Space would re-trigger it. Keyboard play goes
    // through the global hotkeys instead (Enter / B / P / Esc).
    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const button = target.closest('button');
      if (button) button.blur();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    const updateOrientation = () => {
      setIsPortrait(
        window.matchMedia('(orientation: portrait)').matches ||
          window.innerHeight > window.innerWidth,
      );
    };
    const media = window.matchMedia('(pointer: coarse)');
    const orientationMedia = window.matchMedia('(orientation: portrait)');
    const update = () => {
      setIsTouch(media.matches || navigator.maxTouchPoints > 0);
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') setIsTouch(true);
    };
    update();
    updateOrientation();
    media.addEventListener?.('change', update);
    orientationMedia.addEventListener?.('change', updateOrientation);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', updateOrientation);
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      media.removeEventListener?.('change', update);
      orientationMedia.removeEventListener?.('change', updateOrientation);
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', updateOrientation);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  useEffect(() => {
    if (requiresLandscape && phaseRef.current === 'playing') {
      pauseGame();
    }
  }, [requiresLandscape, pauseGame]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;

      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)
      ) {
        event.preventDefault();
      }

      if (
        event.code === 'F2' &&
        (phaseRef.current === 'playing' || phaseRef.current === 'paused')
      ) {
        event.preventDefault();
        if (!event.repeat) {
          if (backpackOpen) openLoadout();
          else if (loadoutOpen) closeLoadout();
          else openLoadout();
        }
        return;
      }

      if (phaseRef.current === 'playing') {
        // Tab is a game control while a run is live, so it must never move
        // focus to the HUD buttons. F1 would otherwise open browser help.
        if (event.code === 'Tab' || event.code === 'F1') event.preventDefault();
        game.setKey(event.code, true);
        if (!event.repeat) {
          if (event.code === 'F1') {
            game.clearCurrentRoom();
          } else if (event.code === 'KeyL') {
            event.preventDefault();
            game.triggerDodge();
          } else if (event.code === 'Tab') {
            // Tab cycles forward, Shift+Tab back, matching pad LB / RB.
            game.cycleWeapon(event.shiftKey ? -1 : 1);
          } else if (event.code === 'KeyI') {
            // Active module: keyboard I, same as pad Y and the touch button.
            event.preventDefault();
            game.useActiveModule();
          }
        }
      }

      if (loadoutOpen) {
        if (
          event.code === 'Escape' ||
          event.code === 'KeyP' ||
          event.code === 'KeyB'
        ) {
          event.preventDefault();
          // Back out to the pause overlay; the run stays frozen.
          closeLoadout();
          return;
        }
        if (event.code === 'Enter') {
          // A focused chip handles Enter itself; everything else applies.
          const onControl =
            event.target instanceof Element && event.target.closest('button');
          if (!onControl) {
            event.preventDefault();
            applyLoadout();
          }
          return;
        }
      }

      if (testSetupOpen) {
        if (event.code === 'Escape' || event.code === 'KeyB') {
          event.preventDefault();
          closeTestSetup();
          return;
        }
        if (event.code === 'Enter') {
          // A focused chip handles Enter itself; everything else confirms.
          const onControl =
            event.target instanceof Element && event.target.closest('button');
          if (!onControl) {
            event.preventDefault();
            startTestGame();
          }
          return;
        }
      }

      if (backpackOpen) {
        if (
          event.code === 'Escape' ||
          event.code === 'KeyP' ||
          event.code === 'KeyB'
        ) {
          event.preventDefault();
          closeBackpack();
          return;
        }
      }

      if (event.code === 'KeyP' || event.code === 'Escape') {
        event.preventDefault();
        togglePause();
        return;
      }

      if (event.code === 'KeyT' && phaseRef.current === 'menu') {
        event.preventDefault();
        openTestSetup();
        return;
      }

      if (event.code === 'KeyB' && phaseRef.current === 'menu') {
        event.preventDefault();
        startBossRoom();
        return;
      }

      if (event.code === 'Enter') {
        if (phaseRef.current === 'menu') {
          event.preventDefault();
          startGame();
        } else if (phaseRef.current === 'gameover') {
          event.preventDefault();
          retryGame();
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      gameRef.current?.setKey(event.code, false);
    };

    const onBlur = () => {
      gameRef.current?.clearInput();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [applyLoadout, backpackOpen, closeBackpack, closeLoadout, closeTestSetup, loadoutOpen, openLoadout, openTestSetup, retryGame, startTestGame, startBossRoom, startGame, testSetupOpen, togglePause]);

  useEffect(() => {
    let raf = 0;

    const tick = () => {
      const pad = gamepad.poll();
      const game = gameRef.current;
      const phase = phaseRef.current;

      if (game) {
        if (phase === 'playing') {
          game.setGamepadMove(pad.moveX, pad.moveY);
          game.setGamepadFire(pad.fire);
          if (pad.pressed.has(PAD_BUTTON.dodge)) game.triggerDodge();
          if (pad.pressed.has(PAD_BUTTON.activeModule)) game.useActiveModule();
          if (pad.pressed.has(PAD_BUTTON.weaponPrev)) game.cycleWeapon(-1);
          if (pad.pressed.has(PAD_BUTTON.weaponNext)) game.cycleWeapon();
        } else {
          // Holding buttons through a menu transition must not leak into play.
          game.setGamepadMove(0, 0);
          game.setGamepadFire(false);
        }
      }

      if (backpackOpen) {
        // Read-only page: B (or Start) backs out to the pause overlay.
        if (
          pad.pressed.has(PAD_BUTTON.back) ||
          pad.pressed.has(PAD_BUTTON.pause)
        ) {
          closeBackpack();
        }
        raf = requestAnimationFrame(tick);
        return;
      }

      if (loadoutOpen) {
        // A / Start applies the draft and resumes, B backs out to the pause
        // overlay. The chips themselves still need a pointer or keyboard.
        if (pad.pressed.has(PAD_BUTTON.back)) closeLoadout();
        else if (
          pad.pressed.has(PAD_BUTTON.pause) ||
          pad.pressed.has(PAD_BUTTON.dodge)
        ) {
          applyLoadout();
        }
        raf = requestAnimationFrame(tick);
        return;
      }

      if (testSetupOpen) {
        // The loadout picker is a confirm dialog: A / Start starts the test
        // room with the saved config, B backs out.
        if (pad.pressed.has(PAD_BUTTON.back)) closeTestSetup();
        else if (
          pad.pressed.has(PAD_BUTTON.pause) ||
          pad.pressed.has(PAD_BUTTON.dodge)
        ) {
          startTestGame();
        }
        raf = requestAnimationFrame(tick);
        return;
      }

      if (pad.pressed.has(PAD_BUTTON.pause)) {
        if (phase === 'menu') startGame();
        else if (phase === 'gameover') retryGame();
        else togglePause();
      }
      if (pad.pressed.has(PAD_BUTTON.dodge)) {
        if (phase === 'menu') startGame();
        else if (phase === 'paused') resumeGame();
        else if (phase === 'gameover') retryGame();
      }
      if (pad.pressed.has(PAD_BUTTON.testRoom) && phase === 'menu') {
        openTestSetup();
      }
      if (pad.pressed.has(PAD_BUTTON.testRoom) && phase === 'paused') {
        openLoadout();
      }
      if (pad.pressed.has(PAD_BUTTON.back)) {
        if (phase === 'menu') startBossRoom();
        else if (phase === 'paused' || phase === 'gameover') returnToMenu();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [
    applyLoadout,
    backpackOpen,
    closeBackpack,
    closeLoadout,
    closeTestSetup,
    loadoutOpen,
    openLoadout,
    openTestSetup,
    retryGame,
    resumeGame,
    returnToMenu,
    startBossRoom,
    startTestGame,
    startGame,
    testSetupOpen,
    togglePause,
  ]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && phaseRef.current === 'playing') {
        pauseGame();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [pauseGame]);

  return (
    <div className={`app phase-${phase} ${isTouch ? 'is-touch' : 'is-desktop'}`}>
      <canvas
        ref={canvasRef}
        className="game-canvas"
        onContextMenu={(event) => event.preventDefault()}
      />
      <div className="vignette-overlay" aria-hidden="true" />
      <div className="scanline-overlay" aria-hidden="true" />

      {(phase === 'playing' || phase === 'paused') && (
        <Hud hud={hud} onPause={pauseGame} onMute={toggleMute} />
      )}

      {phase === 'playing' && (
        <WeaponSwitch weapon={hud.weapon} onCycle={cycleWeapon} readOnly={isTouch} />
      )}

      {phase === 'playing' && isTouch && (
        <TouchControls
          onMove={handleTouchMove}
          onFire={handleTouchFire}
          onCycleWeapon={cycleWeapon}
          onDodge={handleTouchDodge}
          weapon={hud.weapon}
          dodgeCooldown={hud.dodgeCooldown}
          interact={hud.interact}
          activeModule={
            hud.activeModule ? ACTIVE_MODULES[hud.activeModule] : null
          }
          activeCharges={hud.activeCharges}
          activeCooldown={hud.activeCooldown}
          onUseActiveModule={useActiveModule}
        />
      )}

      {phase === 'menu' && (
        <StartScreen
          isTouch={isTouch}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          testWeaponCount={testConfig.weapons.length}
          testEnemyCount={testConfig.enemies.length}
          onToggleFullscreen={toggleFullscreen}
          onStart={startGame}
          onOpenTest={openTestSetup}
          onStartBoss={startBossRoom}
        />
      )}

      {phase === 'menu' && testSetupOpen && (
        <TestRoomSetup
          config={testConfig}
          onToggleWeapon={toggleTestWeapon}
          onToggleEnemy={toggleTestEnemy}
          onSelectArmor={selectTestArmor}
          onToggleModule={toggleTestModule}
          onSelectActiveModule={selectTestActiveModule}
          onStart={startTestGame}
          onClose={closeTestSetup}
        />
      )}

      {phase === 'paused' && !loadoutOpen && !backpackOpen && (
        <PauseOverlay
          onResume={resumeGame}
          onLoadout={openLoadout}
          onBackpack={openBackpack}
          onMenu={returnToMenu}
        />
      )}

      {phase === 'paused' && backpackOpen && (
        <BackpackOverlay hud={hud} onClose={closeBackpack} />
      )}

      {phase === 'paused' && loadoutOpen && (
        <RunLoadoutOverlay
          loadout={loadoutDraft}
          onToggleWeapon={toggleLoadoutWeapon}
          onSelectArmor={selectLoadoutArmor}
          onToggleModule={toggleLoadoutModule}
          onSelectActiveModule={selectLoadoutActiveModule}
          onApply={applyLoadout}
          onCancel={closeLoadout}
        />
      )}

      {phase === 'gameover' && stats && (
        <GameOverOverlay
          stats={stats}
          victory={victory}
          onRetry={retryGame}
          onMenu={returnToMenu}
        />
      )}

      {requiresLandscape && (
        <RotateOverlay
          canAutoRotate={canAutoRotate}
          rotateBlocked={rotateBlocked}
          onEnterLandscape={enterLandscapeFullscreen}
        />
      )}
    </div>
  );
}
