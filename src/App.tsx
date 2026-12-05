import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import {
  ControlsModal,
  EndScreen,
  PauseMenu,
  SettingsModal,
} from './components/Overlays';
import { JupiterGameEngine } from './game/engine';
import {
  DEFAULT_SETTINGS,
  GameHudSnapshot,
  GameSettings,
  MenuNavEvent,
  PlayerCount,
  REQUIRED_KEYS_BY_PLAYERS,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JupiterGameEngine | null>(null);

  const [selectedPlayers, setSelectedPlayers] = useState<PlayerCount>(1);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [menuFocus, setMenuFocus] = useState(1); // Default focus on New Game

  const [hud, setHud] = useState<GameHudSnapshot>({
    phase: 'menu',
    playerCount: 1,
    keysDefeated: 0,
    keysRequired: REQUIRED_KEYS_BY_PLAYERS[1],
    exitUnlocked: false,
    securityUnlocked: false,
    elapsedSeconds: 0,
    pointerLocked: false,
    joinedSlots: [],
    notifications: [],
    players: [],
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new JupiterGameEngine(el, (snapshot) => {
      setHud(snapshot);
      // Sync selectedPlayers up automatically if multiple devices dynamically join in the menu
      if (snapshot.phase === 'menu' && snapshot.joinedSlots.length > 0) {
        setSelectedPlayers((prev) =>
          Math.max(prev, Math.min(4, snapshot.joinedSlots.length)) as PlayerCount
        );
      }
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const subscribeNav = useCallback((cb: (ev: MenuNavEvent) => void) => {
    if (!engineRef.current) return () => {};
    return engineRef.current.onMenuNav(cb);
  }, []);

  // Global Pause + Main Menu controller/keyboard navigation
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    return engine.onMenuNav((ev) => {
      if (ev === 'pause') {
        if (showSettings) {
          setShowSettings(false);
          return;
        }
        if (showControls) {
          setShowControls(false);
          return;
        }
        if (hud.phase === 'playing') {
          engine.setPhase('paused');
        } else if (hud.phase === 'paused') {
          engine.setPhase('playing');
        }
        return;
      }

      // Main Menu controller/keyboard navigation (only when modals are closed)
      if (hud.phase === 'menu' && !showSettings && !showControls) {
        if (ev === 'up') {
          setMenuFocus((idx) => {
            if (idx === 1) return 0;
            if (idx === 2 || idx === 3) return 1;
            return 2;
          });
        } else if (ev === 'down') {
          setMenuFocus((idx) => {
            if (idx === 0) return 1;
            if (idx === 1) return 2;
            return 0;
          });
        } else if (ev === 'left') {
          if (menuFocus === 0) {
            setSelectedPlayers((c) => (c > 1 ? ((c - 1) as PlayerCount) : 4));
          } else if (menuFocus === 3) {
            setMenuFocus(2);
          }
        } else if (ev === 'right') {
          if (menuFocus === 0) {
            setSelectedPlayers((c) => (c < 4 ? ((c + 1) as PlayerCount) : 1));
          } else if (menuFocus === 2) {
            setMenuFocus(3);
          }
        } else if (ev === 'confirm') {
          if (menuFocus === 0 || menuFocus === 1) {
            engine.startNewGame(selectedPlayers);
          } else if (menuFocus === 2) {
            setShowSettings(true);
          } else if (menuFocus === 3) {
            setShowControls(true);
          }
        }
      }
    });
  }, [hud.phase, selectedPlayers, showSettings, showControls, menuFocus]);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleStartGame = () => {
    setShowSettings(false);
    setShowControls(false);
    engineRef.current?.startNewGame(selectedPlayers);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#020306]">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Dynamic Device Join / Disconnect Notification Stack */}
      {hud.notifications.length > 0 && (
        <div className="fixed top-12 right-4 z-50 flex flex-col gap-1.5 pointer-events-none max-w-xs">
          {hud.notifications.map((n) => (
            <div
              key={n.id}
              className={`px-3 py-1.5 font-mono text-[11px] tracking-wider border shadow-lg ${
                n.tone === 'join'
                  ? 'bg-emerald-950/92 border-emerald-400/70 text-emerald-200'
                  : n.tone === 'warn'
                    ? 'bg-amber-950/92 border-amber-400/75 text-amber-200'
                    : 'bg-[#0b121c]/92 border-sky-400/70 text-sky-200'
              }`}
            >
              {n.message}
            </div>
          ))}
        </div>
      )}

      {/* Main Menu */}
      {hud.phase === 'menu' && (
        <MainMenu
          playerCount={selectedPlayers}
          joinedSlots={hud.joinedSlots}
          focusIndex={menuFocus}
          onSelectPlayerCount={setSelectedPlayers}
          onRemoveSlot={(idx) => engineRef.current?.removePlayerSlot(idx)}
          onStartGame={handleStartGame}
          onOpenSettings={() => setShowSettings(true)}
          onOpenControls={() => setShowControls(true)}
        />
      )}

      {/* Active HUD */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <GameHUD
          hud={hud}
          settings={settings}
          onPause={() => engineRef.current?.setPhase('paused')}
          onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
        />
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && !showSettings && !showControls && (
        <PauseMenu
          onResume={() => engineRef.current?.setPhase('playing')}
          onRestart={() => engineRef.current?.startNewGame(hud.playerCount)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenControls={() => setShowControls(true)}
          onQuit={() => engineRef.current?.returnToMenu()}
          subscribeNav={subscribeNav}
        />
      )}

      {/* Victory / Game Over Screens */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <EndScreen
          victory={hud.phase === 'victory'}
          hud={hud}
          onRetry={() => engineRef.current?.startNewGame(hud.playerCount)}
          onMenu={() => engineRef.current?.returnToMenu()}
          subscribeNav={subscribeNav}
        />
      )}

      {/* Modals */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
          subscribeNav={subscribeNav}
        />
      )}

      {showControls && (
        <ControlsModal
          settings={settings}
          joinedSlots={hud.joinedSlots}
          onChangeSettings={handleSettingsChange}
          onClose={() => setShowControls(false)}
          subscribeNav={subscribeNav}
        />
      )}
    </div>
  );
}
