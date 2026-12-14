import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Keyboard,
  Play,
  RotateCcw,
  Settings,
  Skull,
  Smartphone,
  Trophy,
  X,
} from 'lucide-react';
import {
  GRAPHICS_PRESETS,
  GameHudSnapshot,
  GameSettings,
  GraphicsPresetId,
  InputDeviceType,
  JoinedDeviceSlot,
  KeyboardKeybinds,
  MenuNavEvent,
  createInitialSettings,
  getControlHintsForDevice,
} from '../game/types';
import { ControllerTextPad } from './ControllerTextPad';

interface SettingsModalProps {
  settings: GameSettings;
  activeInputMode: InputDeviceType;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

const PRESET_ORDER: GraphicsPresetId[] = ['low', 'medium', 'high'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  activeInputMode,
  onChange,
  onClose,
  subscribeNav,
}) => {
  const [focusRow, setFocusRow] = useState(0);
  const [editingUsername, setEditingUsername] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const effectiveAimAssist = settings.aimAssistUserOverride
    ? settings.aimAssist
    : settings.aimAssist || activeInputMode === 'gamepad' || activeInputMode === 'touch';

  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  const toggleAimAssist = (nextVal?: boolean) => {
    const target = typeof nextVal === 'boolean' ? nextVal : !effectiveAimAssist;
    onChange({
      ...settings,
      aimAssist: target,
      aimAssistUserOverride: true,
    });
  };

  const applyPreset = (presetId: GraphicsPresetId) => {
    const cfg = GRAPHICS_PRESETS[presetId];
    onChange({
      ...settings,
      graphicsPreset: presetId,
      resolutionScale: cfg.resolutionScale,
      shadowsEnabled: cfg.shadows,
      effectsLevel: cfg.effectsLevel,
      renderDistance: cfg.renderDistance,
    });
  };

  useEffect(() => {
    const el = scrollRef.current?.querySelector(`[data-settings-row="${focusRow}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusRow]);

  useEffect(() => {
    const TOTAL_ROWS = 19;
    return subscribeNav((ev) => {
      if (editingUsername) return;
      if (ev === 'up') {
        setFocusRow((r) => (r + TOTAL_ROWS - 1) % TOTAL_ROWS);
      } else if (ev === 'down') {
        setFocusRow((r) => (r + 1) % TOTAL_ROWS);
      } else if (ev === 'back' || ev === 'pause') {
        onClose();
      } else if (ev === 'left' || ev === 'right') {
        const dir = ev === 'right' ? 1 : -1;
        if (focusRow === 0) {
          const curIdx = PRESET_ORDER.indexOf(settings.graphicsPreset);
          const nextIdx = (curIdx + dir + PRESET_ORDER.length) % PRESET_ORDER.length;
          applyPreset(PRESET_ORDER[nextIdx]);
        } else if (focusRow === 1) {
          update('resolutionScale', Math.max(0.55, Math.min(1, +(settings.resolutionScale + dir * 0.05).toFixed(2))));
        } else if (focusRow === 2) {
          update('renderDistance', Math.max(36, Math.min(115, settings.renderDistance + dir * 5)));
        } else if (focusRow === 3) {
          update('effectsLevel', Math.max(0, Math.min(2, settings.effectsLevel + dir)) as 0 | 1 | 2);
        } else if (focusRow === 4) {
          update('shadowsEnabled', !settings.shadowsEnabled);
        } else if (focusRow === 5) {
          update('showFps', !settings.showFps);
        } else if (focusRow === 6) {
          update('localNetworkEnabled', !settings.localNetworkEnabled);
        } else if (focusRow === 8) {
          update('masterVolume', Math.max(0, Math.min(1, +(settings.masterVolume + dir * 0.05).toFixed(2))));
        } else if (focusRow === 9) {
          update('ambienceVolume', Math.max(0, Math.min(1, +(settings.ambienceVolume + dir * 0.05).toFixed(2))));
        } else if (focusRow === 10) {
          update('mouseSensitivity', Math.max(0.3, Math.min(2.5, +(settings.mouseSensitivity + dir * 0.1).toFixed(1))));
        } else if (focusRow === 11) {
          update('controllerSensitivity', Math.max(0.4, Math.min(3.0, +(settings.controllerSensitivity + dir * 0.1).toFixed(2))));
        } else if (focusRow === 12) {
          update('touchSensitivity', Math.max(0.4, Math.min(2.6, +(settings.touchSensitivity + dir * 0.1).toFixed(2))));
        } else if (focusRow === 13) {
          update('fov', Math.max(65, Math.min(95, settings.fov + dir * 2)));
        } else if (focusRow === 14) {
          update('brightness', Math.max(0.75, Math.min(1.55, +(settings.brightness + dir * 0.05).toFixed(2))));
        } else if (focusRow === 15) {
          toggleAimAssist();
        } else if (focusRow === 16) {
          update('invertY', !settings.invertY);
        } else if (focusRow === 17 || focusRow === 18) {
          setFocusRow(focusRow === 17 ? 18 : 17);
        }
      } else if (ev === 'confirm') {
        if (focusRow === 4) update('shadowsEnabled', !settings.shadowsEnabled);
        else if (focusRow === 5) update('showFps', !settings.showFps);
        else if (focusRow === 6) update('localNetworkEnabled', !settings.localNetworkEnabled);
        else if (focusRow === 7) setEditingUsername(true);
        else if (focusRow === 15) toggleAimAssist();
        else if (focusRow === 16) update('invertY', !settings.invertY);
        else if (focusRow === 17) onChange(createInitialSettings());
        else if (focusRow === 18) onClose();
      }
    });
  }, [subscribeNav, focusRow, editingUsername, settings, effectiveAimAssist, onClose, onChange]);

  const rowCls = (idx: number) =>
    `block p-2 -mx-2 transition-colors ${focusRow === idx ? 'ring-1 ring-sky-400 bg-sky-950/30' : ''}`;

  return (
    <div className="fixed inset-0 z-40 bg-black/82 flex items-center justify-center p-3 sm:p-4 safe-pad">
      <div
        ref={scrollRef}
        className="w-full max-w-lg bg-[#090d14] border border-slate-700 p-4 sm:p-6 font-mono text-slate-100 shadow-2xl max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold tracking-[0.18em]">
            <Settings className="w-4 h-4 text-sky-400" />
            GRAPHICS &amp; SYSTEM SETTINGS
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {/* Graphics Quality Presets */}
          <div data-settings-row={0} className={rowCls(0)}>
            <div className="flex justify-between mb-1.5 text-slate-300">
              <span>GRAPHICS PRESET</span>
              <span className="text-sky-300 font-bold uppercase">
                {GRAPHICS_PRESETS[settings.graphicsPreset].label}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_ORDER.map((pid) => {
                const active = settings.graphicsPreset === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => applyPreset(pid)}
                    className={`min-h-[36px] px-2 py-1 border text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                        : 'bg-[#0d131d] border-slate-700 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {GRAPHICS_PRESETS[pid].label}
                  </button>
                );
              })}
            </div>
          </div>

          <label data-settings-row={1} className={rowCls(1)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>RESOLUTION SCALE</span>
              <span className="tabular-nums">{Math.round(settings.resolutionScale * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.0}
              step={0.05}
              value={settings.resolutionScale}
              onChange={(e) => update('resolutionScale', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label data-settings-row={2} className={rowCls(2)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>RENDER / FOG DISTANCE</span>
              <span className="tabular-nums">{settings.renderDistance}m</span>
            </div>
            <input
              type="range"
              min={35}
              max={135}
              step={5}
              value={settings.renderDistance}
              onChange={(e) => update('renderDistance', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <div data-settings-row={3} className={rowCls(3)}>
            <div className="flex justify-between mb-1.5 text-slate-300">
              <span>LIGHTING &amp; SPARK EFFECTS</span>
              <span className="text-sky-300 font-bold">
                {settings.effectsLevel === 0 ? 'LOW' : settings.effectsLevel === 1 ? 'MEDIUM' : 'HIGH'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {([0, 1, 2] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => update('effectsLevel', lvl)}
                  className={`min-h-[34px] border text-[11px] font-bold cursor-pointer ${
                    settings.effectsLevel === lvl
                      ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                      : 'bg-[#0d131d] border-slate-700 text-slate-400'
                  }`}
                >
                  {lvl === 0 ? 'LOW' : lvl === 1 ? 'MEDIUM' : 'HIGH'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label
              data-settings-row={4}
              className={`flex items-center justify-between cursor-pointer border border-slate-800 px-3 py-2.5 ${focusRow === 4 ? 'ring-1 ring-sky-400 bg-sky-950/25' : ''}`}
            >
              <span className="text-slate-300">DYNAMIC SHADOWS</span>
              <input
                type="checkbox"
                checked={settings.shadowsEnabled}
                onChange={(e) => update('shadowsEnabled', e.target.checked)}
                className="w-4 h-4 accent-sky-400"
              />
            </label>

            <label
              data-settings-row={5}
              className={`flex items-center justify-between cursor-pointer border border-slate-800 px-3 py-2.5 ${focusRow === 5 ? 'ring-1 ring-sky-400 bg-sky-950/25' : ''}`}
            >
              <span className="text-slate-300">SHOW LIVE FPS</span>
              <input
                type="checkbox"
                checked={settings.showFps}
                onChange={(e) => update('showFps', e.target.checked)}
                className="w-4 h-4 accent-sky-400"
              />
            </label>
          </div>

          <div className="border border-slate-800 p-2.5 space-y-2">
            <label
              data-settings-row={6}
              className={`flex items-center justify-between cursor-pointer p-1 -m-1 ${focusRow === 6 ? 'ring-1 ring-sky-400 bg-sky-950/25' : ''}`}
            >
              <span className="text-slate-200 font-bold">LOCAL NETWORK MULTIPLAYER</span>
              <input
                type="checkbox"
                checked={settings.localNetworkEnabled}
                onChange={(e) => update('localNetworkEnabled', e.target.checked)}
                className="w-4 h-4 accent-emerald-400"
              />
            </label>
            <div
              data-settings-row={7}
              className={`flex items-center justify-between gap-2 p-1 -m-1 ${focusRow === 7 ? 'ring-1 ring-sky-400 bg-sky-950/25' : ''}`}
            >
              <span className="text-slate-400 shrink-0">CREW USERNAME</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={18}
                  value={settings.username}
                  onChange={(e) => update('username', e.target.value.slice(0, 18))}
                  className="w-36 sm:w-44 bg-[#0d131d] border border-slate-700 focus:border-sky-400 outline-none px-2 py-1 text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setEditingUsername(true)}
                  className={`px-2 py-1 border text-[10px] font-bold cursor-pointer ${
                    focusRow === 7
                      ? 'border-sky-400 bg-sky-700/40 text-white'
                      : 'border-slate-700 bg-[#121a26] text-slate-300'
                  }`}
                >
                  EDIT
                </button>
              </div>
            </div>
          </div>

          <label data-settings-row={8} className={rowCls(8)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>MASTER VOLUME</span>
              <span className="tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => update('masterVolume', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label data-settings-row={9} className={rowCls(9)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>HORROR AMBIENCE</span>
              <span className="tabular-nums">{Math.round(settings.ambienceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambienceVolume}
              onChange={(e) => update('ambienceVolume', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label data-settings-row={10} className={rowCls(10)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>MOUSE SENSITIVITY</span>
              <span className="tabular-nums">{settings.mouseSensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.3}
              max={2.5}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={(e) => update('mouseSensitivity', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label data-settings-row={11} className={rowCls(11)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>CONTROLLER LOOK SENSITIVITY</span>
              <span className="tabular-nums">{settings.controllerSensitivity.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={3.0}
              step={0.05}
              value={settings.controllerSensitivity}
              onChange={(e) => update('controllerSensitivity', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label data-settings-row={12} className={rowCls(12)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>TOUCH SWIPE SENSITIVITY</span>
              <span className="tabular-nums">{settings.touchSensitivity.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.6}
              step={0.05}
              value={settings.touchSensitivity}
              onChange={(e) => update('touchSensitivity', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label data-settings-row={13} className={rowCls(13)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>FIELD OF VIEW</span>
              <span className="tabular-nums">{settings.fov}°</span>
            </div>
            <input
              type="range"
              min={65}
              max={95}
              step={1}
              value={settings.fov}
              onChange={(e) => update('fov', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label data-settings-row={14} className={rowCls(14)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>BRIGHTNESS / EXPOSURE</span>
              <span className="tabular-nums">{settings.brightness.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.75}
              max={1.55}
              step={0.05}
              value={settings.brightness}
              onChange={(e) => update('brightness', Number(e.target.value))}
              className="w-full h-7 cursor-pointer accent-sky-400"
            />
          </label>

          <label
            data-settings-row={15}
            className={`flex items-center justify-between gap-3 border border-slate-800 px-3 py-2.5 cursor-pointer ${
              focusRow === 15 ? 'ring-1 ring-sky-400 bg-sky-950/25' : ''
            }`}
          >
            <div>
              <div className="text-slate-200 font-bold">AIM ASSIST</div>
              <div className="text-[10px] text-slate-400">
                Lowers look sensitivity near targets · Auto-ON for Controller &amp; Mobile
              </div>
            </div>
            <input
              type="checkbox"
              checked={effectiveAimAssist}
              onChange={(e) => toggleAimAssist(e.target.checked)}
              className="w-4 h-4 accent-sky-400 shrink-0"
            />
          </label>

          <label data-settings-row={16} className={`flex items-center justify-between pt-1 cursor-pointer ${rowCls(16)}`}>
            <span className="text-slate-300">INVERT LOOK Y-AXIS</span>
            <input
              type="checkbox"
              checked={settings.invertY}
              onChange={(e) => update('invertY', e.target.checked)}
              className="w-4 h-4 accent-sky-400"
            />
          </label>
        </div>

        <div className="flex gap-2.5 mt-4">
          <button
            type="button"
            data-settings-row={17}
            onClick={() => onChange(createInitialSettings())}
            className={`flex-1 min-h-[44px] py-2 border border-slate-700 text-slate-300 hover:text-white text-xs cursor-pointer ${
              focusRow === 17 ? 'ring-2 ring-sky-400 bg-sky-950/40' : ''
            }`}
          >
            RESET DEFAULTS
          </button>
          <button
            type="button"
            data-settings-row={18}
            onClick={onClose}
            className={`flex-1 min-h-[44px] py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer ${
              focusRow === 18 ? 'ring-2 ring-white' : ''
            }`}
          >
            DONE
          </button>
        </div>
      </div>

      {editingUsername && (
        <ControllerTextPad
          label="EDIT CREW USERNAME"
          initialValue={settings.username}
          maxLength={18}
          onApply={(next) => {
            const cleaned = next.trim().slice(0, 18);
            if (cleaned) update('username', cleaned);
          }}
          onClose={() => setEditingUsername(false)}
          subscribeNav={subscribeNav}
        />
      )}
    </div>
  );
};

interface ControlsModalProps {
  settings: GameSettings;
  joinedSlots: JoinedDeviceSlot[];
  onChangeSettings: (next: GameSettings) => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

export const ControlsModal: React.FC<ControlsModalProps> = ({
  settings,
  joinedSlots,
  onChangeSettings,
  onClose,
  subscribeNav,
}) => {
  const [rebindingKey, setRebindingKey] = useState<keyof KeyboardKeybinds | null>(null);
  const [focusIdx, setFocusIdx] = useState(9); // 0..8: rebind rows, 9: CLOSE
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const rebindRows: { key: keyof KeyboardKeybinds; label: string }[] = [
    { key: 'interact', label: 'Interact / Station / Revive' },
    { key: 'reload', label: 'Reload Weapon' },
    { key: 'flashlight', label: 'Toggle Flashlight' },
    { key: 'jump', label: 'Jump' },
    { key: 'cycleWeapon', label: 'Switch Weapon (Pistol/Rifle/SMG)' },
    { key: 'cycleSlot', label: 'Cycle Inventory Slot (1-3 / Wheel)' },
    { key: 'useItem', label: 'Use Selected Slot Item' },
    { key: 'swapSlot', label: 'Swap Item to Next Slot (Shift+1-3)' },
    { key: 'dropItem', label: 'Drop Active Item (Torch/Heal/Key)' },
  ];

  useEffect(() => {
    if (!rebindingKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        onChangeSettings({
          ...settings,
          keybinds: { ...settings.keybinds, [rebindingKey]: e.code },
        });
      }
      setRebindingKey(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rebindingKey, settings, onChangeSettings]);

  useEffect(() => {
    const el = scrollRef.current?.querySelector(`[data-controls-row="${focusIdx}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [focusIdx]);

  useEffect(() => {
    const total = rebindRows.length + 1;
    return subscribeNav((ev) => {
      if (rebindingKey) {
        if (ev === 'back' || ev === 'pause') {
          setRebindingKey(null);
        }
        return;
      }
      if (ev === 'up' || ev === 'left') {
        setFocusIdx((i) => (i + total - 1) % total);
      } else if (ev === 'down' || ev === 'right') {
        setFocusIdx((i) => (i + 1) % total);
      } else if (ev === 'back' || ev === 'pause') {
        onClose();
      } else if (ev === 'confirm') {
        if (focusIdx < rebindRows.length) {
          setRebindingKey(rebindRows[focusIdx].key);
        } else {
          onClose();
        }
      }
    });
  }, [subscribeNav, onClose, rebindingKey, focusIdx, rebindRows.length]);

  const kbHints = getControlHintsForDevice('keyboard_mouse', settings.keybinds);
  const padHints = getControlHintsForDevice('gamepad', settings.keybinds);

  return (
    <div className="fixed inset-0 z-40 bg-black/82 flex items-center justify-center p-3 sm:p-4 safe-pad">
      <div
        ref={scrollRef}
        className="w-full max-w-4xl bg-[#090d14] border border-slate-700 p-4 sm:p-6 font-mono text-slate-100 shadow-2xl max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold tracking-[0.18em]">
            <Keyboard className="w-4 h-4 text-sky-400" />
            CROSS-PLATFORM CONTROLS &amp; KEYBINDS
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Joined Devices Preview */}
        {joinedSlots.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {joinedSlots.map((slot) => (
              <div
                key={slot.deviceId}
                className="flex items-center gap-2 bg-[#0d131c] border border-slate-700 px-2.5 py-1 text-[11px]"
              >
                <span className="w-2 h-2" style={{ backgroundColor: slot.color }} />
                <span className="font-bold">{slot.playerLabel}:</span>
                <span className="text-sky-300">
                  {slot.deviceType === 'keyboard_mouse'
                    ? 'Keyboard & Mouse'
                    : slot.deviceType === 'touch'
                      ? 'Touchscreen'
                      : slot.deviceName}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Keyboard & Mouse */}
          <div className="bg-[#0d131c] border border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sky-400 tracking-widest mb-2">
              <Keyboard className="w-4 h-4" />
              KEYBOARD &amp; MOUSE
            </div>
            <div className="flex justify-between"><span className="text-slate-400">Move</span><span>{kbHints.move}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Look / Camera</span><span>{kbHints.look}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Use Active Item / Aim</span><span>LMB / RMB</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Direct Select Slot</span><span>1 – 3</span></div>
            {rebindRows.map((row, idx) => (
              <div key={row.key} className="flex items-center justify-between gap-2">
                <span className="text-slate-400 truncate">{row.label}</span>
                <button
                  type="button"
                  data-controls-row={idx}
                  onClick={() => {
                    setFocusIdx(idx);
                    setRebindingKey(row.key);
                  }}
                  className={`px-2 py-0.5 border text-[11px] shrink-0 cursor-pointer ${
                    rebindingKey === row.key
                      ? 'border-amber-400 bg-amber-950/60 text-amber-200 ring-2 ring-amber-300'
                      : focusIdx === idx
                        ? 'border-sky-400 bg-sky-900/40 text-white ring-2 ring-sky-400'
                        : 'border-slate-700 bg-[#121a26] hover:border-sky-400 text-slate-200'
                  }`}
                >
                  {rebindingKey === row.key
                    ? 'PRESS...'
                    : settings.keybinds[row.key].replace(/^Key/, '').replace(/^Digit/, '')}
                </button>
              </div>
            ))}
            <div className="flex justify-between"><span className="text-slate-400">Ship Minimap</span><span>Always On HUD</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Pause Menu</span><span>ESC</span></div>
          </div>

          {/* Controller */}
          <div className="bg-[#0d131c] border border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-emerald-400 tracking-widest mb-2">
              <Gamepad2 className="w-4 h-4" />
              CONTROLLER / GAMEPAD
            </div>
            <div className="flex justify-between"><span className="text-slate-400">Move Character</span><span>{padHints.move}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Camera / POV Look</span><span>{padHints.look}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Use Active Item / Aim</span><span>{padHints.shoot} / {padHints.aim}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Interact / Confirm</span><span>{padHints.interact} / Cross</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Jump / Back</span><span>{padHints.jump} / Circle</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Reload</span><span>{padHints.reload} / Square</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Switch Weapon</span><span>{padHints.weapon} / Triangle</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Flashlight</span><span>{padHints.flashlight}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Use Active Slot</span><span>{padHints.useItem}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Select Slot (1–3)</span><span>{padHints.slot}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Swap / Drop Item</span><span>{padHints.swapSlot} / {padHints.dropItem}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Ship Minimap</span><span>Always On HUD</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Pause Menu</span><span>{padHints.pause}</span></div>
          </div>

          {/* Mobile Touchscreen */}
          <div className="bg-[#0d131c] border border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-amber-300 tracking-widest mb-2">
              <Smartphone className="w-4 h-4" />
              MOBILE TOUCHSCREEN
            </div>
            <div className="flex justify-between"><span className="text-slate-400">Move Character</span><span>Left Virtual Stick</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Look / Turn POV</span><span>Swipe Right Area</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Shoot / Use Item</span><span>Big Action Circle</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Search / Mission</span><span>Hand Button</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Reload / Light</span><span>Circular Right Pads</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Aim / Jump / Wpn</span><span>Upper Right Pads</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Select Slot (1–3)</span><span>Tap Bottom Bar</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Swap / Drop</span><span>Bottom Bar Buttons</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Ship Minimap</span><span>Always On HUD</span></div>
            <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-800 leading-relaxed">
              Touch HUD appears automatically on touch input and hides automatically if you use a Keyboard, Mouse, or Controller.
            </div>
          </div>
        </div>

        <button
          type="button"
          data-controls-row={9}
          onClick={onClose}
          className={`mt-5 w-full min-h-[44px] py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs tracking-widest cursor-pointer ${
            focusIdx === 9 ? 'ring-2 ring-white' : 'border border-sky-400'
          }`}
        >
          {rebindingKey ? 'PRESS ANY KEY (B / ESC TO CANCEL)' : 'CLOSE (A / B / ESC)'}
        </button>
      </div>
    </div>
  );
};

interface PauseMenuProps {
  isLanMatch?: boolean;
  isOfflineRun?: boolean;
  canSaveOnline?: boolean;
  saveStatusMsg?: string | null;
  onSaveOffline?: () => void;
  onSaveOnline?: () => void;
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onQuit: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  isLanMatch = false,
  isOfflineRun = false,
  canSaveOnline = false,
  saveStatusMsg = null,
  onSaveOffline,
  onSaveOnline,
  onResume,
  onRestart,
  onOpenSettings,
  onOpenControls,
  onQuit,
  subscribeNav,
}) => {
  const [focusIdx, setFocusIdx] = useState(0);
  const showSaveBtn =
    (isOfflineRun && !isLanMatch && Boolean(onSaveOffline)) ||
    (isLanMatch && canSaveOnline && Boolean(onSaveOnline));

  const actionIds = [
    'resume',
    ...(showSaveBtn ? ['save'] : []),
    'settings',
    'controls',
    ...(!isLanMatch ? ['restart'] : []),
    'quit',
  ] as const;
  const activeAction = actionIds[Math.min(focusIdx, actionIds.length - 1)] ?? 'resume';

  useEffect(() => {
    const count = actionIds.length;
    return subscribeNav((ev) => {
      if (ev === 'up') setFocusIdx((i) => (i + count - 1) % count);
      else if (ev === 'down') setFocusIdx((i) => (i + 1) % count);
      else if (ev === 'back' || ev === 'pause') onResume();
      else if (ev === 'confirm') {
        if (activeAction === 'resume') onResume();
        else if (activeAction === 'save') {
          if (isLanMatch) onSaveOnline?.();
          else onSaveOffline?.();
        } else if (activeAction === 'settings') onOpenSettings();
        else if (activeAction === 'controls') onOpenControls();
        else if (activeAction === 'restart') onRestart();
        else onQuit();
      }
    });
  }, [
    subscribeNav,
    actionIds.length,
    activeAction,
    isLanMatch,
    onSaveOffline,
    onSaveOnline,
    onResume,
    onOpenSettings,
    onOpenControls,
    onRestart,
    onQuit,
  ]);

  return (
    <div className="fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#080c12] border border-slate-700 p-6 font-mono text-slate-100 shadow-2xl">
        <div className="text-center mb-5">
          <div className="text-[10px] tracking-[0.26em] text-amber-400 mb-1">
            {isLanMatch ? 'CO-OP PARTY MATCH IN PROGRESS' : 'SIMULATION SUSPENDED'}
          </div>
          <h2 className="text-2xl font-black tracking-[0.16em]">PAUSED</h2>
          {isOfflineRun && !isLanMatch && (
            <div className="mt-1.5 text-[10px] text-emerald-400 tracking-wider">
              OFFLINE CREW PROGRESS AUTOSAVED
            </div>
          )}
          {saveStatusMsg && (
            <div className="mt-2 px-2.5 py-1.5 bg-emerald-950/75 border border-emerald-500/75 text-[10px] text-emerald-200 tracking-wider">
              {saveStatusMsg}
            </div>
          )}
        </div>

        <div className="space-y-2.5 text-xs">
          <button
            type="button"
            onClick={onResume}
            className={`w-full min-h-[46px] py-3 bg-sky-600 hover:bg-sky-500 text-white font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer ${
              activeAction === 'resume' ? 'ring-2 ring-white' : ''
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            RESUME MISSION
          </button>

          {showSaveBtn && (
            <button
              type="button"
              onClick={isLanMatch ? onSaveOnline : onSaveOffline}
              className={`w-full min-h-[44px] py-2.5 bg-emerald-900/50 hover:bg-emerald-800/65 border text-emerald-100 font-bold tracking-widest cursor-pointer ${
                activeAction === 'save'
                  ? 'border-emerald-300 ring-2 ring-emerald-300'
                  : 'border-emerald-600/80'
              }`}
            >
              {isLanMatch ? 'SAVE ONLINE PROGRESS' : 'SAVE RUN NOW'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className={`w-full min-h-[44px] py-2.5 bg-[#0f1622] hover:bg-[#162033] border tracking-widest cursor-pointer ${
              activeAction === 'settings' ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
            }`}
          >
            SETTINGS
          </button>
          <button
            type="button"
            onClick={onOpenControls}
            className={`w-full min-h-[44px] py-2.5 bg-[#0f1622] hover:bg-[#162033] border tracking-widest cursor-pointer ${
              activeAction === 'controls' ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
            }`}
          >
            CONTROLS
          </button>
          {!isLanMatch && (
            <button
              type="button"
              onClick={onRestart}
              className={`w-full min-h-[44px] py-2.5 bg-[#0f1622] hover:bg-[#162033] border tracking-widest cursor-pointer ${
                activeAction === 'restart' ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
              }`}
            >
              RESTART DECK
            </button>
          )}
          <button
            type="button"
            onClick={onQuit}
            className={`w-full min-h-[44px] py-2.5 bg-red-950/60 hover:bg-red-900/70 border text-red-200 tracking-widest cursor-pointer ${
              activeAction === 'quit' ? 'border-red-400 ring-2 ring-red-400' : 'border-red-800/70'
            }`}
          >
            {isLanMatch ? 'LEAVE LAN MATCH' : 'MAIN MENU'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface EndScreenProps {
  victory: boolean;
  hud: GameHudSnapshot;
  onRetry: () => void;
  onMenu: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

function formatRankLabel(rank: number, totalCount: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  if (rank >= totalCount && totalCount > 1) return 'Last';
  return `${rank}th`;
}

function formatDuration(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60)
    .toString()
    .padStart(2, '0');
  return `${mins}:${rem}`;
}

export const EndScreen: React.FC<EndScreenProps> = ({
  victory,
  hud,
  onRetry,
  onMenu,
  subscribeNav,
}) => {
  const [focusIdx, setFocusIdx] = useState(hud.isLanMatch ? 1 : 0);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (hud.isLanMatch) {
        if (ev === 'confirm' || ev === 'back') {
          onMenu();
        }
        return;
      }
      if (ev === 'left' || ev === 'right' || ev === 'up' || ev === 'down') {
        setFocusIdx((i) => (i === 0 ? 1 : 0));
      } else if (ev === 'confirm') {
        if (focusIdx === 0) onRetry();
        else onMenu();
      } else if (ev === 'back') {
        onMenu();
      }
    });
  }, [subscribeNav, focusIdx, hud.isLanMatch, onRetry, onMenu]);

  // Separate Escaped (ranked 1st, 2nd, 3rd, Last) vs Failed (downed / unextracted)
  const escapedPlayers = [...hud.players]
    .filter((p) => p.escaped)
    .sort((a, b) => (a.escapeRank ?? 99) - (b.escapeRank ?? 99));
  const failedPlayers = hud.players.filter((p) => !p.escaped);

  return (
    <div className="fixed inset-0 z-30 bg-black/84 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md bg-[#080c12] border border-slate-700 p-5 sm:p-7 font-mono text-slate-100 shadow-2xl max-h-[94vh] overflow-y-auto">
        <div className="flex flex-col items-center text-center mb-5">
          {victory ? (
            <CheckCircle2 className="w-11 h-11 text-emerald-400 mb-2.5" />
          ) : (
            <Skull className="w-11 h-11 text-red-500 mb-2.5" />
          )}
          <div
            className={`text-[10px] sm:text-[11px] tracking-[0.24em] uppercase mb-1 ${
              victory ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {victory ? 'EXTRACTION ORDER RECORDED' : 'ALL CREW MEMBERS LOST'}
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-[0.12em]">
            {victory ? 'ESCAPED JUPITER 2011' : 'GAME OVER'}
          </h2>
        </div>

        <div className="bg-[#0d121b] border border-slate-800 p-4 mb-5 space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">MAIN MISSIONS</span>
            <span className="font-bold tabular-nums text-amber-300">
              {hud.mission.completedCount} / {hud.mission.totalMissions}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">KEYS DEFEATED</span>
            <span className="font-bold tabular-nums">
              {hud.keysDefeated} / {hud.keysRequired}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">MISSION TIME</span>
            <span className="font-bold tabular-nums">{formatDuration(hud.elapsedSeconds)}</span>
          </div>

          {/* Competitive Extraction Order */}
          <div className="border-t border-slate-800 pt-3 mt-2 space-y-1.5">
            <div className="text-[10px] tracking-[0.18em] text-slate-400 uppercase mb-1">
              CREW EXTRACTION RESULTS
            </div>

            {escapedPlayers.map((p, idx) => {
              const rank = p.escapeRank ?? idx + 1;
              const rankText = formatRankLabel(rank, hud.players.length);
              const badgeColor =
                rank === 1
                  ? 'text-amber-300'
                  : rank === 2
                    ? 'text-slate-200'
                    : rank === 3
                      ? 'text-orange-300'
                      : 'text-sky-300';
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-2.5 py-1.5 bg-[#101824] border border-emerald-500/35 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <Trophy className={`w-3.5 h-3.5 ${badgeColor}`} />
                    <span className={`font-black w-9 ${badgeColor}`}>{rankText}</span>
                    <span style={{ color: p.color }} className="font-bold">
                      {p.label}
                    </span>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-emerald-400 font-bold">ESCAPED</span>
                    <span className="text-slate-400 ml-2">
                      {p.escapeTime !== null ? formatDuration(p.escapeTime) : ''} · {p.kills}K
                    </span>
                  </div>
                </div>
              );
            })}

            {failedPlayers.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between px-2.5 py-1.5 bg-[#160d11] border border-red-800/45 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <Skull className="w-3.5 h-3.5 text-red-400" />
                  <span className="font-black w-9 text-red-400">FAIL</span>
                  <span style={{ color: p.color }} className="font-bold">
                    {p.label}
                  </span>
                </div>
                <div className="text-right tabular-nums">
                  <span className="text-red-400 font-bold">FAILED</span>
                  <span className="text-slate-400 ml-2">{p.kills}K</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-3 text-xs">
          {!hud.isLanMatch && (
            <button
              type="button"
              onClick={onRetry}
              className={`flex-1 min-h-[46px] py-3 bg-red-600 hover:bg-red-500 text-white font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer ${
                focusIdx === 0 ? 'ring-2 ring-white' : ''
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              PLAY AGAIN
            </button>
          )}
          <button
            type="button"
            onClick={onMenu}
            className={`flex-1 min-h-[46px] py-3 bg-[#0f1622] hover:bg-[#172233] border border-slate-700 text-slate-200 font-bold tracking-widest cursor-pointer ${
              focusIdx === 1 || hud.isLanMatch ? 'ring-2 ring-sky-400' : ''
            }`}
          >
            {hud.isLanMatch ? 'RETURN TO MENU' : 'MAIN MENU'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ConfirmOverwriteModalProps {
  sectorName: string;
  missionLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

export const ConfirmOverwriteModal: React.FC<ConfirmOverwriteModalProps> = ({
  sectorName,
  missionLabel,
  onConfirm,
  onCancel,
  subscribeNav,
}) => {
  const [focusIdx, setFocusIdx] = useState(0);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'left' || ev === 'right' || ev === 'up' || ev === 'down') {
        setFocusIdx((i) => (i === 0 ? 1 : 0));
      } else if (ev === 'back' || ev === 'pause') {
        onCancel();
      } else if (ev === 'confirm') {
        if (focusIdx === 1) onConfirm();
        else onCancel();
      }
    });
  }, [subscribeNav, focusIdx, onConfirm, onCancel]);

  return (
    <div className="fixed inset-0 z-40 bg-black/82 flex items-center justify-center p-4 safe-pad">
      <div className="w-full max-w-md bg-[#090d14] border border-amber-500/75 p-5 sm:p-6 font-mono text-slate-100 shadow-2xl">
        <div className="text-[10px] tracking-[0.22em] text-amber-400 mb-1 uppercase">
          SAVED SOLO RUN DETECTED
        </div>
        <h2 className="text-lg font-black tracking-[0.12em] text-white mb-2">
          START NEW GAME?
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed mb-4">
          Starting a new solo game will overwrite your saved mission in{' '}
          <span className="text-sky-300 font-bold">{sectorName}</span> (
          <span className="text-amber-300">{missionLabel}</span>). Continue anyway?
        </p>
        <div className="flex gap-2.5 text-xs">
          <button
            type="button"
            onClick={onCancel}
            className={`flex-1 min-h-[44px] py-2.5 bg-[#0f1622] hover:bg-[#182235] border border-slate-600 text-slate-200 font-bold tracking-wider cursor-pointer ${
              focusIdx === 0 ? 'ring-2 ring-sky-400' : ''
            }`}
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`flex-1 min-h-[44px] py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold tracking-wider cursor-pointer ${
              focusIdx === 1 ? 'ring-2 ring-white' : ''
            }`}
          >
            OVERWRITE &amp; START
          </button>
        </div>
      </div>
    </div>
  );
};
