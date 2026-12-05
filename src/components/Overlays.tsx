import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Gamepad2,
  Keyboard,
  Play,
  RotateCcw,
  Settings,
  Skull,
  X,
} from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  GameHudSnapshot,
  GameSettings,
  JoinedDeviceSlot,
  KeyboardKeybinds,
  MenuNavEvent,
  getControlHintsForDevice,
} from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
  subscribeNav,
}) => {
  // 0..9 rows
  const [focusRow, setFocusRow] = useState(0);

  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'up') {
        setFocusRow((r) => (r + 9) % 10);
      } else if (ev === 'down') {
        setFocusRow((r) => (r + 1) % 10);
      } else if (ev === 'back' || ev === 'pause') {
        onClose();
      } else if (ev === 'left' || ev === 'right') {
        const dir = ev === 'right' ? 1 : -1;
        if (focusRow === 0) update('masterVolume', Math.max(0, Math.min(1, +(settings.masterVolume + dir * 0.05).toFixed(2))));
        else if (focusRow === 1) update('ambienceVolume', Math.max(0, Math.min(1, +(settings.ambienceVolume + dir * 0.05).toFixed(2))));
        else if (focusRow === 2) update('mouseSensitivity', Math.max(0.3, Math.min(2.5, +(settings.mouseSensitivity + dir * 0.1).toFixed(1))));
        else if (focusRow === 3) update('controllerSensitivity', Math.max(0.4, Math.min(3.0, +(settings.controllerSensitivity + dir * 0.1).toFixed(2))));
        else if (focusRow === 4) update('controllerDeadzone', Math.max(0.05, Math.min(0.4, +(settings.controllerDeadzone + dir * 0.02).toFixed(2))));
        else if (focusRow === 5) update('fov', Math.max(65, Math.min(95, settings.fov + dir * 2)));
        else if (focusRow === 6) update('brightness', Math.max(0.75, Math.min(1.55, +(settings.brightness + dir * 0.05).toFixed(2))));
        else if (focusRow === 7) update('invertY', !settings.invertY);
        else if (focusRow === 8 || focusRow === 9) setFocusRow(focusRow === 8 ? 9 : 8);
      } else if (ev === 'confirm') {
        if (focusRow === 7) update('invertY', !settings.invertY);
        else if (focusRow === 8) onChange({ ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_SETTINGS.keybinds } });
        else if (focusRow === 9) onClose();
      }
    });
  }, [subscribeNav, focusRow, settings, onClose, onChange]);

  const rowCls = (idx: number) =>
    `block p-2 -mx-2 transition-colors ${focusRow === idx ? 'ring-1 ring-sky-400 bg-sky-950/30' : ''}`;

  return (
    <div className="fixed inset-0 z-40 bg-black/78 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#090d14] border border-slate-700 p-6 font-mono text-slate-100 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold tracking-[0.18em]">
            <Settings className="w-4 h-4 text-sky-400" />
            SYSTEM SETTINGS
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <label className={rowCls(0)}>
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
              className="w-full accent-sky-400"
            />
          </label>

          <label className={rowCls(1)}>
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
              className="w-full accent-sky-400"
            />
          </label>

          <label className={rowCls(2)}>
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
              className="w-full accent-sky-400"
            />
          </label>

          <label className={rowCls(3)}>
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
              className="w-full accent-sky-400"
            />
          </label>

          <label className={rowCls(4)}>
            <div className="flex justify-between mb-1 text-slate-300">
              <span>CONTROLLER STICK DEADZONE</span>
              <span className="tabular-nums">{Math.round(settings.controllerDeadzone * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.05}
              max={0.4}
              step={0.02}
              value={settings.controllerDeadzone}
              onChange={(e) => update('controllerDeadzone', Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </label>

          <label className={rowCls(5)}>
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
              className="w-full accent-sky-400"
            />
          </label>

          <label className={rowCls(6)}>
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
              className="w-full accent-sky-400"
            />
          </label>

          <label className={`flex items-center justify-between pt-1 cursor-pointer ${rowCls(7)}`}>
            <span className="text-slate-300">INVERT LOOK Y-AXIS</span>
            <input
              type="checkbox"
              checked={settings.invertY}
              onChange={(e) => update('invertY', e.target.checked)}
              className="w-4 h-4 accent-sky-400"
            />
          </label>
        </div>

        <div className="text-[10px] text-slate-400 mt-3 text-center">
          D-PAD UP/DOWN: SELECT · LEFT/RIGHT: ADJUST · B / ESC: CLOSE
        </div>

        <div className="flex gap-2.5 mt-4">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_SETTINGS, keybinds: { ...DEFAULT_SETTINGS.keybinds } })}
            className={`flex-1 py-2 border text-slate-300 hover:text-white text-xs cursor-pointer ${
              focusRow === 8 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
            }`}
          >
            RESET DEFAULTS
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`flex-1 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer ${
              focusRow === 9 ? 'ring-2 ring-white' : ''
            }`}
          >
            DONE
          </button>
        </div>
      </div>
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
    return subscribeNav((ev) => {
      if (rebindingKey) return;
      if (ev === 'back' || ev === 'confirm' || ev === 'pause') {
        onClose();
      }
    });
  }, [subscribeNav, onClose, rebindingKey]);

  const kbHints = getControlHintsForDevice('keyboard_mouse', settings.keybinds);
  const padHints = getControlHintsForDevice('gamepad', settings.keybinds);

  const rebindRows: { key: keyof KeyboardKeybinds; label: string }[] = [
    { key: 'interact', label: 'Interact / Search / Revive' },
    { key: 'reload', label: 'Reload Weapon' },
    { key: 'flashlight', label: 'Toggle Flashlight' },
    { key: 'jump', label: 'Jump' },
    { key: 'cycleWeapon', label: 'Switch Weapon (Pistol/Rifle/SMG)' },
    { key: 'cycleSlot', label: 'Cycle Inventory Slot (1-4 / Wheel)' },
    { key: 'useItem', label: 'Use Selected Slot Item' },
    { key: 'swapSlot', label: 'Swap Item to Next Slot (or Shift+1-4)' },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#090d14] border border-slate-700 p-6 font-mono text-slate-100 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold tracking-[0.18em]">
            <Keyboard className="w-4 h-4 text-sky-400" />
            ADAPTIVE CONTROLS &amp; KEYBINDS
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white cursor-pointer"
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
                  {slot.deviceType === 'keyboard_mouse' ? 'Keyboard & Mouse' : slot.deviceName}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Keyboard & Mouse */}
          <div className="bg-[#0d131c] border border-slate-800 p-4 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sky-400 tracking-widest mb-2">
              <Keyboard className="w-4 h-4" />
              KEYBOARD &amp; MOUSE
            </div>
            <div className="flex justify-between"><span className="text-slate-400">Move</span><span>{kbHints.move}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Look / Camera</span><span>{kbHints.look}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Use Active Item / Aim</span><span>LMB / RMB</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Direct Select Slot</span><span>1 – 4</span></div>
            {rebindRows.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{row.label}</span>
                <button
                  type="button"
                  onClick={() => setRebindingKey(row.key)}
                  className={`px-2 py-0.5 border text-[11px] cursor-pointer ${
                    rebindingKey === row.key
                      ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                      : 'border-slate-700 bg-[#121a26] hover:border-sky-400 text-slate-200'
                  }`}
                >
                  {rebindingKey === row.key
                    ? 'PRESS KEY...'
                    : settings.keybinds[row.key].replace(/^Key/, '').replace(/^Digit/, '')}
                </button>
              </div>
            ))}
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
            <div className="flex justify-between"><span className="text-slate-400">Jump / Back (Menus)</span><span>{padHints.jump} / Circle</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Reload</span><span>{padHints.reload} / Square</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Switch Weapon</span><span>{padHints.weapon} / Triangle</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Flashlight</span><span>{padHints.flashlight}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Use Active Slot</span><span>{padHints.useItem}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Select Slot (1–4)</span><span>{padHints.slot}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Swap Item to Next Slot</span><span>{padHints.swapSlot}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Menu Navigation</span><span>D-Pad / Left Stick</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Pause Menu</span><span>{padHints.pause}</span></div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs tracking-widest ring-2 ring-sky-400 cursor-pointer"
        >
          CLOSE (A / B / ESC)
        </button>
      </div>
    </div>
  );
};

interface PauseMenuProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onQuit: () => void;
  subscribeNav: (cb: (ev: MenuNavEvent) => void) => () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  onResume,
  onRestart,
  onOpenSettings,
  onOpenControls,
  onQuit,
  subscribeNav,
}) => {
  const [focusIdx, setFocusIdx] = useState(0);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'up') setFocusIdx((i) => (i + 4) % 5);
      else if (ev === 'down') setFocusIdx((i) => (i + 1) % 5);
      else if (ev === 'back' || ev === 'pause') onResume();
      else if (ev === 'confirm') {
        if (focusIdx === 0) onResume();
        else if (focusIdx === 1) onOpenSettings();
        else if (focusIdx === 2) onOpenControls();
        else if (focusIdx === 3) onRestart();
        else onQuit();
      }
    });
  }, [subscribeNav, focusIdx, onResume, onOpenSettings, onOpenControls, onRestart, onQuit]);

  return (
    <div className="fixed inset-0 z-30 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#080c12] border border-slate-700 p-6 font-mono text-slate-100 shadow-2xl">
        <div className="text-center mb-6">
          <div className="text-[10px] tracking-[0.26em] text-amber-400 mb-1">SIMULATION SUSPENDED</div>
          <h2 className="text-2xl font-black tracking-[0.16em]">PAUSED</h2>
        </div>

        <div className="space-y-2.5 text-xs">
          <button
            type="button"
            onClick={onResume}
            className={`w-full py-3 bg-sky-600 hover:bg-sky-500 text-white font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer ${
              focusIdx === 0 ? 'ring-2 ring-white' : ''
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            RESUME MISSION
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className={`w-full py-2.5 bg-[#0f1622] hover:bg-[#162033] border tracking-widest cursor-pointer ${
              focusIdx === 1 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
            }`}
          >
            SETTINGS
          </button>
          <button
            type="button"
            onClick={onOpenControls}
            className={`w-full py-2.5 bg-[#0f1622] hover:bg-[#162033] border tracking-widest cursor-pointer ${
              focusIdx === 2 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
            }`}
          >
            CONTROLS
          </button>
          <button
            type="button"
            onClick={onRestart}
            className={`w-full py-2.5 bg-[#0f1622] hover:bg-[#162033] border tracking-widest cursor-pointer ${
              focusIdx === 3 ? 'border-sky-400 ring-2 ring-sky-400' : 'border-slate-700'
            }`}
          >
            RESTART DECK
          </button>
          <button
            type="button"
            onClick={onQuit}
            className={`w-full py-2.5 bg-red-950/60 hover:bg-red-900/70 border text-red-200 tracking-widest cursor-pointer ${
              focusIdx === 4 ? 'border-red-400 ring-2 ring-red-400' : 'border-red-800/70'
            }`}
          >
            MAIN MENU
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

export const EndScreen: React.FC<EndScreenProps> = ({
  victory,
  hud,
  onRetry,
  onMenu,
  subscribeNav,
}) => {
  const [focusIdx, setFocusIdx] = useState(0);

  useEffect(() => {
    return subscribeNav((ev) => {
      if (ev === 'left' || ev === 'right' || ev === 'up' || ev === 'down') {
        setFocusIdx((i) => (i === 0 ? 1 : 0));
      } else if (ev === 'confirm') {
        if (focusIdx === 0) onRetry();
        else onMenu();
      } else if (ev === 'back') {
        onMenu();
      }
    });
  }, [subscribeNav, focusIdx, onRetry, onMenu]);

  const mins = Math.floor(hud.elapsedSeconds / 60);
  const secs = Math.floor(hud.elapsedSeconds % 60)
    .toString()
    .padStart(2, '0');

  return (
    <div className="fixed inset-0 z-30 bg-black/82 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#080c12] border border-slate-700 p-7 font-mono text-slate-100 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          {victory ? (
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mb-3" />
          ) : (
            <Skull className="w-12 h-12 text-red-500 mb-3" />
          )}
          <div
            className={`text-[11px] tracking-[0.26em] uppercase mb-1 ${
              victory ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {victory ? 'AIRLOCK EXTRACTION COMPLETE' : 'ALL CREW MEMBERS LOST'}
          </div>
          <h2 className="text-3xl font-black tracking-[0.14em]">
            {victory ? 'ESCAPED JUPITER 2011' : 'GAME OVER'}
          </h2>
        </div>

        <div className="bg-[#0d121b] border border-slate-800 p-4 mb-6 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">KEYS DEFEATED</span>
            <span className="font-bold tabular-nums">
              {hud.keysDefeated} / {hud.keysRequired}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">SURVIVAL TIME</span>
            <span className="font-bold tabular-nums">
              {mins}:{secs}
            </span>
          </div>
          <div className="border-t border-slate-800 pt-2 mt-2 space-y-1">
            {hud.players.map((p) => (
              <div key={p.id} className="flex justify-between text-[11px]">
                <span style={{ color: p.color }}>
                  {p.label} ({p.deviceType === 'keyboard_mouse' ? 'KB+M' : 'PAD'})
                </span>
                <span className="text-slate-300 tabular-nums">
                  {p.kills} KILLS · {p.escaped ? 'ESCAPED' : p.downed ? 'LOST' : `${p.hp} HP`}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-3 text-xs">
          <button
            type="button"
            onClick={onRetry}
            className={`flex-1 py-3 bg-red-600 hover:bg-red-500 text-white font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer ${
              focusIdx === 0 ? 'ring-2 ring-white' : ''
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            PLAY AGAIN
          </button>
          <button
            type="button"
            onClick={onMenu}
            className={`flex-1 py-3 bg-[#0f1622] hover:bg-[#172233] border border-slate-700 text-slate-200 font-bold tracking-widest cursor-pointer ${
              focusIdx === 1 ? 'ring-2 ring-sky-400' : ''
            }`}
          >
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
};
