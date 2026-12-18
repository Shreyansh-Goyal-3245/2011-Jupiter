import { useCallback, useEffect, useRef, useState } from 'react';
import { ContinueModal } from './components/ContinueModal';
import { CrewSelectModal } from './components/CrewSelectModal';
import { GameHUD } from './components/GameHUD';
import { LanLobbyModal } from './components/LanLobbyModal';
import { MainMenu } from './components/MainMenu';
import { MobileControls } from './components/MobileControls';
import { AccountModal } from './components/AccountModal';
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
  OfflineSavesLoadResult,
  buildOfflineSaveSummary,
  clearCorruptedOfflineSaves,
  deleteOfflineSave,
  loadOfflineSaves,
} from './game/saveSystem';
import {
  DEFAULT_SETTINGS,
  GameHudSnapshot,
  GameSettings,
  LanLobbyState,
  MISSION_SEQUENCE,
  MenuNavEvent,
  OfflineSaveRecord,
  PlayerCount,
  REQUIRED_KEYS_BY_PLAYERS,
  isTouchPrimaryDevice,
  savePersistedSettings,
} from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JupiterGameEngine | null>(null);
  const pendingPartyCodeRef = useRef<string | null>(null);

  const [selectedPlayers, setSelectedPlayers] = useState<PlayerCount>(1);
  const pgTokenRef = useRef<string | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => {
    if (typeof window !== 'undefined') {
      const urlCode = new URLSearchParams(window.location.search).get('party');
      if (urlCode && urlCode.trim().length > 0 && !DEFAULT_SETTINGS.localNetworkEnabled) {
        return { ...DEFAULT_SETTINGS, localNetworkEnabled: true };
      }
    }
    return DEFAULT_SETTINGS;
  });
  const [showSettings, setShowSettings] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showLanLobby, setShowLanLobby] = useState(false);
  const [showContinueModal, setShowContinueModal] = useState(false);
  const [pendingCrewSelect, setPendingCrewSelect] = useState<{
    count: PlayerCount;
    save?: OfflineSaveRecord;
  } | null>(null);
  const [highlightedDevices, setHighlightedDevices] = useState<Record<string, number>>({});
  const [menuNotice, setMenuNotice] = useState<string | null>(null);
  const [saveStatusMsg, setSaveStatusMsg] = useState<string | null>(null);
  const [accountStatusMsg, setAccountStatusMsg] = useState<string | null>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountMode, setAccountMode] = useState<'guest' | 'jupiter' | 'planet_games'>(() => {
    try {
      const saved = localStorage.getItem('jupiter2011_jupiter_account');
      if (saved) return 'jupiter';
    } catch {
      // ignore
    }
    return 'guest';
  });
  const [pgUsernameKey, setPgUsernameKey] = useState<string | null>(null);
  const [pgUsername, setPgUsername] = useState<string | null>(() => {
    try {
      return localStorage.getItem('jupiter2011_jupiter_account') || null;
    } catch {
      return null;
    }
  });
  const accountModeRef = useRef(accountMode);
  const pgUsernameKeyRef = useRef(pgUsernameKey);
  useEffect(() => {
    accountModeRef.current = accountMode;
    pgUsernameKeyRef.current = pgUsernameKey;
  }, [accountMode, pgUsernameKey]);
  const [offlineSavesState, setOfflineSavesState] = useState<OfflineSavesLoadResult>(() =>
    loadOfflineSaves()
  );
  const [lanLobby, setLanLobby] = useState<LanLobbyState>(() => lanClient.getState());
  const [menuFocus, setMenuFocus] = useState(() =>
    loadOfflineSaves().saves.length > 0 ? 1 : 2
  );

  const refreshOfflineSaves = useCallback(() => {
    setOfflineSavesState(loadOfflineSaves());
  }, []);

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
      progressMax: 5,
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

  // Read optional ?party=CODE invite link once on startup
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('party')?.trim().toUpperCase();
    if (code) {
      pendingPartyCodeRef.current = code;
      setShowLanLobby(true);
      params.delete('party');
      const cleanedSearch = params.toString();
      const nextUrl = `${window.location.pathname}${cleanedSearch ? `?${cleanedSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  // Read optional ?pgToken= identity token once on startup (Planet Games integration)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const token = params.get('pgToken')?.trim();
    if (token) {
      pgTokenRef.current = token;
      params.delete('pgToken');
      const cleanedSearch = params.toString();
      const nextUrl = `${window.location.pathname}${cleanedSearch ? `?${cleanedSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new JupiterGameEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    const unsubPing = engine.onDevicePing((deviceId) => {
      const expiresAt = Date.now() + 850;
      setHighlightedDevices((prev) => ({ ...prev, [deviceId]: expiresAt }));
      window.setTimeout(() => {
        setHighlightedDevices((prev) => {
          const cur = prev[deviceId];
          if (!cur || cur > Date.now()) return prev;
          const next = { ...prev };
          delete next[deviceId];
          return next;
        });
      }, 880);
    });
    engine.setLanCallbacks({
      onHostMatchState: (state) => lanClient.sendMatchState(state),
      onClientPose: (pose) => lanClient.sendClientPose(pose),
      onClientAction: (action) => lanClient.sendClientAction(action),
    });
    engineRef.current = engine;

    return () => {
      unsubPing();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Only allow unjoined inputs to auto-join while directly on the Main Menu with no modal open
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const canJoin =
      hud.phase === 'menu' &&
      !pendingCrewSelect &&
      !showContinueModal &&
      !showSettings &&
      !showControls &&
      !showLanLobby;
    engine.setAllowJoining(canJoin);
  }, [
    hud.phase,
    pendingCrewSelect,
    showContinueModal,
    showSettings,
    showControls,
    showLanLobby,
  ]);

  // Refresh saved runs summary whenever returning to Main Menu
  useEffect(() => {
    if (hud.phase === 'menu') {
      refreshOfflineSaves();
      setSaveStatusMsg(null);
      if (settings.localNetworkEnabled && lanLobby.connected) {
        lanClient.requestSavedSessions();
      }
    }
  }, [hud.phase, refreshOfflineSaves, settings.localNetworkEnabled, lanLobby.connected]);

  // Subscribe to Party WebSocket Lobby & Match Events
  useEffect(() => {
    const unsubLobby = lanClient.subscribe((state) => {
      setLanLobby(state);
      if (state.accountMode === 'planet_games' && (state.accountMode !== accountModeRef.current || state.pgUsernameKey !== pgUsernameKeyRef.current)) {
        setAccountMode(state.accountMode);
        setPgUsernameKey(state.pgUsernameKey ?? null);
        setPgUsername(state.pgUsernameKey ? state.username : null);
      }
      if (state.connected && pendingPartyCodeRef.current) {
        const code = pendingPartyCodeRef.current;
        pendingPartyCodeRef.current = null;
        lanClient.joinByInviteCode(code);
      }
    });
    const unsubMatch = lanClient.onMatchEvent((ev) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (ev.kind === 'match_started') {
        const isHost = ev.room.hostId === lanClient.getState().clientId;
        setShowLanLobby(false);
        setShowContinueModal(false);
        setShowSettings(false);
        setShowControls(false);
        setSaveStatusMsg(null);
        engine.startLanMatch(
          isHost ? 'host' : 'client',
          ev.room.id,
          ev.localSlotIndex,
          ev.room.hostUsername,
          ev.room.players,
          ev.initialState ?? undefined
        );
      } else if (ev.kind === 'match_rejoin') {
        const isHost = ev.room.hostId === lanClient.getState().clientId;
        setShowLanLobby(false);
        setShowContinueModal(false);
        setSaveStatusMsg(null);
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
      } else if (ev.kind === 'saved_session_ack') {
        setSaveStatusMsg(`ONLINE PROGRESS SAVED (${ev.partyName})`);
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
      lanClient.connect(settings.username, pgTokenRef.current ?? undefined, accountMode);
    } else {
      lanClient.disconnect();
      setShowLanLobby(false);
    }
  }, [settings.localNetworkEnabled, settings.username, accountMode]);

  const subscribeNav = useCallback((cb: (ev: MenuNavEvent) => void) => {
    if (!engineRef.current) return () => {};
    return engineRef.current.onMenuNav(cb);
  }, []);

  const startFreshGameConfirmed = useCallback(
    (count: PlayerCount, selectedDeviceIds?: string[]) => {
      soundEngine.unlock();
      setMenuNotice(null);
      setSaveStatusMsg(null);
      setPendingCrewSelect(null);
      setShowContinueModal(false);
      setShowSettings(false);
      setShowControls(false);
      setShowLanLobby(false);
      const res = engineRef.current?.startNewGame(count, selectedDeviceIds);
      if (res && !res.ok) {
        setMenuNotice(res.error || 'Unable to start match.');
        return;
      }
      refreshOfflineSaves();
    },
    [refreshOfflineSaves]
  );

  const handleStartNewGameClick = useCallback(() => {
    const joined = engineRef.current?.getInputManager().getJoinedSlots() ?? hud.joinedSlots;
    if (joined.length < selectedPlayers) {
      setMenuNotice(
        joined.length === 0
          ? 'NO INPUT DEVICES IN DYNAMIC INPUT ROSTER. PRESS A KEY, MOUSE, OR CONTROLLER BUTTON ON MAIN MENU TO JOIN FIRST.'
          : `NEED ${selectedPlayers} INPUT DEVICES IN DYNAMIC INPUT ROSTER FOR ${selectedPlayers}P (${joined.length}/${selectedPlayers} READY).`
      );
      return;
    }
    if (joined.length > selectedPlayers) {
      setMenuNotice(null);
      setPendingCrewSelect({ count: selectedPlayers });
      return;
    }
    startFreshGameConfirmed(
      selectedPlayers,
      joined.map((s) => s.deviceId)
    );
  }, [selectedPlayers, hud.joinedSlots, startFreshGameConfirmed]);

  const handleOpenContinueModal = useCallback(() => {
    refreshOfflineSaves();
    if (settings.localNetworkEnabled && lanClient.getState().connected) {
      lanClient.requestSavedSessions();
    }
    setMenuNotice(null);
    setShowSettings(false);
    setShowControls(false);
    setShowLanLobby(false);
    setShowContinueModal(true);
  }, [refreshOfflineSaves, settings.localNetworkEnabled]);

  const handleResumeOfflineSave = useCallback(
    (save: OfflineSaveRecord, requestedCount: PlayerCount): string | null => {
      const engine = engineRef.current;
      if (!engine) return 'Game engine is initializing.';
      const joined = engine.getInputManager().getJoinedSlots();
      if (joined.length < requestedCount) {
        return `Need ${requestedCount} input device${requestedCount > 1 ? 's' : ''} in Dynamic Input Roster for ${requestedCount}P (${joined.length}/${requestedCount} ready).`;
      }
      if (joined.length > requestedCount) {
        setMenuNotice(null);
        setShowContinueModal(false);
        setPendingCrewSelect({ count: requestedCount, save });
        return null;
      }
      soundEngine.unlock();
      const result = engine.continueOfflineSavedGame(
        save,
        requestedCount,
        joined.map((s) => s.deviceId)
      );
      if (!result.ok) {
        return result.error || 'Unable to resume this saved run.';
      }
      setMenuNotice(null);
      setSaveStatusMsg(null);
      setPendingCrewSelect(null);
      setShowContinueModal(false);
      setShowSettings(false);
      setShowControls(false);
      setShowLanLobby(false);
      return null;
    },
    []
  );

  const handleConfirmCrewSelect = useCallback(
    (selectedDeviceIds: string[]) => {
      if (!pendingCrewSelect) return;
      const engine = engineRef.current;
      if (!engine) return;
      if (pendingCrewSelect.save) {
        soundEngine.unlock();
        const res = engine.continueOfflineSavedGame(
          pendingCrewSelect.save,
          pendingCrewSelect.count,
          selectedDeviceIds
        );
        setPendingCrewSelect(null);
        if (!res.ok) {
          setMenuNotice(res.error || 'Unable to resume saved run.');
          return;
        }
        setMenuNotice(null);
        setSaveStatusMsg(null);
        setShowContinueModal(false);
        setShowSettings(false);
        setShowControls(false);
        setShowLanLobby(false);
      } else {
        startFreshGameConfirmed(pendingCrewSelect.count, selectedDeviceIds);
      }
    },
    [pendingCrewSelect, startFreshGameConfirmed]
  );

  const handleOpenSavedOnlineSession = useCallback((saveId: string) => {
    lanClient.openSavedSession(saveId);
    setShowContinueModal(false);
    setShowLanLobby(true);
  }, []);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    savePersistedSettings(next);
    engineRef.current?.updateSettings(next);
    if (next.localNetworkEnabled && next.username.trim()) {
      lanClient.setUsername(next.username.trim());
    }
  }, []);

  const handleEnableLocalNetworkFromContinue = useCallback(() => {
    if (!settings.localNetworkEnabled) {
      handleSettingsChange({ ...settings, localNetworkEnabled: true });
    } else {
      lanClient.connect(settings.username);
    }
  }, [settings, handleSettingsChange]);

  const handleSaveOfflineNow = useCallback(() => {
    const ok = engineRef.current?.saveOfflineProgressNow();
    if (ok) {
      refreshOfflineSaves();
      setSaveStatusMsg('OFFLINE CREW RUN SAVED');
    } else {
      setSaveStatusMsg('UNABLE TO SAVE RUN RIGHT NOW');
    }
  }, [refreshOfflineSaves]);

  const handleSaveOnlineNow = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const snapshot = engine.getOnlineSaveSnapshot();
    if (!snapshot) {
      setSaveStatusMsg('ONLINE SAVE SNAPSHOT UNAVAILABLE');
      return;
    }
    const partyName = lanLobby.currentRoom?.name || `${settings.username}'s PARTY`;
    lanClient.saveOnlineSession(partyName, snapshot);
    setSaveStatusMsg('SAVING ONLINE PROGRESS TO SERVER...');
  }, [lanLobby.currentRoom?.name, settings.username]);

  // Refresh account status from server
  const refreshAccountStatus = useCallback(async () => {
    const clientId = lanClient.getState().clientId;
    if (!clientId) return;
    const status = await lanClient.getAccountStatus(clientId);
    if (status.ok) {
      setAccountMode(status.accountMode ?? 'guest');
      setPgUsernameKey(status.pgUsernameKey ?? null);
      setPgUsername(status.pgUsername ?? null);
      setAccountStatusMsg(null);
    } else {
      setAccountStatusMsg(status.error || 'Unable to refresh account status.');
    }
  }, []);

  const handleOpenAccountModal = useCallback(() => {
    setAccountStatusMsg(null);
    setShowAccountModal(true);
  }, []);

  const handleVerifyPgToken = useCallback(async (token: string) => {
    setAccountStatusMsg('VERIFYING PLANET GAMES TOKEN...');
    const result = await lanClient.verifyPgToken(token);
    if (result.ok && result.account) {
      setAccountStatusMsg(`VERIFIED: ${result.account.username}`);
      // Store verified token info; linking happens on next connect or via linkAccount
      return result.account;
    }
    setAccountStatusMsg(result.error || 'Invalid Planet Games token.');
    return null;
  }, []);

  const handleLinkPlanetGamesAccount = useCallback(async (usernameKey: string, username: string, displayName?: string | null) => {
    const clientId = lanClient.getState().clientId;
    if (!clientId) {
      setAccountStatusMsg('Not connected to server.');
      return;
    }
    setAccountStatusMsg('LINKING PLANET GAMES ACCOUNT...');
    const result = await lanClient.linkAccount(clientId, usernameKey, username, displayName ?? null);
    if (result.ok) {
      setAccountMode('planet_games');
      setPgUsernameKey(usernameKey);
      setPgUsername(username);
      setAccountStatusMsg(`LINKED AS ${username}`);
      // Reconnect with new account info
      if (settings.localNetworkEnabled) {
        lanClient.disconnect();
        lanClient.connect(settings.username, undefined, 'planet_games');
      }
    } else {
      setAccountStatusMsg(result.error || 'Failed to link account.');
    }
  }, [settings, settings.username, settings.localNetworkEnabled]);

  const handleCreateJupiterAccount = useCallback(async (username: string) => {
    const clean = username.trim().slice(0, 18);
    if (!clean) {
      setAccountStatusMsg('Enter a valid username.');
      return;
    }
    setAccountStatusMsg('CREATING JUPITER ACCOUNT...');
    try {
      localStorage.setItem('jupiter2011_jupiter_account', clean);
    } catch {
      // ignore
    }
    setAccountMode('jupiter');
    setPgUsernameKey(null);
    setPgUsername(clean);
    setAccountStatusMsg(`JUPITER ACCOUNT: ${clean}`);
    if (settings.localNetworkEnabled) {
      lanClient.disconnect();
      lanClient.connect(clean, undefined, 'jupiter');
    }
  }, [settings.localNetworkEnabled]);

  const handleDisconnectAccount = useCallback(async () => {
    const clientId = lanClient.getState().clientId;
    if (clientId && accountModeRef.current === 'planet_games') {
      await lanClient.unlinkAccount(clientId).catch(() => {});
    }
    try {
      localStorage.removeItem('jupiter2011_jupiter_account');
    } catch {
      // ignore
    }
    setAccountMode('guest');
    setPgUsernameKey(null);
    setPgUsername(null);
    setAccountStatusMsg('ACCOUNT DISCONNECTED — GUEST MODE');
    lanClient.disconnect();
    if (settings.localNetworkEnabled) {
      lanClient.connect(settings.username, undefined, 'guest');
    }
  }, [settings.username, settings.localNetworkEnabled]);

  // Global Pause & Main Menu controller/keyboard navigation
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    return engine.onMenuNav((ev) => {
      if (ev === 'pause') {
        if (pendingCrewSelect) {
          setPendingCrewSelect(null);
          return;
        }
        if (showContinueModal) {
          setShowContinueModal(false);
          return;
        }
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
        if (hud.phase === 'playing') {
          setSaveStatusMsg(null);
          engine.setPhase('paused');
        } else if (hud.phase === 'paused') {
          engine.setPhase('playing');
        }
        return;
      }

      if (
        hud.phase === 'menu' &&
        !pendingCrewSelect &&
        !showSettings &&
        !showControls &&
        !showLanLobby &&
        !showContinueModal
      ) {
        if (ev === 'up') {
          setMenuFocus((idx) => {
            if (idx === 11) return 10;
            if (idx === 0) return menuNotice ? 11 : 10;
            if (idx === 1) return 0;
            if (idx === 2) return 1;
            if (idx === 3 || idx === 4) return 2;
            if (idx === 5) return 3;
            if (idx === 6) return 5;
            if (idx === 7) return settings.localNetworkEnabled ? 6 : 5;
            if (idx > 7 && idx <= 10) return idx - 1;
            return 0;
          });
        } else if (ev === 'down') {
          setMenuFocus((idx) => {
            if (idx === 11) return 0;
            if (idx === 0) return 1;
            if (idx === 1) return 2;
            if (idx === 2) return 3;
            if (idx === 3 || idx === 4) return 5;
            if (idx === 5) return settings.localNetworkEnabled ? 6 : 7;
            if (idx === 6) return 7;
            if (idx >= 7 && idx < 10) return idx + 1;
            if (idx === 10) return menuNotice ? 11 : 0;
            return 0;
          });
        } else if (ev === 'left') {
          if (menuFocus === 0) {
            setSelectedPlayers((c) => (c > 1 ? ((c - 1) as PlayerCount) : 4));
          } else if (menuFocus === 4) {
            setMenuFocus(3);
          } else if (menuFocus === 7) {
            setMenuFocus(2);
          } else if (menuFocus === 8) {
            setMenuFocus(4);
          } else if (menuFocus === 9) {
            setMenuFocus(5);
          } else if (menuFocus === 10) {
            setMenuFocus(settings.localNetworkEnabled ? 6 : 5);
          }
        } else if (ev === 'right') {
          if (menuFocus === 0) {
            setSelectedPlayers((c) => (c < 4 ? ((c + 1) as PlayerCount) : 1));
          } else if (menuFocus === 3) {
            setMenuFocus(4);
          } else if (menuFocus === 1 || menuFocus === 2) {
            setMenuFocus(7);
          } else if (menuFocus === 4) {
            setMenuFocus(8);
          } else if (menuFocus === 5) {
            setMenuFocus(9);
          } else if (menuFocus === 6) {
            setMenuFocus(10);
          }
        } else if (ev === 'back') {
          if (menuFocus >= 7 && menuFocus <= 10) {
            setMenuFocus(2);
          } else if (menuNotice) {
            setMenuNotice(null);
            if (menuFocus === 11) setMenuFocus(1);
          }
        } else if (ev === 'confirm') {
          if (menuFocus === 11) {
            setMenuNotice(null);
            setMenuFocus(1);
          } else if (menuFocus === 0 || menuFocus === 2) {
            handleStartNewGameClick();
          } else if (menuFocus === 1) {
            handleOpenContinueModal();
          } else if (menuFocus === 3) {
            setShowSettings(true);
          } else if (menuFocus === 4) {
            setShowControls(true);
          } else if (menuFocus === 5) {
            const nextEnabled = !settings.localNetworkEnabled;
            handleSettingsChange({ ...settings, localNetworkEnabled: nextEnabled });
          } else if (menuFocus === 6) {
            if (settings.localNetworkEnabled) {
              setShowLanLobby(true);
            }
          } else if (menuFocus >= 7 && menuFocus <= 10) {
            const slotIdx = menuFocus - 7;
            const slot = hud.joinedSlots[slotIdx];
            if (slot) {
              engine.removePlayerSlot(slot.slotIndex);
            } else {
              engine.rejoinPrimaryInput(hud.activeInputMode === 'touch' ? 'touch' : 'keyboard_mouse');
            }
          }
        }
      }
    });
  }, [
    hud.phase,
    hud.joinedSlots,
    hud.activeInputMode,
    selectedPlayers,
    pendingCrewSelect,
    showSettings,
    showControls,
    showLanLobby,
    showContinueModal,
    menuFocus,
    menuNotice,
    settings,
    handleStartNewGameClick,
    handleOpenContinueModal,
    handleSettingsChange,
  ]);

  const handleQuitToMenu = () => {
    if (hud.isLanMatch) {
      lanClient.leaveRoom();
    }
    setSaveStatusMsg(null);
    engineRef.current?.returnToMenu();
    refreshOfflineSaves();
  };

  const handleMoveVector = useCallback((right: number, forward: number) => {
    engineRef.current?.getInputManager().setTouchMoveVector(right, forward);
  }, []);

  const handleLookDelta = useCallback((dx: number, dy: number) => {
    engineRef.current?.getInputManager().addTouchLookDelta(dx, dy);
  }, []);

  const handleButtonState = useCallback(
    (
      btn: Parameters<ReturnType<JupiterGameEngine['getInputManager']>['setTouchButtonState']>[0],
      pressed: boolean
    ) => {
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

  const latestOfflineSave = offlineSavesState.saves[0] ?? null;
  const savedSummary = latestOfflineSave ? buildOfflineSaveSummary(latestOfflineSave) : null;
  const isLanHostOrOwner = Boolean(
    hud.isLanMatch &&
      lanLobby.currentRoom &&
      (lanLobby.currentRoom.hostId === lanLobby.clientId ||
        lanLobby.currentRoom.originalOwnerId === lanLobby.clientId)
  );

  const localPlayers = hud.players.filter((p) => !p.isRemote);
  const primaryTouchPlayer = localPlayers.find((p) => p.deviceType === 'touch') ?? null;
  const touchPlayerDoingPuzzle = Boolean(
    hud.activePuzzle && primaryTouchPlayer && hud.activePuzzle.playerId === primaryTouchPlayer.id
  );
  const showTouchOverlay =
    hud.phase === 'playing' &&
    hud.activeInputMode === 'touch' &&
    !touchPlayerDoingPuzzle &&
    !showSettings &&
    !showControls &&
    !showLanLobby &&
    !showContinueModal &&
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
            hud.phase === 'playing'
              ? hud.activeInputMode === 'touch'
                ? hud.isPortrait
                  ? 'top-[calc(8.6rem+env(safe-area-inset-top))] left-2'
                  : 'top-[calc(3.4rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2'
                : 'top-[calc(6.6rem+env(safe-area-inset-top))] left-2.5'
              : 'top-10 right-3'
          } z-50 flex flex-col gap-1.5 pointer-events-none max-w-[230px] sm:max-w-[260px]`}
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

      {/* Subtle Party Reconnect Toast when connection drops temporarily during match */}
      {hud.isLanMatch && lanLobby.reconnecting && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-amber-950/95 border border-amber-400 px-3 py-1 font-mono text-[11px] text-amber-200 tracking-wider">
          PARTY CONNECTION INTERRUPTED — RECONNECTING...
        </div>
      )}

      {/* Main Menu */}
      {hud.phase === 'menu' && (
        <MainMenu
          playerCount={selectedPlayers}
          joinedSlots={hud.joinedSlots}
          highlightedDeviceIds={highlightedDevices}
          activeInputMode={hud.activeInputMode}
          isPortrait={hud.isPortrait}
          focusIndex={menuFocus}
          localNetworkEnabled={settings.localNetworkEnabled}
          lanLobby={lanLobby}
          savedSummary={savedSummary}
          offlineSaveCount={offlineSavesState.saves.length}
          onlineSaveCount={lanLobby.savedSessions.length}
          menuNotice={menuNotice}
          accountMode={accountMode}
          pgUsernameKey={pgUsernameKey}
          pgUsername={pgUsername}
          accountStatusMsg={accountStatusMsg}
          onSelectPlayerCount={setSelectedPlayers}
          onRemoveSlot={(idx) => engineRef.current?.removePlayerSlot(idx)}
          onJoinPrimaryInput={(mode) => engineRef.current?.rejoinPrimaryInput(mode)}
          onContinueGame={handleOpenContinueModal}
          onStartGame={handleStartNewGameClick}
          onDismissNotice={() => setMenuNotice(null)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenControls={() => setShowControls(true)}
          onToggleLocalNetwork={() =>
            handleSettingsChange({
              ...settings,
              localNetworkEnabled: !settings.localNetworkEnabled,
            })
          }
          onOpenLanLobby={() => setShowLanLobby(true)}
          onOpenAccountModal={handleOpenAccountModal}
          onVerifyPgToken={handleVerifyPgToken}
          onLinkPlanetGamesAccount={handleLinkPlanetGamesAccount}
          onCreateJupiterAccount={handleCreateJupiterAccount}
          onDisconnectAccount={handleDisconnectAccount}
        />
      )}

      {/* Active HUD (including Per-Player Scoped Mission Tasks) */}
      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <GameHUD
          hud={hud}
          settings={settings}
          onPause={() => {
            setSaveStatusMsg(null);
            engineRef.current?.setPhase('paused');
          }}
          onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
          onConnectWire={(l, r) => engineRef.current?.connectWirePuzzle(l, r)}
          onSetCommsBand={(b, val) => engineRef.current?.setCommsBandPuzzle(b, val)}
          onLockCommsBand={(b) => engineRef.current?.lockCommsBandPuzzle(b)}
          onToggleValve={(v) => engineRef.current?.toggleExitValvePuzzle(v)}
          onClosePuzzle={() => engineRef.current?.closeMissionPuzzle()}
          subscribeNav={subscribeNav}
        />
      )}

      {/* Touch Portrait / Mobile Controls (Hidden automatically on Keyboard+Mouse / Controller or when Touch player is in task) */}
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

      {/* Pause Overlay */}
      {hud.phase === 'paused' && !showSettings && !showControls && !showLanLobby && (
        <PauseMenu
          isLanMatch={Boolean(hud.isLanMatch)}
          isOfflineRun={!hud.isLanMatch}
          canSaveOnline={isLanHostOrOwner}
          saveStatusMsg={saveStatusMsg}
          onSaveOffline={handleSaveOfflineNow}
          onSaveOnline={handleSaveOnlineNow}
          onResume={() => {
            setSaveStatusMsg(null);
            engineRef.current?.setPhase('playing');
          }}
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
          onRetry={() => startFreshGameConfirmed(hud.playerCount)}
          onMenu={handleQuitToMenu}
          subscribeNav={subscribeNav}
        />
      )}

      {/* Modals */}
      {pendingCrewSelect && hud.phase === 'menu' && (
        <CrewSelectModal
          targetCount={pendingCrewSelect.count}
          modeLabel={pendingCrewSelect.save ? 'RESUME SAVED RUN' : 'NEW GAME'}
          joinedSlots={hud.joinedSlots}
          highlightedDeviceIds={highlightedDevices}
          onConfirm={handleConfirmCrewSelect}
          onCancel={() => setPendingCrewSelect(null)}
          subscribeNav={subscribeNav}
        />
      )}

      {showContinueModal && (
        <ContinueModal
          offlineSaves={offlineSavesState.saves}
          offlineCorruptCount={offlineSavesState.corruptCount}
          offlineLoadError={offlineSavesState.error}
          lanLobby={lanLobby}
          localNetworkEnabled={settings.localNetworkEnabled}
          onResumeOffline={handleResumeOfflineSave}
          onDeleteOffline={(saveId) => {
            deleteOfflineSave(saveId);
            refreshOfflineSaves();
          }}
          onCleanCorruptOffline={() => {
            clearCorruptedOfflineSaves();
            refreshOfflineSaves();
          }}
          onEnableLocalNetwork={handleEnableLocalNetworkFromContinue}
          onRefreshOnlineSaves={() => lanClient.requestSavedSessions()}
          onOpenSavedOnlineSession={handleOpenSavedOnlineSession}
          onKickSavedMember={(saveId, targetClientId) =>
            lanClient.kickSavedMember(saveId, targetClientId)
          }
          onRestoreSavedMember={(saveId, targetClientId) =>
            lanClient.restoreSavedMember(saveId, targetClientId)
          }
          onDeleteOnlineSession={(saveId) => lanClient.deleteSavedSession(saveId)}
          onClearOnlineError={() => lanClient.clearError()}
          onClose={() => setShowContinueModal(false)}
          subscribeNav={subscribeNav}
        />
      )}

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
          onJoinByCode={(inviteCode) => lanClient.joinByInviteCode(inviteCode)}
          onLeaveRoom={() => lanClient.leaveRoom()}
          onKickPlayer={(targetId) => lanClient.kickPlayer(targetId)}
          onTransferHost={(targetId) => lanClient.transferHost(targetId)}
          onInvitePlayer={(targetId) => lanClient.invitePlayer(targetId)}
          onToggleReady={() => lanClient.toggleReady()}
          onStartMatch={() => lanClient.startMatch()}
          onOpenSavedSession={(saveId) => lanClient.openSavedSession(saveId)}
          onKickSavedMember={(saveId, targetClientId) =>
            lanClient.kickSavedMember(saveId, targetClientId)
          }
          onRestoreSavedMember={(saveId, targetClientId) =>
            lanClient.restoreSavedMember(saveId, targetClientId)
          }
          onDismissInvite={() => lanClient.dismissInvite()}
          onClearError={() => lanClient.clearError()}
          onClose={() => setShowLanLobby(false)}
          subscribeNav={subscribeNav}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          activeInputMode={hud.activeInputMode}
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

      {showAccountModal && (
        <AccountModal
          accountMode={accountMode}
          pgUsernameKey={pgUsernameKey}
          pgUsername={pgUsername}
          accountStatusMsg={accountStatusMsg}
          onVerifyPgToken={handleVerifyPgToken}
          onLinkPlanetGamesAccount={handleLinkPlanetGamesAccount}
          onCreateJupiterAccount={handleCreateJupiterAccount}
          onDisconnectAccount={handleDisconnectAccount}
          onClose={() => setShowAccountModal(false)}
          subscribeNav={subscribeNav}
        />
      )}
    </div>
  );
}
