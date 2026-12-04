import { useEffect, useRef, useState } from 'react';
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

  const [hud, setHud] = useState<GameHudSnapshot>({
    phase: 'menu',
    playerCount: 1,
    keysDefeated: 0,
    keysRequired: REQUIRED_KEYS_BY_PLAYERS[1],
    exitUnlocked: false,
    elapsedSeconds: 0,
    pointerLocked: false,
    players: [],
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new JupiterGameEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // ESC key to pause / resume
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        if (showSettings) {
          setShowSettings(false);
          return;
        }
        if (showControls) {
          setShowControls(false);
          return;
        }
        if (hud.phase === 'playing') {
          engineRef.current?.setPhase('paused');
        } else if (hud.phase === 'paused') {
          engineRef.current?.setPhase('playing');
        }
      }
      if (e.code === 'Enter' && hud.phase === 'menu' && !showSettings && !showControls) {
        engineRef.current?.startNewGame(selectedPlayers);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, selectedPlayers, showSettings, showControls]);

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
    <div className="relative w-screen h-screen overflow-hidden bg-[#04060a]">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Main Menu */}
      {hud.phase === 'menu' && (
        <MainMenu
          playerCount={selectedPlayers}
          onSelectPlayerCount={setSelectedPlayers}
          onStartGame={handleStartGame}
          onOpenSettings={() => setShowSettings(true)}
          onOpenControls={() => setShowControls(true)}
        />
      )}

      {/* Active HUD */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <GameHUD
          hud={hud}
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
        />
      )}

      {/* Victory / Game Over Screens */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <EndScreen
          victory={hud.phase === 'victory'}
          hud={hud}
          onRetry={() => engineRef.current?.startNewGame(hud.playerCount)}
          onMenu={() => engineRef.current?.returnToMenu()}
        />
      )}

      {/* Modals */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showControls && <ControlsModal onClose={() => setShowControls(false)} />}
    </div>
  );
}
