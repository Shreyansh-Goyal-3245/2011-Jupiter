import React from 'react';
import {
  AlertTriangle,
  Gamepad2,
  Keyboard,
  Monitor,
  Play,
  RotateCw,
  Settings,
  Smartphone,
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
  activeInputMode: InputDeviceType;
  isPortrait: boolean;
  focusIndex: number; // 0: Crew, 1: Continue, 2: New Game, 3: Settings, 4: Controls, 5: Party Lobby
  localNetworkEnabled: boolean;
  lanLobby: LanLobbyState;
  savedSummary: SavedGameSummary | null;
  offlineSaveCount: number;
  onlineSaveCount: number;
  menuNotice: string | null;
  onSelectPlayerCount: (count: PlayerCount) => void;
  onRemoveSlot: (slotIndex: number) => void;
  onContinueGame: () => void;
  onStartGame: () => void;
  onDismissNotice: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onToggleLocalNetwork: () => void;
  onOpenLanLobby: () => void;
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
  activeInputMode,
  isPortrait,
  focusIndex,
  localNetworkEnabled,
  lanLobby,
  savedSummary,
  offlineSaveCount,
  onlineSaveCount,
  menuNotice,
  onSelectPlayerCount,
  onRemoveSlot,
  onContinueGame,
  onStartGame,
  onDismissNotice,
  onOpenSettings,
  onOpenControls,
  onToggleLocalNetwork,
  onOpenLanLobby,
}) => {
  const counts: PlayerCount[] = [1, 2, 3, 4];
  const isTouch = activeInputMode === 'touch';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-6 md:p-10 safe-pad pointer-events-none overflow-y-auto">
      {/* Top header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono tracking-[0.2em] text-slate-400 shrink-0">
        <span>USCSS JUPITER-2011 // DECK-04 (11 SECTORS)</span>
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

          {/* Menu Alert Notice (e.g., No Saved Game found on Continue) */}
          {menuNotice && (
            <div className="mb-3 flex items-center justify-between gap-2 bg-amber-950/75 border border-amber-400/80 px-3 py-2 font-mono text-[11px] text-amber-200">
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

          {/* Primary Menu Buttons: Continue (Focus 1), New Game (Focus 2), Settings (Focus 3), Controls (Focus 4) */}
          <div className="flex flex-col gap-2.5 mt-3">
            <button
              type="button"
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
            <div
              className={`border bg-[#0b1018] p-2.5 font-mono text-xs space-y-2 ${
                focusIndex === 5 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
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
                  onClick={onOpenLanLobby}
                  className="w-full min-h-[44px] py-2 px-3 bg-sky-700/35 hover:bg-sky-600/50 border border-sky-400/75 text-sky-200 font-bold tracking-widest uppercase flex items-center justify-between gap-2 cursor-pointer text-[11px]"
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

        {/* Dynamic Input Device Join Roster */}
        <div className="w-full max-w-lg lg:max-w-md pointer-events-auto bg-[#070a10]/92 border border-slate-700/75 p-3.5 sm:p-5 font-mono shadow-2xl mx-auto lg:mx-0">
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
              const slot = joinedSlots[idx];
              if (!slot) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0b0f17] border border-dashed border-slate-800 text-[10px] sm:text-[11px] text-slate-500"
                  >
                    <span>P{idx + 1} OPEN</span>
                    <span className="text-right">
                      {idx === 0 && isTouch
                        ? 'TAP SCREEN OR CONNECT CONTROLLER'
                        : 'PRESS KEY / MOUSE / PAD TO JOIN'}
                    </span>
                  </div>
                );
              }
              return (
                <div
                  key={slot.deviceId}
                  className="flex items-center justify-between px-3 py-2 bg-[#0d1420] border border-slate-700/80 text-xs"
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
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSlot(slot.slotIndex)}
                    title="Leave slot"
                    className="text-slate-500 hover:text-red-400 p-1 min-w-[32px] min-h-[32px] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Single flat navigation legend */}
      <div className="text-center text-[10px] sm:text-[11px] font-mono tracking-[0.14em] text-slate-400 shrink-0 pt-1">
        {isTouch
          ? 'PORTRAIT TOUCH READY · VIRTUAL STICK + SWIPE LOOK · BLUETOOTH CONTROLLERS AUTO-DETECTED'
          : 'MENU: D-PAD / ARROWS NAVIGATE · A / ENTER SELECT · B / ESC BACK · M IN-GAME FOR SCHEMATIC MAP'}
      </div>
    </div>
  );
};
