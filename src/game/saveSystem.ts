import {
  GraphicsPresetId,
  InventorySlotItem,
  MISSION_SEQUENCE,
  OfflineSaveRecord,
  PlayerCount,
  SavedGameData,
  SavedPlayerSlotState,
  SupplyType,
  WEAPON_SPECS,
  WeaponId,
} from './types';

const SP_SAVE_STORAGE_KEY = 'jupiter2011_sp_save_v1';
const OFFLINE_SAVES_STORAGE_KEY = 'jupiter2011_offline_saves_v2';

export interface SavedGameSummary {
  saveId: string;
  saveName: string;
  savedAt: number;
  elapsedSeconds: number;
  playerCount: PlayerCount;
  sectorName: string;
  missionLabel: string;
  hp: number;
  keysDefeated: number;
  keysRequired: number;
}

export interface OfflineSavesLoadResult {
  saves: OfflineSaveRecord[];
  corruptCount: number;
  error: string | null;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function sanitizeSlots(raw: unknown): (InventorySlotItem | null)[] | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const result: (InventorySlotItem | null)[] = [];
  for (const item of raw) {
    if (item === null) {
      result.push(null);
      continue;
    }
    if (!item || typeof item !== 'object') return null;
    const obj = item as Partial<InventorySlotItem>;
    if (
      obj.type !== 'gun' &&
      obj.type !== 'flashlight' &&
      obj.type !== 'bandage' &&
      obj.type !== 'medkit' &&
      obj.type !== 'escape_key'
    ) {
      return null;
    }
    if (!isFiniteNum(obj.count) || obj.count < 1 || obj.count > 64) return null;
    result.push({ type: obj.type, count: Math.floor(obj.count) });
  }
  return result;
}

function isValidWeapon(w: unknown): w is WeaponId {
  return w === 'pistol' || w === 'rifle' || w === 'smg';
}

function sanitizeSavedPlayer(raw: unknown, expectedIdx: number): SavedPlayerSlotState | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<SavedPlayerSlotState>;
  if (!isFiniteNum(p.x) || !isFiniteNum(p.z)) return null;
  const slots = sanitizeSlots(p.slots);
  if (!slots) return null;

  const weapon: WeaponId = isValidWeapon(p.weapon) ? p.weapon : 'pistol';
  const magRaw = (p.magAmmo ?? {}) as Partial<Record<WeaponId, number>>;
  const magAmmo: Record<WeaponId, number> = {
    pistol: isFiniteNum(magRaw.pistol) ? Math.max(0, Math.floor(magRaw.pistol)) : WEAPON_SPECS.pistol.magSize,
    rifle: isFiniteNum(magRaw.rifle) ? Math.max(0, Math.floor(magRaw.rifle)) : WEAPON_SPECS.rifle.magSize,
    smg: isFiniteNum(magRaw.smg) ? Math.max(0, Math.floor(magRaw.smg)) : WEAPON_SPECS.smg.magSize,
  };

  const slotIndex = isFiniteNum(p.slotIndex) ? Math.max(0, Math.min(3, Math.floor(p.slotIndex))) : expectedIdx;
  const activeSlot = isFiniteNum(p.activeSlot) ? Math.max(0, Math.min(2, Math.floor(p.activeSlot))) : 0;

  return {
    slotIndex,
    label: typeof p.label === 'string' && p.label.trim() ? p.label.trim().slice(0, 18) : `P${slotIndex + 1}`,
    x: p.x,
    y: isFiniteNum(p.y) ? p.y : 0,
    z: p.z,
    yaw: isFiniteNum(p.yaw) ? p.yaw : 0,
    pitch: isFiniteNum(p.pitch) ? Math.max(-1.2, Math.min(1.2, p.pitch)) : 0,
    hp: isFiniteNum(p.hp) ? Math.max(0, Math.min(100, p.hp)) : 100,
    downed: Boolean(p.downed),
    escaped: Boolean(p.escaped),
    escapeRank: isFiniteNum(p.escapeRank) ? p.escapeRank : null,
    escapeTime: isFiniteNum(p.escapeTime) ? p.escapeTime : null,
    flashlightOn: Boolean(p.flashlightOn),
    flashlightCharge: isFiniteNum(p.flashlightCharge) ? Math.max(0, Math.min(100, p.flashlightCharge)) : 100,
    weapon,
    magAmmo,
    reserveAmmo: isFiniteNum(p.reserveAmmo) ? Math.max(0, Math.floor(p.reserveAmmo)) : 0,
    slots,
    activeSlot,
    kills: isFiniteNum(p.kills) ? Math.max(0, Math.floor(p.kills)) : 0,
    sectorName: typeof p.sectorName === 'string' && p.sectorName ? p.sectorName : 'CENTRAL OPERATIONS',
  };
}

function isValidSupplyType(v: unknown): v is SupplyType {
  return (
    v === 'flashlight' ||
    v === 'bandage' ||
    v === 'medkit' ||
    v === 'ammo_pickup' ||
    v === 'shared_ammo' ||
    v === 'battery' ||
    v === 'escape_key'
  );
}

function isValidOfflineSaveRecord(raw: unknown): raw is OfflineSaveRecord {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<OfflineSaveRecord>;
  if (s.version !== 2) return false;
  if (typeof s.saveId !== 'string' || !s.saveId.trim()) return false;
  if (s.playerCount !== 1 && s.playerCount !== 2 && s.playerCount !== 3 && s.playerCount !== 4) {
    return false;
  }
  if (!isFiniteNum(s.savedAt) || !isFiniteNum(s.elapsedSeconds)) return false;
  if (!isFiniteNum(s.currentMissionIdx) || s.currentMissionIdx < 0 || s.currentMissionIdx > MISSION_SEQUENCE.length) {
    return false;
  }
  if (!Array.isArray(s.players) || s.players.length !== s.playerCount) return false;
  for (let i = 0; i < s.players.length; i++) {
    if (!sanitizeSavedPlayer(s.players[i], i)) return false;
  }
  if (!Array.isArray(s.activeKeys) || !Array.isArray(s.openedDrawers) || !Array.isArray(s.collectedSupplyIds) || !Array.isArray(s.droppedSupplies)) {
    return false;
  }
  for (const ds of s.droppedSupplies) {
    if (!ds || !isValidSupplyType(ds.type) || !isFiniteNum(ds.x) || !isFiniteNum(ds.z)) {
      return false;
    }
  }
  return true;
}

function isValidLegacyV1Shape(raw: unknown): raw is SavedGameData {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<SavedGameData>;
  if (s.version !== 1) return false;
  if (!s.player || !isFiniteNum(s.player.x) || !isFiniteNum(s.player.z)) return false;
  if (!sanitizeSlots(s.player.slots)) return false;
  if (!isFiniteNum(s.currentMissionIdx)) return false;
  if (!Array.isArray(s.activeKeys)) return false;
  if (!Array.isArray(s.openedDrawers)) return false;
  if (!Array.isArray(s.collectedSupplyIds)) return false;
  if (!Array.isArray(s.droppedSupplies)) return false;
  return true;
}

export function getMissionLabelForSave(currentMissionIdx: number, escapePhase: boolean): string {
  if (escapePhase) return 'ESCAPE PHASE';
  const def = MISSION_SEQUENCE[currentMissionIdx];
  return def ? def.shortTitle : 'MISSION ACTIVE';
}

function convertV1ToV2(v1: SavedGameData): OfflineSaveRecord {
  const player = sanitizeSavedPlayer(
    { ...v1.player, slotIndex: 0, label: 'P1', escapeRank: null, escapeTime: null },
    0
  )!;
  const missionLabel = getMissionLabelForSave(v1.currentMissionIdx, v1.escapePhase);
  return {
    version: 2,
    saveId: 'offline_1p_legacy',
    saveName: '1P Solo Run',
    savedAt: v1.savedAt || Date.now(),
    playerCount: 1,
    elapsedSeconds: v1.elapsedSeconds,
    keysDefeated: v1.keysDefeated,
    keysRequired: v1.keysRequired,
    securityUnlocked: v1.securityUnlocked,
    exitUnlocked: v1.exitUnlocked,
    currentMissionIdx: v1.currentMissionIdx,
    escapePhase: v1.escapePhase,
    escapeKeyClaimedWorld: v1.escapeKeyClaimedWorld,
    escapeOrder: [],
    wireMatched: v1.wireMatched,
    wireRightOrder: v1.wireRightOrder,
    commsBands: v1.commsBands,
    commsTargets: v1.commsTargets,
    exitValves: v1.exitValves,
    openedDrawers: v1.openedDrawers,
    collectedSupplyIds: v1.collectedSupplyIds,
    droppedSupplies: v1.droppedSupplies,
    players: [player],
    activeKeys: v1.activeKeys,
    summary: {
      sectorName: player.sectorName,
      missionLabel,
      playersSummary: `P1 ${Math.round(player.hp)} HP`,
    },
  };
}

export function loadOfflineSaves(): OfflineSavesLoadResult {
  if (typeof window === 'undefined') {
    return { saves: [], corruptCount: 0, error: null };
  }

  let saves: OfflineSaveRecord[] = [];
  let corruptCount = 0;
  let error: string | null = null;

  try {
    const rawV2 = window.localStorage.getItem(OFFLINE_SAVES_STORAGE_KEY);
    if (rawV2 !== null) {
      const parsed = JSON.parse(rawV2) as unknown;
      if (!Array.isArray(parsed)) {
        corruptCount += 1;
        error = 'Offline save index was corrupted and quarantined.';
      } else {
        for (const item of parsed) {
          if (isValidOfflineSaveRecord(item)) {
            saves.push(item);
          } else {
            corruptCount += 1;
          }
        }
        if (corruptCount > 0 && !error) {
          error = `${corruptCount} corrupted offline save slot${corruptCount === 1 ? '' : 's'} detected.`;
        }
      }
    }
  } catch {
    corruptCount += 1;
    error = 'Offline save storage contained malformed JSON.';
  }

  // Migrate legacy v1 1P save seamlessly if present
  try {
    const rawV1 = window.localStorage.getItem(SP_SAVE_STORAGE_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as unknown;
      if (isValidLegacyV1Shape(parsedV1)) {
        const migrated = convertV1ToV2(parsedV1);
        const alreadyHas = saves.some((s) => s.saveId === migrated.saveId);
        if (!alreadyHas) {
          saves.push(migrated);
          if (corruptCount === 0) {
            window.localStorage.setItem(OFFLINE_SAVES_STORAGE_KEY, JSON.stringify(saves));
          }
        }
      } else {
        corruptCount += 1;
        if (!error) error = 'Legacy saved run data was corrupted.';
      }
    }
  } catch {
    corruptCount += 1;
    if (!error) error = 'Legacy saved run data could not be parsed.';
  }

  saves = saves
    .map((s) => {
      const cleanedPlayers: SavedPlayerSlotState[] = [];
      for (let i = 0; i < s.players.length; i++) {
        const clean = sanitizeSavedPlayer(s.players[i], i);
        if (!clean) return null;
        cleanedPlayers.push(clean);
      }
      return {
        ...s,
        players: cleanedPlayers,
      };
    })
    .filter((s): s is OfflineSaveRecord => s !== null)
    .sort((a, b) => b.savedAt - a.savedAt);

  return { saves, corruptCount, error };
}

export function upsertOfflineSave(record: OfflineSaveRecord): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const { saves } = loadOfflineSaves();
    const filtered = saves.filter((s) => s.saveId !== record.saveId);
    const next = [record, ...filtered].slice(0, 12);
    window.localStorage.setItem(OFFLINE_SAVES_STORAGE_KEY, JSON.stringify(next));
    // Keep v1 key clean when superseded so deleted saves don't resurrect
    if (record.saveId === 'offline_1p_legacy') {
      window.localStorage.removeItem(SP_SAVE_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

export function deleteOfflineSave(saveId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const { saves } = loadOfflineSaves();
    const next = saves.filter((s) => s.saveId !== saveId);
    window.localStorage.setItem(OFFLINE_SAVES_STORAGE_KEY, JSON.stringify(next));
    if (saveId === 'offline_1p_legacy' || next.length === 0) {
      window.localStorage.removeItem(SP_SAVE_STORAGE_KEY);
    }
  } catch {
    // ignore storage access errors
  }
}

export function clearCorruptedOfflineSaves(): void {
  if (typeof window === 'undefined') return;
  try {
    const { saves } = loadOfflineSaves();
    window.localStorage.setItem(OFFLINE_SAVES_STORAGE_KEY, JSON.stringify(saves));
    window.localStorage.removeItem(SP_SAVE_STORAGE_KEY);
  } catch {
    // ignore storage access errors
  }
}

export function buildOfflineSaveSummary(save: OfflineSaveRecord): SavedGameSummary {
  const lead = save.players[0];
  return {
    saveId: save.saveId,
    saveName: save.saveName,
    savedAt: save.savedAt,
    elapsedSeconds: save.elapsedSeconds,
    playerCount: save.playerCount,
    sectorName: save.summary?.sectorName || lead?.sectorName || 'DECK-04',
    missionLabel:
      save.summary?.missionLabel || getMissionLabelForSave(save.currentMissionIdx, save.escapePhase),
    hp: Math.max(0, Math.round(lead?.hp ?? 0)),
    keysDefeated: save.keysDefeated,
    keysRequired: save.keysRequired,
  };
}

// =========================================================================
// LEGACY COMPATIBLE HELPERS (for seamless v1/v2 callers)
// =========================================================================

export function loadSavedGame(): OfflineSaveRecord | null {
  const { saves } = loadOfflineSaves();
  return saves[0] ?? null;
}

export function hasSavedGame(): boolean {
  return loadOfflineSaves().saves.length > 0;
}

export function saveGameState(data: SavedGameData | OfflineSaveRecord): boolean {
  if (data.version === 2) {
    return upsertOfflineSave(data);
  }
  return upsertOfflineSave(convertV1ToV2(data));
}

export function clearSavedGame(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SP_SAVE_STORAGE_KEY);
    window.localStorage.removeItem(OFFLINE_SAVES_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function getSavedGameSummary(): SavedGameSummary | null {
  const latest = loadSavedGame();
  return latest ? buildOfflineSaveSummary(latest) : null;
}

export function getPresetSafeValue(preset: unknown): GraphicsPresetId {
  return preset === 'low' || preset === 'medium' || preset === 'high' ? preset : 'medium';
}
