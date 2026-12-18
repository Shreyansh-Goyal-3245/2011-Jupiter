import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Gamepad2,
  Keyboard,
  Monitor,
  Play,
  RotateCw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Star,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { SavedGameSummary } from '../game/saveSystem';
import {
  InputDeviceType,
  JoinedDeviceSlot,
  LanLobbyState,
  PlayerCount,
  REQUIRED_KEYS_BY_PLAYERS,
} from '../game/types';

interface MainMenuProps {
  playerCount: PlayerCount;
  joinedSlots: JoinedDeviceSlot[];
  highlightedDeviceIds: Record<string, number>;
  activeInputMode: InputDeviceType;
  isPortrait: boolean;
  // 0: Crew, 1: Continue, 2: New Game, 3: Settings, 4: Controls, 5: LAN Toggle, 6: Open Lobby, 7..10: Roster P1..P4, 11: Dismiss Notice
  focusIndex: number;
  localNetworkEnabled: boolean;
  lanLobby: LanLobbyState;
  savedSummary: SavedGameSummary | null;
  offlineSaveCount: number;
  onlineSaveCount: number;
  menuNotice: string | null;
  accountMode: 'guest' | 'jupiter' | 'planet_games';
  pgUsernameKey: string | null;
  pgUsername: string | null;
  accountStatusMsg: string | null;
  onSelectPlayerCount: (count: PlayerCount) => void;
  onRemoveSlot: (slotIndex: number) => void;
  onJoinPrimaryInput: (mode: 'keyboard_mouse' | 'touch') => void;
  onContinueGame: () => void;
  onStartGame: () => void;
  onDismissNotice: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onToggleLocalNetwork: () => void;
  onOpenLanLobby: () => void;
  onOpenAccountModal: () => void;
  onVerifyPgToken: (token: string) => Promise<{ usernameKey: string; username: string; displayName?: string | null } | null>;
  onLinkPlanetGamesAccount: (usernameKey: string, username: string, displayName?: string | null) => Promise<void>;
  onCreateJupiterAccount: (username: string) => Promise<void>;
  onDisconnectAccount: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, '0');
  return `${m}:${s}`;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  playerCount,
  joinedSlots,
  highlightedDeviceIds,
  activeInputMode,
  isPortrait,
  focusIndex,
  localNetworkEnabled,
  lanLobby,
  savedSummary,
  offlineSaveCount,
  onlineSaveCount,
  menuNotice,
  accountMode,
  pgUsernameKey,
  pgUsername,
  onSelectPlayerCount,
  onRemoveSlot,
  onJoinPrimaryInput,
  onContinueGame,
  onStartGame,
  onDismissNotice,
  onOpenSettings,
  onOpenControls,
  onToggleLocalNetwork,
  onOpenLanLobby,
  onOpenAccountModal,
}) => {
  const counts: PlayerCount[] = [1, 2, 3, 4];
  const isTouch = activeInputMode === 'touch';
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const target = rootRef.current?.querySelector(`[data-menu-focus="${focusIndex}"]`);
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusIndex]);

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-6 md:p-10 safe-pad pointer-events-none overflow-y-auto"
    >
      {/* Top header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono tracking-[0.2em] text-slate-400 shrink-0">
        <span>USCSS JUPITER-2011 // DECK-04 (11 SECTORS)</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenAccountModal}
            className={`pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 border text-[10px] font-bold tracking-[0.14em] cursor-pointer transition-colors ${
              accountMode === 'planet_games'
                ? 'bg-sky-950/75 border-sky-500/75 text-sky-200 hover:bg-sky-900/80'
                : accountMode === 'jupiter'
                  ? 'bg-emerald-950/75 border-emerald-500/75 text-emerald-200 hover:bg-emerald-900/80'
                  : 'bg-[#0b1018]/90 border-slate-700 text-amber-300 hover:border-amber-500/70'
            }`}
            title={pgUsernameKey ? `Planet Games key: ${pgUsernameKey}` : 'Open account settings'}
          >
            {accountMode === 'planet_games' ? (
              <Star className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            ) : accountMode === 'jupiter' ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
            <span>
              {accountMode === 'planet_games'
                ? `PG: ${pgUsername || pgUsernameKey || 'LINKED'}`
                : accountMode === 'jupiter'
                  ? `JUPITER: ${pgUsername || 'ACCOUNT'}`
                  : 'GUEST'}
            </span>
          </button>
          <span className="flex items-center gap-1.5 text-sky-300">
            {isTouch ? (
              <>
                <Smartphone className="w-3.5 h-3.5" />
                {isPortrait ? 'MOBILE PORTRAIT' : 'TOUCH MODE'}
              </>
            ) : (
              <>
                <Monitor className="w-3.5 h-3.5" />
                DESKTOP / SPLIT-SCREEN
              </>
            )}
          </span>
        </div>
      </div>

      {/* Main Layout: Left Menu + Crew Join Panel */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-4 sm:gap-5 w-full my-auto py-3">
        {/* Left Primary Menu Card */}
        <div className="w-full max-w-lg pointer-events-auto bg-[#070a10]/94 border border-slate-700/75 p-4 sm:p-6 md:p-7 shadow-2xl mx-auto lg:mx-0">
          <div className="flex items-center gap-3 mb-3.5 sm:mb-4">
            <svg
              width="38"
              height="38"
              viewBox="0 0 48 48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <circle cx="24" cy="17" r="10" stroke="#e2e8f0" strokeWidth="2.5" />
              <circle cx="24" cy="17" r="4" fill="#ef4444" />
              <path d="M24 27V44" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="square" />
              <path d="M24 34H32M24 40H30" stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="square" />
            </svg>
            <div>
              <div className="text-[10px] font-mono tracking-[0.26em] text-red-400 uppercase">
                COOPERATIVE SURVIVAL HORROR
              </div>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-[0.12em] text-slate-100 leading-none">
                JUPITER 2011
              </h1>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
            Explore 11 interconnected ship sectors, complete emergency repairs, recover the Escape
            Key during the Escape Phase, and reach the SE Airlock alive.
          </p>

          {/* Menu Alert Notice */}
          {menuNotice && (
            <div
              data-menu-focus={11}
              className={`mb-3 flex items-center justify-between gap-2 bg-amber-950/75 border px-3 py-2 font-mono text-[11px] text-amber-200 ${
                focusIndex === 11 ? 'border-white ring-2 ring-amber-300' : 'border-amber-400/80'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{menuNotice}</span>
              </div>
              <button
                type="button"
                onClick={onDismissNotice}
                className="min-w-[28px] min-h-[28px] flex items-center justify-center text-amber-300 hover:text-white cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Player count selector (Focus Index 0) */}
          <div
            data-menu-focus={0}
            className={`mb-4 p-2 -m-2 transition-colors ${
              focusIndex === 0 ? 'ring-2 ring-sky-400 bg-sky-950/20' : ''
            }`}
          >
            <div className="flex items-center justify-between text-[11px] sm:text-xs font-mono uppercase tracking-widest text-slate-400 mb-2">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                {isTouch ? 'Players (1P Touch / Co-op Pads)' : 'Local Split-Screen Crew'}
              </span>
              <span className="text-red-400 tabular-nums">
                TARGET: {REQUIRED_KEYS_BY_PLAYERS[playerCount]} KEYS
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {counts.map((c) => {
                const active = c === playerCount;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onSelectPlayerCount(c)}
                    className={`min-h-[46px] py-2 px-2 border font-mono text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200 font-bold'
                        : 'bg-[#0c111a] border-slate-700/80 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-sm">{c}P</div>
                    <div className="text-[10px] opacity-80 tabular-nums">
                      {REQUIRED_KEYS_BY_PLAYERS[c]} Keys
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Menu Buttons: Continue (1), New Game (2), Settings (3), Controls (4), LAN Toggle (5), Open Lobby (6) */}
          <div className="flex flex-col gap-2.5 mt-3">
            <button
              type="button"
              data-menu-focus={1}
              onClick={onContinueGame}
              className={`w-full min-h-[48px] py-2.5 px-4 border font-mono text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                offlineSaveCount > 0 || onlineSaveCount > 0
                  ? 'bg-sky-900/35 hover:bg-sky-800/45 border-sky-400/80 text-sky-100'
                  : 'bg-[#0b1018] hover:bg-[#101723] border-slate-700/80 text-slate-300'
              } ${focusIndex === 1 ? 'ring-2 ring-white outline-none' : ''}`}
            >
              <span className="flex items-center gap-2 font-bold tracking-[0.16em] text-xs sm:text-sm uppercase shrink-0">
                <RotateCw className="w-4 h-4 text-sky-400 shrink-0" />
                Continue
              </span>
              <span className="text-[10px] tracking-wider text-right truncate max-w-[250px] tabular-nums">
                {savedSummary
                  ? `${savedSummary.playerCount}P · ${savedSummary.sectorName} · ${formatTime(savedSummary.elapsedSeconds)} · ${offlineSaveCount + onlineSaveCount} SAVED`
                  : onlineSaveCount > 0
                    ? `${onlineSaveCount} ONLINE CO-OP SAVE${onlineSaveCount > 1 ? 'S' : ''}`
                    : 'BROWSE OFFLINE & ONLINE SAVES'}
              </span>
            </button>

            <button
              type="button"
              data-menu-focus={2}
              onClick={onStartGame}
              className={`w-full min-h-[48px] py-3 px-5 bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-mono font-bold tracking-[0.2em] text-sm uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                focusIndex === 2 ? 'ring-2 ring-white outline-none' : ''
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              New Game
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-menu-focus={3}
                onClick={onOpenSettings}
                className={`min-h-[44px] py-2.5 px-4 bg-[#0d131d] hover:bg-[#151e2e] border text-slate-200 font-mono text-xs tracking-widest uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  focusIndex === 3 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
              <button
                type="button"
                data-menu-focus={4}
                onClick={onOpenControls}
                className={`min-h-[44px] py-2.5 px-4 bg-[#0d131d] hover:bg-[#151e2e] border text-slate-200 font-mono text-xs tracking-widest uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  focusIndex === 4 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
                }`}
              >
                {isTouch ? <Smartphone className="w-3.5 h-3.5" /> : <Keyboard className="w-3.5 h-3.5" />}
                Controls
              </button>
            </div>

            {/* Online / Local Network Party System */}
            <div className="border border-slate-800 bg-[#0b1018] p-2.5 font-mono text-xs space-y-2">
              <div
                data-menu-focus={5}
                className={`flex items-center justify-between gap-2 p-1 -m-1 transition-colors ${
                  focusIndex === 5 ? 'ring-2 ring-sky-400 bg-sky-950/25' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {localNetworkEnabled && lanLobby.connected ? (
                    <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span className="text-[11px] font-bold text-slate-200 tracking-wider truncate">
                    ONLINE / LAN CO-OP PARTIES
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onToggleLocalNetwork}
                  className={`px-3 min-h-[32px] border text-[10px] font-bold cursor-pointer ${
                    localNetworkEnabled
                      ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300'
                      : 'bg-[#111722] border-slate-700 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {localNetworkEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              {localNetworkEnabled && (
                <button
                  type="button"
                  data-menu-focus={6}
                  onClick={onOpenLanLobby}
                  className={`w-full min-h-[44px] py-2 px-3 bg-sky-700/35 hover:bg-sky-600/50 border border-sky-400/75 text-sky-200 font-bold tracking-widest uppercase flex items-center justify-between gap-2 cursor-pointer text-[11px] ${
                    focusIndex === 6 ? 'ring-2 ring-white' : ''
                  }`}
                >
                  <span>OPEN PARTY LOBBY</span>
                  <span className="text-[10px] text-sky-300 tabular-nums">
                    {lanLobby.connected
                      ? `${lanLobby.playersOnline.length} ONLINE · ${lanLobby.rooms.length} PARTIES`
                      : 'CONNECTING...'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dynamic Input Device Join Roster (Focus Indices 7..10) */}
        <div
          className={`w-full max-w-lg lg:max-w-md pointer-events-auto bg-[#070a10]/92 border p-3.5 sm:p-5 font-mono shadow-2xl mx-auto lg:mx-0 ${
            focusIndex >= 7 && focusIndex <= 10 ? 'border-sky-400/80' : 'border-slate-700/75'
          }`}
        >
          <div className="flex items-center justify-between mb-2.5 border-b border-slate-800 pb-2">
            <span className="text-xs font-bold tracking-[0.18em] text-slate-200 uppercase">
              DYNAMIC INPUT ROSTER
            </span>
            <span className="text-[10px] text-sky-400 tracking-wider tabular-nums">
              {joinedSlots.length} / 4 READY
            </span>
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            {[0, 1, 2, 3].map((idx) => {
              const slotFocusIdx = 7 + idx;
              const isFocused = focusIndex === slotFocusIdx;
              const slot = joinedSlots[idx];
              if (!slot) {
                return (
                  <button
                    key={idx}
                    type="button"
                    data-menu-focus={slotFocusIdx}
                    onClick={() => onJoinPrimaryInput(isTouch ? 'touch' : 'keyboard_mouse')}
                    className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 bg-[#0b0f17] border border-dashed text-[10px] sm:text-[11px] transition-colors cursor-pointer ${
                      isFocused
                        ? 'border-sky-400 ring-2 ring-sky-400 text-sky-200'
                        : 'border-slate-800 text-slate-500 hover:border-slate-600 hover:text-slate-300'
                    }`}
                  >
                    <span>P{idx + 1} OPEN</span>
                    <span className="text-right">
                      {idx === 0 && isTouch
                        ? 'TAP HERE OR CONNECT CONTROLLER'
                        : 'CLICK / PRESS KEY / PAD TO JOIN'}
                    </span>
                  </button>
                );
              }
              const isPinged = Boolean(highlightedDeviceIds[slot.deviceId]);
              return (
                <div
                  key={slot.deviceId}
                  data-menu-focus={slotFocusIdx}
                  className={`flex items-center justify-between px-3 py-2 border text-xs transition-all ${
                    isPinged
                      ? 'border-amber-300 ring-2 ring-amber-300 bg-amber-500/20 shadow-[0_0_18px_rgba(251,191,36,0.3)]'
                      : isFocused
                        ? 'border-white ring-2 ring-sky-400 bg-sky-950/35'
                        : 'bg-[#0d1420] border-slate-700/80'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 shrink-0"
                      style={{ backgroundColor: slot.color }}
                    />
                    <span className="font-bold text-slate-100">{slot.playerLabel}</span>
                    {slot.deviceType === 'keyboard_mouse' ? (
                      <Keyboard className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    ) : slot.deviceType === 'touch' ? (
                      <Smartphone className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    ) : (
                      <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    <span className="text-slate-300 truncate text-[11px]">{slot.deviceName}</span>
                    {!slot.connected && (
                      <span className="text-[10px] text-amber-400">(OFFLINE)</span>
                    )}
                    {isPinged && (
                      <span className="px-1.5 py-0.5 bg-amber-400 text-slate-950 text-[9px] font-black tracking-wider shrink-0">
                        INPUT
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSlot(slot.slotIndex)}
                    title="Leave slot"
                    className={`p-1 min-w-[32px] min-h-[32px] flex items-center justify-center gap-1 cursor-pointer ${
                      isFocused
                        ? 'text-red-300 bg-red-950/60 border border-red-400/70 px-2'
                        : 'text-slate-500 hover:text-red-400'
                    }`}
                  >
                    {isFocused && <span className="text-[9px] font-bold">REMOVE</span>}
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-800/80 text-[10px] text-slate-400 tracking-wider">
            {focusIndex >= 7 && focusIndex <= 10 ? (
              <span className="text-sky-300">
                A / ENTER REMOVE SLOT · LEFT / B RETURN TO MENU
              </span>
            ) : (
              <span>
                PRESS UNUSED BUTTON (X / Y / LB / SPACE / RMB) TO HIGHLIGHT DEVICE
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Single flat navigation legend */}
      <div className="text-center text-[10px] sm:text-[11px] font-mono tracking-[0.14em] text-slate-400 shrink-0 pt-1">
        {isTouch
          ? 'PORTRAIT TOUCH READY · VIRTUAL STICK + SWIPE LOOK · BLUETOOTH CONTROLLERS AUTO-DETECTED'
          : 'MENU: D-PAD / ARROWS NAVIGATE · A / ENTER SELECT · B / ESC BACK'}
      </div>
    </div>
  );
};

