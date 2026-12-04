import React from 'react';
import {
  CheckCircle2,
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
  PLAYER_CONTROL_HINTS,
} from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const update = <K extends keyof GameSettings>(key: K, val: GameSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#090d14] border border-slate-700 p-6 font-mono text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between mb-5 border-b border-slate-800 pb-3">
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

        <div className="space-y-4 text-xs">
          <label className="block">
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

          <label className="block">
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

          <label className="block">
            <div className="flex justify-between mb-1 text-slate-300">
              <span>MOUSE SENSITIVITY (1P)</span>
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

          <label className="block">
            <div className="flex justify-between mb-1 text-slate-300">
              <span>KEYBOARD TURN SPEED</span>
              <span className="tabular-nums">{settings.turnSpeed.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={settings.turnSpeed}
              onChange={(e) => update('turnSpeed', Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </label>

          <label className="block">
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

          <label className="block">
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

          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <span className="text-slate-300">INVERT MOUSE Y-AXIS</span>
            <input
              type="checkbox"
              checked={settings.invertY}
              onChange={(e) => update('invertY', e.target.checked)}
              className="w-4 h-4 accent-sky-400"
            />
          </label>
        </div>

        <div className="flex gap-2.5 mt-6">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_SETTINGS })}
            className="flex-1 py-2 border border-slate-700 text-slate-300 hover:text-white text-xs cursor-pointer"
          >
            RESET DEFAULTS
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs cursor-pointer"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};

export const ControlsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-[#090d14] border border-slate-700 p-6 font-mono text-slate-100 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold tracking-[0.18em]">
            <Keyboard className="w-4 h-4 text-sky-400" />
            LOCAL CO-OP CONTROLS (1–4 PLAYERS + GAMEPADS)
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {PLAYER_CONTROL_HINTS.map((h, i) => (
            <div key={i} className="bg-[#0d131c] border border-slate-800 p-3 space-y-1.5">
              <div className="font-bold text-sky-400 tracking-widest mb-1">PLAYER {i + 1}</div>
              <div className="flex justify-between"><span className="text-slate-400">Move</span><span>{h.move}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Aim / Turn</span><span>{h.turn}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Fire Weapon</span><span>{h.fire}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Search / Pick Up / Revive</span><span>{h.interact}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Flashlight</span><span>{h.flash}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Reload</span><span>{h.reload}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Switch Weapon</span><span>{h.weapon}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Cycle Slot / Use Item</span><span>{h.slotUse}</span></div>
            </div>
          ))}
        </div>

        <div className="mt-4 text-[11px] text-slate-400">
          USB/Bluetooth gamepads are also mapped automatically (Left Stick Move, Right Stick Turn, RT Fire, X Interact, Y Flashlight, B Reload, RB Weapon, LB Cycle Slot, LT/D-Up Use Item).
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs tracking-widest cursor-pointer"
        >
          CLOSE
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
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  onResume,
  onRestart,
  onOpenSettings,
  onOpenControls,
  onQuit,
}) => {
  return (
    <div className="fixed inset-0 z-30 bg-black/72 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#080c12] border border-slate-700 p-6 font-mono text-slate-100 shadow-2xl">
        <div className="text-center mb-6">
          <div className="text-[10px] tracking-[0.26em] text-amber-400 mb-1">SIMULATION SUSPENDED</div>
          <h2 className="text-2xl font-black tracking-[0.16em]">PAUSED</h2>
        </div>

        <div className="space-y-2.5 text-xs">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 bg-sky-600 hover:bg-sky-500 text-white font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            RESUME MISSION
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full py-2.5 bg-[#0f1622] hover:bg-[#162033] border border-slate-700 tracking-widest cursor-pointer"
          >
            SETTINGS
          </button>
          <button
            type="button"
            onClick={onOpenControls}
            className="w-full py-2.5 bg-[#0f1622] hover:bg-[#162033] border border-slate-700 tracking-widest cursor-pointer"
          >
            CONTROLS
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 bg-[#0f1622] hover:bg-[#162033] border border-slate-700 tracking-widest cursor-pointer"
          >
            RESTART DECK
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="w-full py-2.5 bg-red-950/60 hover:bg-red-900/70 border border-red-800/70 text-red-200 tracking-widest cursor-pointer"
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
}

export const EndScreen: React.FC<EndScreenProps> = ({ victory, hud, onRetry, onMenu }) => {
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
                <span style={{ color: p.color }}>{p.label}</span>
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
            className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white font-bold tracking-widest flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            PLAY AGAIN
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="flex-1 py-3 bg-[#0f1622] hover:bg-[#172233] border border-slate-700 text-slate-200 font-bold tracking-widest cursor-pointer"
          >
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
};
