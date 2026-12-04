import React from 'react';
import { Settings, Play, Users, Keyboard } from 'lucide-react';
import { PlayerCount, REQUIRED_KEYS_BY_PLAYERS } from '../game/types';

interface MainMenuProps {
  playerCount: PlayerCount;
  onSelectPlayerCount: (count: PlayerCount) => void;
  onStartGame: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  playerCount,
  onSelectPlayerCount,
  onStartGame,
  onOpenSettings,
  onOpenControls,
}) => {
  const counts: PlayerCount[] = [1, 2, 3, 4];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-none">
      {/* Subtle top-left ship telemetry stamp */}
      <div className="flex items-center justify-between text-[11px] font-mono tracking-[0.22em] text-slate-400">
        <span>USCSS JUPITER-2011 // DECK-04</span>
        <span>ORBITAL SECTOR: JOVIAN RIM</span>
      </div>

      {/* Left-aligned focal menu block over calm negative space */}
      <div className="max-w-lg pointer-events-auto bg-[#070a10]/88 border border-slate-700/70 p-6 md:p-8 shadow-2xl">
        {/* Custom inline SVG lockup */}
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

        <p className="text-sm text-slate-300 leading-relaxed mb-6">
          Explore the darkened decks of the derelict vessel Jupiter 2011, scavenge supplies,
          neutralize hostile Keys, and unlock the Airlock to escape alive.
        </p>

        {/* Player count selection */}
        <div className="mb-6">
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
                  className={`py-2.5 px-2 border font-mono text-xs transition-colors cursor-pointer ${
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

        {/* Actions */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onStartGame}
            className="w-full py-3.5 px-5 bg-red-600 hover:bg-red-500 text-white font-mono font-bold tracking-[0.2em] text-sm uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            New Game
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSettings}
              className="py-2.5 px-4 bg-[#0d131d] hover:bg-[#151e2e] border border-slate-700 text-slate-200 font-mono text-xs tracking-widest uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>
            <button
              type="button"
              onClick={onOpenControls}
              className="py-2.5 px-4 bg-[#0d131d] hover:bg-[#151e2e] border border-slate-700 text-slate-200 font-mono text-xs tracking-widest uppercase flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Keyboard className="w-3.5 h-3.5" />
              Controls
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="text-center text-[11px] font-mono tracking-[0.18em] text-slate-400">
        P1: WASD MOVE · MOUSE / Q,E AIM · LMB / SPACE FIRE · F INTERACT · G FLASHLIGHT · R RELOAD · ESC PAUSE
      </div>
    </div>
  );
};
