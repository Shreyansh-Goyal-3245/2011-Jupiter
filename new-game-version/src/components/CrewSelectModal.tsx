import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Gamepad2,
  Keyboard,
  Play,
  Radio,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { JoinedDeviceSlot, MenuNavEvent, PlayerCount } from '../game/types';

interface CrewSelectModalProps {
  targetCount: PlayerCount;
  modeLabel: string;
  joinedSlots: JoinedDeviceSlot[];
  highlightedDeviceIds: Record<string, number>;
  onConfirm: (selectedDeviceIds: string[]) => void;
  onCancel: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

export const CrewSelectModal: React.FC<CrewSelectModalProps> = ({
  targetCount,
  modeLabel,
  joinedSlots,
  highlightedDeviceIds,
  onConfirm,
  onCancel,
  subscribeNav,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    joinedSlots.slice(0, targetCount).map((s) => s.deviceId)
  );
  const [focusKey, setFocusKey] = useState<string>(() =>
    joinedSlots[0] ? `dev_${joinedSlots[0].deviceId}` : 'cancel'
  );
  const [notice, setNotice] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Keep selectedIds valid strictly against the current frozen roster
  useEffect(() => {
    const validSet = new Set(joinedSlots.map((s) => s.deviceId));
    setSelectedIds((prev) => prev.filter((id) => validSet.has(id)).slice(0, targetCount));
  }, [joinedSlots, targetCount]);

  useEffect(() => {
    const el = rootRef.current?.querySelector(`[data-csnav="${focusKey}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusKey]);

  const toggleDevice = (deviceId: string) => {
    setNotice(null);
    if (targetCount === 1) {
      setSelectedIds([deviceId]);
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(deviceId)) {
        return prev.filter((id) => id !== deviceId);
      }
      if (prev.length >= targetCount) {
        setNotice(`MAX ${targetCount} PLAYERS SELECTED — DESELECT ONE DEVICE FIRST.`);
        return prev;
      }
      return [...prev, deviceId];
    });
  };

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'back' || ev === 'pause') {
        onCancel();
        return;
      }
      const items = Array.from(
        rootRef.current?.querySelectorAll<HTMLElement>('[data-csnav]:not(:disabled)') ?? []
      );
      if (items.length === 0) return;

      const curIdx = items.findIndex((el) => el.dataset.csnav === focusKey);
      if (ev === 'up' || ev === 'left') {
        const nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1;
        const nextKey = items[nextIdx]?.dataset.csnav;
        if (nextKey) setFocusKey(nextKey);
      } else if (ev === 'down' || ev === 'right') {
        const nextIdx = curIdx < 0 || curIdx >= items.length - 1 ? 0 : curIdx + 1;
        const nextKey = items[nextIdx]?.dataset.csnav;
        if (nextKey) setFocusKey(nextKey);
      } else if (ev === 'confirm') {
        const activeEl = curIdx >= 0 ? items[curIdx] : items[0];
        activeEl?.click();
      }
    });
  }, [subscribeNav, focusKey, onCancel]);

  const canLaunch = selectedIds.length === targetCount;
  const focusCls = (key: string) => (focusKey === key ? 'ring-2 ring-white outline-none' : '');

  return (
    <div className="fixed inset-0 z-40 bg-black/85 flex items-center justify-center p-3 sm:p-5 safe-pad">
      <div
        ref={rootRef}
        className="w-full max-w-xl bg-[#080c12] border border-slate-700 p-4 sm:p-6 font-mono text-slate-100 shadow-2xl max-h-[92dvh] overflow-y-auto space-y-4"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] tracking-[0.2em] text-sky-400 uppercase">
              <Users className="w-3.5 h-3.5" />
              {modeLabel} // ROSTER SELECTION LOCKED
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-[0.14em] text-white mt-0.5">
              CHOOSE WHO PLAYS ({selectedIds.length} / {targetCount})
            </h2>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">
              {joinedSlots.length} devices are in your Dynamic Input Roster, but this match allows{' '}
              <span className="text-sky-300 font-bold">{targetCount} player{targetCount > 1 ? 's' : ''}</span>.
              Pick exactly {targetCount} device{targetCount > 1 ? 's' : ''} to play.
            </p>
          </div>
          <button
            type="button"
            data-csnav="close"
            onMouseEnter={() => setFocusKey('close')}
            onClick={onCancel}
            className={`min-w-[42px] min-h-[42px] flex items-center justify-center border border-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0 ${focusCls('close')}`}
            aria-label="Cancel selection"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 bg-[#0c131f] border border-slate-800 px-3 py-2 text-[10px] sm:text-[11px] text-amber-200/90">
          <Radio className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            TIP: Press an unused button on any roster input (e.g. X / Y / LB / RB / Space / Right-Click)
            to highlight which device it is.
          </span>
        </div>

        {notice && (
          <div className="bg-amber-950/70 border border-amber-400/80 px-3 py-2 text-[11px] text-amber-200">
            {notice}
          </div>
        )}

        <div className="space-y-2">
          {joinedSlots.map((slot) => {
            const navKey = `dev_${slot.deviceId}`;
            const assignedOrder = selectedIds.indexOf(slot.deviceId);
            const isSelected = assignedOrder !== -1;
            const isPinged = Boolean(highlightedDeviceIds[slot.deviceId]);

            return (
              <button
                key={slot.deviceId}
                type="button"
                data-csnav={navKey}
                onMouseEnter={() => setFocusKey(navKey)}
                onClick={() => toggleDevice(slot.deviceId)}
                className={`w-full min-h-[54px] px-3.5 py-2.5 border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  isPinged
                    ? 'border-amber-300 ring-2 ring-amber-300 bg-amber-500/20 shadow-[0_0_20px_rgba(251,191,36,0.3)]'
                    : isSelected
                      ? 'bg-sky-950/45 border-sky-400 text-white'
                      : 'bg-[#0c111a] border-slate-800 text-slate-300 hover:border-slate-600'
                } ${focusKey === navKey && !isPinged ? 'ring-2 ring-white outline-none' : ''}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-5 h-5 border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-sky-500 border-sky-300 text-slate-950'
                        : 'bg-[#090d14] border-slate-600 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>

                  <span
                    className="w-2.5 h-2.5 shrink-0"
                    style={{ backgroundColor: slot.color }}
                  />

                  {slot.deviceType === 'keyboard_mouse' ? (
                    <Keyboard className="w-4 h-4 text-sky-400 shrink-0" />
                  ) : slot.deviceType === 'touch' ? (
                    <Smartphone className="w-4 h-4 text-amber-300 shrink-0" />
                  ) : (
                    <Gamepad2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}

                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate flex items-center gap-2">
                      <span>{slot.deviceName}</span>
                      {!slot.connected && (
                        <span className="text-[10px] text-amber-400">(OFFLINE)</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Roster Slot {slot.playerLabel}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isPinged && (
                    <span className="px-2 py-0.5 bg-amber-400 text-slate-950 text-[10px] font-black tracking-wider">
                      INPUT DETECTED
                    </span>
                  )}
                  <span
                    className={`px-2 py-1 border text-[10px] font-bold tabular-nums ${
                      isSelected
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-[#090d14] border-slate-700 text-slate-500'
                    }`}
                  >
                    {isSelected ? `PLAYS AS P${assignedOrder + 1}` : 'STANDBY'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2 border-t border-slate-800">
          <button
            type="button"
            data-csnav="cancel"
            onMouseEnter={() => setFocusKey('cancel')}
            onClick={onCancel}
            className={`sm:w-36 min-h-[44px] py-2 px-4 border border-slate-700 bg-[#0d131d] hover:bg-[#141c2b] text-slate-300 text-xs font-bold tracking-widest uppercase cursor-pointer ${focusCls('cancel')}`}
          >
            CANCEL
          </button>
          <button
            type="button"
            data-csnav="confirm"
            disabled={!canLaunch}
            onMouseEnter={() => {
              if (canLaunch) setFocusKey('confirm');
            }}
            onClick={() => {
              if (canLaunch) onConfirm(selectedIds);
            }}
            className={`flex-1 min-h-[44px] py-2 px-5 font-bold tracking-[0.16em] text-xs uppercase flex items-center justify-center gap-2 transition-colors ${
              canLaunch
                ? 'bg-red-600 hover:bg-red-500 text-white cursor-pointer'
                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            } ${canLaunch ? focusCls('confirm') : ''}`}
          >
            <Play className="w-4 h-4 fill-current" />
            LAUNCH {targetCount}P MATCH ({selectedIds.length}/{targetCount})
          </button>
        </div>
      </div>
    </div>
  );
};
