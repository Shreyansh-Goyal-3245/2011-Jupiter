import React, { useMemo } from 'react';
import { Crosshair, KeyRound, Map as MapIcon, Maximize2, X } from 'lucide-react';
import {
  CELL_SIZE,
  GRID_COLS,
  GRID_ROWS,
  MAP_ROOMS,
  SECURITY_TERMINAL_CELL,
  SHIP_MAP,
} from '../game/mapData';
import { MinimapSnapshot, MissionHudState, MissionId } from '../game/types';

interface ShipMinimapProps {
  radar: MinimapSnapshot;
  mission: MissionHudState;
  localPlayerId?: number;
  currentSectorName?: string;
  mode: 'compact' | 'expanded' | 'quadrant';
  isTouchCompact?: boolean;
  isLandscapeCompact?: boolean;
  isSplitCompact?: boolean;
  scopedViewport?: boolean;
  onToggleExpand?: () => void;
  onClose?: () => void;
}

interface StaticCell {
  r: number;
  c: number;
  ch: string;
  roomId: string | null;
}

const COMPACT_ROOM_CODES: Record<string, string> = {
  central_ops: 'OPS',
  comms: 'COM',
  research: 'LAB',
  medical: 'MED',
  security: 'SEC',
  quarters: 'QTR',
  engineering: 'ENG',
  reactor: 'CORE',
  cargo: 'STG',
  maintenance: 'MNT',
  escape: 'ESC',
};

function findRoomAtCell(col: number, row: number): (typeof MAP_ROOMS)[number] | null {
  for (const rm of MAP_ROOMS) {
    if (col >= rm.colMin && col <= rm.colMax && row >= rm.rowMin && row <= rm.rowMax) {
      return rm;
    }
  }
  return null;
}

const MISSION_ROOM_ID: Record<MissionId, string> = {
  electrical: 'reactor',
  comms: 'comms',
  exit_repair: 'escape',
};

export const ShipMinimap: React.FC<ShipMinimapProps> = ({
  radar,
  mission,
  localPlayerId,
  currentSectorName,
  mode,
  isTouchCompact = false,
  isLandscapeCompact = false,
  isSplitCompact = false,
  scopedViewport = false,
  onToggleExpand,
  onClose,
}) => {
  const staticGeometry = useMemo(() => {
    const walls: { r: number; c: number; ch: string }[] = [];
    const floors: StaticCell[] = [];
    const doors: { r: number; c: number; ch: string }[] = [];
    const extractPad: { r: number; c: number }[] = [];

    for (let r = 0; r < GRID_ROWS; r++) {
      const rowStr = SHIP_MAP[r] ?? '';
      for (let c = 0; c < GRID_COLS; c++) {
        const ch = rowStr[c] ?? ' ';
        if (ch === ' ') continue;
        if (ch === '#' || ch === 'G') {
          walls.push({ r, c, ch });
        } else if (ch === 'S' || ch === 'D') {
          doors.push({ r, c, ch });
        } else if (ch === 'X') {
          extractPad.push({ r, c });
        } else {
          const rm = findRoomAtCell(c, r);
          floors.push({
            r,
            c,
            ch,
            roomId: rm?.id ?? null,
          });
        }
      }
    }

    return { walls, floors, doors, extractPad };
  }, []);

  const activeMissionRoomId = mission.escapePhase
    ? 'escape'
    : mission.activeMissionId
      ? MISSION_ROOM_ID[mission.activeMissionId]
      : null;

  const toGridX = (wx: number) => wx / CELL_SIZE + GRID_COLS / 2;
  const toGridZ = (wz: number) => wz / CELL_SIZE + GRID_ROWS / 2;

  const mapSvg = (
    <svg
      viewBox={`0 0 ${GRID_COLS} ${GRID_ROWS}`}
      className="w-full h-full select-none"
      role="img"
      aria-label="USCSS Jupiter 2011 Tactical Ship Schematic"
    >
      {/* Deep Space Backdrop */}
      <rect x={0} y={0} width={GRID_COLS} height={GRID_ROWS} fill="#02040a" />

      {/* Walkable Ship Rooms (Skeld Cobalt Blue) & Corridors (Lighter Steel-Blue) */}
      {staticGeometry.floors.map((cell) => {
        const isActiveRoom = Boolean(cell.roomId && cell.roomId === activeMissionRoomId);
        const isExtractionBay = cell.roomId === 'escape' && cell.r >= 38;
        const isCorridor = !cell.roomId || cell.roomId === 'maintenance';

        let fill = '#6d85bd';
        let fillOpacity = 0.94;

        if (isExtractionBay && !radar.escapePhase) {
          fill = '#182438';
          fillOpacity = 0.85;
        } else if (isActiveRoom) {
          fill = '#2563eb';
          fillOpacity = 0.98;
        } else if (!isCorridor) {
          fill = '#1a42b8';
          fillOpacity = 0.95;
        }

        return (
          <rect
            key={`f-${cell.r}-${cell.c}`}
            x={cell.c}
            y={cell.r}
            width={1.04}
            height={1.04}
            fill={fill}
            fillOpacity={fillOpacity}
          />
        );
      })}

      {/* Extraction Pad ('X') illuminated once Escape Phase begins */}
      {staticGeometry.extractPad.map((cell) => (
        <rect
          key={`x-${cell.r}-${cell.c}`}
          x={cell.c}
          y={cell.r}
          width={1.04}
          height={1.04}
          fill={
            radar.escapePhase
              ? radar.exitDoorOpen
                ? '#10b981'
                : '#f59e0b'
              : '#182438'
          }
          fillOpacity={radar.escapePhase ? (radar.exitDoorOpen ? 0.95 : 0.72) : 0.85}
        />
      ))}

      {/* Crisp Skeld-Style Bright Bulkhead Hull Borders & Observation Nose Glass */}
      {staticGeometry.walls.map((w) => (
        <rect
          key={`w-${w.r}-${w.c}`}
          x={w.c}
          y={w.r}
          width={1.05}
          height={1.05}
          fill={w.ch === 'G' ? '#38bdf8' : '#cbd5e1'}
          fillOpacity={w.ch === 'G' ? 0.96 : 0.92}
        />
      ))}

      {/* Security Armory ('S') & Escape Blast Doors ('D') */}
      {staticGeometry.doors.map((d) => {
        const isSec = d.ch === 'S';
        const fill = isSec
          ? radar.securityDoorOpen
            ? '#10b981'
            : '#f59e0b'
          : radar.escapePhase
            ? radar.exitDoorOpen
              ? '#10b981'
              : '#ef4444'
            : '#94a3b8';
        return (
          <rect
            key={`d-${d.r}-${d.c}`}
            x={d.c}
            y={d.r}
            width={1.06}
            height={1.06}
            fill={fill}
          />
        );
      })}

      {/* Security Terminal marker */}
      <rect
        x={SECURITY_TERMINAL_CELL.col + 0.12}
        y={SECURITY_TERMINAL_CELL.row + 0.12}
        width={0.76}
        height={0.76}
        fill={radar.securityDoorOpen ? '#34d399' : '#fbbf24'}
        stroke="#02040a"
        strokeWidth={0.14}
      />

      {/* Sector Labels in ALL modes (compact uses crisp 3-4 letter sector codes) */}
      {MAP_ROOMS.map((rm) => {
        const isHighlight = rm.id === activeMissionRoomId;
        const label =
          mode === 'compact'
            ? COMPACT_ROOM_CODES[rm.id] ?? rm.short.slice(0, 4)
            : rm.id === 'escape' && !radar.escapePhase
              ? 'EXIT BAY'
              : rm.short;
        return (
          <g key={rm.id} pointerEvents="none">
            <text
              x={rm.labelX + 0.5}
              y={rm.labelZ + 0.35}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={mode === 'compact' ? 1.48 : mode === 'expanded' ? 1.2 : 1.1}
              fontWeight="800"
              fontFamily="monospace"
              fill={isHighlight ? '#fde047' : '#ffffff'}
              stroke="#02040a"
              strokeWidth={mode === 'compact' ? 0.38 : 0.3}
              paintOrder="stroke"
            >
              {label}
            </text>
          </g>
        );
      })}

      {/* Mission Stations */}
      {radar.missionStations.map((st) => {
        const sx = toGridX(st.x);
        const sz = toGridZ(st.z);
        const isCurrent = !radar.escapePhase && st.missionId === mission.activeMissionId;
        if (st.completed) {
          return (
            <g key={st.missionId}>
              <circle
                cx={sx}
                cy={sz}
                r={0.72}
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth={0.2}
              />
            </g>
          );
        }
        return (
          <g key={st.missionId}>
            {isCurrent && (
              <circle
                cx={sx}
                cy={sz}
                r={1.55}
                fill="none"
                stroke="#fde047"
                strokeWidth={0.32}
              />
            )}
            <polygon
              points={`${sx},${sz - 0.85} ${sx + 0.85},${sz} ${sx},${sz + 0.85} ${sx - 0.85},${sz}`}
              fill={isCurrent ? '#fbbf24' : '#94a3b8'}
              stroke="#02040a"
              strokeWidth={0.2}
            />
          </g>
        );
      })}

      {/* Escape Key & Extraction Marker: STRICTLY HIDDEN until Escape Phase */}
      {radar.escapePhase && radar.escapeKeyPos && (
        <g>
          <circle
            cx={toGridX(radar.escapeKeyPos.x)}
            cy={toGridZ(radar.escapeKeyPos.z)}
            r={1.35}
            fill="#fbbf24"
            fillOpacity={0.35}
            stroke="#fde047"
            strokeWidth={0.26}
          />
          <circle
            cx={toGridX(radar.escapeKeyPos.x)}
            cy={toGridZ(radar.escapeKeyPos.z)}
            r={0.62}
            fill="#fde047"
          />
        </g>
      )}

      {radar.escapePhase && radar.exitPos && (
        <g>
          <circle
            cx={toGridX(radar.exitPos.x)}
            cy={toGridZ(radar.exitPos.z)}
            r={1.65}
            fill="none"
            stroke={radar.exitDoorOpen ? '#34d399' : '#f87171'}
            strokeWidth={0.3}
          />
          {mode !== 'compact' && (
            <text
              x={toGridX(radar.exitPos.x)}
              y={toGridZ(radar.exitPos.z) + 2.25}
              textAnchor="middle"
              fontSize={1.1}
              fontWeight="800"
              fontFamily="monospace"
              fill={radar.exitDoorOpen ? '#34d399' : '#fca5a5'}
              stroke="#020408"
              strokeWidth={0.28}
              paintOrder="stroke"
            >
              AIRLOCK
            </text>
          )}
        </g>
      )}

      {/* Crew Vision Cones & Directional Arrows (NEVER leaks enemies) */}
      {radar.playerPositions.map((pl) => {
        const px = toGridX(pl.x);
        const pz = toGridZ(pl.z);
        const deg = (-pl.yaw * 180) / Math.PI;
        const isSelf = localPlayerId === undefined || pl.id === localPlayerId;
        const scale = mode === 'compact' ? (isSelf ? 1.4 : 1.05) : isSelf ? 1.25 : 1.0;

        return (
          <g key={pl.id} transform={`translate(${px}, ${pz})`}>
            {pl.downed ? (
              <g>
                <circle r={0.78} fill="#7f1d1d" stroke="#ef4444" strokeWidth={0.24} />
                <path
                  d="M-0.42,-0.42 L0.42,0.42 M0.42,-0.42 L-0.42,0.42"
                  stroke="#fecaca"
                  strokeWidth={0.26}
                />
              </g>
            ) : (
              <g transform={`rotate(${deg}) scale(${scale})`}>
                {isSelf && !pl.escaped && (
                  <polygon
                    points="0,0 -1.5,-3.1 1.5,-3.1"
                    fill="#fef08a"
                    fillOpacity={0.28}
                  />
                )}
                <polygon
                  points="0,-1.05 0.82,0.82 0,0.4 -0.82,0.82"
                  fill={pl.escaped ? '#34d399' : pl.color}
                  stroke="#ffffff"
                  strokeWidth={isSelf ? 0.26 : 0.16}
                />
              </g>
            )}
            {mode === 'expanded' && (
              <text
                x={0}
                y={-1.45}
                textAnchor="middle"
                fontSize={1.0}
                fontWeight="700"
                fontFamily="monospace"
                fill="#ffffff"
                stroke="#03060b"
                strokeWidth={0.26}
                paintOrder="stroke"
              >
                {pl.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );

  if (mode === 'compact') {
    if (isTouchCompact) {
      const boxClass = isSplitCompact
        ? 'w-[74px] h-[74px] sm:w-[86px] sm:h-[86px]'
        : isLandscapeCompact
          ? 'w-[72px] h-[72px]'
          : 'w-[88px] h-[88px] min-[400px]:w-[96px] min-[400px]:h-[96px]';

      return (
        <button
          type="button"
          onClick={onToggleExpand}
          onTouchStart={(e) => {
            e.stopPropagation();
            onToggleExpand?.();
          }}
          className="pointer-events-auto group flex flex-col bg-[#040812]/94 border border-sky-400/75 hover:border-sky-300 active:scale-95 p-1 font-mono shadow-xl cursor-pointer"
          aria-label="Open Full Ship Schematic"
        >
          <div className="flex items-center justify-between gap-1 w-full mb-0.5 px-0.5 leading-none">
            <span className="text-[8px] font-bold tracking-wider text-sky-300 truncate max-w-[66px]">
              {currentSectorName ?? 'DECK-04'}
            </span>
            <Maximize2 className="w-2.5 h-2.5 text-sky-300 shrink-0" />
          </div>
          <div className={`${boxClass} border border-slate-600/80 bg-[#02040a] overflow-hidden`}>
            {mapSvg}
          </div>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={onToggleExpand}
        className="pointer-events-auto group flex flex-col bg-[#040812]/92 border border-sky-400/65 hover:border-sky-300 p-1.5 font-mono shadow-xl cursor-pointer transition-colors"
        title="Expand Ship Schematic (M / Tab)"
        aria-label="Expand Ship Schematic"
      >
        <div className="flex items-center justify-between gap-2 w-full mb-1 px-0.5">
          <span className="text-[9px] font-bold tracking-wider text-sky-300 truncate max-w-[104px]">
            {currentSectorName ?? 'SCHEMATIC'}
          </span>
          <span className="flex items-center gap-0.5 text-[8px] text-slate-300 group-hover:text-sky-200">
            <Maximize2 className="w-2.5 h-2.5" />M
          </span>
        </div>
        <div className="w-[132px] h-[132px] sm:w-[148px] sm:h-[148px] border border-slate-600/80 bg-[#02040a]">
          {mapSvg}
        </div>
      </button>
    );
  }

  if (mode === 'quadrant') {
    return (
      <div className="w-full h-full bg-[#040812] border border-slate-700 flex flex-col items-center justify-center p-2.5 font-mono">
        <div className="w-full max-w-[310px] flex items-center justify-between text-[10px] tracking-[0.14em] text-sky-300 mb-1.5">
          <span className="flex items-center gap-1.5 font-bold">
            <MapIcon className="w-3.5 h-3.5" />
            USCSS JUPITER // DECK-04
          </span>
          <span className="text-amber-300 font-bold truncate max-w-[130px]">
            {mission.location}
          </span>
        </div>
        <div className="relative aspect-square h-[74%] max-w-[280px] bg-[#02040a] border border-slate-600">
          {mapSvg}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[9px] text-slate-300 tracking-wider">
          <span className="text-amber-300">◆ OBJECTIVE</span>
          <span className="text-emerald-400">● DONE</span>
          <span className="text-sky-300">▲ CREW</span>
          {radar.escapePhase && <span className="text-red-300">■ ESCAPE / KEY</span>}
        </div>
      </div>
    );
  }

  // Expanded Tactical Schematic Modal / Viewport Overlay
  return (
    <div
      className={`pointer-events-auto ${
        scopedViewport ? 'absolute inset-0 z-30 p-2' : 'fixed inset-0 z-30 p-2.5 sm:p-5 safe-pad'
      } bg-black/86 flex items-center justify-center`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div
        className={`w-full ${
          scopedViewport ? 'h-full p-2.5' : 'max-w-4xl p-3 sm:p-5 max-h-[92dvh]'
        } bg-[#060a14] border border-sky-500/50 font-mono text-slate-100 shadow-2xl flex flex-col gap-3 overflow-y-auto`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapIcon className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black tracking-[0.16em] text-slate-100 truncate">
                USCSS JUPITER-2011 // MISSION SCHEMATIC
              </div>
              <div className="text-[10px] text-amber-300 truncate">
                {mission.escapePhase
                  ? `ESCAPE OBJECTIVE: ${mission.title} · AIRLOCK IN SE BAY`
                  : `ACTIVE OBJECTIVE (${mission.completedCount + 1}/${mission.totalMissions}): ${mission.title} (${mission.location})`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            onTouchStart={(e) => {
              e.stopPropagation();
              onClose?.();
            }}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center gap-1 border border-slate-600 hover:border-sky-400 px-2.5 text-slate-200 hover:text-white cursor-pointer shrink-0"
            aria-label="Close Minimap"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline text-[10px] font-bold">M / ESC</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
          {/* Interactive Map Canvas */}
          <div className="md:col-span-8 bg-[#02040a] border border-slate-700 p-2 flex items-center justify-center">
            <div className="w-full max-w-[520px] aspect-square">{mapSvg}</div>
          </div>

          {/* Sector Directory & Legend */}
          <div className="md:col-span-4 flex flex-col gap-2.5 text-[11px]">
            <div className="bg-[#0b1019] border border-slate-800 p-3 space-y-1.5">
              <div className="text-[10px] font-bold tracking-[0.16em] text-sky-400 mb-1">
                LEGEND
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Active Mission Console</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <span className="w-3 h-3 bg-emerald-500 inline-block shrink-0" />
                <span>Completed Mission / Open Door</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <span className="w-3 h-3 bg-amber-500 inline-block shrink-0" />
                <span>Security Terminal &amp; Armory Door</span>
              </div>
              <div className="flex items-center gap-2 text-slate-200">
                <span className="w-3 h-3 bg-[#1a42b8] border border-slate-300 inline-block shrink-0" />
                <span>Ship Sector / Lighter Blue Corridor</span>
              </div>
              {radar.escapePhase && (
                <>
                  <div className="flex items-center gap-2 text-amber-300 font-bold">
                    <KeyRound className="w-3.5 h-3.5 shrink-0" />
                    <span>Escape Key Location (Drop / Drawer)</span>
                  </div>
                  <div className="flex items-center gap-2 text-red-300 font-bold">
                    <span className="w-3 h-3 bg-red-500 inline-block shrink-0" />
                    <span>Emergency Airlock &amp; Extraction Pad</span>
                  </div>
                </>
              )}
            </div>

            <div className="bg-[#0b1019] border border-slate-800 p-3 space-y-1">
              <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400 mb-1">
                11 DECK SECTORS
              </div>
              {MAP_ROOMS.map((rm) => {
                const isObj = rm.id === activeMissionRoomId;
                return (
                  <div
                    key={rm.id}
                    className={`flex items-center justify-between px-2 py-1 border text-[10px] ${
                      isObj
                        ? 'border-amber-400/80 bg-amber-950/35 text-amber-200 font-bold'
                        : 'border-slate-800/80 bg-[#080c13] text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className="w-2 h-2 shrink-0"
                        style={{ backgroundColor: rm.color }}
                      />
                      <span className="truncate">
                        {rm.code} {rm.id === 'escape' && !radar.escapePhase ? 'ESCAPE STAGING' : rm.name}
                      </span>
                    </span>
                    {isObj && <span className="text-[9px] text-amber-300 shrink-0">TARGET</span>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
