export type GamePhase = 'menu' | 'playing' | 'paused' | 'gameover' | 'victory';

export type PlayerCount = 1 | 2 | 3 | 4;

export type WeaponId = 'pistol' | 'rifle' | 'smg';

export type InputDeviceType = 'keyboard_mouse' | 'gamepad' | 'touch';

// Strictly 3 primary graphics presets: LOW, MEDIUM, HIGH
export type GraphicsPresetId = 'low' | 'medium' | 'high';

export type SupplyType =
  | 'shared_ammo'
  | 'ammo_pickup'
  | 'bandage'
  | 'medkit'
  | 'battery'
  | 'flashlight'
  | 'escape_key';

export type InventoryItemType =
  | 'gun'
  | 'flashlight'
  | 'bandage'
  | 'medkit'
  | 'escape_key';

export interface InventorySlotItem {
  type: InventoryItemType;
  count: number;
}

export const INVENTORY_SLOT_COUNT = 3;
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
    magSize: 10,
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
    shortLabel: 'TORCH',
    description: 'High-beam tactical torch (1 slot)',
    color: '#fef08a',
  },
  escape_key: {
    type: 'escape_key',
    label: 'ESCAPE KEY',
    shortLabel: 'ESC KEY',
    description: 'Unique Airlock Override Key',
    color: '#fbbf24',
  },
};

export type MissionId = 'electrical' | 'comms' | 'exit_repair';

export interface MissionDefinition {
  id: MissionId;
  index: number;
  title: string;
  shortTitle: string;
  location: string;
  description: string;
}

export const MISSION_SEQUENCE: MissionDefinition[] = [
  {
    id: 'electrical',
    index: 0,
    title: 'Fix the Electrical Panel',
    shortTitle: 'ELECTRICAL PANEL',
    location: 'REACTOR CORE',
    description: 'Match all 5 reactor voltage conduits to their target bus pins. Wrong connections trip a live breaker.',
  },
  {
    id: 'comms',
    index: 1,
    title: 'Restore Communications',
    shortTitle: 'RESTORE COMMS',
    location: 'COMMUNICATIONS ROOM',
    description: 'Tune each of the 4 transceiver bands within ±3 MHz and LOCK the carrier before harmonic bleed drifts it.',
  },
  {
    id: 'exit_repair',
    index: 2,
    title: 'Repair the Emergency Exit',
    shortTitle: 'REPAIR EXIT LOCK',
    location: 'EMERGENCY ESCAPE',
    description: 'Engage all 6 hydraulic airlock valves in strict ascending PSI pressure order without venting.',
  },
];

export interface ActivePuzzleSession {
  missionId: MissionId;
  playerId: number;
  deviceType: InputDeviceType;
  wireMatched: number[]; // indices 0..4 already connected
  wireRightOrder: number[]; // shuffled target indices 0..4
  wireStrippedMask: number[]; // right socket indices with worn/charred insulation (must match by voltage/bus ID)
  commsBands: number[]; // 4 frequency sliders 0..100
  commsTargets: number[]; // 4 target bands 15..85
  commsLocked: boolean[]; // 4 lock states
  exitValves: boolean[]; // 6 hydraulic valves
  exitValvePressures: number[]; // PSI label per valve button (e.g. 120..720 PSI)
  puzzleAlert: string | null;
  puzzleAlertSeq: number;
}

export interface MissionHudState {
  currentIndex: number; // 0..2, or 3 when all missions done
  totalMissions: number;
  completedCount: number;
  activeMissionId: MissionId | null;
  title: string;
  location: string;
  progress: number;
  progressMax: number;
  escapePhase: boolean;
  escapeKeyStatus: 'unfound' | 'dropped' | 'carried';
  escapeKeyHolderLabel: string | null;
  bannerText: string | null;
}

export interface GraphicsPresetConfig {
  id: GraphicsPresetId;
  label: string;
  description: string;
  resolutionScale: number; // 0.65..1.0
  shadows: boolean;
  shadowSize: 256 | 512 | 1024;
  textureScale: number; // 0.5 | 1.0
  effectsLevel: 0 | 1 | 2; // 0 low, 1 med, 2 high
  renderDistance: number;
  maxLightsPerViewport: number;
  maxDpr: number;
  lodScale: number;
  bloomStrength: number; // 0 = off, higher = stronger glow (HIGH = most)
  envMapIntensity: number; // environment reflection strength
  toneExposure: number; // tone-mapping exposure (fixes over-brightness on HIGH)
}

export const GRAPHICS_PRESETS: Record<GraphicsPresetId, GraphicsPresetConfig> = {
  low: {
    id: 'low',
    label: 'LOW',
    description: 'Fastest FPS for old phones, laptops & integrated graphics',
    resolutionScale: 0.65,
    shadows: false,
    shadowSize: 256,
    textureScale: 0.5,
    effectsLevel: 0,
    renderDistance: 36,
    maxLightsPerViewport: 2,
    maxDpr: 1.0,
    lodScale: 0.6,
    bloomStrength: 0.0,
    envMapIntensity: 0.25,
    toneExposure: 0.9,
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM',
    description: 'Balanced horror lighting, dynamic shadows & crisp detail',
    resolutionScale: 0.85,
    shadows: true,
    shadowSize: 512,
    textureScale: 0.75,
    effectsLevel: 1,
    renderDistance: 64,
    maxLightsPerViewport: 4,
    maxDpr: 1.5,
    lodScale: 1.0,
    bloomStrength: 0.24,
    envMapIntensity: 0.34,
    toneExposure: 0.92,
  },
  high: {
    id: 'high',
    label: 'HIGH',
    description: 'Maximum atmosphere, sharp shadows & controlled bloom glow',
    resolutionScale: 1.0,
    shadows: true,
    shadowSize: 1024,
    textureScale: 1.0,
    effectsLevel: 2,
    renderDistance: 120,
    maxLightsPerViewport: 8,
    maxDpr: 2.0,
    lodScale: 1.5,
    bloomStrength: 0.38,
    envMapIntensity: 0.42,
    toneExposure: 0.96,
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
  dropItem: string;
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
  dropItem: 'KeyX',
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
  dropItem: string;
  pause: string;
}

export function getControlHintsForDevice(
  deviceType: InputDeviceType,
  kbBinds: KeyboardKeybinds = DEFAULT_KB_KEYBINDS
): AdaptiveControlHint {
  if (deviceType === 'touch') {
    return {
      move: 'Left Stick',
      look: 'Swipe Right',
      shoot: 'Shoot',
      aim: 'Aim',
      interact: 'Hand',
      reload: 'Reload',
      flashlight: 'Torch',
      jump: 'Jump',
      weapon: 'Wpn',
      slot: 'Tap Slot',
      useItem: 'Use',
      swapSlot: 'Swap',
      dropItem: 'Drop',
      pause: 'Pause',
    };
  }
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
      dropItem: 'R3',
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
    slot: `1-3 / ${fmt(kbBinds.cycleSlot)}`,
    useItem: fmt(kbBinds.useItem),
    swapSlot: fmt(kbBinds.swapSlot),
    dropItem: fmt(kbBinds.dropItem),
    pause: 'ESC',
  };
}

export interface GameSettings {
  masterVolume: number;
  ambienceVolume: number;
  mouseSensitivity: number;
  controllerSensitivity: number;
  touchSensitivity: number;
  controllerDeadzone: number;
  fov: number;
  brightness: number;
  invertY: boolean;
  graphicsPreset: GraphicsPresetId;
  resolutionScale: number;
  shadowsEnabled: boolean;
  effectsLevel: 0 | 1 | 2;
  renderDistance: number;
  showFps: boolean;
  aimAssist: boolean;
  aimAssistUserOverride?: boolean;
  localNetworkEnabled: boolean;
  username: string;
  keybinds: KeyboardKeybinds;
}

export function isTouchPrimaryDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const hasTouch = (navigator.maxTouchPoints ?? 0) > 0 || coarse;
  const smallViewport = Math.min(window.innerWidth, window.innerHeight) <= 900;
  const uaMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  return uaMobile || (hasTouch && smallViewport);
}

export function detectDefaultPreset(): GraphicsPresetId {
  if (typeof window === 'undefined') return 'medium';
  if (isTouchPrimaryDevice()) return 'low';
  const cores = navigator.hardwareConcurrency ?? 8;
  if (cores <= 4) return 'low';
  return 'medium';
}

const SETTINGS_STORAGE_KEY = 'jupiter2011_settings_v3';

export function normalizePresetId(raw: unknown): GraphicsPresetId {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw;
  if (raw === 'mobile' || raw === 'very_low') return 'low';
  if (raw === 'ultra') return 'high';
  return detectDefaultPreset();
}

export function createInitialSettings(): GameSettings {
  const preset = detectDefaultPreset();
  const cfg = GRAPHICS_PRESETS[preset];
  const base: GameSettings = {
    masterVolume: 0.72,
    ambienceVolume: 0.68,
    mouseSensitivity: 1.0,
    controllerSensitivity: 1.25,
    touchSensitivity: 1.15,
    controllerDeadzone: 0.16,
    fov: 76,
    brightness: 1.0,
    invertY: false,
    graphicsPreset: preset,
    resolutionScale: cfg.resolutionScale,
    shadowsEnabled: cfg.shadows,
    effectsLevel: cfg.effectsLevel,
    renderDistance: cfg.renderDistance,
    showFps: false,
    aimAssist: isTouchPrimaryDevice(),
    aimAssistUserOverride: false,
    localNetworkEnabled: false,
    username: `CREW-${Math.floor(100 + Math.random() * 899)}`,
    keybinds: { ...DEFAULT_KB_KEYBINDS },
  };
  return base;
}

export function loadPersistedSettings(): GameSettings {
  const defaults = createInitialSettings();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const preset = normalizePresetId(parsed.graphicsPreset);
    const presetCfg = GRAPHICS_PRESETS[preset];
    return {
      ...defaults,
      ...parsed,
      graphicsPreset: preset,
      resolutionScale:
        typeof parsed.resolutionScale === 'number'
          ? Math.max(0.55, Math.min(1, parsed.resolutionScale))
          : presetCfg.resolutionScale,
      shadowsEnabled:
        typeof parsed.shadowsEnabled === 'boolean' ? parsed.shadowsEnabled : presetCfg.shadows,
      effectsLevel:
        parsed.effectsLevel === 0 || parsed.effectsLevel === 1 || parsed.effectsLevel === 2
          ? parsed.effectsLevel
          : presetCfg.effectsLevel,
      renderDistance:
        typeof parsed.renderDistance === 'number'
          ? Math.max(36, Math.min(115, parsed.renderDistance))
          : presetCfg.renderDistance,
      aimAssist:
        typeof parsed.aimAssist === 'boolean' ? parsed.aimAssist : defaults.aimAssist,
      aimAssistUserOverride: Boolean(parsed.aimAssistUserOverride),
      username:
        typeof parsed.username === 'string' && parsed.username.trim().length > 0
          ? parsed.username.trim().slice(0, 18)
          : defaults.username,
      localNetworkEnabled: Boolean(parsed.localNetworkEnabled),
      keybinds: {
        ...DEFAULT_KB_KEYBINDS,
        ...(parsed.keybinds ?? {}),
      },
    };
  } catch {
    return defaults;
  }
}

export function savePersistedSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export const DEFAULT_SETTINGS: GameSettings = loadPersistedSettings();

export interface JoinedDeviceSlot {
  slotIndex: number; // 0..3
  playerLabel: string; // P1..P4
  color: string;
  deviceId: string; // 'keyboard_mouse' | 'touch' | 'gp:<index>:<id>'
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
  isRemote?: boolean;
  hp: number;
  maxHp: number;
  downed: boolean;
  escaped: boolean;
  escapeRank: number | null; // 1..4 if escaped, else null
  escapeTime: number | null;
  aiming: boolean;
  flashlightOn: boolean;
  flashlightCharge: number;
  weapon: WeaponId;
  magAmmo: Record<WeaponId, number>;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  slots: (InventorySlotItem | null)[];
  activeSlot: number; // 0..2
  activeItemType: InventoryItemType | null;
  hasEscapeKey: boolean;
  prompt: string | null;
  toast: string | null;
  damageFlash: number;
  hitmarker: number;
  sectorName: string;
  kills: number;
  exitArrowAngleRad: number; // relative to player's look yaw (0 = dead ahead)
  exitDistanceMeters: number;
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
  tone: 'join' | 'warn' | 'info' | 'mission';
}

export interface GameHudSnapshot {
  phase: GamePhase;
  playerCount: PlayerCount;
  activeInputMode: InputDeviceType;
  isPortrait: boolean;
  isLanMatch?: boolean;
  lanHostUsername?: string | null;
  keysDefeated: number;
  keysRequired: number;
  activeKeysCount: number;
  exitUnlocked: boolean;
  securityUnlocked: boolean;
  elapsedSeconds: number;
  pointerLocked: boolean;
  fps: number;
  frameMs: number;
  drawCalls?: number;
  triangles?: number;
  memoryMb?: number | null;
  mission: MissionHudState;
  activePuzzle: ActivePuzzleSession | null;
  joinedSlots: JoinedDeviceSlot[];
  notifications: DeviceNotification[];
  players: PlayerHudSnapshot[];
  escapeOrder: number[];
  radarInfo?: MinimapSnapshot;
}

export interface MinimapSnapshot {
  playerPositions: {
    id: number;
    label: string;
    x: number;
    z: number;
    yaw: number;
    downed: boolean;
    escaped: boolean;
    color: string;
  }[];
  missionStations: {
    missionId: MissionId;
    x: number;
    z: number;
    completed: boolean;
  }[];
  escapePhase: boolean;
  escapeKeyPos: { x: number; z: number } | null;
  exitPos: { x: number; z: number } | null;
  securityDoorOpen: boolean;
  exitDoorOpen: boolean;
}

export type MenuNavEvent =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'confirm'
  | 'back'
  | 'pause';

export interface WorldCollider {
  type: 'circle' | 'obb';
  x: number;
  z: number;
  r?: number;
  halfW?: number;
  halfD?: number;
  yaw?: number;
  maxY?: number;
}

export interface SavedPlayerSlotState {
  slotIndex: number;
  label: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  downed: boolean;
  escaped: boolean;
  escapeRank: number | null;
  escapeTime: number | null;
  flashlightOn: boolean;
  flashlightCharge: number;
  weapon: WeaponId;
  magAmmo: Record<WeaponId, number>;
  reserveAmmo: number;
  slots: (InventorySlotItem | null)[];
  activeSlot: number;
  kills: number;
  sectorName: string;
}

export interface OfflineSaveRecord {
  version: 2;
  saveId: string;
  saveName: string;
  savedAt: number;
  playerCount: PlayerCount;
  elapsedSeconds: number;
  keysDefeated: number;
  keysRequired: number;
  securityUnlocked: boolean;
  exitUnlocked: boolean;
  currentMissionIdx: number;
  escapePhase: boolean;
  escapeKeyClaimedWorld: boolean;
  escapeKeyDrawerId?: string | null;
  escapeOrder: number[];
  wireMatched: boolean[];
  wireRightOrder: number[];
  wireStrippedMask?: number[];
  commsBands: number[];
  commsTargets: number[];
  commsLocked?: boolean[];
  exitValves: boolean[];
  exitValvePressures?: number[];
  openedDrawers: { id: string; loot: SupplyType | null; lootTaken: boolean }[];
  collectedSupplyIds: string[];
  droppedSupplies: { type: SupplyType; x: number; z: number }[];
  players: SavedPlayerSlotState[];
  activeKeys: {
    id: number;
    x: number;
    z: number;
    yaw: number;
    hp: number;
    state: 'roam' | 'chase' | 'windup';
  }[];
  settingsSnapshot?: {
    graphicsPreset: GraphicsPresetId;
    fov: number;
  };
  summary: {
    sectorName: string;
    missionLabel: string;
    playersSummary: string;
  };
}

export interface SavedGameData {
  version: 1;
  savedAt: number;
  elapsedSeconds: number;
  keysDefeated: number;
  keysRequired: number;
  securityUnlocked: boolean;
  exitUnlocked: boolean;
  currentMissionIdx: number;
  escapePhase: boolean;
  escapeKeyClaimedWorld: boolean;
  wireMatched: boolean[];
  wireRightOrder: number[];
  commsBands: number[];
  commsTargets: number[];
  exitValves: boolean[];
  openedDrawers: { id: string; loot: SupplyType | null; lootTaken: boolean }[];
  collectedSupplyIds: string[];
  droppedSupplies: { type: SupplyType; x: number; z: number }[];
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    hp: number;
    downed: boolean;
    escaped: boolean;
    flashlightOn: boolean;
    flashlightCharge: number;
    weapon: WeaponId;
    magAmmo: Record<WeaponId, number>;
    reserveAmmo: number;
    slots: (InventorySlotItem | null)[];
    activeSlot: number;
    kills: number;
    sectorName: string;
  };
  activeKeys: {
    id: number;
    x: number;
    z: number;
    yaw: number;
    hp: number;
    state: 'roam' | 'chase' | 'windup';
  }[];
}

// =========================================================================
// LOCAL NETWORK MULTIPLAYER (LAN / Wi-Fi WebSocket) & ONLINE SAVE TYPES
// =========================================================================

export type LanRoomStatus = 'waiting' | 'playing';

export interface OnlineSavedCrewMember {
  clientId: string;
  username: string;
  slotIndex: number;
  kicked: boolean;
  planetGamesUserId?: string | null;
}

export interface OnlineSavedSessionSummary {
  saveId: string;
  partyName: string;
  inviteCode: string;
  ownerClientId: string;
  ownerUsername: string;
  crewCount: number;
  allowedCrew: OnlineSavedCrewMember[];
  keysDefeated: number;
  keysRequired: number;
  missionLabel: string;
  escapePhase: boolean;
  elapsedSeconds: number;
  savedAt: number;
  updatedAt: number;
  callerRole: 'owner' | 'crew' | 'kicked' | 'none';
  callerKicked: boolean;
  activeRoomId: string | null;
}

export interface LanPlayerInfo {
  id: string;
  username: string;
  slotIndex: number;
  ready: boolean;
  connected: boolean;
  roomId: string | null;
  planetGamesUserId?: string | null;
  accountMode?: 'guest' | 'jupiter' | 'planet_games';
  pgUsernameKey?: string | null;
}

export interface LanRoomInfo {
  id: string;
  inviteCode: string;
  name: string;
  hostId: string;
  hostUsername: string;
  status: LanRoomStatus;
  maxPlayers: number;
  players: LanPlayerInfo[];
  createdAt: number;
  savedSessionId?: string | null;
  originalOwnerId?: string | null;
  allowedCrew?: OnlineSavedCrewMember[];
}

export interface LanInviteNotice {
  fromUsername: string;
  roomId: string;
  inviteCode: string;
  roomName: string;
  timestamp: number;
}

export interface LanLobbyState {
  connected: boolean;
  reconnecting: boolean;
  clientId: string | null;
  username: string;
  accountMode: 'guest' | 'jupiter' | 'planet_games';
  planetGamesUserId: string | null;
  pgUsernameKey: string | null;
  lanUrls: string[];
  playersOnline: LanPlayerInfo[];
  rooms: LanRoomInfo[];
  currentRoom: LanRoomInfo | null;
  pendingInvite: LanInviteNotice | null;
  savedSessions: OnlineSavedSessionSummary[];
  savedSessionsCorruptCount?: number;
  error: string | null;
}

export interface NetPlayerPose {
  slotIndex: number;
  username: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  downed: boolean;
  escaped: boolean;
  escapeRank: number | null;
  escapeTime: number | null;
  flashlightOn: boolean;
  flashlightCharge: number;
  weapon: WeaponId;
  magAmmo?: Record<WeaponId, number>;
  activeItemType: InventoryItemType | null;
  activeSlot?: number;
  slots?: (InventorySlotItem | null)[];
  reserveAmmo?: number;
  kills: number;
}

export interface NetKeyPose {
  id: number;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  state: 'roam' | 'chase' | 'windup';
}

export interface NetMatchState {
  roomId: string;
  phase: GamePhase;
  elapsedSeconds: number;
  keysDefeated: number;
  keysRequired: number;
  securityUnlocked: boolean;
  exitUnlocked: boolean;
  currentMissionIdx: number;
  escapePhase: boolean;
  escapeKeyClaimedWorld: boolean;
  escapeKeyDrawerId?: string | null;
  escapeOrder: number[];
  wireMatched: boolean[];
  wireRightOrder?: number[];
  wireStrippedMask?: number[];
  commsBands: number[];
  commsTargets: number[];
  commsLocked?: boolean[];
  exitValves: boolean[];
  exitValvePressures?: number[];
  openedDrawerIds: string[];
  openedDrawerLoots?: { id: string; loot: SupplyType | null; lootTaken: boolean }[];
  takenDrawerIds: string[];
  collectedSupplyIds: string[];
  droppedSupplies: { id: string; type: SupplyType; x: number; z: number }[];
  players: NetPlayerPose[];
  preservedPlayers?: NetPlayerPose[];
  keys: NetKeyPose[];
}

export type LanGameAction =
  | { type: 'fire'; slotIndex: number; yaw: number; pitch: number; weapon: WeaponId }
  | { type: 'interact'; slotIndex: number }
  | { type: 'drop'; slotIndex: number }
  | { type: 'use_item'; slotIndex: number }
  | { type: 'select_slot'; slotIndex: number; itemSlot: number }
  | { type: 'swap_slot'; slotIndex: number; targetSlot: number }
  | { type: 'puzzle_wire'; slotIndex: number; leftIdx: number; rightIdx: number }
  | { type: 'puzzle_comms'; slotIndex: number; bandIdx: number; val: number }
  | { type: 'puzzle_comms_lock'; slotIndex: number; bandIdx: number }
  | { type: 'puzzle_valve'; slotIndex: number; valveIdx: number };


