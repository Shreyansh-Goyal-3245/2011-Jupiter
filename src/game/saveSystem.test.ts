import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
} from 'vitest';
import {
  loadOfflineSaves,
  upsertOfflineSave,
  deleteOfflineSave,
  clearCorruptedOfflineSaves,
  getMissionLabelForSave,
  buildOfflineSaveSummary,
  saveGameState,
  loadSavedGame,
} from './saveSystem';
import {
  MISSION_SEQUENCE,
  type OfflineSaveRecord,
  type SavedGameData,
} from './types';

const OFFLINE_SAVES_KEY = 'jupiter2011_offline_saves_v2';
const SP_SAVE_KEY = 'jupiter2011_sp_save_v1';

function mockLocalStorage() {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
    get store() {
      return store;
    },
    set store(v: Record<string, string>) {
      store = v;
    },
  };
}

let mockLS: ReturnType<typeof mockLocalStorage>;

beforeEach(() => {
  mockLS = mockLocalStorage();
  vi.stubGlobal('localStorage', mockLS);
  vi.stubGlobal('window', { localStorage: mockLS });
});

const makePlayer = (overrides: Partial<OfflineSaveRecord['players'][number]> = {}): OfflineSaveRecord['players'][number] => ({
  slotIndex: 0,
  label: 'P1',
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  hp: 100,
  downed: false,
  escaped: false,
  escapeRank: null,
  escapeTime: null,
  flashlightOn: false,
  flashlightCharge: 100,
  weapon: 'pistol',
  magAmmo: { pistol: 10, rifle: 20, smg: 32 },
  reserveAmmo: 0,
  slots: [{ type: 'gun', count: 1 }, null, null],
  activeSlot: 0,
  kills: 0,
  sectorName: 'CENTRAL OPERATIONS',
  ...overrides,
});

const makeSave = (overrides: Partial<OfflineSaveRecord> = {}): OfflineSaveRecord => ({
  version: 2,
  saveId: 'test_save_1',
  saveName: 'Test Save',
  savedAt: Date.now(),
  playerCount: 1,
  elapsedSeconds: 100,
  keysDefeated: 0,
  keysRequired: 3,
  securityUnlocked: false,
  exitUnlocked: false,
  currentMissionIdx: 0,
  escapePhase: false,
  escapeKeyClaimedWorld: false,
  escapeKeyDrawerId: null,
  escapeOrder: [],
  wireMatched: [false, false, false, false, false],
  wireRightOrder: [0, 1, 2, 3, 4],
  wireStrippedMask: [1, 2, 4],
  commsBands: [16, 84, 30, 74],
  commsTargets: [72, 26, 64, 42],
  commsLocked: [false, false, false, false],
  exitValves: [false, false, false, false, false, false],
  exitValvePressures: [360, 120, 600, 240, 720, 480],
  openedDrawers: [],
  collectedSupplyIds: [],
  droppedSupplies: [],
  players: [makePlayer()],
  activeKeys: [],
  settingsSnapshot: { graphicsPreset: 'medium', fov: 76 },
  summary: {
    sectorName: 'CENTRAL OPERATIONS',
    missionLabel: 'ELECTRICAL PANEL',
    playersSummary: 'P1 100 HP',
  },
  ...overrides,
});

describe('saveSystem', () => {
  describe('getMissionLabelForSave', () => {
    it('returns escape phase label when escapePhase is true', () => {
      expect(getMissionLabelForSave(3, true)).toBe('ESCAPE PHASE');
    });

    it('returns mission short title for valid index', () => {
      expect(getMissionLabelForSave(0, false)).toBe('ELECTRICAL PANEL');
      expect(getMissionLabelForSave(1, false)).toBe('RESTORE COMMS');
      expect(getMissionLabelForSave(2, false)).toBe('REPAIR EXIT LOCK');
    });

    it('returns fallback for out of range index', () => {
      expect(getMissionLabelForSave(99, false)).toBe('MISSION ACTIVE');
    });
  });

  describe('loadOfflineSaves', () => {
    it('returns empty when no saves exist', () => {
      mockLS.store = {};
      const result = loadOfflineSaves();
      expect(result.saves).toEqual([]);
      expect(result.corruptCount).toBe(0);
      expect(result.error).toBeNull();
    });

    it('loads valid saves sorted by savedAt desc', () => {
      const now = Date.now();
      const save1 = makeSave({ saveId: 'save_1', savedAt: now - 1000 });
      const save2 = makeSave({ saveId: 'save_2', savedAt: now });
      mockLS.store = { [OFFLINE_SAVES_KEY]: JSON.stringify([save1, save2]) };
      const result = loadOfflineSaves();
      expect(result.saves.length).toBe(2);
      expect(result.saves[0].saveId).toBe('save_2');
      expect(result.saves[1].saveId).toBe('save_1');
    });

    it('quarantines corrupt records', () => {
      const valid = makeSave();
      mockLS.store = { [OFFLINE_SAVES_KEY]: JSON.stringify([valid, { garbage: true }]) };
      const result = loadOfflineSaves();
      expect(result.saves.length).toBe(1);
      expect(result.corruptCount).toBe(1);
    });

    it('migrates legacy v1 save when no v2 saves exist', () => {
      const v1: SavedGameData = {
        version: 1,
        savedAt: Date.now(),
        elapsedSeconds: 30,
        keysDefeated: 0,
        keysRequired: 3,
        securityUnlocked: false,
        exitUnlocked: false,
        currentMissionIdx: 0,
        escapePhase: false,
        escapeKeyClaimedWorld: false,
        wireMatched: [false, false, false, false, false],
        wireRightOrder: [0, 1, 2, 3, 4],
        commsBands: [16, 84, 30, 74],
        commsTargets: [72, 26, 64, 42],
        exitValves: [false, false, false, false, false, false],
        openedDrawers: [],
        collectedSupplyIds: [],
        droppedSupplies: [],
        player: {
          x: 0, y: 0, z: 0, yaw: 0, pitch: 0,
          hp: 100, downed: false, escaped: false,
          flashlightOn: false, flashlightCharge: 100,
          weapon: 'pistol',
          magAmmo: { pistol: 10, rifle: 20, smg: 32 },
          reserveAmmo: 0,
          slots: [{ type: 'gun', count: 1 }, null, null],
          activeSlot: 0,
          kills: 0,
          sectorName: 'CENTRAL OPERATIONS',
        },
        activeKeys: [],
      };
      mockLS.store = { [SP_SAVE_KEY]: JSON.stringify(v1) };
      const result = loadOfflineSaves();
      expect(result.saves.length).toBe(1);
      expect(result.saves[0].version).toBe(2);
      expect(result.saves[0].saveId).toBe('offline_1p_legacy');
    });

    it('handles malformed JSON gracefully', () => {
      mockLS.store = { [OFFLINE_SAVES_KEY]: 'not valid json' };
      const result = loadOfflineSaves();
      expect(result.saves).toEqual([]);
      expect(result.corruptCount).toBe(1);
      expect(result.error).toContain('malformed');
    });

    it('does not duplicate legacy migration on repeated loads', () => {
      const v1: SavedGameData = {
        version: 1,
        savedAt: Date.now(),
        elapsedSeconds: 30,
        keysDefeated: 0,
        keysRequired: 3,
        securityUnlocked: false,
        exitUnlocked: false,
        currentMissionIdx: 0,
        escapePhase: false,
        escapeKeyClaimedWorld: false,
        wireMatched: [false, false, false, false, false],
        wireRightOrder: [0, 1, 2, 3, 4],
        commsBands: [16, 84, 30, 74],
        commsTargets: [72, 26, 64, 42],
        exitValves: [false, false, false, false, false, false],
        openedDrawers: [],
        collectedSupplyIds: [],
        droppedSupplies: [],
        player: {
          x: 0, y: 0, z: 0, yaw: 0, pitch: 0,
          hp: 100, downed: false, escaped: false,
          flashlightOn: false, flashlightCharge: 100,
          weapon: 'pistol',
          magAmmo: { pistol: 10, rifle: 20, smg: 32 },
          reserveAmmo: 0,
          slots: [{ type: 'gun', count: 1 }, null, null],
          activeSlot: 0,
          kills: 0,
          sectorName: 'CENTRAL OPERATIONS',
        },
        activeKeys: [],
      };
      mockLS.store = { [SP_SAVE_KEY]: JSON.stringify(v1) };
      loadOfflineSaves();
      loadOfflineSaves();
      const result = loadOfflineSaves();
      expect(result.saves.length).toBe(1);
    });
  });

  describe('upsertOfflineSave', () => {
    it('inserts a new save', () => {
      mockLS.store = {};
      const save = makeSave();
      const ok = upsertOfflineSave(save);
      expect(ok).toBe(true);
      const stored = JSON.parse(mockLS.store[OFFLINE_SAVES_KEY]);
      expect(stored[0].saveId).toBe('test_save_1');
    });

    it('replaces existing save by saveId', () => {
      const existing = makeSave({ saveId: 'test_save_1', saveName: 'Old' });
      const updated = makeSave({ saveId: 'test_save_1', saveName: 'New' });
      mockLS.store = { [OFFLINE_SAVES_KEY]: JSON.stringify([existing]) };
      const ok = upsertOfflineSave(updated);
      expect(ok).toBe(true);
      const stored = JSON.parse(mockLS.store[OFFLINE_SAVES_KEY]);
      expect(stored.length).toBe(1);
      expect(stored[0].saveName).toBe('New');
    });

    it('limits to 12 saves', () => {
      mockLS.store = {};
      for (let i = 0; i < 15; i++) {
        upsertOfflineSave(makeSave({ saveId: `save_${i}` }));
      }
      const stored = JSON.parse(mockLS.store[OFFLINE_SAVES_KEY]);
      expect(stored.length).toBe(12);
    });
  });

  describe('deleteOfflineSave', () => {
    it('removes a save by id', () => {
      const save1 = makeSave({ saveId: 'save_1' });
      const save2 = makeSave({ saveId: 'save_2' });
      mockLS.store = { [OFFLINE_SAVES_KEY]: JSON.stringify([save1, save2]) };
      deleteOfflineSave('save_1');
      const stored = JSON.parse(mockLS.store[OFFLINE_SAVES_KEY]);
      expect(stored.length).toBe(1);
      expect(stored[0].saveId).toBe('save_2');
    });
  });

  describe('clearCorruptedOfflineSaves', () => {
    it('removes corrupt records and keeps valid ones', () => {
      const valid = makeSave();
      mockLS.store = { [OFFLINE_SAVES_KEY]: JSON.stringify([valid, { bad: true }]) };
      clearCorruptedOfflineSaves();
      const stored = JSON.parse(mockLS.store[OFFLINE_SAVES_KEY]);
      expect(stored.length).toBe(1);
      expect(stored[0].saveId).toBe(valid.saveId);
    });
  });

  describe('saveGameState with legacy v1', () => {
    it('converts v1 to v2 and upserts', () => {
      mockLS.store = {};
      const v1: SavedGameData = {
        version: 1,
        savedAt: Date.now(),
        elapsedSeconds: 50,
        keysDefeated: 1,
        keysRequired: 3,
        securityUnlocked: true,
        exitUnlocked: false,
        currentMissionIdx: 1,
        escapePhase: false,
        escapeKeyClaimedWorld: false,
        wireMatched: [true, false, false, false, false],
        wireRightOrder: [0, 1, 2, 3, 4],
        commsBands: [16, 84, 30, 74],
        commsTargets: [72, 26, 64, 42],
        exitValves: [true, false, false, false, false, false],
        openedDrawers: [],
        collectedSupplyIds: [],
        droppedSupplies: [],
        player: {
          x: 10, y: 0, z: 20, yaw: 0, pitch: 0,
          hp: 80, downed: false, escaped: false,
          flashlightOn: true, flashlightCharge: 50,
          weapon: 'rifle',
          magAmmo: { pistol: 5, rifle: 15, smg: 32 },
          reserveAmmo: 10,
          slots: [{ type: 'flashlight', count: 1 }, null, null],
          activeSlot: 0,
          kills: 2,
          sectorName: 'REACTOR CORE',
        },
        activeKeys: [],
      };
      const ok = saveGameState(v1);
      expect(ok).toBe(true);
      const result = loadOfflineSaves();
      expect(result.saves.length).toBe(1);
      expect(result.saves[0].version).toBe(2);
      expect(result.saves[0].saveId).toBe('offline_1p_legacy');
      expect(result.saves[0].playerCount).toBe(1);
      expect(result.saves[0].players[0].hp).toBe(80);
      expect(result.saves[0].players[0].weapon).toBe('rifle');
      expect(result.saves[0].currentMissionIdx).toBe(1);
    });
  });

  describe('buildOfflineSaveSummary', () => {
    it('builds summary from save record', () => {
      const save = makeSave({ playerCount: 2, players: [makePlayer(), makePlayer({ slotIndex: 1 })] });
      const summary = buildOfflineSaveSummary(save);
      expect(summary.saveId).toBe('test_save_1');
      expect(summary.playerCount).toBe(2);
      expect(summary.missionLabel).toBe('ELECTRICAL PANEL');
    });
  });

  describe('loadSavedGame', () => {
    it('returns null when no saves', () => {
      mockLS.store = {};
      expect(loadSavedGame()).toBeNull();
    });

    it('returns latest save', () => {
      const save = makeSave({ saveName: 'Latest' });
      mockLS.store = { [OFFLINE_SAVES_KEY]: JSON.stringify([save]) };
      expect(loadSavedGame()?.saveId).toBe('test_save_1');
    });
  });
});
