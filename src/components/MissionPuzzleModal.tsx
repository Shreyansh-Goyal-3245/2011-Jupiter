import React, { useEffect, useState } from 'react';
import { Check, LockOpen, Radio, Wrench, X, Zap } from 'lucide-react';
import { ActivePuzzleSession, MISSION_SEQUENCE, MenuNavEvent } from '../game/types';

interface MissionPuzzleModalProps {
  puzzle: ActivePuzzleSession;
  onConnectWire: (leftIdx: number, rightIdx: number) => void;
  onSetCommsBand: (bandIdx: number, val: number) => void;
  onToggleValve: (valveIdx: number) => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

const WIRE_COLORS = [
  { name: 'RED', hex: '#ef4444', bg: 'bg-red-600/30', border: 'border-red-400', text: 'text-red-300' },
  { name: 'CYAN', hex: '#38bdf8', bg: 'bg-sky-600/30', border: 'border-sky-400', text: 'text-sky-300' },
  { name: 'AMBER', hex: '#f59e0b', bg: 'bg-amber-600/30', border: 'border-amber-400', text: 'text-amber-300' },
  { name: 'GREEN', hex: '#34d399', bg: 'bg-emerald-600/30', border: 'border-emerald-400', text: 'text-emerald-300' },
];

export const MissionPuzzleModal: React.FC<MissionPuzzleModalProps> = ({
  puzzle,
  onConnectWire,
  onSetCommsBand,
  onToggleValve,
  onClose,
  subscribeNav,
}) => {
  const [selectedLeftWire, setSelectedLeftWire] = useState<number | null>(null);
  const [selectedCommsBand, setSelectedCommsBand] = useState(0);

  const def = MISSION_SEQUENCE.find((m) => m.id === puzzle.missionId)!;

  // Keyboard shortcuts & gamepad navigation inside the active mission console
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (puzzle.missionId === 'electrical') {
        const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
        if (idx !== -1) {
          if (selectedLeftWire === null) {
            if (!puzzle.wireMatched.includes(idx)) setSelectedLeftWire(idx);
          } else {
            onConnectWire(selectedLeftWire, idx);
            setSelectedLeftWire(null);
          }
        }
      } else if (puzzle.missionId === 'exit_repair') {
        const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
        if (idx !== -1) onToggleValve(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [puzzle, selectedLeftWire, onConnectWire, onToggleValve, onClose]);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'back' || ev === 'pause') {
        onClose();
        return;
      }
      if (puzzle.missionId === 'comms') {
        if (ev === 'up') setSelectedCommsBand((b) => (b + 2) % 3);
        else if (ev === 'down') setSelectedCommsBand((b) => (b + 1) % 3);
        else if (ev === 'left') {
          onSetCommsBand(selectedCommsBand, puzzle.commsBands[selectedCommsBand] - 4);
        } else if (ev === 'right') {
          onSetCommsBand(selectedCommsBand, puzzle.commsBands[selectedCommsBand] + 4);
        }
      } else if (puzzle.missionId === 'exit_repair' && ev === 'confirm') {
        const nextOpen = puzzle.exitValves.findIndex((v) => !v);
        if (nextOpen !== -1) onToggleValve(nextOpen);
      } else if (puzzle.missionId === 'electrical' && ev === 'confirm') {
        const nextUnmatched = [0, 1, 2, 3].find((i) => !puzzle.wireMatched.includes(i));
        if (nextUnmatched !== undefined) {
          const rightMatch = puzzle.wireRightOrder.findIndex((w) => w === nextUnmatched);
          if (rightMatch !== -1) onConnectWire(nextUnmatched, rightMatch);
        }
      }
    });
  }, [
    subscribeNav,
    puzzle,
    selectedCommsBand,
    onClose,
    onSetCommsBand,
    onToggleValve,
    onConnectWire,
  ]);

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-3 sm:p-5 select-none">
      <div className="w-full max-w-lg bg-[#080d14] border-2 border-amber-400/75 p-4 sm:p-6 font-mono text-slate-100 shadow-2xl">
        {/* Console Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3 mb-4">
          <div>
            <div className="flex items-center gap-2 text-[10px] tracking-[0.22em] text-amber-400 font-bold">
              {puzzle.missionId === 'electrical' ? (
                <Zap className="w-3.5 h-3.5" />
              ) : puzzle.missionId === 'comms' ? (
                <Radio className="w-3.5 h-3.5" />
              ) : (
                <Wrench className="w-3.5 h-3.5" />
              )}
              <span>
                P{puzzle.playerId + 1} // {def.location}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-wider text-slate-100 mt-0.5">
              {def.title.toUpperCase()}
            </h2>
            <p className="text-[11px] text-slate-400 mt-1">{def.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-slate-700 bg-[#0d1420] text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label="Close Mission Console"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* MISSION 1: ELECTRICAL WIRING PANEL */}
        {puzzle.missionId === 'electrical' && (
          <div className="space-y-3">
            <div className="text-[11px] text-sky-300">
              {selectedLeftWire === null
                ? '1. TAP A LEFT POWER LEAD TO SELECT IT'
                : `2. TAP THE MATCHING [${WIRE_COLORS[selectedLeftWire].name}] RIGHT TERMINAL`}
            </div>

            <div className="relative bg-[#0c121b] border border-slate-800 p-3">
              {/* SVG connected conduit traces */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {puzzle.wireMatched.map((leftIdx) => {
                  const rightIdx = puzzle.wireRightOrder.findIndex((w) => w === leftIdx);
                  if (rightIdx === -1) return null;
                  const y1 = 12.5 + leftIdx * 25;
                  const y2 = 12.5 + rightIdx * 25;
                  return (
                    <line
                      key={leftIdx}
                      x1="28"
                      y1={y1}
                      x2="72"
                      y2={y2}
                      stroke={WIRE_COLORS[leftIdx].hex}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              <div className="relative z-10 grid grid-cols-2 gap-12 sm:gap-20">
                {/* Left nodes */}
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((leftIdx) => {
                    const matched = puzzle.wireMatched.includes(leftIdx);
                    const selected = selectedLeftWire === leftIdx;
                    const colorSpec = WIRE_COLORS[leftIdx];
                    return (
                      <button
                        key={leftIdx}
                        type="button"
                        disabled={matched}
                        onClick={() => setSelectedLeftWire(selected ? null : leftIdx)}
                        className={`w-full min-h-[46px] px-3 border-2 font-bold text-xs flex items-center justify-between cursor-pointer transition-transform ${
                          matched
                            ? `${colorSpec.bg} ${colorSpec.border} ${colorSpec.text} opacity-80`
                            : selected
                              ? `${colorSpec.bg} ${colorSpec.border} text-white ring-2 ring-white scale-[1.02]`
                              : `bg-[#101826] ${colorSpec.border} ${colorSpec.text}`
                        }`}
                      >
                        <span>{colorSpec.name}</span>
                        {matched ? <Check className="w-4 h-4" /> : <span>●</span>}
                      </button>
                    );
                  })}
                </div>

                {/* Right sockets */}
                <div className="space-y-2.5">
                  {puzzle.wireRightOrder.map((wireColorIdx, rightIdx) => {
                    const matched = puzzle.wireMatched.includes(wireColorIdx);
                    const colorSpec = WIRE_COLORS[wireColorIdx];
                    return (
                      <button
                        key={rightIdx}
                        type="button"
                        disabled={matched || selectedLeftWire === null}
                        onClick={() => {
                          if (selectedLeftWire !== null) {
                            onConnectWire(selectedLeftWire, rightIdx);
                            setSelectedLeftWire(null);
                          }
                        }}
                        className={`w-full min-h-[46px] px-3 border-2 font-bold text-xs flex items-center justify-between cursor-pointer ${
                          matched
                            ? `${colorSpec.bg} ${colorSpec.border} ${colorSpec.text}`
                            : selectedLeftWire !== null
                              ? `bg-[#121c2c] ${colorSpec.border} ${colorSpec.text} hover:brightness-125`
                              : `bg-[#0e141f] ${colorSpec.border} ${colorSpec.text} opacity-75`
                        }`}
                      >
                        <span>{matched ? 'LOCKED' : 'SOCKET'}</span>
                        <span>{colorSpec.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MISSION 2: RESTORE COMMUNICATIONS */}
        {puzzle.missionId === 'comms' && (
          <div className="space-y-3.5">
            {[0, 1, 2].map((bandIdx) => {
              const val = puzzle.commsBands[bandIdx];
              const target = puzzle.commsTargets[bandIdx];
              const aligned = Math.abs(val - target) <= 6;
              return (
                <div
                  key={bandIdx}
                  onClick={() => setSelectedCommsBand(bandIdx)}
                  className={`p-3 border ${
                    aligned
                      ? 'border-emerald-400/80 bg-emerald-950/35'
                      : selectedCommsBand === bandIdx
                        ? 'border-sky-400/80 bg-[#0d1522]'
                        : 'border-slate-800 bg-[#0b1019]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-bold text-slate-200">
                      TRANSCEIVER BAND 0{bandIdx + 1}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        aligned ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {val} MHz · TARGET {target} MHz {aligned ? '[LOCKED]' : ''}
                    </span>
                  </div>

                  {/* Target indicator bar */}
                  <div className="relative h-2 bg-slate-800 mb-2.5 overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 bg-emerald-500/45 border-x border-emerald-300"
                      style={{
                        left: `${Math.max(0, target - 6)}%`,
                        width: '12%',
                      }}
                    />
                    <div
                      className={`absolute top-0 bottom-0 w-1.5 -translate-x-1/2 ${
                        aligned ? 'bg-emerald-300' : 'bg-amber-400'
                      }`}
                      style={{ left: `${val}%` }}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSetCommsBand(bandIdx, val - 5)}
                      className="min-w-[44px] min-h-[44px] bg-[#111927] border border-slate-700 text-xs font-bold cursor-pointer active:bg-slate-800"
                    >
                      -5
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={val}
                      onChange={(e) => onSetCommsBand(bandIdx, Number(e.target.value))}
                      className="flex-1 accent-sky-400 h-8 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => onSetCommsBand(bandIdx, val + 5)}
                      className="min-w-[44px] min-h-[44px] bg-[#111927] border border-slate-700 text-xs font-bold cursor-pointer active:bg-slate-800"
                    >
                      +5
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MISSION 3: REPAIR EMERGENCY EXIT */}
        {puzzle.missionId === 'exit_repair' && (
          <div className="space-y-3">
            <div className="text-[11px] text-amber-300">
              ENGAGE ALL 4 AIRLOCK HYDRAULIC LATCHES TO RESTORE EXIT ACTUATION POWER.
            </div>
            <div className="grid grid-cols-2 gap-3">
              {puzzle.exitValves.map((engaged, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={engaged}
                  onClick={() => onToggleValve(idx)}
                  className={`min-h-[80px] p-3 border-2 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    engaged
                      ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300'
                      : 'bg-[#101824] border-amber-500/75 hover:bg-amber-950/35 text-amber-200'
                  }`}
                >
                  <LockOpen className="w-5 h-5" />
                  <span className="font-bold text-xs tracking-wider">LATCH 0{idx + 1}</span>
                  <span className="text-[10px]">
                    {engaged ? 'PRESSURE LOCKED' : 'TAP TO ENGAGE'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full min-h-[44px] bg-[#101724] hover:bg-[#172133] border border-slate-700 text-xs font-bold tracking-widest text-slate-300 cursor-pointer"
        >
          STEP BACK (ESC / B)
        </button>
      </div>
    </div>
  );
};
