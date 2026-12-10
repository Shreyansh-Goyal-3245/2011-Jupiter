import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { LanLobbyModal } from './components/LanLobbyModal';
import { MainMenu } from './components/MainMenu';
import { MissionPuzzleModal } from './components/MissionPuzzleModal';
import { MobileControls } from './components/MobileControls';
import {
  ControlsModal,
  EndScreen,
  PauseMenu,
  SettingsModal,
} from './components/Overlays';
import { soundEngine } from './game/audio';
import { JupiterGameEngine } from './game/engine';
import { lanClient } from './game/lanClient';
import {
  DEFAULT_SETTINGS,
  GameHudSnapshot,
  GameSettings,
  LanLobbyState,
  MISSION_SEQUENCE,
  MenuNavEvent,
  PlayerCount,
  REQUIRED_KEYS_BY_PLAYERS,
  isTouchPrimaryDevice,
  savePersistedSettings,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JupiterGameEngine | null>(null);

  const [selectedPlayers, setSelectedPlayers] = useState<PlayerCount>(1);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showLanLobby, setShowLanLobby] = useState(false);
  const [lanLobby, setLanLobby] = useState<LanLobbyState>(() => lanClient.getState());
  const [menuFocus, setMenuFocus] = useState(1);

  const [hud, setHud] = useState<GameHudSnapshot>({
    phase: 'menu',
    playerCount: 1,
    activeInputMode: isTouchPrimaryDevice() ? 'touch' : 'keyboard_mouse',
    isPortrait: typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
    keysDefeated: 0,
    keysRequired: REQUIRED_KEYS_BY_PLAYERS[1],
    activeKeysCount: 0,
    exitUnlocked: false,
    securityUnlocked: false,
    elapsedSeconds: 0,
    pointerLocked: false,
    fps: 60,
    frameMs: 16.7,
    mission: {
      currentIndex: 0,
      totalMissions: MISSION_SEQUENCE.length,
      completedCount: 0,
      activeMissionId: MISSION_SEQUENCE[0].id,
      title: MISSION_SEQUENCE[0].title,
      location: MISSION_SEQUENCE[0].location,
      progress: 0,
      progressMax: 4,
      escapePhase: false,
      escapeKeyStatus: 'unfound',
      escapeKeyHolderLabel: null,
      bannerText: null,
    },
    activePuzzle: null,
    joinedSlots: [],
    notifications: [],
    players: [],
    escapeOrder: [],
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new JupiterGameEngine(el, (snapshot) => {
      setHud(snapshot);
      if (snapshot.phase === 'menu' && snapshot.joinedSlots.length > 0) {
        setSelectedPlayers((prev) =>
          Math.max(prev, Math.min(4, snapshot.joinedSlots.length)) as PlayerCount
        );
      }
    });
    engine.setLanCallbacks({
      onHostMatchState: (state) => lanClient.sendMatchState(state),
      onClientPose: (pose) => lanClient.sendClientPose(pose),
      onClientAction: (action) => lanClient.sendClientAction(action),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Subscribe to LAN WebSocket Lobby & Match Events
  useEffect(() => {
    const unsubLobby = lanClient.subscribe((state) => {
      setLanLobby(state);
    });
    const unsubMatch = lanClient.onMatchEvent((ev) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (ev.kind === 'match_started') {
        const isHost = ev.room.hostId === lanClient.getState().clientId;
        setShowLanLobby(false);
        setShowSettings(false);
        setShowControls(false);
        engine.startLanMatch(
          isHost ? 'host' : 'client',
          ev.room.id,
          ev.localSlotIndex,
          ev.room.hostUsername,
          ev.room.players
        );
      } else if (ev.kind === 'match_rejoin') {
        const isHost = ev.room.hostId === lanClient.getState().clientId;
        setShowLanLobby(false);
        engine.startLanMatch(
          isHost ? 'host' : 'client',
          ev.room.id,
          ev.localSlotIndex,
          ev.room.hostUsername,
          ev.room.players,
          ev.latestMatchState ?? undefined
        );
      } else if (ev.kind === 'state_sync') {
        engine.applyNetMatchState(ev.state);
      } else if (ev.kind === 'client_pose') {
        engine.applyRemotePlayerPose(ev.pose);
      } else if (ev.kind === 'client_action') {
        engine.applyRemoteClientAction(ev.action);
      } else if (ev.kind === 'kicked') {
        engine.returnToMenu();
        setShowLanLobby(true);
      }
    });

    return () => {
      unsubLobby();
      unsubMatch();
    };
  }, []);

  // Maintain WS connection strictly according to optional localNetworkEnabled toggle
  useEffect(() => {
    if (settings.localNetworkEnabled) {
      lanClient.connect(settings.username);
    } else {
      lanClient.disconnect();
      setShowLanLobby(false);
    }
  }, [settings.localNetworkEnabled, settings.username]);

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
        if (showLanLobby) {
          setShowLanLobby(false);
          return;
        }
        if (showSettings) {
          setShowSettings(false);
          return;
        }
        if (showControls) {
          setShowControls(false);
          return;
        }
        if (hud.activePuzzle) {
          engine.closeMissionPuzzle();
          return;
        }
        if (hud.phase === 'playing') {
          engine.setPhase('paused');
        } else if (hud.phase === 'paused') {
          engine.setPhase('playing');
        }
        return;
      }

      if (hud.phase === 'menu' && !showSettings && !showControls && !showLanLobby) {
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
  }, [hud.phase, hud.activePuzzle, selectedPlayers, showSettings, showControls, showLanLobby, menuFocus]);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    savePersistedSettings(next);
    engineRef.current?.updateSettings(next);
    if (next.localNetworkEnabled && next.username.trim()) {
      lanClient.setUsername(next.username.trim());
    }
  };

  const handleStartGame = () => {
    soundEngine.unlock();
    setShowSettings(false);
    setShowControls(false);
    setShowLanLobby(false);
    engineRef.current?.startNewGame(selectedPlayers);
  };

  const handleQuitToMenu = () => {
    if (hud.isLanMatch) {
      lanClient.leaveRoom();
    }
    engineRef.current?.returnToMenu();
  };

  const handleMoveVector = useCallback((right: number, forward: number) => {
    engineRef.current?.getInputManager().setTouchMoveVector(right, forward);
  }, []);

  const handleLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.getInputManager().addTouchLookDelta(dx, dy);
  }, []);

  const handleButtonState = useCallback(
    (btn: Parameters<ReturnType<JupiterGameEngine['getInputManager']>['setTouchButtonState']>[0], pressed: boolean) => {
      engineRef.current?.getInputManager().setTouchButtonState(btn, pressed);
    },
    []
  );

  const handleButtonTap = useCallback(
    (btn: Parameters<ReturnType<JupiterGameEngine['getInputManager']>['triggerTouchButtonTap']>[0]) => {
      engineRef.current?.getInputManager().triggerTouchButtonTap(btn);
    },
    []
  );

  const handleSelectSlot = useCallback((slotIndex: number) => {
    engineRef.current?.getInputManager().selectTouchSlot(slotIndex);
  }, []);

  const handleClearTouchInputs = useCallback(() => {
    engineRef.current?.getInputManager().clearTouchInputs();
  }, []);

  const handleUnlockAudio = useCallback(() => {
    soundEngine.unlock();
  }, []);

  const localPlayers = hud.players.filter((p) => !p.isRemote);
  const primaryTouchPlayer =
    localPlayers.find((p) => p.deviceType === 'touch') ?? localPlayers[0] ?? null;
  const showTouchOverlay =
    hud.phase === 'playing' &&
    hud.activeInputMode === 'touch' &&
    !hud.activePuzzle &&
    !showSettings &&
    !showControls &&
    !showLanLobby &&
    primaryTouchPlayer !== null &&
    !primaryTouchPlayer.downed &&
    !primaryTouchPlayer.escaped;

  return (
    <div className="relative w-screen h-[100dvh] overflow-hidden bg-[#020306]">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Dynamic Device Join / Mission Notification Stack */}
      {hud.notifications.length > 0 && (
        <div
          className={`fixed ${
            hud.phase === 'playing' ? 'top-14 sm:top-12' : 'top-10'
          } right-3 z-50 flex flex-col gap-1.5 pointer-events-none max-w-[260px]`}
        >
          {hud.notifications.map((n) => (
            <div
              key={n.id}
              className={`px-3 py-1.5 font-mono text-[10px] sm:text-[11px] tracking-wider border shadow-lg ${
                n.tone === 'join'
                  ? 'bg-emerald-950/92 border-emerald-400/70 text-emerald-200'
                  : n.tone === 'warn'
                    ? 'bg-amber-950/92 border-amber-400/75 text-amber-200'
                    : n.tone === 'mission'
                      ? 'bg-[#191205]/95 border-amber-400/80 text-amber-200'
                      : 'bg-[#0b121c]/92 border-sky-400/70 text-sky-200'
              }`}
            >
              {n.message}
            </div>
          ))}
        </div>
      )}

      {/* Subtle LAN Reconnect Toast when connection drops temporarily during match */}
      {hud.isLanMatch && lanLobby.reconnecting && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-amber-950/95 border border-amber-400 px-3 py-1 font-mono text-[11px] text-amber-200 tracking-wider">
          LAN CONNECTION INTERRUPTED — RECONNECTING...
        </div>
      )}

      {/* Main Menu */}
      {hud.phase === 'menu' && (
        <MainMenu
          playerCount={selectedPlayers}
          joinedSlots={hud.joinedSlots}
          activeInputMode={hud.activeInputMode}
          isPortrait={hud.isPortrait}
          focusIndex={menuFocus}
          localNetworkEnabled={settings.localNetworkEnabled}
          lanLobby={lanLobby}
          onSelectPlayerCount={setSelectedPlayers}
          onRemoveSlot={(idx) => engineRef.current?.removePlayerSlot(idx)}
          onStartGame={handleStartGame}
          onOpenSettings={() => setShowSettings(true)}
          onOpenControls={() => setShowControls(true)}
          onToggleLocalNetwork={() =>
            handleSettingsChange({
              ...settings,
              localNetworkEnabled: !settings.localNetworkEnabled,
            })
          }
          onOpenLanLobby={() => setShowLanLobby(true)}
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

      {/* Touch Portrait / Mobile Controls (Hidden automatically on Keyboard+Mouse / Controller) */}
      {showTouchOverlay && primaryTouchPlayer && (
        <MobileControls
          player={primaryTouchPlayer}
          isPortrait={hud.isPortrait}
          onMoveVector={handleMoveVector}
          onLookDelta={handleLookDelta}
          onButtonState={handleButtonState}
          onButtonTap={handleButtonTap}
          onSelectSlot={handleSelectSlot}
          onClearTouchInputs={handleClearTouchInputs}
          onUnlockAudio={handleUnlockAudio}
        />
      )}

      {/* Interactive Cooperative Mission Console Modal */}
      {hud.phase === 'playing' && hud.activePuzzle && (
        <MissionPuzzleModal
          puzzle={hud.activePuzzle}
          onConnectWire={(l, r) => engineRef.current?.connectWirePuzzle(l, r)}
          onSetCommsBand={(b, val) => engineRef.current?.setCommsBandPuzzle(b, val)}
          onToggleValve={(v) => engineRef.current?.toggleExitValvePuzzle(v)}
          onClose={() => engineRef.current?.closeMissionPuzzle()}
          subscribeNav={subscribeNav}
        />
      )}

      {/* Pause Overlay */}
      {hud.phase === 'paused' && !showSettings && !showControls && !showLanLobby && (
        <PauseMenu
          isLanMatch={Boolean(hud.isLanMatch)}
          onResume={() => engineRef.current?.setPhase('playing')}
          onRestart={() => engineRef.current?.startNewGame(hud.playerCount)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenControls={() => setShowControls(true)}
          onQuit={handleQuitToMenu}
          subscribeNav={subscribeNav}
        />
      )}

      {/* Victory / Game Over Screens */}
      {(hud.phase === 'victory' || hud.phase === 'gameover') && (
        <EndScreen
          victory={hud.phase === 'victory'}
          hud={hud}
          onRetry={() => engineRef.current?.startNewGame(hud.playerCount)}
          onMenu={handleQuitToMenu}
          subscribeNav={subscribeNav}
        />
      )}

      {/* Modals */}
      {showLanLobby && settings.localNetworkEnabled && (
        <LanLobbyModal
          lobby={lanLobby}
          username={settings.username}
          onUpdateUsername={(name) => {
            handleSettingsChange({ ...settings, username: name });
            lanClient.setUsername(name);
          }}
          onCreateRoom={(roomName) => lanClient.createRoom(roomName)}
          onJoinRoom={(roomId) => lanClient.joinRoom(roomId)}
          onLeaveRoom={() => lanClient.leaveRoom()}
          onKickPlayer={(targetId) => lanClient.kickPlayer(targetId)}
          onInvitePlayer={(targetId) => lanClient.invitePlayer(targetId)}
          onToggleReady={() => lanClient.toggleReady()}
          onStartMatch={() => lanClient.startMatch()}
          onDismissInvite={() => lanClient.dismissInvite()}
          onClearError={() => lanClient.clearError()}
          onClose={() => setShowLanLobby(false)}
        />
      )}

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
