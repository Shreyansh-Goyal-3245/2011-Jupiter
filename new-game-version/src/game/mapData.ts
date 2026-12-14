import { MissionId, SupplyType, WorldCollider } from './types';

export const CELL_SIZE = 3.0;
export const WALL_HEIGHT = 3.8;
export const GRID_ROWS = 44;
export const GRID_COLS = 44;

// 44x44 Asymmetric 11-Sector Spaceship Deck (132m x 132m)
// Map symbols:
//   ' ' = outer void beyond the ship hull (not walkable, NO floor or ceiling tiles rendered here)
//   '#' = solid bulkhead wall
//   'G' = North Central Operations observation viewport glass overlooking Jupiter
//   'S' = Locked Security Armory door (col: 35, row: 6) unlockable via Security Override Terminal
//   'D' = Locked Emergency Escape Blast Doors (row 37, col 34 & 35) unlockable during Escape Phase
//   'X' = Airlock Extraction Pad (cols 33..36, rows 39..40)
//   '.' = walkable interior floor
export const SHIP_MAP: string[] = [
  '                 #GGGGGGGG#                 ', // 00
  '                #..........#                ', // 01
  '               #............#               ', // 02
  '  ############ #............# ############  ', // 03
  ' #......#.....##............##.....#......# ', // 04
  ' #..##..#..#....................#..#..##..# ', // 05
  ' #......#..#...#............#......S......# ', // 06
  ' #..##..####...#............#......#......# ', // 07
  ' #.............#............#......######## ', // 08
  ' #..#..#####....................#.........# ', // 09
  ' #..#......#...#............#...####..###.# ', // 10
  ' #####.#####...#............#......#......# ', // 11
  ' #.........#####..########..#####..#.###### ', // 12
  '#..........#...#............#...#..........#', // 13
  '#..######..#...#....####....#...#...####...#', // 14
  '#......#.......#............#.......#......#', // 15
  '#..##..#####.###............###.#####..##..#', // 16
  '#..........#...#............#...#..........#', // 17
  '#..##..##..#...######..######...#..##..##..#', // 18
  '#..#....#..#........#..#........#..#....#..#', // 19
  '####.####..######...#..#...######..####.####', // 20
  ' #........#.....#..........#.....#........# ', // 21
  ' #..####..#..#..####....####..#..#..####..# ', // 22
  ' #.....#.....#................#.....#.....# ', // 23
  ' #..#..####..#..##..####..##..#..####..#..# ', // 24
  ' #..#........#..#..........#..#........#..# ', // 25
  ' #..#######..####...#..#...####..#######..# ', // 26
  ' #........#.....#...#..#...#.....#........# ', // 27
  ' #####.####.###.#..........#.###.####.##### ', // 28
  ' #........#.....#...####...#.....#........# ', // 29
  ' #..####..#####.#..........#.#####..####..# ', // 30
  ' #.....#........####....####........#.....# ', // 31
  '  ####.######.......#..#.......######.####  ', // 32
  '  #.........#..####.#..#.####..#.........#  ', // 33
  '  #.........#..#....#..#....#..#.........#  ', // 34
  '  #...###...####............####.........#  ', // 35
  '  #...###.................................# ', // 36
  '  #...###...####............######DD####### ', // 37
  '  #.........#..#............#.............# ', // 38
  '  #.........#..####......####....XXXX.....# ', // 39
  '  #.........#...............#....XXXX.....# ', // 40
  '   #######################################  ', // 41
  '                                            ', // 42
  '                                            ', // 43
];

export const SECURITY_TERMINAL_CELL = { col: 30, row: 5 };

export const EXIT_DOOR_CELLS: [number, number][] = [
  [34, 37],
  [35, 37],
];

export const EXIT_PAD_CENTER_CELL = { col: 34.5, row: 39.5 };
export const EXIT_DOOR_CENTER_CELL = { col: 34.5, row: 37 };

export interface MissionStationSpec {
  missionId: MissionId;
  col: number;
  row: number;
  offsetX: number;
  offsetZ: number;
  rotY: number;
}

export const MISSION_STATION_SPECS: MissionStationSpec[] = [
  {
    missionId: 'electrical',
    col: 4,
    row: 33,
    offsetX: 0,
    offsetZ: -0.32,
    rotY: 0,
  },
  {
    missionId: 'comms',
    col: 21,
    row: 15,
    offsetX: 0,
    offsetZ: -0.32,
    rotY: 0,
  },
  {
    missionId: 'exit_repair',
    col: 32,
    row: 33,
    offsetX: 0,
    offsetZ: -0.32,
    rotY: 0,
  },
];

export interface SectorSpec {
  id: string;
  code: string;
  name: string;
  short: string;
  color: string;
  colMin: number;
  colMax: number;
  rowMin: number;
  rowMax: number;
  labelX: number;
  labelZ: number;
}

export const MAP_ROOMS: SectorSpec[] = [
  { id: 'central_ops', code: 'A-1', name: 'CENTRAL OPERATIONS', short: 'CENTRAL OPS', color: '#2563eb', colMin: 16, colMax: 27, rowMin: 0, rowMax: 12, labelX: 21.5, labelZ: 3.8 },
  { id: 'comms', code: 'C-0', name: 'COMMUNICATIONS ROOM', short: 'COMMS', color: '#0891b2', colMin: 15, colMax: 28, rowMin: 13, rowMax: 18, labelX: 21.5, labelZ: 16.0 },
  { id: 'research', code: 'B-3', name: 'RESEARCH LABS', short: 'LABS', color: '#0d9488', colMin: 1, colMax: 15, rowMin: 3, rowMax: 11, labelX: 7.5, labelZ: 7.5 },
  { id: 'medical', code: 'A-2', name: 'MEDICAL FACILITY', short: 'MEDBAY', color: '#10b981', colMin: 0, colMax: 14, rowMin: 12, rowMax: 20, labelX: 6.5, labelZ: 16.0 },
  { id: 'security', code: 'C-1', name: 'SECURITY DEPT', short: 'SECURITY', color: '#d97706', colMin: 28, colMax: 42, rowMin: 3, rowMax: 12, labelX: 36.0, labelZ: 8.5 },
  { id: 'quarters', code: 'C-2', name: 'CREW QUARTERS', short: 'QUARTERS', color: '#4f46e5', colMin: 29, colMax: 43, rowMin: 13, rowMax: 20, labelX: 36.5, labelZ: 16.5 },
  { id: 'engineering', code: 'D-1', name: 'ENGINEERING', short: 'ENGINEERING', color: '#ea580c', colMin: 1, colMax: 14, rowMin: 21, rowMax: 31, labelX: 7.0, labelZ: 25.5 },
  { id: 'reactor', code: 'B-2', name: 'REACTOR CORE', short: 'REACTOR', color: '#06b6d4', colMin: 2, colMax: 15, rowMin: 32, rowMax: 41, labelX: 7.0, labelZ: 33.2 },
  { id: 'cargo', code: 'D-2', name: 'CARGO STORAGE', short: 'STORAGE', color: '#ca8a04', colMin: 29, colMax: 42, rowMin: 21, rowMax: 31, labelX: 36.0, labelZ: 25.5 },
  { id: 'maintenance', code: 'M-1', name: 'MAINTENANCE TUNNELS', short: 'MAINTENANCE', color: '#475569', colMin: 15, colMax: 28, rowMin: 19, rowMax: 40, labelX: 21.5, labelZ: 25.2 },
  { id: 'escape', code: 'E-1', name: 'EMERGENCY ESCAPE', short: 'ESCAPE', color: '#dc2626', colMin: 28, colMax: 41, rowMin: 32, rowMax: 41, labelX: 35.0, labelZ: 34.5 },
];

export interface DrawerPlacement {
  id: string;
  col: number;
  row: number;
  offsetX: number;
  offsetZ: number;
  rotY: number;
  loot: SupplyType | null;
}

export interface WorldSupplyPlacement {
  id: string;
  col: number;
  row: number;
  offsetX: number;
  offsetZ: number;
  loot: SupplyType;
}

export interface LightPlacement {
  col: number;
  row: number;
  color: number;
  intensity: number;
  distance: number;
  flicker?: boolean;
}

const RANDOM_LOOT_POOL: (SupplyType | null)[] = [
  'bandage', 'battery', 'ammo_pickup', 'shared_ammo', 'medkit', 'flashlight', null,
  'battery', 'ammo_pickup', null, 'bandage',
];

export function generateDrawerPlacements(): DrawerPlacement[] {
  const specs: Omit<DrawerPlacement, 'loot'>[] = [
    // Central Operations (6 drawers)
    { id: 'dr_ops_1', col: 17, row: 3, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_ops_2', col: 26, row: 3, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_ops_3', col: 16, row: 10, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_ops_4', col: 27, row: 10, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_ops_5', col: 18, row: 1, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_ops_6', col: 25, row: 1, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },

    // Communications Room (4 drawers)
    { id: 'dr_comm_1', col: 16, row: 15, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_comm_2', col: 27, row: 15, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_comm_3', col: 18, row: 17, offsetX: 0, offsetZ: 0.24, rotY: Math.PI },
    { id: 'dr_comm_4', col: 25, row: 17, offsetX: 0, offsetZ: 0.24, rotY: Math.PI },

    // Research Laboratories (5 drawers)
    { id: 'dr_lab_1', col: 2, row: 4, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_lab_2', col: 7, row: 4, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_lab_3', col: 11, row: 4, offsetX: 0, offsetZ: -0.25, rotY: 0 },
    { id: 'dr_lab_4', col: 2, row: 10, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_lab_5', col: 9, row: 10, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // Medical Facility (5 drawers)
    { id: 'dr_med_1', col: 1, row: 13, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_2', col: 1, row: 16, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_3', col: 10, row: 13, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_med_4', col: 2, row: 19, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_5', col: 10, row: 19, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },

    // Security Department & Locked Armory (6 drawers)
    { id: 'dr_sec_1', col: 29, row: 8, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sec_2', col: 33, row: 9, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sec_3', col: 41, row: 11, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_arm_1', col: 36, row: 4, offsetX: 0, offsetZ: -0.25, rotY: 0 },
    { id: 'dr_arm_2', col: 41, row: 4, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_arm_3', col: 41, row: 7, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // Crew Quarters (5 drawers)
    { id: 'dr_qtr_1', col: 33, row: 13, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_qtr_2', col: 42, row: 13, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_qtr_3', col: 42, row: 17, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_qtr_4', col: 38, row: 15, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_qtr_5', col: 41, row: 19, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },

    // Engineering Section (5 drawers)
    { id: 'dr_eng_1', col: 2, row: 22, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_eng_2', col: 2, row: 26, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_eng_3', col: 9, row: 25, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_eng_4', col: 2, row: 29, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_eng_5', col: 9, row: 29, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // Reactor Core (4 drawers)
    { id: 'dr_rea_1', col: 3, row: 33, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_rea_2', col: 11, row: 33, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_rea_3', col: 3, row: 39, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_rea_4', col: 11, row: 39, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // Cargo Storage (5 drawers)
    { id: 'dr_sto_1', col: 34, row: 23, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sto_2', col: 41, row: 23, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sto_3', col: 41, row: 27, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sto_4', col: 34, row: 30, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sto_5', col: 41, row: 30, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // Maintenance Tunnels (4 drawers)
    { id: 'dr_mnt_1', col: 20, row: 23, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_mnt_2', col: 23, row: 23, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_mnt_3', col: 16, row: 34, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_mnt_4', col: 27, row: 34, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },

    // Emergency Escape Section (3 drawers)
    { id: 'dr_esc_1', col: 34, row: 33, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_esc_2', col: 40, row: 33, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_esc_3', col: 29, row: 39, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
  ];

  const fixedLoot: Record<string, SupplyType | null> = {
    dr_ops_1: 'flashlight',
    dr_ops_2: 'bandage',
    dr_ops_3: 'ammo_pickup',
    dr_ops_5: 'battery',
    dr_comm_1: 'battery',
    dr_lab_1: 'flashlight',
    dr_lab_4: 'battery',
    dr_med_1: 'medkit',
    dr_med_2: 'flashlight',
    dr_med_5: 'bandage',
    dr_sec_1: 'ammo_pickup',
    dr_arm_1: 'shared_ammo',
    dr_arm_2: 'medkit',
    dr_arm_3: 'ammo_pickup',
    dr_qtr_2: 'flashlight',
    dr_qtr_4: 'medkit',
    dr_eng_1: 'battery',
    dr_rea_1: 'ammo_pickup',
    dr_rea_2: 'shared_ammo',
    dr_sto_2: 'flashlight',
    dr_sto_3: 'medkit',
    dr_mnt_2: 'medkit',
    dr_esc_1: 'shared_ammo',
  };

  return specs.map((s, idx) => ({
    ...s,
    loot:
      s.id in fixedLoot
        ? fixedLoot[s.id]
        : RANDOM_LOOT_POOL[(idx + Math.floor(Math.random() * RANDOM_LOOT_POOL.length)) % RANDOM_LOOT_POOL.length],
  }));
}

export const WORLD_SUPPLIES: WorldSupplyPlacement[] = [
  // Central Operations
  { id: 'ws_1', col: 19, row: 7, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_2', col: 24, row: 7, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_3', col: 21, row: 2, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_4', col: 24, row: 15, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_5', col: 19, row: 14, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  // Research Laboratories
  { id: 'ws_6', col: 5, row: 4, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_7', col: 12, row: 4, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_8', col: 3, row: 10, offsetX: 0, offsetZ: 0, loot: 'battery' },
  // Medical Facility
  { id: 'ws_9', col: 4, row: 15, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_10', col: 9, row: 13, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_11', col: 2, row: 19, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  // Security & Armory Vault
  { id: 'ws_12', col: 33, row: 4, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_13', col: 39, row: 6, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_14', col: 40, row: 4, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_15', col: 36, row: 13, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_16', col: 40, row: 15, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_17', col: 36, row: 19, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  // Crew Quarters
  { id: 'ws_18', col: 5, row: 23, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_19', col: 7, row: 27, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  // Engineering Section
  { id: 'ws_20', col: 10, row: 37, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_21', col: 5, row: 39, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  // Maintenance Tunnels
  { id: 'ws_22', col: 21, row: 23, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_23', col: 20, row: 28, offsetX: 0, offsetZ: 0, loot: 'battery' },
  // Cargo Storage
  { id: 'ws_24', col: 37, row: 25, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_25', col: 36, row: 29, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  // Emergency Escape Staging
  { id: 'ws_26', col: 38, row: 33, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
];

export const EMERGENCY_LIGHTS: LightPlacement[] = [
  { col: 21, row: 8, color: 0x38bdf8, intensity: 3.8, distance: 15 },
  { col: 21, row: 2, color: 0x60a5fa, intensity: 3.4, distance: 14 },
  { col: 21, row: 15, color: 0x06b6d4, intensity: 3.2, distance: 13 },
  { col: 6, row: 6, color: 0x2dd4bf, intensity: 2.8, distance: 12 },
  { col: 12, row: 8, color: 0x38bdf8, intensity: 2.2, distance: 10, flicker: true },
  { col: 5, row: 15, color: 0x2dd4bf, intensity: 3.0, distance: 12, flicker: true },
  { col: 10, row: 15, color: 0xef4444, intensity: 2.0, distance: 9, flicker: true },
  { col: 30, row: 8, color: 0xf59e0b, intensity: 2.6, distance: 11 },
  { col: 39, row: 6, color: 0xef4444, intensity: 2.6, distance: 10, flicker: true },
  { col: 36, row: 15, color: 0x93c5fd, intensity: 2.6, distance: 12 },
  { col: 40, row: 17, color: 0x38bdf8, intensity: 2.1, distance: 10, flicker: true },
  { col: 6, row: 25, color: 0xf97316, intensity: 2.6, distance: 12, flicker: true },
  { col: 7, row: 36, color: 0x22d3ee, intensity: 4.4, distance: 16 },
  { col: 21, row: 23, color: 0xd97706, intensity: 2.0, distance: 10, flicker: true },
  { col: 21, row: 36, color: 0xef4444, intensity: 2.0, distance: 10, flicker: true },
  { col: 37, row: 25, color: 0xf59e0b, intensity: 2.5, distance: 12, flicker: true },
  { col: 34, row: 34, color: 0xef4444, intensity: 3.4, distance: 13, flicker: true },
];

export const PLAYER_SPAWNS: { col: number; row: number; yaw: number }[] = [
  { col: 19, row: 10, yaw: 0 },
  { col: 24, row: 10, yaw: 0 },
  { col: 19, row: 11, yaw: 0 },
  { col: 24, row: 11, yaw: 0 },
];

export const KEY_SPAWN_CELLS: { col: number; row: number }[] = [
  { col: 5, row: 8 },
  { col: 12, row: 5 },
  { col: 30, row: 8 },
  { col: 6, row: 17 },
  { col: 36, row: 17 },
  { col: 40, row: 13 },
  { col: 5, row: 25 },
  { col: 7, row: 29 },
  { col: 20, row: 25 },
  { col: 23, row: 28 },
  { col: 36, row: 25 },
  { col: 39, row: 27 },
  { col: 11, row: 35 },
  { col: 11, row: 39 },
  { col: 24, row: 36 },
  { col: 34, row: 34 },
];

export const REACTOR_CORE_CELL = { col: 7, row: 36 };
export const HOLO_TABLE_CELL = { col: 21.5, row: 8.5 };

export function cellToWorld(col: number, row: number): { x: number; z: number } {
  return {
    x: (col - GRID_COLS / 2 + 0.5) * CELL_SIZE,
    z: (row - GRID_ROWS / 2 + 0.5) * CELL_SIZE,
  };
}

export function worldToCell(x: number, z: number): { col: number; row: number } {
  return {
    col: Math.floor(x / CELL_SIZE + GRID_COLS / 2),
    row: Math.floor(z / CELL_SIZE + GRID_ROWS / 2),
  };
}

export function isWallCell(
  col: number,
  row: number,
  exitUnlocked: boolean,
  securityUnlocked = false
): boolean {
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return true;
  const ch = SHIP_MAP[row][col];
  if (ch === '#' || ch === 'G') return true;
  if (ch === 'D' && !exitUnlocked) return true;
  if (ch === 'S' && !securityUnlocked) return true;
  return false;
}

export function isVoidCell(col: number, row: number): boolean {
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return true;
  return SHIP_MAP[row][col] === ' ';
}

export function isExitZone(x: number, z: number): boolean {
  const { col, row } = worldToCell(x, z);
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return false;
  return SHIP_MAP[row][col] === 'X';
}

export function resolveCircleGridCollision(
  x: number,
  z: number,
  radius: number,
  exitUnlocked: boolean,
  securityUnlocked: boolean,
  propColliders?: WorldCollider[]
): { x: number; z: number } {
  let nx = x;
  let nz = z;
  const { col, row } = worldToCell(nx, nz);

  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) {
      if (!isWallCell(c, r, exitUnlocked, securityUnlocked)) continue;

      const center = cellToWorld(c, r);
      const half = CELL_SIZE * 0.5;
      const minX = center.x - half;
      const maxX = center.x + half;
      const minZ = center.z - half;
      const maxZ = center.z + half;

      const closestX = Math.max(minX, Math.min(nx, maxX));
      const closestZ = Math.max(minZ, Math.min(nz, maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(nx - minX);
          const penRight = Math.abs(maxX - nx);
          const penTop = Math.abs(nz - minZ);
          const penBottom = Math.abs(maxZ - nz);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) nx = minX - radius;
          else if (minPen === penRight) nx = maxX + radius;
          else if (minPen === penTop) nz = minZ - radius;
          else nz = maxZ + radius;
        }
      }
    }
  }

  if (propColliders) {
    for (let i = 0; i < propColliders.length; i++) {
      const p = propColliders[i];
      if (p.type === 'obb') {
        const halfW = p.halfW ?? 0.4;
        const halfD = p.halfD ?? 0.4;
        const yaw = p.yaw ?? 0;
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);

        const dx = nx - p.x;
        const dz = nz - p.z;
        // Quick bounding check before trig local projection
        const maxBound = Math.hypot(halfW, halfD) + radius;
        if (dx * dx + dz * dz > maxBound * maxBound) continue;

        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;

        const clx = Math.max(-halfW, Math.min(lx, halfW));
        const clz = Math.max(-halfD, Math.min(lz, halfD));
        const dlx = lx - clx;
        const dlz = lz - clz;
        const distSq = dlx * dlx + dlz * dlz;

        if (distSq < radius * radius) {
          let plx = 0;
          let plz = 0;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = radius - dist;
            plx = (dlx / dist) * push;
            plz = (dlz / dist) * push;
          } else {
            const penX = halfW - Math.abs(lx);
            const penZ = halfD - Math.abs(lz);
            if (penX < penZ) {
              plx = (lx >= 0 ? 1 : -1) * (penX + radius);
            } else {
              plz = (lz >= 0 ? 1 : -1) * (penZ + radius);
            }
          }
          nx += plx * cos + plz * sin;
          nz += -plx * sin + plz * cos;
        }
      } else {
        const pr = p.r ?? 0.35;
        const dx = nx - p.x;
        const dz = nz - p.z;
        const minD = radius + pr;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          if (d > 0.0001) {
            const push = minD - d;
            nx += (dx / d) * push;
            nz += (dz / d) * push;
          } else {
            nx += minD;
          }
        }
      }
    }
  }

  return { x: nx, z: nz };
}

export function raycastGridDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  exitUnlocked: boolean,
  securityUnlocked: boolean,
  propColliders?: WorldCollider[]
): number {
  let limit = maxDist;

  if (dy < -0.0001 && oy > 0.01) {
    const tFloor = (0 - oy) / dy;
    if (tFloor > 0 && tFloor < limit) limit = tFloor;
  } else if (dy > 0.0001 && oy < WALL_HEIGHT - 0.01) {
    const tCeil = (WALL_HEIGHT - oy) / dy;
    if (tCeil > 0 && tCeil < limit) limit = tCeil;
  }

  if (propColliders) {
    for (let i = 0; i < propColliders.length; i++) {
      const p = propColliders[i];
      const maxY = p.maxY ?? 1.25;
      if (oy > maxY && dy >= 0) continue;

      if (p.type === 'obb') {
        const halfW = p.halfW ?? 0.4;
        const halfD = p.halfD ?? 0.4;
        const yaw = p.yaw ?? 0;
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);

        const rx = ox - p.x;
        const rz = oz - p.z;
        const lox = rx * cos - rz * sin;
        const loz = rx * sin + rz * cos;
        const ldx = dx * cos - dz * sin;
        const ldz = dx * sin + dz * cos;

        let tMin = 0.04;
        let tMax = limit;

        if (Math.abs(ldx) < 1e-7) {
          if (lox < -halfW || lox > halfW) continue;
        } else {
          let t1 = (-halfW - lox) / ldx;
          let t2 = (halfW - lox) / ldx;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) continue;
        }

        if (Math.abs(dy) < 1e-7) {
          if (oy < 0 || oy > maxY) continue;
        } else {
          let t1 = (0 - oy) / dy;
          let t2 = (maxY - oy) / dy;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) continue;
        }

        if (Math.abs(ldz) < 1e-7) {
          if (loz < -halfD || loz > halfD) continue;
        } else {
          let t1 = (-halfD - loz) / ldz;
          let t2 = (halfD - loz) / ldz;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) continue;
        }

        if (tMin > 0.04 && tMin < limit) {
          limit = tMin;
        }
      } else {
        const pr = p.r ?? 0.35;
        const rx = ox - p.x;
        const rz = oz - p.z;
        const a = dx * dx + dz * dz;
        if (a < 1e-7) continue;
        const b = 2 * (rx * dx + rz * dz);
        const c = rx * rx + rz * rz - pr * pr;
        const disc = b * b - 4 * a * c;
        if (disc < 0) continue;
        const sqrtD = Math.sqrt(disc);
        const tHit = (-b - sqrtD) / (2 * a);
        if (tHit > 0.04 && tHit < limit) {
          const hitY = oy + dy * tHit;
          if (hitY >= 0 && hitY <= maxY) {
            limit = tHit;
          }
        }
      }
    }
  }

  const hLen = Math.hypot(dx, dz);
  if (hLen < 0.0001) return limit;

  const gx = ox / CELL_SIZE + GRID_COLS / 2;
  const gz = oz / CELL_SIZE + GRID_ROWS / 2;
  const rdx = dx / CELL_SIZE;
  const rdz = dz / CELL_SIZE;

  let mapX = Math.floor(gx);
  let mapZ = Math.floor(gz);

  const deltaDistX = Math.abs(rdx) < 1e-8 ? 1e30 : Math.abs(1 / rdx);
  const deltaDistZ = Math.abs(rdz) < 1e-8 ? 1e30 : Math.abs(1 / rdz);

  let stepX = 1;
  let sideDistX = 0;
  if (rdx < 0) {
    stepX = -1;
    sideDistX = (gx - mapX) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1.0 - gx) * deltaDistX;
  }

  let stepZ = 1;
  let sideDistZ = 0;
  if (rdz < 0) {
    stepZ = -1;
    sideDistZ = (gz - mapZ) * deltaDistZ;
  } else {
    stepZ = 1;
    sideDistZ = (mapZ + 1.0 - gz) * deltaDistZ;
  }

  let steps = 0;
  while (steps++ < 96) {
    let tHit = 0;
    if (sideDistX < sideDistZ) {
      tHit = sideDistX;
      sideDistX += deltaDistX;
      mapX += stepX;
    } else {
      tHit = sideDistZ;
      sideDistZ += deltaDistZ;
      mapZ += stepZ;
    }

    if (tHit >= limit) return limit;
    if (isWallCell(mapX, mapZ, exitUnlocked, securityUnlocked)) {
      return Math.min(limit, tHit);
    }
  }

  return limit;
}

export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  exitUnlocked: boolean,
  securityUnlocked = false
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return true;
  const inv = 1 / dist;
  const wallDist = raycastGridDistance(
    x1, 1.2, z1, dx * inv, 0, dz * inv, dist, exitUnlocked, securityUnlocked
  );
  return wallDist >= dist - 0.15;
}

const bfsVisited = new Int32Array(GRID_ROWS * GRID_COLS);
const bfsParent = new Int32Array(GRID_ROWS * GRID_COLS);
const bfsQueue = new Int32Array(GRID_ROWS * GRID_COLS);
let bfsToken = 1;

export function findNextPathTarget(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  exitUnlocked: boolean,
  securityUnlocked = false
): { x: number; z: number } {
  const start = worldToCell(fromX, fromZ);
  const goal = worldToCell(toX, toZ);
  if (start.col === goal.col && start.row === goal.row) {
    return { x: toX, z: toZ };
  }
  if (isWallCell(goal.col, goal.row, exitUnlocked, securityUnlocked)) {
    return { x: toX, z: toZ };
  }

  bfsToken++;
  if (bfsToken > 1_000_000) {
    bfsVisited.fill(0);
    bfsToken = 1;
  }

  const startIdx = start.row * GRID_COLS + start.col;
  const goalIdx = goal.row * GRID_COLS + goal.col;

  let head = 0;
  let tail = 0;
  bfsQueue[tail++] = startIdx;
  bfsVisited[startIdx] = bfsToken;
  bfsParent[startIdx] = -1;

  let found = false;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (head < tail) {
    const cur = bfsQueue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const cr = Math.floor(cur / GRID_COLS);
    const cc = cur % GRID_COLS;

    for (let d = 0; d < 4; d++) {
      const nc = cc + dirs[d][0];
      const nr = cr + dirs[d][1];
      if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
      const nIdx = nr * GRID_COLS + nc;
      if (bfsVisited[nIdx] === bfsToken) continue;
      if (isWallCell(nc, nr, exitUnlocked, securityUnlocked)) continue;
      bfsVisited[nIdx] = bfsToken;
      bfsParent[nIdx] = cur;
      bfsQueue[tail++] = nIdx;
    }
  }

  if (!found) return { x: toX, z: toZ };

  let step = goalIdx;
  while (bfsParent[step] !== -1 && bfsParent[step] !== startIdx) {
    step = bfsParent[step];
  }
  const nextRow = Math.floor(step / GRID_COLS);
  const nextCol = step % GRID_COLS;
  return cellToWorld(nextCol, nextRow);
}

export function getSectorName(x: number, z: number): string {
  const { col, row } = worldToCell(x, z);
  for (const room of MAP_ROOMS) {
    if (col >= room.colMin && col <= room.colMax && row >= room.rowMin && row <= room.rowMax) {
      return room.name;
    }
  }
  return 'VOID';
}

export function getSectorColor(x: number, z: number): string | null {
  const { col, row } = worldToCell(x, z);
  for (const room of MAP_ROOMS) {
    if (col >= room.colMin && col <= room.colMax && row >= room.rowMin && row <= room.rowMax) {
      return room.color;
    }
  }
  return null;
}
