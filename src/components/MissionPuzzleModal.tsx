import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Lock, LockOpen, Radio, Wrench, X, Zap } from 'lucide-react';
import { ActivePuzzleSession, MISSION_SEQUENCE, MenuNavEvent } from '../game/types';

interface MissionPuzzleModalProps {
  puzzle: ActivePuzzleSession;
  compact?: boolean;
  topSafeClearance?: boolean;
  onConnectWire: (leftIdx: number, rightIdx: number) => void;
  onSetCommsBand: (bandIdx: number, val: number) => void;
  onLockCommsBand: (bandIdx: number) => void;
  onToggleValve: (valveIdx: number) => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

const WIRE_SPECS = [
  {
    name: 'RED',
    bus: 'BUS-A',
    volt: '24V',
    hex: '#ef4444',
    bg: 'bg-red-600/30',
    border: 'border-red-400',
    text: 'text-red-300',
  },
  {
    name: 'CYAN',
    bus: 'BUS-B',
    volt: '48V',
    hex: '#38bdf8',
    bg: 'bg-sky-600/30',
    border: 'border-sky-400',
    text: 'text-sky-300',
  },
  {
    name: 'AMBER',
    bus: 'BUS-C',
    volt: '72V',
    hex: '#f59e0b',
    bg: 'bg-amber-600/30',
    border: 'border-amber-400',
    text: 'text-amber-300',
  },
  {
    name: 'GREEN',
    bus: 'BUS-D',
    volt: '96V',
    hex: '#34d399',
    bg: 'bg-emerald-600/30',
    border: 'border-emerald-400',
    text: 'text-emerald-300',
  },
  {
    name: 'VIOLET',
    bus: 'BUS-E',
    volt: '120V',
    hex: '#c084fc',
    bg: 'bg-purple-600/30',
    border: 'border-purple-400',
    text: 'text-purple-300',
  },
];

export const MissionPuzzleModal: React.FC<MissionPuzzleModalProps> = ({
  puzzle,
  compact = false,
  topSafeClearance = false,
  onConnectWire,
  onSetCommsBand,
  onLockCommsBand,
  onToggleValve,
  onClose,
  subscribeNav,
}) => {
  const wireCount = Math.max(4, puzzle.wireRightOrder.length);
  const bandCount = Math.max(3, puzzle.commsBands.length);
  const valveCount = Math.max(4, puzzle.exitValves.length);

  const [selectedLeftWire, setSelectedLeftWire] = useState<number | null>(null);
  const [wireCol, setWireCol] = useState<'left' | 'right'>('left');
  const [wireRow, setWireRow] = useState<number>(() => {
    const first = [0, 1, 2, 3, 4].slice(0, wireCount).find((i) => !puzzle.wireMatched.includes(i));
    return first ?? 0;
  });
  const [selectedCommsBand, setSelectedCommsBand] = useState(0);
  const [focusLatch, setFocusLatch] = useState<number>(() => {
    const first = puzzle.exitValves.findIndex((v) => !v);
    return first !== -1 ? first : 0;
  });

  const def = MISSION_SEQUENCE.find((m) => m.id === puzzle.missionId)!;
  const isKbPlayer = puzzle.deviceType === 'keyboard_mouse';

  // Direct numeric key shortcuts strictly when keyboard player owns this task
  useEffect(() => {
    if (!isKbPlayer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(e.code);
      if (idx === -1) return;
      if (puzzle.missionId === 'electrical' && idx < wireCount) {
        if (selectedLeftWire === null) {
          if (!puzzle.wireMatched.includes(idx)) {
            setSelectedLeftWire(idx);
            setWireCol('right');
          }
        } else {
          onConnectWire(selectedLeftWire, idx);
          setSelectedLeftWire(null);
          setWireCol('left');
        }
      } else if (puzzle.missionId === 'comms' && idx < bandCount) {
        setSelectedCommsBand(idx);
      } else if (puzzle.missionId === 'exit_repair' && idx < valveCount) {
        setFocusLatch(idx);
        onToggleValve(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isKbPlayer,
    puzzle,
    wireCount,
    bandCount,
    valveCount,
    selectedLeftWire,
    onConnectWire,
    onToggleValve,
  ]);

  // Unified Controller + Keyboard MenuNavEvent handling scoped to active player device
  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'back') {
        onClose();
        return;
      }

      if (puzzle.missionId === 'electrical') {
        if (ev === 'up') {
          setWireRow((r) => (r + wireCount - 1) % wireCount);
        } else if (ev === 'down') {
          setWireRow((r) => (r + 1) % wireCount);
        } else if (ev === 'left') {
          setWireCol('left');
        } else if (ev === 'right') {
          setWireCol('right');
        } else if (ev === 'confirm') {
          if (wireCol === 'left') {
            if (puzzle.wireMatched.includes(wireRow)) return;
            if (selectedLeftWire === wireRow) {
              setSelectedLeftWire(null);
            } else {
              setSelectedLeftWire(wireRow);
              setWireCol('right');
              const firstOpenRight = puzzle.wireRightOrder.findIndex(
                (colorIdx) => !puzzle.wireMatched.includes(colorIdx)
              );
              if (firstOpenRight !== -1) setWireRow(firstOpenRight);
            }
          } else {
            if (selectedLeftWire !== null) {
              onConnectWire(selectedLeftWire, wireRow);
              const nextLeft = [0, 1, 2, 3, 4]
                .slice(0, wireCount)
                .find((i) => i !== selectedLeftWire && !puzzle.wireMatched.includes(i));
              setSelectedLeftWire(null);
              setWireCol('left');
              if (nextLeft !== undefined) setWireRow(nextLeft);
            } else {
              setWireCol('left');
            }
          }
        }
      } else if (puzzle.missionId === 'comms') {
        if (ev === 'up') {
          setSelectedCommsBand((b) => (b + bandCount - 1) % bandCount);
        } else if (ev === 'down') {
          setSelectedCommsBand((b) => (b + 1) % bandCount);
        } else if (ev === 'left') {
          if (!puzzle.commsLocked[selectedCommsBand]) {
            onSetCommsBand(selectedCommsBand, puzzle.commsBands[selectedCommsBand] - 2);
          }
        } else if (ev === 'right') {
          if (!puzzle.commsLocked[selectedCommsBand]) {
            onSetCommsBand(selectedCommsBand, puzzle.commsBands[selectedCommsBand] + 2);
          }
        } else if (ev === 'confirm') {
          if (!puzzle.commsLocked[selectedCommsBand]) {
            onLockCommsBand(selectedCommsBand);
            const isAligned =
              Math.abs(
                puzzle.commsBands[selectedCommsBand] - puzzle.commsTargets[selectedCommsBand]
              ) <= 3;
            if (isAligned) {
              const nextUnlocked = puzzle.commsLocked.findIndex(
                (lk, i) => !lk && i !== selectedCommsBand
              );
              if (nextUnlocked !== -1) setSelectedCommsBand(nextUnlocked);
            }
          }
        }
      } else if (puzzle.missionId === 'exit_repair') {
        const cols = valveCount === 6 ? 3 : 2;
        if (ev === 'left') {
          setFocusLatch((idx) => {
            const rowBase = Math.floor(idx / cols) * cols;
            return rowBase + ((idx % cols) + cols - 1) % cols;
          });
        } else if (ev === 'right') {
          setFocusLatch((idx) => {
            const rowBase = Math.floor(idx / cols) * cols;
            return rowBase + ((idx % cols) + 1) % cols;
          });
        } else if (ev === 'up' || ev === 'down') {
          setFocusLatch((idx) => (idx + cols) % valveCount);
        } else if (ev === 'confirm') {
          if (!puzzle.exitValves[focusLatch]) {
            onToggleValve(focusLatch);
          }
        }
      }
    });
  }, [
    subscribeNav,
    puzzle,
    wireCount,
    bandCount,
    valveCount,
    wireCol,
    wireRow,
    selectedLeftWire,
    selectedCommsBand,
    focusLatch,
    onClose,
    onSetCommsBand,
    onLockCommsBand,
    onToggleValve,
    onConnectWire,
  ]);

  const inputHint =
    puzzle.deviceType === 'touch'
      ? 'TAP CONTROLS TO REPAIR'
      : puzzle.deviceType === 'gamepad'
        ? puzzle.missionId === 'comms'
          ? 'UP/DOWN BAND · LEFT/RIGHT TUNE ±2 · A LOCK SYNC · B EXIT'
          : 'D-PAD / STICK NAV · A CONFIRM · B EXIT'
        : puzzle.missionId === 'comms'
          ? 'UP/DOWN BAND · LEFT/RIGHT TUNE · ENTER/SPACE LOCK · ESC EXIT'
          : 'ARROWS / WASD / MOUSE · ENTER / SPACE CONFIRM · ESC EXIT';

  return (
    <div
      className={`absolute inset-0 z-30 pointer-events-auto bg-black/82 flex items-center justify-center ${
        topSafeClearance ? 'pt-[calc(3.4rem+env(safe-area-inset-top))]' : 'pt-1.5 sm:pt-3'
      } px-1.5 sm:px-3 pb-1.5 sm:pb-3 select-none`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className={`w-full ${
          compact ? 'max-w-[440px] p-2.5 sm:p-3.5' : 'max-w-xl p-3 sm:p-5'
        } max-h-full overflow-y-auto bg-[#080d14] border-2 ${
          puzzle.puzzleAlert ? 'border-red-500/90' : 'border-amber-400/75'
        } font-mono text-slate-100 shadow-2xl transition-colors`}
      >
        {/* Console Header */}
        <div
          className={`flex items-start justify-between gap-2 border-b border-slate-800 ${
            compact ? 'pb-1.5 mb-2' : 'pb-2.5 mb-3'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] tracking-[0.18em] text-amber-400 font-bold truncate">
              {puzzle.missionId === 'electrical' ? (
                <Zap className="w-3.5 h-3.5 shrink-0" />
              ) : puzzle.missionId === 'comms' ? (
                <Radio className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Wrench className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">
                P{puzzle.playerId + 1} // {def.location}
              </span>
            </div>
            <h2
              className={`${
                compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-lg'
              } font-black tracking-wider text-slate-100 mt-0.5 truncate`}
            >
              {def.title.toUpperCase()}
            </h2>
            {!compact && (
              <p className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 leading-snug">
                {def.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            onTouchStart={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className={`${
              compact ? 'min-w-[34px] min-h-[34px]' : 'min-w-[42px] min-h-[42px]'
            } flex items-center justify-center border border-slate-700 bg-[#0d1420] text-slate-300 hover:text-white cursor-pointer shrink-0`}
            aria-label="Close Mission Console"
          >
            <X className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
          </button>
        </div>

        {/* Fault / Surge Feedback Banner */}
        {puzzle.puzzleAlert && (
          <div
            key={puzzle.puzzleAlertSeq}
            className="mb-2 px-2.5 py-1.5 bg-red-950/90 border border-red-400/90 text-red-200 text-[10px] sm:text-xs font-bold tracking-wider flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span className="truncate">{puzzle.puzzleAlert}</span>
          </div>
        )}

        {/* MISSION 1: ELECTRICAL WIRING PANEL (5 Voltage/Bus Leads + Charred Sockets + Surge Trip) */}
        {puzzle.missionId === 'electrical' && (
          <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-sky-300 leading-snug">
              <span className="truncate">
                {selectedLeftWire === null
                  ? '1. PICK VOLTAGE LEAD · MATCH RIGHT BUS VOLTAGE'
                  : `2. WIRE [${WIRE_SPECS[selectedLeftWire].volt} ${WIRE_SPECS[selectedLeftWire].bus}] TO TARGET SOCKET`}
              </span>
              <span className="text-amber-300 font-bold shrink-0 tabular-nums">
                {puzzle.wireMatched.length}/{wireCount}
              </span>
            </div>

            <div className={`relative bg-[#0c121b] border border-slate-800 ${compact ? 'p-1.5' : 'p-2.5'}`}>
              {/* SVG connected conduit traces */}
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                {puzzle.wireMatched.map((leftIdx) => {
                  const rightIdx = puzzle.wireRightOrder.findIndex((w) => w === leftIdx);
                  if (rightIdx === -1) return null;
                  const step = 100 / wireCount;
                  const y1 = step * 0.5 + leftIdx * step;
                  const y2 = step * 0.5 + rightIdx * step;
                  return (
                    <line
                      key={leftIdx}
                      x1="31"
                      y1={y1}
                      x2="69"
                      y2={y2}
                      stroke={WIRE_SPECS[leftIdx]?.hex ?? '#38bdf8'}
                      strokeWidth="2.8"
                      strokeLinecap="round"
                    />
                  );
                })}
              </svg>

              <div className={`relative z-10 grid grid-cols-2 ${compact ? 'gap-4 sm:gap-8' : 'gap-8 sm:gap-16'}`}>
                {/* Left nodes */}
                <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
                  {Array.from({ length: wireCount }, (_, leftIdx) => {
                    const matched = puzzle.wireMatched.includes(leftIdx);
                    const selected = selectedLeftWire === leftIdx;
                    const focused = wireCol === 'left' && wireRow === leftIdx;
                    const spec = WIRE_SPECS[leftIdx];
                    return (
                      <button
                        key={leftIdx}
                        type="button"
                        disabled={matched}
                        onClick={() => {
                          setWireCol('left');
                          setWireRow(leftIdx);
                          if (selected) {
                            setSelectedLeftWire(null);
                          } else {
                            setSelectedLeftWire(leftIdx);
                            setWireCol('right');
                          }
                        }}
                        className={`w-full ${
                          compact ? 'min-h-[30px] px-1.5 text-[9px]' : 'min-h-[40px] px-2.5 text-[11px]'
                        } border-2 font-bold flex items-center justify-between gap-1 cursor-pointer transition-transform ${
                          matched
                            ? `${spec.bg} ${spec.border} ${spec.text} opacity-80`
                            : selected
                              ? `${spec.bg} ${spec.border} text-white ring-2 ring-white scale-[1.02]`
                              : `bg-[#101826] ${spec.border} ${spec.text}`
                        } ${focused && !selected ? 'ring-2 ring-amber-300' : ''}`}
                      >
                        <span className="truncate">
                          {focused && !matched ? '▸ ' : ''}
                          {spec.volt} · {spec.bus}
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          <span className="hidden sm:inline opacity-75">{spec.name}</span>
                          {matched ? <Check className="w-3.5 h-3.5" /> : <span>●</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Right sockets (charred insulation hides color cue on 3 pins) */}
                <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
                  {puzzle.wireRightOrder.map((wireColorIdx, rightIdx) => {
                    const matched = puzzle.wireMatched.includes(wireColorIdx);
                    const focused = wireCol === 'right' && wireRow === rightIdx;
                    const spec = WIRE_SPECS[wireColorIdx];
                    const isStripped = puzzle.wireStrippedMask.includes(rightIdx) && !matched;
                    return (
                      <button
                        key={rightIdx}
                        type="button"
                        disabled={matched || selectedLeftWire === null}
                        onClick={() => {
                          setWireCol('right');
                          setWireRow(rightIdx);
                          if (selectedLeftWire !== null) {
                            onConnectWire(selectedLeftWire, rightIdx);
                            setSelectedLeftWire(null);
                            setWireCol('left');
                          }
                        }}
                        className={`w-full ${
                          compact ? 'min-h-[30px] px-1.5 text-[9px]' : 'min-h-[40px] px-2.5 text-[11px]'
                        } border-2 font-bold flex items-center justify-between gap-1 cursor-pointer ${
                          matched
                            ? `${spec.bg} ${spec.border} ${spec.text}`
                            : isStripped
                              ? `bg-[#11151d] border-slate-500 text-slate-200 ${
                                  selectedLeftWire !== null ? 'hover:border-slate-300' : 'opacity-75'
                                }`
                              : selectedLeftWire !== null
                                ? `bg-[#121c2c] ${spec.border} ${spec.text} hover:brightness-125`
                                : `bg-[#0e141f] ${spec.border} ${spec.text} opacity-75`
                        } ${focused ? 'ring-2 ring-white' : ''}`}
                      >
                        <span className="truncate">
                          {focused && !matched ? '▸ ' : ''}
                          {matched ? 'LOCK' : isStripped ? 'CHARRED' : 'PIN'}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {spec.volt} {spec.bus}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MISSION 2: RESTORE COMMUNICATIONS (4 Transceiver Bands · ±3 MHz · Explicit LOCK vs Bleed) */}
        {puzzle.missionId === 'comms' && (
          <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-sky-300">
              <span className="truncate">ALIGN WITHIN ±3 MHz & LOCK CARRIER</span>
              <span className="text-emerald-300 font-bold shrink-0 tabular-nums">
                {puzzle.commsLocked.filter(Boolean).length}/{bandCount} LOCKED
              </span>
            </div>
            {Array.from({ length: bandCount }, (_, bandIdx) => {
              const val = puzzle.commsBands[bandIdx];
              const target = puzzle.commsTargets[bandIdx];
              const locked = Boolean(puzzle.commsLocked[bandIdx]);
              const inWindow = Math.abs(val - target) <= 3;
              const selected = selectedCommsBand === bandIdx;
              return (
                <div
                  key={bandIdx}
                  onClick={() => setSelectedCommsBand(bandIdx)}
                  className={`${compact ? 'p-1.5' : 'p-2.5'} border ${
                    locked
                      ? 'border-emerald-400/90 bg-emerald-950/40'
                      : inWindow
                        ? 'border-amber-300/90 bg-amber-950/25'
                        : selected
                          ? 'border-sky-400/80 bg-[#0d1522]'
                          : 'border-slate-800 bg-[#0b1019]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs mb-1">
                    <span className="font-bold text-slate-200 truncate">
                      {selected ? '▸ ' : ''}
                      BAND 0{bandIdx + 1}
                    </span>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        locked ? 'text-emerald-400' : inWindow ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {val} / {target} MHz {locked ? '[LOCKED]' : inWindow ? '[READY]' : ''}
                    </span>
                  </div>

                  {/* Tight ±3 MHz Target indicator bar */}
                  <div className="relative h-2 bg-slate-800 mb-1.5 overflow-hidden">
                    <div
                      className="absolute top-0 bottom-0 bg-emerald-500/45 border-x border-emerald-300"
                      style={{
                        left: `${Math.max(0, target - 3)}%`,
                        width: '6%',
                      }}
                    />
                    <div
                      className={`absolute top-0 bottom-0 w-1.5 -translate-x-1/2 ${
                        locked || inWindow ? 'bg-emerald-300' : 'bg-amber-400'
                      }`}
                      style={{ left: `${val}%` }}
                    />
                  </div>

                  <div className="flex items-center gap-1 sm:gap-1.5">
                    <button
                      type="button"
                      disabled={locked}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCommsBand(bandIdx);
                        onSetCommsBand(bandIdx, val - 2);
                      }}
                      className={`${
                        compact ? 'min-w-[30px] min-h-[28px]' : 'min-w-[38px] min-h-[36px]'
                      } bg-[#111927] border border-slate-700 text-[10px] sm:text-xs font-bold cursor-pointer disabled:opacity-40`}
                    >
                      -2
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={val}
                      disabled={locked}
                      aria-label={`Band ${bandIdx + 1} frequency`}
                      onTouchStart={(e) => {
                        e.stopPropagation();
                        setSelectedCommsBand(bandIdx);
                      }}
                      onChange={(e) => {
                        setSelectedCommsBand(bandIdx);
                        onSetCommsBand(bandIdx, Number(e.target.value));
                      }}
                      className="flex-1 accent-sky-400 h-7 cursor-pointer disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={locked}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCommsBand(bandIdx);
                        onSetCommsBand(bandIdx, val + 2);
                      }}
                      className={`${
                        compact ? 'min-w-[30px] min-h-[28px]' : 'min-w-[38px] min-h-[36px]'
                      } bg-[#111927] border border-slate-700 text-[10px] sm:text-xs font-bold cursor-pointer disabled:opacity-40`}
                    >
                      +2
                    </button>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCommsBand(bandIdx);
                        onLockCommsBand(bandIdx);
                      }}
                      className={`${
                        compact ? 'min-w-[54px] min-h-[28px] px-1.5 text-[9px]' : 'min-w-[66px] min-h-[36px] px-2 text-[10px]'
                      } border font-black tracking-wider flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                        locked
                          ? 'bg-emerald-900/70 border-emerald-400 text-emerald-200'
                          : inWindow
                            ? 'bg-emerald-600/35 border-emerald-400 text-emerald-200 animate-pulse'
                            : 'bg-[#111927] border-slate-600 text-slate-300'
                      }`}
                    >
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>{locked ? 'OK' : 'LOCK'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* MISSION 3: REPAIR EMERGENCY EXIT (6 Hydraulic Valves in Strict Ascending PSI Order) */}
        {puzzle.missionId === 'exit_repair' && (
          <div className={compact ? 'space-y-2' : 'space-y-3'}>
            <div className="flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-amber-300">
              <span className="truncate">ENGAGE VALVES LOWEST → HIGHEST PSI</span>
              <span className="text-emerald-300 font-bold shrink-0 tabular-nums">
                {puzzle.exitValves.filter(Boolean).length}/{valveCount} SEALED
              </span>
            </div>
            <div
              className={`grid ${
                valveCount === 6 ? 'grid-cols-3' : 'grid-cols-2'
              } ${compact ? 'gap-1.5' : 'gap-2.5'}`}
            >
              {puzzle.exitValves.map((engaged, idx) => {
                const focused = focusLatch === idx;
                const psi = puzzle.exitValvePressures[idx] ?? (idx + 1) * 120;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={engaged}
                    onClick={() => {
                      setFocusLatch(idx);
                      onToggleValve(idx);
                    }}
                    className={`${
                      compact ? 'min-h-[56px] p-1.5 gap-0.5' : 'min-h-[80px] p-2.5 gap-1'
                    } border-2 flex flex-col items-center justify-center cursor-pointer transition-colors ${
                      engaged
                        ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300'
                        : 'bg-[#101824] border-amber-500/75 hover:bg-amber-950/35 text-amber-200'
                    } ${focused ? 'ring-2 ring-white' : ''}`}
                  >
                    {engaged ? (
                      <Check className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                    ) : (
                      <LockOpen className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                    )}
                    <span className="font-black text-xs sm:text-sm tracking-wide tabular-nums text-white">
                      {psi} PSI
                    </span>
                    <span className="text-[8px] sm:text-[9px] text-slate-300 tracking-wider">
                      {engaged ? 'SEALED' : `VALVE 0${idx + 1}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-2.5 text-center text-[9px] text-slate-400 tracking-wider">
          {inputHint}
        </div>

        <button
          type="button"
          onClick={onClose}
          onTouchStart={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className={`${
            compact ? 'mt-2 min-h-[34px]' : 'mt-3 min-h-[42px]'
          } w-full bg-[#101724] hover:bg-[#172133] border border-slate-700 text-[11px] sm:text-xs font-bold tracking-widest text-slate-300 cursor-pointer`}
        >
          STEP BACK (ESC / B)
        </button>
      </div>
    </div>
  );
};
