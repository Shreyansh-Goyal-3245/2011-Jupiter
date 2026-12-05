import React from 'react';
import { Gamepad2, Keyboard, Play, Settings, Users, X } from 'lucide-react';
import {
  JoinedDeviceSlot,
  PlayerCount,
  REQUIRED_KEYS_BY_PLAYERS,
} from '../game/types';

interface MainMenuProps {
  playerCount: PlayerCount;
  joinedSlots: JoinedDeviceSlot[];
  focusIndex: number; // 0: Crew Count, 1: Start, 2: Settings, 3: Controls
  onSelectPlayerCount: (count: PlayerCount) => void;
  onRemoveSlot: (slotIndex: number) => void;
  onStartGame: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  playerCount,
  joinedSlots,
  focusIndex,
  onSelectPlayerCount,
  onRemoveSlot,
  onStartGame,
  onOpenSettings,
  onOpenControls,
}) => {
  const counts: PlayerCount[] = [1, 2, 3, 4];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-10 pointer-events-none">
      {/* Top header */}
      <div className="flex items-center justify-between text-[11px] font-mono tracking-[0.22em] text-slate-400">
        <span>USCSS JUPITER-2011 // DECK-04</span>
        <span>ORBITAL SECTOR: JOVIAN RIM</span>
      </div>

      {/* Main Layout: Left Menu + Crew Join Panel */}
      <div className="flex flex-col lg:flex-row items-start lg:items-end justify-between gap-5 w-full">
        {/* Left Primary Menu Card */}
        <div className="w-full max-w-lg pointer-events-auto bg-[#070a10]/92 border border-slate-700/75 p-6 md:p-7 shadow-2xl">
          <div className="flex items-center gap-3.5 mb-4">
            <svg
              width="42"
              height="42"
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
              <div className="text-[10px] font-mono tracking-[0.28em] text-red-400 uppercase">
                COOPERATIVE SURVIVAL HORROR
              </div>
              <h1 className="text-4xl md:text-5xl font-black tracking-[0.12em] text-slate-100 leading-none">
                JUPITER 2011
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed mb-5">
            Navigate the darkened maintenance maze of Jupiter 2011, search drawers for supplies,
            survive hostile Keys, and unlock the Airlock to escape.
          </p>

          {/* Player count selector (Focus Index 0) */}
          <div
            className={`mb-5 p-2 -m-2 transition-colors ${
              focusIndex === 0 ? 'ring-2 ring-sky-400 bg-sky-950/20' : ''
            }`}
          >
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-widest text-slate-400 mb-2">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-sky-400" />
                Local Split-Screen Crew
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
                    className={`py-2 px-2 border font-mono text-xs transition-colors cursor-pointer ${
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

          {/* Primary Menu Buttons (Focus 1, 2, 3) */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onStartGame}
              className={`w-full py-3.5 px-5 bg-red-600 hover:bg-red-500 text-white font-mono font-bold tracking-[0.2em] text-sm uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                focusIndex === 1 ? 'ring-2 ring-white outline-none' : ''
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              New Game
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenSettings}
                className={`py-2.5 px-4 bg-[#0d131d] hover:bg-[#151e2e] border text-slate-200 font-mono text-xs tracking-widest uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  focusIndex === 2 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                Settings
              </button>
              <button
                type="button"
                onClick={onOpenControls}
                className={`py-2.5 px-4 bg-[#0d131d] hover:bg-[#151e2e] border text-slate-200 font-mono text-xs tracking-widest uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  focusIndex === 3 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                Controls
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic Input Device Join Roster */}
        <div className="w-full max-w-md pointer-events-auto bg-[#070a10]/90 border border-slate-700/75 p-4 md:p-5 font-mono shadow-2xl">
          <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
            <span className="text-xs font-bold tracking-[0.18em] text-slate-200 uppercase">
              DYNAMIC INPUT ROSTER
            </span>
            <span className="text-[10px] text-sky-400 tracking-wider">
              {joinedSlots.length} / 4 READY
            </span>
          </div>

          <div className="space-y-2">
            {[0, 1, 2, 3].map((idx) => {
              const slot = joinedSlots[idx];
              if (!slot) {
                return (
                  <div
                    key={idx}
                    className="flex items-center justify-between px-3 py-2 bg-[#0b0f17] border border-dashed border-slate-800 text-[11px] text-slate-500"
                  >
                    <span>P{idx + 1} OPEN SLOT</span>
                    <span>PRESS KEY / MOUSE / CONTROLLER BUTTON TO JOIN</span>
                  </div>
                );
              }
              return (
                <div
                  key={slot.deviceId}
                  className="flex items-center justify-between px-3 py-2 bg-[#0d1420] border border-slate-700/80 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 shrink-0"
                      style={{ backgroundColor: slot.color }}
                    />
                    <span className="font-bold text-slate-100">{slot.playerLabel}</span>
                    {slot.deviceType === 'keyboard_mouse' ? (
                      <Keyboard className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    ) : (
                      <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    <span className="text-slate-300 truncate text-[11px]">{slot.deviceName}</span>
                    {!slot.connected && (
                      <span className="text-[10px] text-amber-400">(DISCONNECTED)</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSlot(slot.slotIndex)}
                    title="Leave slot"
                    className="text-slate-500 hover:text-red-400 p-0.5 cursor-pointer"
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
      <div className="text-center text-[11px] font-mono tracking-[0.16em] text-slate-400">
        MENU: D-PAD / ARROWS NAVIGATE · A / ENTER SELECT · B / ESC BACK · PLUG IN CONTROLLERS ANYTIME
      </div>
    </div>
  );
};
