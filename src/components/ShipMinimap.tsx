import React, { useMemo } from 'react';
import { Map as MapIcon } from 'lucide-react';
import {
  CELL_SIZE,
  GRID_COLS,
  GRID_ROWS,
  MAP_ROOMS,
  SECURITY_TERMINAL_CELL,
  SHIP_MAP,
} from '../game/mapData';
import { MinimapSnapshot, MissionHudState, MissionId } from '../game/types';

export type MinimapLayoutVariant =
  | 'desktop_single'
  | 'desktop_two'
  | 'desktop_split'
  | 'touch_portrait'
  | 'touch_landscape';

interface ShipMinimapProps {
  radar: MinimapSnapshot;
  mission: MissionHudState;
  localPlayerId?: number;
  currentSectorName?: string;
  mode: 'compact' | 'quadrant';
  layoutVariant?: MinimapLayoutVariant;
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
  layoutVariant = 'desktop_single',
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

  const showFullNames =
    mode === 'quadrant' ||
    layoutVariant === 'desktop_single' ||
    layoutVariant === 'desktop_two';

  const showPlayerLabels =
    mode === 'quadrant' ||
    layoutVariant === 'desktop_single' ||
    layoutVariant === 'desktop_two';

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

      {/* Sector Labels */}
      {MAP_ROOMS.map((rm) => {
        const isHighlight = rm.id === activeMissionRoomId;
        const label = showFullNames
          ? rm.id === 'escape' && !radar.escapePhase
            ? 'EXIT BAY'
            : rm.short
          : COMPACT_ROOM_CODES[rm.id] ?? rm.short.slice(0, 4);
        return (
          <g key={rm.id} pointerEvents="none">
            <text
              x={rm.labelX + 0.5}
              y={rm.labelZ + 0.35}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={mode === 'quadrant' ? 1.15 : showFullNames ? 1.24 : 1.48}
              fontWeight="800"
              fontFamily="monospace"
              fill={isHighlight ? '#fde047' : '#ffffff'}
              stroke="#02040a"
              strokeWidth={mode === 'compact' ? 0.35 : 0.3}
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
                r={0.74}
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
                r={1.6}
                fill="none"
                stroke="#fde047"
                strokeWidth={0.34}
              />
            )}
            <polygon
              points={`${sx},${sz - 0.9} ${sx + 0.9},${sz} ${sx},${sz + 0.9} ${sx - 0.9},${sz}`}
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
          {showFullNames && (
            <text
              x={toGridX(radar.exitPos.x)}
              y={toGridZ(radar.exitPos.z) + 2.25}
              textAnchor="middle"
              fontSize={1.08}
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
        const scale = mode === 'compact' ? (isSelf ? 1.42 : 1.08) : isSelf ? 1.28 : 1.02;

        return (
          <g key={pl.id} transform={`translate(${px}, ${pz})`}>
            {pl.downed ? (
              <g>
                <circle r={0.82} fill="#7f1d1d" stroke="#ef4444" strokeWidth={0.24} />
                <path
                  d="M-0.44,-0.44 L0.44,0.44 M0.44,-0.44 L-0.44,0.44"
                  stroke="#fecaca"
                  strokeWidth={0.26}
                />
              </g>
            ) : (
              <g transform={`rotate(${deg}) scale(${scale})`}>
                {isSelf && !pl.escaped && (
                  <polygon
                    points="0,0 -1.55,-3.2 1.55,-3.2"
                    fill="#fef08a"
                    fillOpacity={0.3}
                  />
                )}
                <polygon
                  points="0,-1.08 0.84,0.84 0,0.42 -0.84,0.84"
                  fill={pl.escaped ? '#34d399' : pl.color}
                  stroke="#ffffff"
                  strokeWidth={isSelf ? 0.26 : 0.16}
                />
              </g>
            )}
            {showPlayerLabels && radar.playerPositions.length > 1 && (
              <text
                x={0}
                y={-1.48}
                textAnchor="middle"
                fontSize={1.05}
                fontWeight="700"
                fontFamily="monospace"
                fill="#ffffff"
                stroke="#03060b"
                strokeWidth={0.28}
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
    const sizeClass =
      layoutVariant === 'desktop_single'
        ? 'w-[clamp(144px,min(22vw,28vh),236px)] aspect-square'
        : layoutVariant === 'desktop_two'
          ? 'w-[clamp(124px,min(17vw,25vh),204px)] aspect-square'
          : layoutVariant === 'desktop_split'
            ? 'w-[clamp(86px,min(13.5vw,16.5vh),172px)] aspect-square'
            : layoutVariant === 'touch_landscape'
              ? 'w-[clamp(86px,min(17vw,24vh),150px)] aspect-square'
              : 'w-[clamp(108px,32vw,164px)] aspect-square';

    const showCompactHeaderTarget =
      layoutVariant === 'desktop_single' || layoutVariant === 'desktop_two';

    return (
      <div
        className="pointer-events-none select-none flex flex-col bg-[#040812]/92 border border-sky-400/70 p-1 sm:p-1.5 font-mono shadow-xl"
        aria-label="Ship Tactical Minimap"
      >
        <div className="flex items-center justify-between gap-1.5 w-full mb-0.5 px-0.5 leading-none">
          <span className="text-[8px] sm:text-[9px] font-bold tracking-wider text-sky-300 truncate max-w-[96px] sm:max-w-[130px]">
            {currentSectorName ?? 'DECK-04'}
          </span>
          <span className="text-[7px] sm:text-[8px] font-bold text-amber-300 truncate shrink-0">
            {showCompactHeaderTarget
              ? radar.escapePhase
                ? 'EXIT: SE BAY'
                : `OBJ: ${mission.location.split(' ')[0]}`
              : radar.escapePhase
                ? 'ESC'
                : `${mission.completedCount + 1}/${mission.totalMissions}`}
          </span>
        </div>
        <div className={`${sizeClass} border border-slate-600/80 bg-[#02040a] overflow-hidden`}>
          {mapSvg}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-[#040812] border border-slate-700 flex flex-col items-center justify-center p-2 sm:p-3 font-mono overflow-hidden">
      <div className="w-full max-w-[380px] flex items-center justify-between text-[10px] tracking-[0.14em] text-sky-300 mb-1 shrink-0">
        <span className="flex items-center gap-1.5 font-bold truncate">
          <MapIcon className="w-3.5 h-3.5 shrink-0" />
          USCSS JUPITER // DECK-04
        </span>
        <span className="text-amber-300 font-bold truncate max-w-[140px]">
          {mission.location}
        </span>
      </div>
      <div className="relative aspect-square h-[min(78%,calc(100%-3rem))] max-w-full bg-[#02040a] border border-slate-600">
        {mapSvg}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[9px] text-slate-300 tracking-wider shrink-0">
        <span className="text-amber-300">◆ OBJECTIVE</span>
        <span className="text-emerald-400">● DONE</span>
        <span className="text-sky-300">▲ CREW</span>
        {radar.escapePhase && <span className="text-red-300">■ ESCAPE / KEY</span>}
      </div>
    </div>
  );
};
