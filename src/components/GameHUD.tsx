import React from 'react';
import {
  BatteryCharging,
  Cross,
  Flashlight,
  Lock,
  LockOpen,
  Pause,
  ShieldAlert,
} from 'lucide-react';
import { GRID_COLS, GRID_ROWS, SHIP_MAP, CELL_SIZE } from '../game/mapData';
import {
  GameHudSnapshot,
  PLAYER_CONTROL_HINTS,
  PlayerHudSnapshot,
  SUPPLY_META,
  SupplyType,
  WEAPON_SPECS,
} from '../game/types';

interface GameHUDProps {
  hud: GameHudSnapshot;
  onPause: () => void;
  onRequestPointerLock: () => void;
}

function renderItemBadge(item: SupplyType | null) {
  if (!item) return <span className="text-[9px] text-slate-600 font-mono">EMPTY</span>;
  const meta = SUPPLY_META[item];
  return (
    <div className="flex flex-col items-center leading-tight">
      <span
        className="text-[9px] font-mono font-bold tracking-tight"
        style={{ color: meta.color }}
      >
        {meta.shortLabel}
      </span>
    </div>
  );
}

const PlayerViewportHud: React.FC<{
  p: PlayerHudSnapshot;
  compact: boolean;
  showLockPrompt: boolean;
  onRequestPointerLock: () => void;
}> = ({ p, compact, showLockPrompt, onRequestPointerLock }) => {
  const hints = PLAYER_CONTROL_HINTS[p.id];
  const spec = WEAPON_SPECS[p.weapon];
  const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
  const hpColor = p.hp > 50 ? '#34d399' : p.hp > 25 ? '#f59e0b' : '#ef4444';

  return (
    <div
      className="absolute overflow-hidden pointer-events-none border border-slate-800/80"
      style={{
        left: `${p.viewport.leftPct}%`,
        top: `${p.viewport.topPct}%`,
        width: `${p.viewport.widthPct}%`,
        height: `${p.viewport.heightPct}%`,
      }}
    >
      {/* Damage edge flash */}
      {p.damageFlash > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 65px rgba(220, 38, 38, ${Math.min(0.85, p.damageFlash * 0.85)})`,
          }}
        />
      )}

      {/* Downed / Escaped overlay */}
      {p.downed && (
        <div className="absolute inset-0 bg-red-950/60 flex flex-col items-center justify-center p-4 text-center">
          <ShieldAlert className="w-8 h-8 text-red-400 mb-1" />
          <div className="font-mono font-bold text-red-200 tracking-[0.2em] text-sm">
            {p.label} DOWNED
          </div>
          <div className="font-mono text-[11px] text-red-300 mt-1">
            AWAITING TEAMMATE REVIVAL (BANDAGE +15 / MEDKIT +40)
          </div>
        </div>
      )}

      {p.escaped && (
        <div className="absolute inset-0 bg-emerald-950/55 flex flex-col items-center justify-center p-4 text-center">
          <LockOpen className="w-8 h-8 text-emerald-400 mb-1" />
          <div className="font-mono font-bold text-emerald-200 tracking-[0.2em] text-sm">
            {p.label} REACHED AIRLOCK
          </div>
          <div className="font-mono text-[11px] text-emerald-300 mt-1">
            WAITING FOR SURVIVING CREW...
          </div>
        </div>
      )}

      {/* Top-Left Player & Sector Badge */}
      <div className="absolute top-2 left-2.5 flex items-center gap-2 bg-[#070b11]/82 border border-slate-700/70 px-2 py-1">
        <span className="w-2 h-2 inline-block" style={{ backgroundColor: p.color }} />
        <span className="font-mono text-[11px] font-bold text-slate-100">{p.label}</span>
        <span className="font-mono text-[10px] text-slate-400 tracking-wider">{p.sectorName}</span>
      </div>

      {/* 1P Pointer Lock helper */}
      {showLockPrompt && !p.downed && !p.escaped && (
        <button
          type="button"
          onClick={onRequestPointerLock}
          className="pointer-events-auto absolute top-11 left-1/2 -translate-x-1/2 bg-[#0b1018]/90 border border-sky-500/50 px-3 py-1 text-[11px] font-mono text-sky-300 tracking-wider cursor-pointer hover:bg-sky-950/80"
        >
          CLICK VIEWPORT FOR MOUSE AIM (OR USE Q/E)
        </button>
      )}

      {/* Center Crosshair + Hitmarker + Prompts */}
      {!p.downed && !p.escaped && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-5 h-5 flex items-center justify-center">
            <div className="w-1 h-1 bg-white/90 rounded-full" />
            <div className="absolute top-0 w-[1px] h-1.5 bg-white/55" />
            <div className="absolute bottom-0 w-[1px] h-1.5 bg-white/55" />
            <div className="absolute left-0 h-[1px] w-1.5 bg-white/55" />
            <div className="absolute right-0 h-[1px] w-1.5 bg-white/55" />
            {p.hitmarker > 0.01 && (
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                className="absolute inset-0"
                aria-hidden="true"
              >
                <path
                  d="M4 4L7.5 7.5M16 4L12.5 7.5M4 16L7.5 12.5M16 16L12.5 12.5"
                  stroke="#ef4444"
                  strokeWidth="2"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Interaction Prompt & Pickup Toast */}
      <div className="absolute left-1/2 -translate-x-1/2 bottom-[24%] flex flex-col items-center gap-1.5 w-[90%] max-w-sm">
        {p.reloading && (
          <div className="bg-[#080c12]/90 border border-amber-500/60 px-3 py-1 w-40">
            <div className="text-[10px] font-mono text-amber-300 text-center tracking-widest mb-1">
              RELOADING
            </div>
            <div className="h-1 bg-slate-800 w-full">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.min(100, p.reloadProgress * 100)}%` }}
              />
            </div>
          </div>
        )}
        {p.prompt && (
          <div className="bg-[#080c12]/90 border border-slate-600/80 px-2.5 py-1 text-[11px] font-mono text-slate-100 tracking-wider text-center">
            {p.prompt}
          </div>
        )}
        {p.toast && (
          <div className="bg-sky-950/90 border border-sky-400/60 px-2.5 py-0.5 text-[10px] font-mono text-sky-200 tracking-wider text-center">
            {p.toast}
          </div>
        )}
      </div>

      {/* Bottom-Left: HP & Flashlight Charge */}
      <div
        className={`absolute bottom-2 left-2 bg-[#070b11]/86 border border-slate-700/75 ${
          compact ? 'p-1.5 w-36' : 'p-2.5 w-48'
        }`}
      >
        <div className="flex items-center justify-between font-mono text-xs mb-1">
          <span className="flex items-center gap-1 text-slate-300">
            <Cross className="w-3 h-3 text-rose-400" />
            HP
          </span>
          <span className="font-bold tabular-nums" style={{ color: hpColor }}>
            {p.hp}
          </span>
        </div>
        <div className="h-1.5 bg-slate-800 w-full mb-2">
          <div
            className="h-full transition-all duration-100"
            style={{ width: `${hpPct}%`, backgroundColor: hpColor }}
          />
        </div>

        <div className="flex items-center justify-between font-mono text-[11px]">
          <span className="flex items-center gap-1 text-slate-300">
            {p.flashlightCharge > 100 ? (
              <BatteryCharging className="w-3.5 h-3.5 text-yellow-300" />
            ) : (
              <Flashlight className="w-3 h-3 text-yellow-400" />
            )}
            <span className={p.flashlightOn ? 'text-yellow-300' : 'text-slate-500'}>
              {p.flashlightOn ? 'ON' : 'OFF'}
            </span>
          </span>
          <span
            className={`font-bold tabular-nums ${
              p.flashlightCharge > 100
                ? 'text-cyan-300'
                : p.flashlightCharge < 20
                  ? 'text-red-400'
                  : 'text-yellow-300'
            }`}
          >
            {p.flashlightCharge}%
          </span>
        </div>
      </div>

      {/* Bottom-Right: Weapon, Ammo & 3-Slot Inventory */}
      <div
        className={`absolute bottom-2 right-2 bg-[#070b11]/86 border border-slate-700/75 flex flex-col gap-1.5 ${
          compact ? 'p-1.5' : 'p-2'
        }`}
      >
        {/* Weapon + Ammo */}
        <div className="flex items-baseline justify-between gap-3 font-mono">
          <span className="text-[11px] font-bold text-slate-200 tracking-wider">
            {spec.name}{' '}
            <span className="text-[9px] text-slate-400 font-normal">{spec.damage}D</span>
          </span>
          <span className="text-xs font-bold tabular-nums text-amber-300">
            {p.magAmmo[p.weapon]}
            <span className="text-slate-400 font-normal">/{p.reserveAmmo}</span>
          </span>
        </div>

        {/* 3-Slot Inventory */}
        <div className="grid grid-cols-3 gap-1">
          {p.inventory.map((slotItem, idx) => {
            const isActive = idx === p.activeSlot;
            return (
              <div
                key={idx}
                className={`w-12 h-7 flex items-center justify-center border ${
                  isActive
                    ? 'border-sky-400 bg-sky-950/60'
                    : 'border-slate-700/80 bg-[#0c1118]'
                }`}
              >
                {renderItemBadge(slotItem)}
              </div>
            );
          })}
        </div>

        {!compact && hints && (
          <div className="text-[9px] font-mono text-slate-400 tracking-wider text-right">
            WPN [{hints.weapon}] · SLOT [{hints.slotUse}]
          </div>
        )}
      </div>
    </div>
  );
};

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  onPause,
  onRequestPointerLock,
}) => {
  const remaining = Math.max(0, hud.keysRequired - hud.keysDefeated);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Per-Player Viewports */}
      {hud.players.map((p) => (
        <PlayerViewportHud
          key={p.id}
          p={p}
          compact={hud.playerCount >= 3}
          showLockPrompt={hud.playerCount === 1 && !hud.pointerLocked}
          onRequestPointerLock={onRequestPointerLock}
        />
      ))}

      {/* 3P 4th Quadrant: Live Ship Sector Radar */}
      {hud.playerCount === 3 && hud.radarInfo && (
        <div
          className="absolute bg-[#06090f] border border-slate-800 flex flex-col items-center justify-center p-4"
          style={{ left: '50%', top: '50%', width: '50%', height: '50%' }}
        >
          <div className="text-[11px] font-mono tracking-[0.2em] text-sky-400 mb-2">
            JUPITER 2011 // DECK TELEMETRY
          </div>
          <div className="relative aspect-square h-[72%] max-w-[260px] bg-[#0a0f17] border border-slate-700">
            <svg viewBox={`0 0 ${GRID_COLS} ${GRID_ROWS}`} className="w-full h-full">
              {SHIP_MAP.map((rowStr, r) =>
                rowStr.split('').map((ch, c) =>
                  ch === '#' || ch === 'G' ? (
                    <rect
                      key={`${r}-${c}`}
                      x={c}
                      y={r}
                      width={1}
                      height={1}
                      fill={ch === 'G' ? '#1d4ed8' : '#1e293b'}
                    />
                  ) : null
                )
              )}
              {/* Exit Pad */}
              <rect
                x={17.5}
                y={0.8}
                width={3}
                height={1.6}
                fill={hud.exitUnlocked ? '#10b981' : '#7f1d1d'}
              />
              {/* Keys */}
              {hud.radarInfo.keyPositions.map((k, idx) => {
                const gx = k.x / CELL_SIZE + GRID_COLS / 2;
                const gz = k.z / CELL_SIZE + GRID_ROWS / 2;
                return (
                  <circle
                    key={idx}
                    cx={gx}
                    cy={gz}
                    r={0.38}
                    fill={k.chasing ? '#ef4444' : '#e2e8f0'}
                  />
                );
              })}
              {/* Players */}
              {hud.radarInfo.playerPositions.map((pl) => {
                const gx = pl.x / CELL_SIZE + GRID_COLS / 2;
                const gz = pl.z / CELL_SIZE + GRID_ROWS / 2;
                return (
                  <circle
                    key={pl.id}
                    cx={gx}
                    cy={gz}
                    r={0.5}
                    fill={pl.downed ? '#991b1b' : pl.color}
                    stroke="#ffffff"
                    strokeWidth={0.15}
                  />
                );
              })}
            </svg>
          </div>
          <div className="mt-2 text-[10px] font-mono text-slate-400 tracking-wider">
            ESC: PAUSE · WHITE/RED DOTS: KEYS · NE GREEN: AIRLOCK
          </div>
        </div>
      )}

      {/* Top-Center Shared Mission Objective Bar */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[#070b11]/92 border border-slate-700/85 px-3.5 py-1.5 font-mono text-xs pointer-events-auto">
        <div className="flex items-center gap-2">
          <span className="text-slate-400">KEYS</span>
          <span className="font-bold text-slate-100 tabular-nums">
            {hud.keysDefeated}/{hud.keysRequired}
          </span>
        </div>

        <div className="w-[1px] h-3.5 bg-slate-700" />

        <div
          className={`flex items-center gap-1.5 font-bold ${
            hud.exitUnlocked ? 'text-emerald-400' : 'text-red-400'
          }`}
        >
          {hud.exitUnlocked ? (
            <>
              <LockOpen className="w-3.5 h-3.5" />
              <span>EXIT UNLOCKED</span>
            </>
          ) : (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>LOCKED ({remaining})</span>
            </>
          )}
        </div>

        <div className="w-[1px] h-3.5 bg-slate-700" />

        <button
          type="button"
          onClick={onPause}
          className="flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
          title="Pause (ESC)"
        >
          <Pause className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">ESC</span>
        </button>
      </div>
    </div>
  );
};
