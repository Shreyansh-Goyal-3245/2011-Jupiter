import React from 'react';
import {
  BatteryCharging,
  Cross,
  Flashlight,
  Gamepad2,
  KeyRound,
  Keyboard,
  Lock,
  LockOpen,
  Pause,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { CELL_SIZE, GRID_COLS, GRID_ROWS, SHIP_MAP } from '../game/mapData';
import {
  GameHudSnapshot,
  GameSettings,
  MissionHudState,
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
  isTouchMode: boolean;
  isSingleViewport: boolean;
  mission: MissionHudState;
  exitUnlocked: boolean;
  showLockPrompt: boolean;
  onRequestPointerLock: () => void;
}> = ({
  p,
  settings,
  compact,
  isTouchMode,
  isSingleViewport,
  mission,
  exitUnlocked,
  showLockPrompt,
  onRequestPointerLock,
}) => {
  const hints = getControlHintsForDevice(p.deviceType, settings.keybinds);
  const spec = WEAPON_SPECS[p.weapon];
  const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
  const hpColor = p.hp > 50 ? '#34d399' : p.hp > 25 ? '#f59e0b' : '#ef4444';
  const hasTorch = p.slots.some((s) => s?.type === 'flashlight');
  const torchLit = p.activeItemType === 'flashlight' && p.flashlightOn && p.flashlightCharge > 0;
  const activeItem = p.slots[p.activeSlot];

  const needEscapeKey = !exitUnlocked && mission.escapeKeyStatus !== 'carried';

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
        <div className="absolute inset-0 bg-red-950/65 flex flex-col items-center justify-center p-4 text-center">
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
        <div className="absolute inset-0 bg-emerald-950/60 flex flex-col items-center justify-center p-4 text-center">
          <LockOpen className="w-8 h-8 text-emerald-400 mb-1" />
          <div className="font-mono font-bold text-emerald-200 tracking-[0.2em] text-sm">
            {p.label} EXTRACTED {p.escapeRank ? `(#${p.escapeRank})` : ''}
          </div>
          <div className="font-mono text-[11px] text-emerald-300 mt-1">
            WAITING FOR REMAINING CREW...
          </div>
        </div>
      )}

      {/* Top-Left Player, Device Badge & Sector (offset down slightly on 1P to clear top banner on portrait) */}
      <div
        className={`absolute ${
          isSingleViewport ? 'top-[54px] sm:top-2.5 left-2.5' : 'top-2 left-2.5'
        } flex items-center gap-1.5 bg-[#070b11]/88 border border-slate-700/75 px-2 py-1`}
      >
        <span className="w-2 h-2 inline-block" style={{ backgroundColor: p.color }} />
        <span className="font-mono text-[11px] font-bold text-slate-100">{p.label}</span>
        {p.deviceType === 'keyboard_mouse' ? (
          <Keyboard className="w-3 h-3 text-sky-400" />
        ) : p.deviceType === 'touch' ? (
          <Smartphone className="w-3 h-3 text-amber-300" />
        ) : (
          <Gamepad2 className="w-3 h-3 text-emerald-400" />
        )}
        <span className="font-mono text-[10px] text-slate-400 tracking-wider truncate max-w-[115px]">
          {p.sectorName}
        </span>
        {!p.connected && p.deviceType === 'gamepad' && (
          <span className="font-mono text-[9px] text-amber-400 font-bold">NO PAD</span>
        )}
      </div>

      {/* CONDITIONAL EXIT GUIDANCE ARROW: ONLY visible after ALL 3 missions complete (Escape Phase) */}
      {mission.escapePhase && !p.downed && !p.escaped && (
        <div
          className={`absolute ${
            isSingleViewport ? 'top-[54px] sm:top-12 right-2.5' : 'top-2 right-2.5'
          } flex flex-col items-center bg-[#080c12]/90 border ${
            needEscapeKey ? 'border-amber-400/75' : 'border-emerald-400/80'
          } px-2.5 py-1.5 font-mono shadow-lg`}
        >
          <div
            className="w-6 h-6 flex items-center justify-center transition-transform duration-75"
            style={{ transform: `rotate(${p.exitArrowAngleRad}rad)` }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <polygon
                points="12,2 21,20 12,15 3,20"
                fill={exitUnlocked ? '#34d399' : '#fbbf24'}
              />
            </svg>
          </div>
          <span className="text-[11px] font-black text-amber-300 tabular-nums leading-none mt-0.5">
            {p.exitDistanceMeters}m
          </span>
          <span
            className={`text-[8px] font-bold tracking-wider mt-0.5 ${
              exitUnlocked
                ? 'text-emerald-300'
                : mission.escapeKeyStatus === 'carried'
                  ? 'text-sky-300'
                  : 'text-red-400'
            }`}
          >
            {exitUnlocked
              ? 'AIRLOCK OPEN'
              : mission.escapeKeyStatus === 'carried'
                ? 'GO TO EXIT'
                : mission.escapeKeyStatus === 'dropped'
                  ? 'KEY DROPPED'
                  : 'NEED ESCAPE KEY'}
          </span>
        </div>
      )}

      {/* Pointer Lock prompt for Desktop Keyboard+Mouse player */}
      {showLockPrompt && !isTouchMode && !p.downed && !p.escaped && (
        <button
          type="button"
          onClick={onRequestPointerLock}
          className="pointer-events-auto absolute top-14 left-1/2 -translate-x-1/2 bg-[#0b1018]/92 border border-sky-500/50 px-3 py-1 text-[11px] font-mono text-sky-300 tracking-wider cursor-pointer hover:bg-sky-950/80"
        >
          CLICK VIEWPORT TO LOCK MOUSE LOOK
        </button>
      )}

      {/* Center Crosshair + Hitmarker */}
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

      {/* Interaction Prompt, Reload Progress & Pickup Toast */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 ${
          isTouchMode ? 'bottom-[34%]' : 'bottom-[24%]'
        } flex flex-col items-center gap-1.5 w-[90%] max-w-sm`}
      >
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

      {/* HP & Flashlight Battery (Positioned top-left under badge on touch mode so bottom-left joystick stays clear) */}
      <div
        className={`absolute ${
          isTouchMode
            ? 'top-[86px] sm:top-12 left-2.5 p-2 w-40'
            : compact
              ? 'bottom-2 left-2 p-1.5 w-36'
              : 'bottom-2 left-2 p-2.5 w-48'
        } bg-[#070b11]/88 border border-slate-700/75`}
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
        <div className="h-1.5 bg-slate-800 w-full mb-1.5">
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

      {/* Desktop/Controller Bottom-Right 3-Slot Inventory Readout (hidden in touch mode since MobileControls renders interactive bar) */}
      {!isTouchMode && (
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
            ) : p.activeItemType === 'escape_key' ? (
              <>
                <span className="text-[11px] font-bold text-amber-300 tracking-wider">
                  ESCAPE KEY
                </span>
                <span className="text-[9px] text-amber-200">UNLOCKS SE AIRLOCK</span>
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

          <div className="grid grid-cols-3 gap-1">
            {p.slots.map((slotItem, idx) => {
              const isSelected = p.activeSlot === idx;
              return (
                <div
                  key={idx}
                  className={`${
                    compact ? 'min-w-[46px] h-8' : 'min-w-[58px] h-10'
                  } px-1 flex flex-col items-center justify-center border font-mono leading-tight ${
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
                    <span className="text-[9px] font-bold text-rose-400">B×{slotItem.count}</span>
                  ) : slotItem.type === 'medkit' ? (
                    <span className="text-[9px] font-bold text-emerald-400">
                      M×{slotItem.count}
                    </span>
                  ) : (
                    <span className="text-[9px] font-black text-amber-300">KEY</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="text-[9px] font-mono text-slate-400 tracking-wider text-right">
            {compact
              ? `${hints.shoot} USE · ${hints.interact} ACT · ${hints.slot} · ${hints.dropItem} DROP`
              : `${hints.shoot} USE · ${hints.aim} AIM · ${hints.reload} RLD · ${hints.weapon} WPN · ${hints.slot} · ${hints.swapSlot} SWAP · ${hints.dropItem} DROP`}
          </div>
        </div>
      )}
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
  const isTouchMode = hud.activeInputMode === 'touch';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Per-Player Viewports (filter out remote LAN teammates from local split-screen rendering) */}
      {hud.players
        .filter((p) => !p.isRemote)
        .map((p) => (
          <PlayerViewportHud
            key={p.id}
            p={p}
            settings={settings}
            compact={hud.playerCount >= 3}
            isTouchMode={isTouchMode}
            isSingleViewport={hud.playerCount === 1}
            mission={hud.mission}
            exitUnlocked={hud.exitUnlocked}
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
              <rect
                x={33}
                y={35}
                width={4}
                height={3}
                fill={hud.exitUnlocked ? '#10b981' : '#7f1d1d'}
              />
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
            WHITE/RED: KEYS · AMBER: ARMORY · SE GREEN: AIRLOCK
          </div>
        </div>
      )}

      {/* TOP BAR CONTAINER: Persistent Mission Objective Tab + Keys/Pause Cluster */}
      <div className="absolute top-1.5 sm:top-2 inset-x-2 sm:inset-x-3 z-30 flex items-start justify-between gap-2 pointer-events-none">
        {/* Persistent Top-Center / Left-Centered Main Mission Objective */}
        <div
          className={`flex items-center gap-2 sm:gap-3 bg-[#070b11]/94 border px-2.5 sm:px-3.5 py-1.5 font-mono shadow-xl ${
            hud.mission.escapePhase ? 'border-red-500/80' : 'border-amber-400/75'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rotate-45 shrink-0 ${
              hud.mission.escapePhase ? 'bg-red-500' : 'bg-amber-400'
            }`}
          />
          <div className="leading-tight min-w-0">
            <div className="flex items-center gap-2 text-[9px] sm:text-[10px] tracking-[0.16em]">
              <span
                className={`font-black ${
                  hud.mission.escapePhase ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {hud.mission.escapePhase ? 'ESCAPE OBJECTIVE' : `MAIN OBJECTIVE (${hud.mission.completedCount + 1}/${hud.mission.totalMissions})`}
              </span>
              <span className="hidden sm:inline text-slate-400">· {hud.mission.location}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-bold text-slate-100 truncate">
              <span className="truncate">{hud.mission.title}</span>
              {!hud.mission.escapePhase ? (
                <span className="text-amber-300 tabular-nums shrink-0">
                  ({hud.mission.progress}/{hud.mission.progressMax})
                </span>
              ) : (
                <span
                  className={`flex items-center gap-1 text-[10px] shrink-0 ${
                    hud.mission.escapeKeyStatus === 'carried'
                      ? 'text-emerald-400'
                      : hud.mission.escapeKeyStatus === 'dropped'
                        ? 'text-amber-300'
                        : 'text-red-400'
                  }`}
                >
                  <KeyRound className="w-3 h-3" />
                  {hud.mission.escapeKeyStatus === 'carried'
                    ? `KEY: ${hud.mission.escapeKeyHolderLabel}`
                    : hud.mission.escapeKeyStatus === 'dropped'
                      ? 'KEY DROPPED'
                      : 'NEED KEY'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Top-Right Shared Keys Counter, Optional FPS & Pause */}
        <div className="flex items-center gap-2 bg-[#070b11]/94 border border-slate-700/85 px-2.5 py-1.5 font-mono text-[11px] pointer-events-auto shrink-0 shadow-xl">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400 hidden sm:inline">KEYS</span>
            <span className="font-bold text-slate-100 tabular-nums">
              {hud.keysDefeated}/{hud.keysRequired}
            </span>
          </div>

          <div
            className={`hidden md:flex items-center gap-1 font-bold ${
              hud.exitUnlocked ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {hud.exitUnlocked ? (
              <>
                <LockOpen className="w-3.5 h-3.5" />
                <span>OPEN</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>{remaining}</span>
              </>
            )}
          </div>

          {hud.isLanMatch && (
            <div className="text-[10px] font-bold text-emerald-400 border-l border-slate-700 pl-2">
              LAN
            </div>
          )}

          {settings.showFps && (
            <div className="hidden sm:flex items-center gap-1.5 text-[10px] text-sky-300 tabular-nums border-l border-slate-700 pl-2">
              <span>{hud.fps} FPS</span>
              <span className="text-slate-500">{hud.frameMs}ms</span>
              {typeof hud.drawCalls === 'number' && (
                <span className="text-slate-400">{hud.drawCalls}dc</span>
              )}
              {typeof hud.memoryMb === 'number' && (
                <span className="text-slate-500">{hud.memoryMb}MB</span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onPause}
            onTouchStart={(e) => {
              e.stopPropagation();
              onPause();
            }}
            className="min-w-[30px] min-h-[26px] flex items-center justify-center gap-1 text-slate-300 hover:text-white cursor-pointer border-l border-slate-700 pl-2"
            title="Pause (ESC / Start)"
            aria-label="Pause Game"
          >
            <Pause className="w-3.5 h-3.5" />
            <span className="hidden sm:inline text-[10px]">ESC</span>
          </button>
        </div>
      </div>

      {/* Temporary Mission Complete / Escape Phase Announcement Strip */}
      {hud.mission.bannerText && (
        <div className="absolute top-[60px] left-1/2 -translate-x-1/2 z-30 bg-[#0d111a]/95 border border-amber-400/80 px-4 py-1.5 font-mono text-[11px] sm:text-xs font-bold tracking-[0.14em] text-amber-200 text-center max-w-[92%] shadow-2xl">
          {hud.mission.bannerText}
        </div>
      )}
    </div>
  );
};
