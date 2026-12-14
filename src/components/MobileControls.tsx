import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Crosshair,
  Flashlight,
  Hand,
  KeyRound,
  PlusSquare,
  RefreshCw,
  Repeat,
  Trash2,
} from 'lucide-react';
import { TouchActionButton } from '../game/inputManager';
import { PlayerHudSnapshot, WEAPON_SPECS } from '../game/types';

interface MobileControlsProps {
  player: PlayerHudSnapshot;
  isPortrait: boolean;
  onMoveVector: (right: number, forward: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onButtonState: (btn: TouchActionButton, pressed: boolean) => void;
  onButtonTap: (btn: TouchActionButton) => void;
  onSelectSlot: (slotIndex: number) => void;
  onClearTouchInputs: () => void;
  onUnlockAudio: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  player,
  isPortrait,
  onMoveVector,
  onLookDelta,
  onButtonState,
  onButtonTap,
  onSelectSlot,
  onClearTouchInputs,
  onUnlockAudio,
}) => {
  const stickZoneRef = useRef<HTMLDivElement | null>(null);
  const stickTouchIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lookTouchIdRef = useRef<number | null>(null);
  const lookLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const fireTouchIdRef = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [firePressed, setFirePressed] = useState(false);

  const stickRadius = isPortrait ? 42 : 36;

  useEffect(() => {
    return () => {
      onClearTouchInputs();
    };
  }, [onClearTouchInputs]);

  const updateStickFromPoint = (clientX: number, clientY: number) => {
    const cx = stickCenterRef.current.x;
    const cy = stickCenterRef.current.y;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > stickRadius) {
      dx = (dx / dist) * stickRadius;
      dy = (dy / dist) * stickRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    const normRight = dx / stickRadius;
    const normForward = -dy / stickRadius;
    onMoveVector(normRight, normForward);
  };

  const handleStickTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    onUnlockAudio();
    if (stickTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t || !stickZoneRef.current) return;
    const rect = stickZoneRef.current.getBoundingClientRect();
    stickCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    stickTouchIdRef.current = t.identifier;
    updateStickFromPoint(t.clientX, t.clientY);
  };

  const handleStickTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === stickTouchIdRef.current) {
        updateStickFromPoint(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleStickTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (stickTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchIdRef.current) {
        stickTouchIdRef.current = null;
        setKnobOffset({ x: 0, y: 0 });
        onMoveVector(0, 0);
        break;
      }
    }
  };

  const handleLookTouchStart = (e: React.TouchEvent) => {
    onUnlockAudio();
    if (lookTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    lookTouchIdRef.current = t.identifier;
    lookLastRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleLookTouchMove = (e: React.TouchEvent) => {
    if (lookTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchIdRef.current) {
        const dx = t.clientX - lookLastRef.current.x;
        const dy = t.clientY - lookLastRef.current.y;
        lookLastRef.current = { x: t.clientX, y: t.clientY };
        onLookDelta(dx, dy);
        break;
      }
    }
  };

  const handleLookTouchEnd = (e: React.TouchEvent) => {
    if (lookTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchIdRef.current) {
        lookTouchIdRef.current = null;
        break;
      }
    }
  };

  const handleFireTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    onUnlockAudio();
    const t = e.changedTouches[0];
    if (t) fireTouchIdRef.current = t.identifier;
    setFirePressed(true);
    onButtonState('fire', true);
  };

  const handleFireTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (fireTouchIdRef.current !== null) {
      let matched = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === fireTouchIdRef.current) {
          matched = true;
          break;
        }
      }
      if (!matched) return;
    }
    fireTouchIdRef.current = null;
    setFirePressed(false);
    onButtonState('fire', false);
  };

  const tapButton = (btn: TouchActionButton) => (e: React.TouchEvent) => {
    e.stopPropagation();
    onUnlockAudio();
    onButtonTap(btn);
  };

  const spec = WEAPON_SPECS[player.weapon];
  const hasTorch = player.slots.some((s) => s?.type === 'flashlight');
  const torchLit =
    player.activeItemType === 'flashlight' && player.flashlightOn && player.flashlightCharge > 0;
  const activeItem = player.slots[player.activeSlot];
  const canDrop = player.activeItemType !== null && player.activeItemType !== 'gun';

  const primaryLabel =
    player.activeItemType === 'flashlight'
      ? 'TORCH'
      : player.activeItemType === 'bandage' || player.activeItemType === 'medkit'
        ? 'HEAL'
        : player.activeItemType === 'escape_key'
          ? 'KEY'
          : 'SHOOT';

  const renderPrimaryButton = (sizeClass: string) => (
    <button
      type="button"
      onTouchStart={handleFireTouchStart}
      onTouchEnd={handleFireTouchEnd}
      onTouchCancel={handleFireTouchEnd}
      className={`${sizeClass} rounded-full border-2 flex flex-col items-center justify-center shadow-xl transition-transform ${
        firePressed ? 'scale-95' : 'scale-100'
      } ${
        player.activeItemType === 'flashlight'
          ? 'bg-yellow-500/85 border-yellow-200 text-slate-950'
          : player.activeItemType === 'bandage' || player.activeItemType === 'medkit'
            ? 'bg-emerald-600/85 border-emerald-200 text-white'
            : player.activeItemType === 'escape_key'
              ? 'bg-amber-500/85 border-amber-200 text-slate-950'
              : 'bg-red-600/88 border-red-300 text-white'
      }`}
      aria-label={primaryLabel}
    >
      {player.activeItemType === 'flashlight' ? (
        <Flashlight className="w-5 h-5" />
      ) : player.activeItemType === 'bandage' || player.activeItemType === 'medkit' ? (
        <PlusSquare className="w-5 h-5" />
      ) : player.activeItemType === 'escape_key' ? (
        <KeyRound className="w-5 h-5" />
      ) : (
        <Crosshair className="w-5 h-5" />
      )}
      <span className="font-mono text-[8px] sm:text-[9px] font-black tracking-wider mt-0.5">
        {primaryLabel}
      </span>
    </button>
  );

  return (
    <div
      className="fixed inset-0 z-20 pointer-events-auto select-none touch-none"
      onTouchStart={handleLookTouchStart}
      onTouchMove={handleLookTouchMove}
      onTouchEnd={handleLookTouchEnd}
      onTouchCancel={handleLookTouchEnd}
    >
      {/* Left Side: Analog Virtual Movement Joystick */}
      <div
        ref={stickZoneRef}
        onTouchStart={handleStickTouchStart}
        onTouchMove={handleStickTouchMove}
        onTouchEnd={handleStickTouchEnd}
        onTouchCancel={handleStickTouchEnd}
        className={`absolute ${
          isPortrait
            ? 'left-2.5 min-[400px]:left-3.5 bottom-[calc(4.35rem+env(safe-area-inset-bottom))] w-[110px] h-[110px] min-[400px]:w-[120px] min-[400px]:h-[120px]'
            : 'left-2.5 bottom-[calc(0.55rem+env(safe-area-inset-bottom))] w-[96px] h-[96px]'
        } rounded-full bg-[#090d14]/55 border-2 border-slate-300/35 flex items-center justify-center touch-none`}
        aria-label="Movement Joystick"
      >
        <div className="absolute top-2 w-1.5 h-1.5 border-l-2 border-t-2 border-slate-300/45 rotate-45" />
        <div className="absolute bottom-2 w-1.5 h-1.5 border-r-2 border-b-2 border-slate-300/45 rotate-45" />
        <div className="absolute left-2 w-1.5 h-1.5 border-l-2 border-b-2 border-slate-300/45 rotate-45" />
        <div className="absolute right-2 w-1.5 h-1.5 border-r-2 border-t-2 border-slate-300/45 rotate-45" />

        <div
          className={`${
            isPortrait ? 'w-11 h-11 min-[400px]:w-12 min-[400px]:h-12' : 'w-10 h-10'
          } rounded-full bg-slate-200/30 border-2 border-slate-100/75 shadow-lg pointer-events-none`}
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        />
      </div>

      {/* Right Side: Responsive Circular Action Cluster (Portrait vs Low-Profile Landscape) */}
      {isPortrait ? (
        <div className="absolute right-2.5 min-[400px]:right-3.5 bottom-[calc(4.35rem+env(safe-area-inset-bottom))] flex flex-col items-end gap-2">
          {/* Upper Utility Row: Jump, Aim, Weapon Swap (>= 44px hitboxes) */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onTouchStart={tapButton('jump')}
              className="w-11 h-11 rounded-full bg-[#0a0f18]/80 border-2 border-slate-400/55 active:scale-95 flex flex-col items-center justify-center text-slate-100"
              aria-label="Jump"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span className="font-mono text-[8px] font-bold">JUMP</span>
            </button>

            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                onButtonState('aim', !player.aiming);
              }}
              className={`w-11 h-11 rounded-full border-2 active:scale-95 flex flex-col items-center justify-center ${
                player.aiming
                  ? 'bg-sky-600/80 border-sky-300 text-white'
                  : 'bg-[#0a0f18]/80 border-slate-400/55 text-slate-100'
              }`}
              aria-label="Toggle Aim"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="font-mono text-[8px] font-bold">AIM</span>
            </button>

            <button
              type="button"
              onTouchStart={tapButton('cycleWeapon')}
              className="w-11 h-11 rounded-full bg-[#0a0f18]/80 border-2 border-amber-400/55 active:scale-95 flex flex-col items-center justify-center text-amber-200"
              aria-label="Switch Weapon"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span className="font-mono text-[8px] font-bold">{spec.name.slice(0, 3)}</span>
            </button>
          </div>

          {/* Middle Row: Torch, Reload */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onTouchStart={tapButton('flashlight')}
              className={`w-12 h-12 rounded-full border-2 active:scale-95 flex flex-col items-center justify-center ${
                torchLit
                  ? 'bg-yellow-500/85 border-yellow-200 text-slate-950'
                  : hasTorch
                    ? 'bg-[#0a0f18]/85 border-yellow-300/60 text-yellow-200'
                    : 'bg-[#0a0f18]/75 border-slate-600/60 text-slate-400'
              }`}
              aria-label="Toggle Flashlight"
            >
              <Flashlight className="w-4 h-4" />
              <span className="font-mono text-[8px] font-bold">LIGHT</span>
            </button>

            <button
              type="button"
              onTouchStart={tapButton('reload')}
              className="w-12 h-12 rounded-full bg-[#0a0f18]/85 border-2 border-slate-300/65 active:scale-95 flex flex-col items-center justify-center text-slate-100"
              aria-label="Reload Weapon"
            >
              <RefreshCw className="w-4 h-4" />
              <span className="font-mono text-[8px] font-bold">RELOAD</span>
            </button>
          </div>

          {/* Primary Action Row */}
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              onTouchStart={tapButton('interact')}
              className="w-[52px] h-[52px] rounded-full bg-[#0c1420]/90 border-2 border-emerald-400/80 active:scale-95 flex flex-col items-center justify-center text-emerald-200 shadow-lg"
              aria-label="Interact"
            >
              <Hand className="w-4 h-4" />
              <span className="font-mono text-[8px] font-bold mt-0.5">USE</span>
            </button>

            {renderPrimaryButton('w-[66px] h-[66px]')}
          </div>
        </div>
      ) : (
        <div className="absolute right-2.5 bottom-[calc(0.55rem+env(safe-area-inset-bottom))] flex flex-col items-end gap-1.5">
          {/* Compact Top Row in Landscape */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onTouchStart={tapButton('jump')}
              className="w-11 h-11 rounded-full bg-[#0a0f18]/80 border-2 border-slate-400/55 active:scale-95 flex flex-col items-center justify-center text-slate-100"
              aria-label="Jump"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span className="font-mono text-[7px] font-bold">JUMP</span>
            </button>

            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                onButtonState('aim', !player.aiming);
              }}
              className={`w-11 h-11 rounded-full border-2 active:scale-95 flex flex-col items-center justify-center ${
                player.aiming
                  ? 'bg-sky-600/80 border-sky-300 text-white'
                  : 'bg-[#0a0f18]/80 border-slate-400/55 text-slate-100'
              }`}
              aria-label="Toggle Aim"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="font-mono text-[7px] font-bold">AIM</span>
            </button>

            <button
              type="button"
              onTouchStart={tapButton('cycleWeapon')}
              className="w-11 h-11 rounded-full bg-[#0a0f18]/80 border-2 border-amber-400/55 active:scale-95 flex flex-col items-center justify-center text-amber-200"
              aria-label="Switch Weapon"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span className="font-mono text-[7px] font-bold">{spec.name.slice(0, 3)}</span>
            </button>

            <button
              type="button"
              onTouchStart={tapButton('flashlight')}
              className={`w-11 h-11 rounded-full border-2 active:scale-95 flex flex-col items-center justify-center ${
                torchLit
                  ? 'bg-yellow-500/85 border-yellow-200 text-slate-950'
                  : hasTorch
                    ? 'bg-[#0a0f18]/85 border-yellow-300/60 text-yellow-200'
                    : 'bg-[#0a0f18]/75 border-slate-600/60 text-slate-400'
              }`}
              aria-label="Toggle Flashlight"
            >
              <Flashlight className="w-3.5 h-3.5" />
              <span className="font-mono text-[7px] font-bold">LIGHT</span>
            </button>
          </div>

          {/* Primary Landscape Row */}
          <div className="flex items-end gap-2">
            <button
              type="button"
              onTouchStart={tapButton('reload')}
              className="w-11 h-11 rounded-full bg-[#0a0f18]/85 border-2 border-slate-300/65 active:scale-95 flex flex-col items-center justify-center text-slate-100"
              aria-label="Reload Weapon"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="font-mono text-[7px] font-bold">RLD</span>
            </button>

            <button
              type="button"
              onTouchStart={tapButton('interact')}
              className="w-12 h-12 rounded-full bg-[#0c1420]/90 border-2 border-emerald-400/80 active:scale-95 flex flex-col items-center justify-center text-emerald-200 shadow-lg"
              aria-label="Interact"
            >
              <Hand className="w-4 h-4" />
              <span className="font-mono text-[8px] font-bold mt-0.5">USE</span>
            </button>

            {renderPrimaryButton('w-[58px] h-[58px]')}
          </div>
        </div>
      )}

      {/* Bottom-Center Tappable 3-Slot Inventory Bar + Swap / Drop */}
      <div
        className={`absolute ${
          isPortrait
            ? 'bottom-[calc(0.5rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 max-w-[calc(100vw-12px)]'
            : 'bottom-[calc(0.4rem+env(safe-area-inset-bottom))] left-[108px] right-[202px] flex justify-center pointer-events-none'
        }`}
      >
        <div
          className="pointer-events-auto max-w-full overflow-x-auto p-1 gap-1 flex items-center bg-[#070b11]/92 border border-slate-700/90 shadow-2xl"
          onTouchStart={(e) => e.stopPropagation()}
        >
        {player.slots.map((slotItem, idx) => {
          const isSelected = player.activeSlot === idx;
          return (
            <button
              key={idx}
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onUnlockAudio();
                onSelectSlot(idx);
              }}
              className={`${
                isPortrait
                  ? 'w-[56px] min-[400px]:w-[64px] h-[48px]'
                  : 'w-[46px] sm:w-[54px] h-[44px]'
              } px-1 flex flex-col items-center justify-center border font-mono leading-tight active:scale-95 ${
                isSelected
                  ? 'border-sky-400 bg-sky-950/80 ring-1 ring-sky-400'
                  : 'border-slate-700/85 bg-[#0d131d]'
              }`}
              aria-label={`Slot ${idx + 1}`}
            >
              <span
                className={`text-[8px] sm:text-[9px] ${
                  isSelected ? 'text-sky-300 font-bold' : 'text-slate-500'
                }`}
              >
                {idx + 1}
              </span>
              {slotItem === null ? (
                <span className="text-[9px] text-slate-600">—</span>
              ) : slotItem.type === 'gun' ? (
                <>
                  <span className="text-[9px] sm:text-[10px] font-bold text-amber-300 truncate max-w-full">
                    {spec.name}
                  </span>
                  <span className="text-[8px] sm:text-[9px] tabular-nums text-slate-300">
                    {player.magAmmo[player.weapon]}/{player.reserveAmmo}
                  </span>
                </>
              ) : slotItem.type === 'flashlight' ? (
                <>
                  <span className="text-[9px] sm:text-[10px] font-bold text-yellow-300">TORCH</span>
                  <span className="text-[8px] sm:text-[9px] tabular-nums text-yellow-200/80">
                    {player.flashlightCharge}%
                  </span>
                </>
              ) : slotItem.type === 'bandage' ? (
                <>
                  <span className="text-[9px] sm:text-[10px] font-bold text-rose-400 truncate max-w-full">
                    BANDAGE
                  </span>
                  <span className="text-[8px] sm:text-[9px] tabular-nums text-rose-200">
                    ×{slotItem.count}
                  </span>
                </>
              ) : slotItem.type === 'medkit' ? (
                <>
                  <span className="text-[9px] sm:text-[10px] font-bold text-emerald-400 truncate max-w-full">
                    MEDKIT
                  </span>
                  <span className="text-[8px] sm:text-[9px] tabular-nums text-emerald-200">
                    ×{slotItem.count}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[9px] sm:text-[10px] font-black text-amber-300 truncate max-w-full">
                    ESC KEY
                  </span>
                  <span className="text-[7px] text-amber-200">UNIQUE</span>
                </>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onTouchStart={tapButton('swapSlot')}
          className={`${
            isPortrait ? 'h-[48px]' : 'h-[44px]'
          } min-w-[44px] px-1.5 border border-slate-700 bg-[#0d131d] active:bg-slate-800 flex flex-col items-center justify-center font-mono text-slate-300`}
          aria-label="Swap Inventory Slot"
        >
          <Repeat className="w-3.5 h-3.5 mb-0.5" />
          <span className="text-[8px] font-bold">SWAP</span>
        </button>

        {canDrop && activeItem && (
          <button
            type="button"
            onTouchStart={tapButton('dropItem')}
            className={`${
              isPortrait ? 'h-[48px]' : 'h-[44px]'
            } min-w-[44px] px-1.5 border border-red-500/70 bg-red-950/75 active:bg-red-900 flex flex-col items-center justify-center font-mono text-red-200`}
            aria-label="Drop Active Item"
          >
            <Trash2 className="w-3.5 h-3.5 mb-0.5" />
            <span className="text-[8px] font-bold">DROP</span>
          </button>
        )}
        </div>
      </div>
    </div>
  );
};
