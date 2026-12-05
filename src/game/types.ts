export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover' | 'victory';

export type PlayerCount = 1 | 2 | 3 | 4;

export type WeaponId = 'pistol' | 'rifle' | 'smg';

export type InputDeviceType = 'keyboard_mouse' | 'gamepad';

export type SupplyType =
  | 'shared_ammo'
  | 'ammo_pickup'
  | 'bandage'
  | 'medkit'
  | 'battery'
  | 'flashlight';

export type InventoryItemType = 'gun' | 'flashlight' | 'bandage' | 'medkit';

export interface InventorySlotItem {
  type: InventoryItemType;
  count: number;
}

export const INVENTORY_SLOT_COUNT = 4;
export const MAX_ITEM_STACK = 64;

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  damage: number;
  magSize: number;
  fireInterval: number;
  reloadTime: number;
  spread: number;
  aimSpread: number;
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
    spread: 0.01,
    aimSpread: 0.0025,
    range: 44,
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
    spread: 0.006,
    aimSpread: 0.0012,
    range: 68,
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
    spread: 0.025,
    aimSpread: 0.008,
    range: 38,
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
export const FLASHLIGHT_DRAIN_PER_SEC = 2.0;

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
  flashlight: {
    type: 'flashlight',
    label: 'FLASHLIGHT',
    shortLabel: 'FLASHLIGHT',
    description: 'High-beam tactical torch (1 slot)',
    color: '#fef08a',
  },
};

export interface KeyboardKeybinds {
  forward: string;
  backward: string;
  left: string;
  right: string;
  interact: string;
  reload: string;
  flashlight: string;
  jump: string;
  cycleWeapon: string;
  cycleSlot: string;
  useItem: string;
  swapSlot: string;
}

export const DEFAULT_KB_KEYBINDS: KeyboardKeybinds = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  interact: 'KeyE',
  reload: 'KeyR',
  flashlight: 'KeyF',
  jump: 'Space',
  cycleWeapon: 'KeyZ',
  cycleSlot: 'KeyQ',
  useItem: 'KeyC',
  swapSlot: 'KeyG',
};

export interface AdaptiveControlHint {
  move: string;
  look: string;
  shoot: string;
  aim: string;
  interact: string;
  reload: string;
  flashlight: string;
  jump: string;
  weapon: string;
  slot: string;
  useItem: string;
  swapSlot: string;
  pause: string;
}

export function getControlHintsForDevice(
  deviceType: InputDeviceType,
  kbBinds: KeyboardKeybinds = DEFAULT_KB_KEYBINDS
): AdaptiveControlHint {
  if (deviceType === 'gamepad') {
    return {
      move: 'Left Stick',
      look: 'Right Stick',
      shoot: 'RT',
      aim: 'LT',
      interact: 'A',
      reload: 'X',
      flashlight: 'D-Down',
      jump: 'B',
      weapon: 'Y',
      slot: 'LB / RB',
      useItem: 'D-Up',
      swapSlot: 'Back',
      pause: 'Start',
    };
  }
  const fmt = (code: string) =>
    code.replace(/^Key/, '').replace(/^Digit/, '').replace('Space', 'Space');
  return {
    move: `${fmt(kbBinds.forward)}${fmt(kbBinds.left)}${fmt(kbBinds.backward)}${fmt(kbBinds.right)}`,
    look: 'Mouse',
    shoot: 'LMB',
    aim: 'RMB',
    interact: fmt(kbBinds.interact),
    reload: fmt(kbBinds.reload),
    flashlight: fmt(kbBinds.flashlight),
    jump: fmt(kbBinds.jump),
    weapon: fmt(kbBinds.cycleWeapon),
    slot: `1-4 / ${fmt(kbBinds.cycleSlot)}`,
    useItem: fmt(kbBinds.useItem),
    swapSlot: fmt(kbBinds.swapSlot),
    pause: 'ESC',
  };
}

export interface GameSettings {
  masterVolume: number;
  ambienceVolume: number;
  mouseSensitivity: number;
  controllerSensitivity: number;
  controllerDeadzone: number;
  fov: number;
  brightness: number;
  invertY: boolean;
  keybinds: KeyboardKeybinds;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.72,
  ambienceVolume: 0.68,
  mouseSensitivity: 1.0,
  controllerSensitivity: 1.25,
  controllerDeadzone: 0.16,
  fov: 76,
  brightness: 0.95,
  invertY: false,
  keybinds: { ...DEFAULT_KB_KEYBINDS },
};

export interface JoinedDeviceSlot {
  slotIndex: number; // 0..3
  playerLabel: string; // P1..P4
  color: string;
  deviceId: string; // 'keyboard_mouse' | 'gp:<index>:<id>'
  deviceType: InputDeviceType;
  deviceName: string;
  connected: boolean;
}

export interface PlayerHudSnapshot {
  id: number;
  label: string;
  color: string;
  deviceType: InputDeviceType;
  deviceName: string;
  connected: boolean;
  hp: number;
  maxHp: number;
  downed: boolean;
  escaped: boolean;
  aiming: boolean;
  flashlightOn: boolean;
  flashlightCharge: number;
  weapon: WeaponId;
  magAmmo: Record<WeaponId, number>;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  slots: (InventorySlotItem | null)[];
  activeSlot: number; // 0..3
  activeItemType: InventoryItemType | null;
  prompt: string | null;
  toast: string | null;
  damageFlash: number;
  hitmarker: number;
  sectorName: string;
  kills: number;
  viewport: {
    leftPct: number;
    topPct: number;
    widthPct: number;
    heightPct: number;
  };
}

export interface DeviceNotification {
  id: number;
  message: string;
  tone: 'join' | 'warn' | 'info';
}

export interface GameHudSnapshot {
  phase: GamePhase;
  playerCount: PlayerCount;
  keysDefeated: number;
  keysRequired: number;
  exitUnlocked: boolean;
  securityUnlocked: boolean;
  elapsedSeconds: number;
  pointerLocked: boolean;
  joinedSlots: JoinedDeviceSlot[];
  notifications: DeviceNotification[];
  players: PlayerHudSnapshot[];
  radarInfo?: {
    playerPositions: { id: number; x: number; z: number; yaw: number; downed: boolean; color: string }[];
    keyPositions: { x: number; z: number; chasing: boolean }[];
    exitPos: { x: number; z: number };
  };
}

export type MenuNavEvent =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'back'
  | 'pause';
