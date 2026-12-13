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
import {
  GameHudSnapshot,
  GameSettings,
  MinimapSnapshot,
  MissionHudState,
  PlayerHudSnapshot,
  WEAPON_SPECS,
  getControlHintsForDevice,
} from '../game/types';
import { ShipMinimap } from './ShipMinimap';

interface GameHUDProps {
  hud: GameHudSnapshot;
  settings: GameSettings;
  expandedMinimaps: Record<number, boolean>;
  onToggleMinimap: (playerId?: number) => void;
  onPause: () => void;
  onRequestPointerLock: () => void;
}

const PlayerViewportHud: React.FC<{
  p: PlayerHudSnapshot;
  settings: GameSettings;
  compact: boolean;
  isTouchMode: boolean;
  isPortrait: boolean;
  isSingleViewport: boolean;
  hasThirdPlayerQuadrantMap: boolean;
  hasTopCenterBanner: boolean;
  mission: MissionHudState;
  radarInfo?: MinimapSnapshot;
  mapExpanded: boolean;
  exitUnlocked: boolean;
  showLockPrompt: boolean;
  onToggleMinimap: (playerId: number) => void;
  onRequestPointerLock: () => void;
}> = ({
  p,
  settings,
  compact,
  isTouchMode,
  isPortrait,
  isSingleViewport,
  hasThirdPlayerQuadrantMap,
  hasTopCenterBanner,
  mission,
  radarInfo,
  mapExpanded,
  exitUnlocked,
  showLockPrompt,
  onToggleMinimap,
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
  const isTopRowViewport = isSingleViewport || p.viewport.topPct < 5;
  const topAnchorClass = isTopRowViewport
    ? 'top-[calc(3.2rem+env(safe-area-inset-top))]'
    : 'top-2';
  const isLandscapeTouch = isTouchMode && !isPortrait;
  const showMinimap = Boolean(radarInfo && !p.downed && !p.escaped && !hasThirdPlayerQuadrantMap);

  const exitRightOffsetClass = !showMinimap
    ? 'right-2.5'
    : isTouchMode
      ? isLandscapeTouch
        ? 'right-[92px]'
        : 'right-[108px] min-[400px]:right-[116px]'
      : compact
        ? 'right-[96px] sm:right-[108px]'
        : 'right-[160px] sm:right-[178px]';

  const promptBottomClass = isTouchMode
    ? isLandscapeTouch
      ? 'bottom-[calc(4.0rem+env(safe-area-inset-bottom))]'
      : 'bottom-[calc(15.25rem+env(safe-area-inset-bottom))]'
    : compact
      ? 'bottom-[22%]'
      : 'bottom-[16%]';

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
        <div className="absolute inset-0 bg-red-950/65 flex flex-col items-center justify-center p-4 text-center z-20">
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
        <div className="absolute inset-0 bg-emerald-950/60 flex flex-col items-center justify-center p-4 text-center z-20">
          <LockOpen className="w-8 h-8 text-emerald-400 mb-1" />
          <div className="font-mono font-bold text-emerald-200 tracking-[0.2em] text-sm">
            {p.label} EXTRACTED {p.escapeRank ? `(#${p.escapeRank})` : ''}
          </div>
          <div className="font-mono text-[11px] text-emerald-300 mt-1">
            WAITING FOR REMAINING CREW...
          </div>
        </div>
      )}

      {/* Top-Left Status: Unified Compact Card on Touch, Badge-only on Desktop/Controller */}
      {isTouchMode ? (
        <div
          className={`absolute ${topAnchorClass} left-2 w-[144px] min-[400px]:w-[158px] p-1.5 bg-[#070b11]/90 border border-slate-700/80 font-mono shadow-lg`}
        >
          <div className="flex items-center gap-1.5 mb-1 leading-none">
            <span className="w-2 h-2 inline-block shrink-0" style={{ backgroundColor: p.color }} />
            <span className="text-[10px] font-bold text-slate-100 shrink-0">{p.label}</span>
            <Smartphone className="w-2.5 h-2.5 text-amber-300 shrink-0" />
            <span className="text-[9px] text-slate-400 tracking-wider truncate">
              {p.sectorName}
            </span>
          </div>

          <div className="flex items-center justify-between text-[10px] leading-none mb-1">
            <span className="flex items-center gap-1 text-slate-300">
              <Cross className="w-2.5 h-2.5 text-rose-400" />
              HP
            </span>
            <span className="font-bold tabular-nums" style={{ color: hpColor }}>
              {p.hp}
            </span>
          </div>
          <div className="h-1.5 bg-slate-800 w-full mb-1">
            <div
              className="h-full transition-all duration-100"
              style={{ width: `${hpPct}%`, backgroundColor: hpColor }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] leading-none">
            <span className="flex items-center gap-1 text-slate-300">
              {p.flashlightCharge > 100 ? (
                <BatteryCharging className="w-3 h-3 text-yellow-300" />
              ) : (
                <Flashlight
                  className={`w-2.5 h-2.5 ${hasTorch ? 'text-yellow-400' : 'text-slate-600'}`}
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
      ) : (
        <div
          className={`absolute ${topAnchorClass} left-2.5 flex items-center gap-1.5 bg-[#070b11]/90 border border-slate-700/75 px-2 py-1 max-w-[44%]`}
        >
          <span className="w-2 h-2 inline-block shrink-0" style={{ backgroundColor: p.color }} />
          <span className="font-mono text-[11px] font-bold text-slate-100 shrink-0">{p.label}</span>
          {p.deviceType === 'keyboard_mouse' ? (
            <Keyboard className="w-3 h-3 text-sky-400 shrink-0" />
          ) : (
            <Gamepad2 className="w-3 h-3 text-emerald-400 shrink-0" />
          )}
          <span className="font-mono text-[10px] text-slate-400 tracking-wider truncate">
            {p.sectorName}
          </span>
          {!p.connected && p.deviceType === 'gamepad' && (
            <span className="font-mono text-[9px] text-amber-400 font-bold shrink-0">NO PAD</span>
          )}
        </div>
      )}

      {/* High-Visibility Skeld-Style Minimap Anchored Top-Right */}
      {showMinimap && radarInfo && (
        <div className={`absolute ${topAnchorClass} right-2 sm:right-2.5 z-10`}>
          <ShipMinimap
            radar={radarInfo}
            mission={mission}
            localPlayerId={p.id}
            currentSectorName={p.sectorName}
            mode="compact"
            isTouchCompact={isTouchMode || compact}
            isLandscapeCompact={isLandscapeTouch}
            isSplitCompact={!isTouchMode && compact}
            onToggleExpand={() => onToggleMinimap(p.id)}
          />
        </div>
      )}

      {/* CONDITIONAL EXIT GUIDANCE ARROW: Docked cleanly beside Minimap once Escape Phase begins */}
      {mission.escapePhase && !p.downed && !p.escaped && (
        <div
          className={`absolute ${topAnchorClass} ${exitRightOffsetClass} flex flex-col items-center bg-[#080c12]/92 border ${
            needEscapeKey ? 'border-amber-400/75' : 'border-emerald-400/80'
          } px-2 py-1 font-mono shadow-lg`}
        >
          <div
            className="w-5 h-5 flex items-center justify-center transition-transform duration-75"
            style={{ transform: `rotate(${p.exitArrowAngleRad}rad)` }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <polygon
                points="12,2 21,20 12,15 3,20"
                fill={exitUnlocked ? '#34d399' : '#fbbf24'}
              />
            </svg>
          </div>
          <span className="text-[10px] font-black text-amber-300 tabular-nums leading-none mt-0.5">
            {p.exitDistanceMeters}m
          </span>
          <span
            className={`text-[8px] font-bold tracking-wider mt-0.5 whitespace-nowrap ${
              exitUnlocked
                ? 'text-emerald-300'
                : mission.escapeKeyStatus === 'carried'
                  ? 'text-sky-300'
                  : 'text-red-400'
            }`}
          >
            {exitUnlocked
              ? 'OPEN'
              : mission.escapeKeyStatus === 'carried'
                ? 'EXIT'
                : mission.escapeKeyStatus === 'dropped'
                  ? 'DROPPED'
                  : 'NEED KEY'}
          </span>
        </div>
      )}

      {/* Pointer Lock prompt for Desktop Keyboard+Mouse player (yields when top banner is active) */}
      {showLockPrompt &&
        !isTouchMode &&
        !p.downed &&
        !p.escaped &&
        !mapExpanded &&
        !hasTopCenterBanner && (
          <button
            type="button"
            onClick={onRequestPointerLock}
            className={`pointer-events-auto absolute ${topAnchorClass} left-1/2 -translate-x-1/2 bg-[#0b1018]/92 border border-sky-500/50 px-2.5 py-1 text-[10px] sm:text-[11px] font-mono text-sky-300 tracking-wider cursor-pointer hover:bg-sky-950/80 max-w-[44%] truncate`}
          >
            CLICK TO LOCK MOUSE LOOK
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

      {/* Interaction Prompt, Reload Progress & Pickup Toast (Never overlaps reticle or controls) */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 ${promptBottomClass} flex flex-col items-center gap-1 w-[82%] max-w-sm`}
      >
        {p.reloading && (
          <div className="bg-[#080c12]/90 border border-amber-500/60 px-3 py-1 w-36">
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
          <div className="bg-[#080c12]/92 border border-slate-600/80 px-2.5 py-0.5 sm:py-1 text-[10px] sm:text-[11px] font-mono text-slate-100 tracking-wider text-center">
            {p.prompt}
          </div>
        )}
        {p.toast && (
          <div className="bg-sky-950/90 border border-sky-400/60 px-2.5 py-0.5 text-[10px] font-mono text-sky-200 tracking-wider text-center">
            {p.toast}
          </div>
        )}
      </div>

      {/* Desktop / Controller Bottom-Left HP & Flashlight Battery */}
      {!isTouchMode && (
        <div
          className={`absolute bottom-2 left-2 ${
            compact ? 'p-1.5 w-36' : 'p-2.5 w-48'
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
      )}

      {/* Desktop / Controller Bottom-Right 3-Slot Inventory Readout */}
      {!isTouchMode && (
        <div
          className={`absolute bottom-2 right-2 bg-[#070b11]/88 border border-slate-700/75 flex flex-col gap-1 ${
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
                    compact ? 'min-w-[42px] h-7' : 'min-w-[58px] h-10'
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
              ? `${hints.shoot} USE · ${hints.interact} ACT · ${hints.slot} · M`
              : `${hints.shoot} USE · ${hints.aim} AIM · ${hints.reload} RLD · ${hints.weapon} WPN · ${hints.slot} · ${hints.swapSlot} SWAP · ${hints.dropItem} DROP`}
          </div>
        </div>
      )}

      {/* Per-Player Expanded Minimap when in multi-player split-screen */}
      {mapExpanded && radarInfo && !isSingleViewport && (
        <ShipMinimap
          radar={radarInfo}
          mission={mission}
          localPlayerId={p.id}
          currentSectorName={p.sectorName}
          mode="expanded"
          scopedViewport
          onClose={() => onToggleMinimap(p.id)}
        />
      )}
    </div>
  );
};

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  settings,
  expandedMinimaps,
  onToggleMinimap,
  onPause,
  onRequestPointerLock,
}) => {
  const remaining = Math.max(0, hud.keysRequired - hud.keysDefeated);
  const isTouchMode = hud.activeInputMode === 'touch';
  const localPlayers = hud.players.filter((p) => !p.isRemote);
  const isSingleViewport = hud.playerCount === 1 || localPlayers.length <= 1;
  const primaryPlayer = localPlayers[0] ?? hud.players[0] ?? null;
  const singleExpanded = Boolean(primaryPlayer && expandedMinimaps[primaryPlayer.id]);
  const hasTopCenterBanner = Boolean(hud.mission.bannerText);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Per-Player Viewports */}
      {localPlayers.map((p) => (
        <PlayerViewportHud
          key={p.id}
          p={p}
          settings={settings}
          compact={hud.playerCount >= 3}
          isTouchMode={isTouchMode}
          isPortrait={hud.isPortrait}
          isSingleViewport={isSingleViewport}
          hasThirdPlayerQuadrantMap={hud.playerCount === 3}
          hasTopCenterBanner={hasTopCenterBanner}
          mission={hud.mission}
          radarInfo={hud.radarInfo}
          mapExpanded={Boolean(expandedMinimaps[p.id])}
          exitUnlocked={hud.exitUnlocked}
          showLockPrompt={p.deviceType === 'keyboard_mouse' && !hud.pointerLocked}
          onToggleMinimap={(pid) => onToggleMinimap(pid)}
          onRequestPointerLock={onRequestPointerLock}
        />
      ))}

      {/* 3P 4th Quadrant: Live Skeld-Style Mission Schematic */}
      {hud.playerCount === 3 && hud.radarInfo && (
        <div
          className="absolute"
          style={{ left: '50%', top: '50%', width: '50%', height: '50%' }}
        >
          <ShipMinimap
            radar={hud.radarInfo}
            mission={hud.mission}
            mode="quadrant"
          />
        </div>
      )}

      {/* Fullscreen Expanded Minimap for 1P or Online Co-op */}
      {isSingleViewport && singleExpanded && hud.radarInfo && primaryPlayer && (
        <ShipMinimap
          radar={hud.radarInfo}
          mission={hud.mission}
          localPlayerId={primaryPlayer.id}
          currentSectorName={primaryPlayer.sectorName}
          mode="expanded"
          onClose={() => onToggleMinimap(primaryPlayer.id)}
        />
      )}

      {/* TOP BAR CONTAINER: Persistent Mission Objective Tab + Keys/Pause Cluster */}
      <div className="absolute safe-top inset-x-2 sm:inset-x-3 z-30 flex items-start justify-between gap-2 pointer-events-none">
        {/* Persistent Top-Left Main Mission Objective */}
        <div
          className={`flex items-center gap-2 sm:gap-3 bg-[#070b11]/94 border px-2 sm:px-3.5 py-1 sm:py-1.5 font-mono shadow-xl min-w-0 max-w-[66vw] sm:max-w-[54vw] ${
            hud.mission.escapePhase ? 'border-red-500/80' : 'border-amber-400/75'
          }`}
        >
          <span
            className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rotate-45 shrink-0 ${
              hud.mission.escapePhase ? 'bg-red-500' : 'bg-amber-400'
            }`}
          />
          <div className="leading-tight min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 text-[8px] sm:text-[10px] tracking-[0.14em] truncate">
              <span
                className={`font-black ${
                  hud.mission.escapePhase ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {hud.mission.escapePhase
                  ? 'ESCAPE OBJECTIVE'
                  : `MAIN OBJECTIVE (${hud.mission.completedCount + 1}/${hud.mission.totalMissions})`}
              </span>
              <span className="hidden sm:inline text-slate-400">· {hud.mission.location}</span>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-bold text-slate-100 truncate">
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
        <div className="flex items-center gap-1.5 sm:gap-2 bg-[#070b11]/94 border border-slate-700/85 px-2 sm:px-2.5 py-1 font-mono text-[10px] sm:text-[11px] pointer-events-auto shrink-0 shadow-xl">
          <div className="flex items-center gap-1">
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
            <div className="text-[10px] font-bold text-emerald-400 border-l border-slate-700 pl-1.5 sm:pl-2">
              CO-OP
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
            className="min-w-[34px] min-h-[30px] sm:min-h-[28px] flex items-center justify-center gap-1 text-slate-300 hover:text-white cursor-pointer border-l border-slate-700 pl-1.5 sm:pl-2"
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
        <div className="absolute top-[calc(3.25rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-30 bg-[#0d111a]/95 border border-amber-400/80 px-3 sm:px-4 py-1 sm:py-1.5 font-mono text-[10px] sm:text-xs font-bold tracking-[0.12em] text-amber-200 text-center max-w-[54vw] sm:max-w-md shadow-2xl">
          {hud.mission.bannerText}
        </div>
      )}
    </div>
  );
};
