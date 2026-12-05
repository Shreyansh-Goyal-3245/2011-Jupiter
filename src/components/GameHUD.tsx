import React from 'react';
import {
  BatteryCharging,
  Cross,
  Flashlight,
  Gamepad2,
  Keyboard,
  Lock,
  LockOpen,
  Pause,
  ShieldAlert,
} from 'lucide-react';
import { CELL_SIZE, GRID_COLS, GRID_ROWS, SHIP_MAP } from '../game/mapData';
import {
  GameHudSnapshot,
  GameSettings,
  PlayerHudSnapshot,
  WEAPON_SPECS,
  getControlHintsForDevice,
} from '../game/types';

interface GameHUDProps {
  hud: GameHudSnapshot;
  settings: GameSettings;
  onPause: () => void;
  onRequestPointerLock: () => void;
}

const PlayerViewportHud: React.FC<{
  p: PlayerHudSnapshot;
  settings: GameSettings;
  compact: boolean;
  showLockPrompt: boolean;
  onRequestPointerLock: () => void;
}> = ({ p, settings, compact, showLockPrompt, onRequestPointerLock }) => {
  const hints = getControlHintsForDevice(p.deviceType, settings.keybinds);
  const spec = WEAPON_SPECS[p.weapon];
  const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
  const hpColor = p.hp > 50 ? '#34d399' : p.hp > 25 ? '#f59e0b' : '#ef4444';
  const hasTorch = p.slots.some((s) => s?.type === 'flashlight');
  const torchLit = p.activeItemType === 'flashlight' && p.flashlightOn && p.flashlightCharge > 0;
  const activeItem = p.slots[p.activeSlot];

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

      {/* Downed / Escaped overlays */}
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

      {/* Top-Left Player, Device Badge & Sector */}
      <div className="absolute top-2 left-2.5 flex items-center gap-2 bg-[#070b11]/88 border border-slate-700/75 px-2 py-1">
        <span className="w-2 h-2 inline-block" style={{ backgroundColor: p.color }} />
        <span className="font-mono text-[11px] font-bold text-slate-100">{p.label}</span>
        {p.deviceType === 'keyboard_mouse' ? (
          <Keyboard className="w-3 h-3 text-sky-400" />
        ) : (
          <Gamepad2 className="w-3 h-3 text-emerald-400" />
        )}
        <span className="font-mono text-[10px] text-slate-400 tracking-wider">{p.sectorName}</span>
        {!p.connected && p.deviceType === 'gamepad' && (
          <span className="font-mono text-[9px] text-amber-400 font-bold">NO PAD</span>
        )}
      </div>

      {/* Pointer Lock prompt for Keyboard+Mouse player */}
      {showLockPrompt && !p.downed && !p.escaped && (
        <button
          type="button"
          onClick={onRequestPointerLock}
          className="pointer-events-auto absolute top-11 left-1/2 -translate-x-1/2 bg-[#0b1018]/92 border border-sky-500/50 px-3 py-1 text-[11px] font-mono text-sky-300 tracking-wider cursor-pointer hover:bg-sky-950/80"
        >
          CLICK VIEWPORT TO LOCK MOUSE LOOK
        </button>
      )}

      {/* Center Crosshair (tightens when Aiming) + Hitmarker */}
      {!p.downed && !p.escaped && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className={`relative flex items-center justify-center transition-all duration-75 ${
              p.aiming ? 'w-3 h-3' : 'w-5 h-5'
            }`}
          >
            <div className="w-1 h-1 bg-white/90 rounded-full" />
            <div className="absolute top-0 w-[1px] h-1.5 bg-white/65" />
            <div className="absolute bottom-0 w-[1px] h-1.5 bg-white/65" />
            <div className="absolute left-0 h-[1px] w-1.5 bg-white/65" />
            <div className="absolute right-0 h-[1px] w-1.5 bg-white/65" />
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
          <div className="bg-[#080c12]/92 border border-slate-600/80 px-2.5 py-1 text-[11px] font-mono text-slate-100 tracking-wider text-center">
            {p.prompt}
          </div>
        )}
        {p.toast && (
          <div className="bg-sky-950/90 border border-sky-400/60 px-2.5 py-0.5 text-[10px] font-mono text-sky-200 tracking-wider text-center">
            {p.toast}
          </div>
        )}
      </div>

      {/* Bottom-Left: HP & Flashlight Battery / Ownership */}
      <div
        className={`absolute bottom-2 left-2 bg-[#070b11]/88 border border-slate-700/75 ${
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
              <Flashlight
                className={`w-3 h-3 ${hasTorch ? 'text-yellow-400' : 'text-slate-600'}`}
              />
            )}
            <span
              className={
                !hasTorch
                  ? 'text-slate-500'
                  : torchLit
                    ? 'text-yellow-300 font-bold'
                    : 'text-slate-400'
              }
            >
              {!hasTorch ? 'NO TORCH' : torchLit ? 'ON' : 'OFF'}
            </span>
          </span>
          <span
            className={`font-bold tabular-nums ${
              p.flashlightCharge > 100
                ? 'text-cyan-300'
                : p.flashlightCharge < 20
                  ? 'text-red-400'
                  : hasTorch
                    ? 'text-yellow-300'
                    : 'text-slate-400'
            }`}
          >
            {p.flashlightCharge}%
          </span>
        </div>
      </div>

      {/* Bottom-Right: Active Item Readout, 4-Slot Flexible Inventory & Adaptive Control Hint */}
      <div
        className={`absolute bottom-2 right-2 bg-[#070b11]/88 border border-slate-700/75 flex flex-col gap-1.5 ${
          compact ? 'p-1.5' : 'p-2'
        }`}
      >
        <div className="flex items-baseline justify-between gap-3 font-mono">
          {p.activeItemType === 'gun' ? (
            <>
              <span className="text-[11px] font-bold text-slate-200 tracking-wider">
                {spec.name}{' '}
                <span className="text-[9px] text-slate-400 font-normal">{spec.damage}D</span>
              </span>
              <span className="text-xs font-bold tabular-nums text-amber-300">
                {p.magAmmo[p.weapon]}
                <span className="text-slate-400 font-normal">/{p.reserveAmmo}</span>
              </span>
            </>
          ) : p.activeItemType === 'flashlight' ? (
            <>
              <span className="text-[11px] font-bold text-yellow-300 tracking-wider">
                FLASHLIGHT
              </span>
              <span
                className={`text-[10px] font-bold tabular-nums ${
                  torchLit ? 'text-yellow-300' : 'text-slate-400'
                }`}
              >
                {torchLit ? `ON · ${p.flashlightCharge}%` : `OFF · ${p.flashlightCharge}%`}
              </span>
            </>
          ) : p.activeItemType === 'bandage' ? (
            <>
              <span className="text-[11px] font-bold text-rose-400 tracking-wider">
                BANDAGE ×{activeItem?.count ?? 0}
              </span>
              <span className="text-[9px] text-slate-400">HEAL +40 / REV +15</span>
            </>
          ) : p.activeItemType === 'medkit' ? (
            <>
              <span className="text-[11px] font-bold text-emerald-400 tracking-wider">
                MEDKIT ×{activeItem?.count ?? 0}
              </span>
              <span className="text-[9px] text-slate-400">HEAL +95 / REV +40</span>
            </>
          ) : (
            <>
              <span className="text-[11px] font-bold text-slate-500 tracking-wider">
                EMPTY HAND
              </span>
              <span className="text-[10px] text-slate-400 tabular-nums">
                AMMO {p.reserveAmmo}
              </span>
            </>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1">
          {p.slots.map((slotItem, idx) => {
            const isSelected = p.activeSlot === idx;
            return (
              <div
                key={idx}
                className={`${compact ? 'min-w-[44px] h-8' : 'min-w-[54px] h-10'} px-1 flex flex-col items-center justify-center border font-mono leading-tight ${
                  isSelected
                    ? 'border-sky-400 bg-sky-950/65'
                    : 'border-slate-700/80 bg-[#0c1118]'
                }`}
              >
                <span
                  className={`text-[8px] ${
                    isSelected ? 'text-sky-300 font-bold' : 'text-slate-500'
                  }`}
                >
                  {idx + 1}
                </span>

                {slotItem === null ? (
                  <span className="text-[8px] text-slate-600">—</span>
                ) : slotItem.type === 'gun' ? (
                  <span className="text-[9px] font-bold text-amber-300 truncate max-w-full">
                    {spec.name}
                  </span>
                ) : slotItem.type === 'flashlight' ? (
                  <span
                    className={`text-[9px] font-bold ${
                      torchLit && isSelected ? 'text-yellow-300' : 'text-yellow-200/80'
                    }`}
                  >
                    TORCH
                  </span>
                ) : slotItem.type === 'bandage' ? (
                  <span className="text-[9px] font-bold text-rose-400">
                    B×{slotItem.count}
                  </span>
                ) : (
                  <span className="text-[9px] font-bold text-emerald-400">
                    M×{slotItem.count}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <div className="text-[9px] font-mono text-slate-400 tracking-wider text-right">
          {compact
            ? `${hints.shoot} USE · ${hints.interact} ACT · ${hints.slot} SLOT · ${hints.swapSlot} SWAP`
            : `${hints.shoot} USE · ${hints.aim} AIM · ${hints.reload} RLD · ${hints.weapon} WPN · ${hints.slot} SLOT · ${hints.swapSlot} SWAP · ${hints.flashlight} LIGHT`}
        </div>
      </div>
    </div>
  );
};

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  settings,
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
          settings={settings}
          compact={hud.playerCount >= 3}
          showLockPrompt={p.deviceType === 'keyboard_mouse' && !hud.pointerLocked}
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
            JUPITER 2011 // MAZE TELEMETRY
          </div>
          <div className="relative aspect-square h-[72%] max-w-[260px] bg-[#0a0f17] border border-slate-700">
            <svg viewBox={`0 0 ${GRID_COLS} ${GRID_ROWS}`} className="w-full h-full">
              {SHIP_MAP.map((rowStr, r) =>
                rowStr.split('').map((ch, c) =>
                  ch === '#' || ch === 'G' || ch === 'S' ? (
                    <rect
                      key={`${r}-${c}`}
                      x={c}
                      y={r}
                      width={1}
                      height={1}
                      fill={
                        ch === 'G'
                          ? '#1d4ed8'
                          : ch === 'S'
                            ? hud.securityUnlocked
                              ? '#10b981'
                              : '#f59e0b'
                            : '#1e293b'
                      }
                    />
                  ) : null
                )
              )}
              {/* Exit Pad (NE corner rows 1..2, cols 27..28) */}
              <rect
                x={27}
                y={1}
                width={2}
                height={2}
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
                    r={0.42}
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
                    r={0.55}
                    fill={pl.downed ? '#991b1b' : pl.color}
                    stroke="#ffffff"
                    strokeWidth={0.15}
                  />
                );
              })}
            </svg>
          </div>
          <div className="mt-2 text-[10px] font-mono text-slate-400 tracking-wider">
            WHITE/RED: KEYS · AMBER: ARMORY · NE GREEN: AIRLOCK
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
          title="Pause (ESC / Start)"
        >
          <Pause className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">ESC</span>
        </button>
      </div>
    </div>
  );
};
