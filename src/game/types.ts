export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover' | 'victory';

export type PlayerCount = 1 | 2 | 3 | 4;

export type WeaponId = 'pistol' | 'rifle' | 'smg';

export type SupplyType =
  | 'shared_ammo'
  | 'ammo_pickup'
  | 'bandage'
  | 'medkit'
  | 'battery';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  damage: number;
  magSize: number;
  fireInterval: number; // seconds between shots
  reloadTime: number; // seconds
  spread: number; // radians
  range: number;
  automatic: boolean;
  recoil: number;
}

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  pistol: {
    id: 'pistol',
    name: 'PISTOL',
    damage: 10,
    magSize: 12,
    fireInterval: 0.28,
    reloadTime: 1.15,
    spread: 0.008,
    range: 42,
    automatic: false,
    recoil: 0.055,
  },
  rifle: {
    id: 'rifle',
    name: 'RIFLE',
    damage: 15,
    magSize: 20,
    fireInterval: 0.22,
    reloadTime: 1.55,
    spread: 0.004,
    range: 65,
    automatic: true,
    recoil: 0.075,
  },
  smg: {
    id: 'smg',
    name: 'SMG',
    damage: 5,
    magSize: 32,
    fireInterval: 0.085,
    reloadTime: 1.35,
    spread: 0.022,
    range: 36,
    automatic: true,
    recoil: 0.032,
  },
};

export const WEAPON_ORDER: WeaponId[] = ['pistol', 'rifle', 'smg'];

export const KEY_MAX_HP = 50;

export const REQUIRED_KEYS_BY_PLAYERS: Record<PlayerCount, number> = {
  1: 3,
  2: 5,
  3: 7,
  4: 10,
};

export const SUPPLY_VALUES = {
  SHARED_AMMO_BULLETS: 10,
  AMMO_PICKUP_BULLETS: 15,
  BANDAGE_HEAL: 40,
  MEDKIT_HEAL: 95,
  BANDAGE_REVIVE: 15,
  MEDKIT_REVIVE: 40,
  BATTERY_CHARGE: 50,
} as const;

export const MAX_PLAYER_HP = 100;
export const INITIAL_FLASHLIGHT_CHARGE = 100;
export const MAX_FLASHLIGHT_CHARGE = 400; // exceeds 300%
export const FLASHLIGHT_DRAIN_PER_SEC = 2.1; // ~47s per 100%

export interface SupplyMeta {
  type: SupplyType;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
}

export const SUPPLY_META: Record<SupplyType, SupplyMeta> = {
  shared_ammo: {
    type: 'shared_ammo',
    label: 'SHARED AMMO',
    shortLabel: 'SH.AMMO',
    description: '+10 bullets to all players',
    color: '#38bdf8',
  },
  ammo_pickup: {
    type: 'ammo_pickup',
    label: 'AMMO BOX',
    shortLabel: 'AMMO',
    description: '+15 bullets',
    color: '#f59e0b',
  },
  bandage: {
    type: 'bandage',
    label: 'BANDAGE',
    shortLabel: 'BANDAGE',
    description: 'Heal +40 HP / Revive +15 HP',
    color: '#fb7185',
  },
  medkit: {
    type: 'medkit',
    label: 'MEDKIT',
    shortLabel: 'MEDKIT',
    description: 'Heal +95 HP / Revive +40 HP',
    color: '#34d399',
  },
  battery: {
    type: 'battery',
    label: 'BATTERY',
    shortLabel: 'BATTERY',
    description: '+50% flashlight charge',
    color: '#fde047',
  },
};

export interface PlayerControlsConfig {
  forward: string[];
  backward: string[];
  left: string[];
  right: string[];
  turnLeft: string[];
  turnRight: string[];
  fire: string[];
  interact: string[];
  flashlight: string[];
  reload: string[];
  cycleWeapon: string[];
  cycleSlot: string[];
  useItem: string[];
}

export const DEFAULT_PLAYER_CONTROLS: Record<number, PlayerControlsConfig> = {
  0: {
    forward: ['KeyW'],
    backward: ['KeyS'],
    left: ['KeyA'],
    right: ['KeyD'],
    turnLeft: ['KeyQ'],
    turnRight: ['KeyE'],
    fire: ['Space'],
    interact: ['KeyF'],
    flashlight: ['KeyG'],
    reload: ['KeyR'],
    cycleWeapon: ['KeyZ'],
    cycleSlot: ['KeyX'],
    useItem: ['KeyC'],
  },
  1: {
    forward: ['ArrowUp'],
    backward: ['ArrowDown'],
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    turnLeft: ['Comma', 'Numpad4'],
    turnRight: ['Period', 'Numpad6'],
    fire: ['Slash', 'Enter', 'Numpad0'],
    interact: ['Semicolon', 'NumpadAdd'],
    flashlight: ['Quote', 'NumpadSubtract'],
    reload: ['BracketLeft', 'NumpadMultiply'],
    cycleWeapon: ['BracketRight', 'NumpadDivide'],
    cycleSlot: ['Backslash', 'Numpad1'],
    useItem: ['ShiftRight', 'Numpad2'],
  },
  2: {
    forward: ['KeyI'],
    backward: ['KeyK'],
    left: ['KeyJ'],
    right: ['KeyL'],
    turnLeft: ['KeyU'],
    turnRight: ['KeyO'],
    fire: ['KeyM'],
    interact: ['KeyH'],
    flashlight: ['KeyY'],
    reload: ['KeyP'],
    cycleWeapon: ['KeyN'],
    cycleSlot: ['KeyB'],
    useItem: ['KeyT'],
  },
  3: {
    forward: ['Numpad8', 'Digit5'],
    backward: ['Numpad5', 'KeyV'],
    left: ['Numpad4', 'Digit4'],
    right: ['Numpad6', 'Digit6'],
    turnLeft: ['Numpad7', 'Digit3'],
    turnRight: ['Numpad9', 'Digit7'],
    fire: ['Numpad0', 'Digit8'],
    interact: ['NumpadAdd', 'Digit9'],
    flashlight: ['NumpadSubtract', 'Digit0'],
    reload: ['NumpadMultiply', 'Minus'],
    cycleWeapon: ['NumpadDivide', 'Equal'],
    cycleSlot: ['Numpad1', 'Digit1'],
    useItem: ['Numpad2', 'Digit2'],
  },
};

export interface PlayerControlHints {
  move: string;
  turn: string;
  fire: string;
  interact: string;
  flash: string;
  reload: string;
  weapon: string;
  slotUse: string;
}

export const PLAYER_CONTROL_HINTS: PlayerControlHints[] = [
  {
    move: 'WASD',
    turn: 'Q/E / Mouse',
    fire: 'Space / LMB',
    interact: 'F',
    flash: 'G / RMB',
    reload: 'R',
    weapon: 'Z / 1-3',
    slotUse: 'X / C',
  },
  {
    move: 'Arrows',
    turn: ', / .',
    fire: '/ or Enter',
    interact: ';',
    flash: "'",
    reload: '[',
    weapon: ']',
    slotUse: '\\ / RShift',
  },
  {
    move: 'IJKL',
    turn: 'U / O',
    fire: 'M',
    interact: 'H',
    flash: 'Y',
    reload: 'P',
    weapon: 'N',
    slotUse: 'B / T',
  },
  {
    move: '4/5/6/V (Num8456)',
    turn: '3 / 7 (Num7/9)',
    fire: '8 (Num0)',
    interact: '9 (Num+)',
    flash: '0 (Num-)',
    reload: '- (Num*)',
    weapon: '= (Num/)',
    slotUse: '1 / 2',
  },
];

export interface GameSettings {
  masterVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  mouseSensitivity: number; // 0.3..2.5
  turnSpeed: number; // 0.5..2.0
  fov: number; // 60..100
  brightness: number; // 0.7..1.6
  invertY: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.7,
  ambienceVolume: 0.65,
  mouseSensitivity: 1.0,
  turnSpeed: 1.0,
  fov: 76,
  brightness: 1.05,
  invertY: false,
};

export interface PlayerHudSnapshot {
  id: number;
  label: string;
  color: string;
  hp: number;
  maxHp: number;
  downed: boolean;
  escaped: boolean;
  flashlightOn: boolean;
  flashlightCharge: number; // 0..400
  weapon: WeaponId;
  magAmmo: Record<WeaponId, number>;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  inventory: (SupplyType | null)[]; // length 3
  activeSlot: number; // 0..2
  prompt: string | null;
  toast: string | null;
  damageFlash: number; // 0..1
  hitmarker: number; // 0..1
  sectorName: string;
  kills: number;
  viewport: {
    leftPct: number;
    topPct: number;
    widthPct: number;
    heightPct: number;
  };
}

export interface GameHudSnapshot {
  phase: GamePhase;
  playerCount: PlayerCount;
  keysDefeated: number;
  keysRequired: number;
  exitUnlocked: boolean;
  elapsedSeconds: number;
  pointerLocked: boolean;
  players: PlayerHudSnapshot[];
  radarInfo?: {
    playerPositions: { id: number; x: number; z: number; yaw: number; downed: boolean; color: string }[];
    keyPositions: { x: number; z: number; chasing: boolean }[];
    exitPos: { x: number; z: number };
  };
}
