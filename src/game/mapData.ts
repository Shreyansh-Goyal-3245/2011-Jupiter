import { MissionId, SupplyType } from './types';

export const CELL_SIZE = 3.0;
export const WALL_HEIGHT = 3.8;
export const GRID_ROWS = 40;
export const GRID_COLS = 40;

// 40x40 Completely Redesigned Industrial Spaceship Deck (120m x 120m)
// '#' = bulkhead wall
// 'G' = Central Operations observation viewport glass overlooking Jupiter
// 'S' = Locked Security Armory door (unlockable at Security Override Terminal)
// 'D' = Locked Emergency Escape Blast Doors (unlocks when Mission 3 + Keys + Escape Key met)
// 'X' = Extraction Pad
// '.' = walkable corridor / room
export const SHIP_MAP: string[] = [
  //0123456789012345678901234567890123456789
  '#################GGGGGG#################', // 00 Viewport (17..22)
  '#......#......#..........#......#......#', // 01 Research Labs (1..13) | Central Ops Overlook (15..24) | Security (26..38)
  '#..##..#..##..#..........#..##..#......#', // 02 Hidden Lab Nook (11..13) | Armory Vault (33..38)
  '#......#..#..............#......#..##..#', // 03
  '####.###..###.####....####.###..S......#', // 04 Security Armory Door 'S' at row 4, col 32
  '#......#.........#....#.........#......#', // 05
  '#..##..#####..####....####..#####..#####', // 06
  '#..#.............#....#.....#..........#', // 07 Research Dead-End (1..3) | Security Terminal (28,7) | Holding Dead-End (34..38)
  '#..#..#####..##..#....#..#..#..######..#', // 08
  '#####.#####.######....#####.########.###', // 09 Interconnects South
  '#.........#..#............#...#........#', // 10 Medical (1..12) | Central Ops Hub (14..25) | Crew Quarters (27..38)
  '#..#####..#..#............#...#..####..#', // 11 Hidden Pharma (10..12)
  '#......#........##....##........#......#', // 12 Medical <-> Central Ops <-> Crew Quarters spine
  '#..##..######...#......#...######..##..#', // 13 Central Ops Atrium pillars (16, 23)
  '#...............#......#...............#', // 14 Holo-Table Atrium center
  '#..##..######..................##..##..#', // 15 Player Spawns (Central Ops Atrium)
  '#......#........##....##........#......#', // 16 Central Ops <-> Medical / Quarters
  '#..###.#..###...#......#...###..#..###.#', // 17
  '#..#...#....#...########...#....#......#', // 18 Medical Dead-End (1..3) | Quarters Suite (35..38)
  '###.######.######.####.######.######.###', // 19 Transitions into Engineering / Maintenance / Storage
  '#..........#....#......#....#..........#', // 20 Engineering (1..11) | Maintenance Tunnels (13..26) | Storage (28..38)
  '#..######..#.##.#..##..#.##.#..##..##..#', // 21 Hidden Storage Nook (36..38, 21)
  '#......#...#.#.....##.....#.#..#.......#', // 22
  '#####..#..##.#.##########.#.##.#..####.#', // 23
  '#......#.....#....#..#....#....#.......#', // 24 Engineering Dead-End (1..2) | Secret Maint Stash (18..20)
  '#..##..#####.##...#..#...##.##.#####...#', // 25
  '#..#.......#....#......#....#......#...#', // 26 Narrow 1-cell maintenance crawlways
  '#..######..#.####.####.####.#..##..#...#', // 27
  '#..........#....#......#....#..........#', // 28 Maint Dead-End (15,28)
  '###.######.####.#.####.#.####.######.###', // 29 Storage Dead-End (28,29)
  '#..........#....#......#....#..........#', // 30 Engineering -> Reactor | Maint | Storage -> Escape
  '#.########.#.####.####.####.#.########.#', // 31
  '#..........#......#.........#..........#', // 32 Reactor Core (1..12) | Lower Maint | Escape Staging (29..37)
  '#..........######.#.#######.#..........#', // 33 Escape Repair Console (31,33)
  '#..##..##.......#.#.#.......######DD####', // 34 Emergency Escape Blast Doors 'D' (row 34, cols 34..35)
  '#..##..##.......#...#.......#..........#', // 35 Extraction Airlock Bay (30..38)
  '#...............#.#.#.......#....XXX...#', // 36 Extraction Pad 'X'
  '#..........#....#.#.#.......#....XXX...#', // 37
  '#..........#................#..........#', // 38 Alternate Reactor Bypass Tunnel -> Lower Escape
  '########################################', // 39 Outer Hull
];

export const SECURITY_TERMINAL_CELL = { col: 27, row: 7 };

export const EXIT_DOOR_CELLS: [number, number][] = [
  [34, 34],
  [34, 35],
];

export const EXIT_PAD_CENTER_CELL = { col: 34.5, row: 36.5 };
export const EXIT_DOOR_CENTER_CELL = { col: 34.5, row: 34 };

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
    col: 3,
    row: 32,
    offsetX: 0,
    offsetZ: -0.32,
    rotY: 0,
  },
  {
    missionId: 'comms',
    col: 19.5,
    row: 2.35,
    offsetX: 0,
    offsetZ: 0,
    rotY: 0,
  },
  {
    missionId: 'exit_repair',
    col: 32,
    row: 33,
    offsetX: 0,
    offsetZ: -0.3,
    rotY: 0,
  },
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
  'bandage',
  'battery',
  'ammo_pickup',
  'shared_ammo',
  'medkit',
  'flashlight',
  null,
  'battery',
  'ammo_pickup',
  null,
  'bandage',
];

export function generateDrawerPlacements(): DrawerPlacement[] {
  const specs: Omit<DrawerPlacement, 'loot'>[] = [
    // 1. Central Operations (Starter Atrium + Command Overlook)
    { id: 'dr_ops_1', col: 15, row: 11, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_ops_2', col: 24, row: 11, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_ops_3', col: 15, row: 16, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_ops_4', col: 24, row: 16, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_ops_5', col: 15, row: 2, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_ops_6', col: 24, row: 2, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // 2. Research Laboratories (NW)
    { id: 'dr_lab_1', col: 1, row: 2, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_lab_2', col: 6, row: 2, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_lab_3', col: 8, row: 1, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_lab_4', col: 13, row: 1, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_lab_5', col: 1, row: 8, offsetX: 0, offsetZ: 0.25, rotY: Math.PI },
    { id: 'dr_lab_6', col: 11, row: 7, offsetX: 0, offsetZ: -0.24, rotY: 0 },

    // 3. Medical Facility (W)
    { id: 'dr_med_1', col: 1, row: 11, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_2', col: 1, row: 14, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_3', col: 9, row: 10, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_med_4', col: 12, row: 10, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_med_5', col: 2, row: 18, offsetX: 0, offsetZ: 0.25, rotY: Math.PI },
    { id: 'dr_med_6', col: 5, row: 16, offsetX: 0, offsetZ: 0.24, rotY: Math.PI },

    // 4. Security Department & Locked Armory (NE)
    { id: 'dr_sec_1', col: 26, row: 2, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sec_2', col: 31, row: 1, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sec_3', col: 38, row: 8, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_arm_1', col: 34, row: 1, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_arm_2', col: 38, row: 2, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_arm_3', col: 38, row: 5, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // 5. Crew Quarters (E)
    { id: 'dr_qtr_1', col: 32, row: 10, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_qtr_2', col: 38, row: 10, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_qtr_3', col: 38, row: 14, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_qtr_4', col: 33, row: 18, offsetX: 0, offsetZ: 0.24, rotY: Math.PI },
    { id: 'dr_qtr_5', col: 38, row: 18, offsetX: 0.25, offsetZ: 0.22, rotY: -Math.PI * 0.75 },

    // 6. Engineering Section (SW)
    { id: 'dr_eng_1', col: 1, row: 20, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_eng_2', col: 1, row: 24, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_eng_3', col: 10, row: 22, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_eng_4', col: 1, row: 28, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_eng_5', col: 10, row: 28, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },

    // 7. Reactor Core (Far SW)
    { id: 'dr_rea_1', col: 1, row: 32, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_rea_2', col: 10, row: 32, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_rea_3', col: 1, row: 37, offsetX: -0.25, offsetZ: 0.2, rotY: Math.PI * 0.75 },
    { id: 'dr_rea_4', col: 15, row: 34, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },

    // 8. Storage Facility (SE)
    { id: 'dr_sto_1', col: 32, row: 22, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sto_2', col: 38, row: 20, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sto_3', col: 38, row: 25, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sto_4', col: 29, row: 28, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sto_5', col: 38, row: 30, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },

    // 9. Maintenance Tunnels (Center Sub-Deck)
    { id: 'dr_mnt_1', col: 15, row: 28, offsetX: 0, offsetZ: 0.24, rotY: Math.PI },
    { id: 'dr_mnt_2', col: 19, row: 24, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_mnt_3', col: 22, row: 28, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_mnt_4', col: 24, row: 22, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },

    // 10. Emergency Escape Section (Far SE)
    { id: 'dr_esc_1', col: 29, row: 32, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_esc_2', col: 38, row: 32, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_esc_3', col: 29, row: 38, offsetX: -0.24, offsetZ: 0.2, rotY: Math.PI * 0.75 },
  ];

  const fixedLoot: Record<string, SupplyType | null> = {
    dr_ops_1: 'flashlight',
    dr_ops_2: 'bandage',
    dr_ops_3: 'ammo_pickup',
    dr_ops_5: 'battery',
    dr_med_1: 'medkit',
    dr_med_2: 'flashlight',
    dr_med_5: 'bandage',
    dr_lab_1: 'flashlight',
    dr_lab_4: 'battery',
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
  // Starter Central Ops pickups
  { id: 'ws_1', col: 17, row: 14, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_2', col: 22, row: 14, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_3', col: 19, row: 10, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  // Research Labs
  { id: 'ws_4', col: 4, row: 3, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_5', col: 12, row: 2, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_6', col: 2, row: 7, offsetX: 0, offsetZ: 0, loot: 'battery' },
  // Medical Facility
  { id: 'ws_7', col: 4, row: 12, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_8', col: 11, row: 10, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_9', col: 2, row: 16, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  // Security & Armory Vault
  { id: 'ws_10', col: 28, row: 3, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_11', col: 36, row: 4, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_12', col: 37, row: 2, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  // Crew Quarters
  { id: 'ws_13', col: 34, row: 12, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_14', col: 36, row: 16, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_15', col: 30, row: 16, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  // Engineering & Reactor Core
  { id: 'ws_16', col: 5, row: 22, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_17', col: 7, row: 28, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_18', col: 10, row: 36, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_19', col: 3, row: 37, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  // Maintenance Tunnels & Storage
  { id: 'ws_20', col: 19, row: 26, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_21', col: 15, row: 22, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_22', col: 34, row: 24, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_23', col: 37, row: 21, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  // Emergency Escape Staging
  { id: 'ws_24', col: 36, row: 32, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
];

export const EMERGENCY_LIGHTS: LightPlacement[] = [
  { col: 19, row: 15, color: 0x38bdf8, intensity: 3.6, distance: 14 }, // Central Ops Atrium
  { col: 19, row: 3, color: 0x60a5fa, intensity: 3.4, distance: 14 }, // Command Overlook (Jupiter)
  { col: 4, row: 3, color: 0x2dd4bf, intensity: 2.8, distance: 12 }, // Research Lab W
  { col: 11, row: 5, color: 0x38bdf8, intensity: 2.2, distance: 10, flicker: true }, // Research Lab E
  { col: 4, row: 14, color: 0x2dd4bf, intensity: 3.0, distance: 12, flicker: true }, // Medical Ward
  { col: 11, row: 12, color: 0xef4444, intensity: 2.0, distance: 9, flicker: true }, // Medical Spine
  { col: 28, row: 5, color: 0xf59e0b, intensity: 2.6, distance: 11 }, // Security Dept
  { col: 36, row: 4, color: 0xef4444, intensity: 2.5, distance: 10, flicker: true }, // Locked Armory
  { col: 32, row: 14, color: 0x93c5fd, intensity: 2.6, distance: 12 }, // Crew Quarters
  { col: 36, row: 16, color: 0x38bdf8, intensity: 2.1, distance: 10, flicker: true }, // Crew Berthing
  { col: 6, row: 24, color: 0xf97316, intensity: 2.5, distance: 12, flicker: true }, // Engineering
  { col: 6, row: 35, color: 0x22d3ee, intensity: 4.2, distance: 15 }, // Reactor Core
  { col: 18, row: 22, color: 0xd97706, intensity: 1.9, distance: 10, flicker: true }, // Maintenance N
  { col: 19, row: 28, color: 0xef4444, intensity: 1.9, distance: 10, flicker: true }, // Maintenance S
  { col: 33, row: 26, color: 0xf59e0b, intensity: 2.4, distance: 12, flicker: true }, // Storage Bay
  { col: 34, row: 32, color: 0xef4444, intensity: 3.2, distance: 13, flicker: true }, // Emergency Escape
];

export const PLAYER_SPAWNS: { col: number; row: number; yaw: number }[] = [
  { col: 18, row: 15, yaw: 0 },
  { col: 21, row: 15, yaw: 0 },
  { col: 18, row: 16, yaw: 0 },
  { col: 21, row: 16, yaw: 0 },
];

export const KEY_SPAWN_CELLS: { col: number; row: number }[] = [
  { col: 4, row: 3 },
  { col: 11, row: 5 },
  { col: 29, row: 3 },
  { col: 5, row: 14 },
  { col: 32, row: 14 },
  { col: 36, row: 16 },
  { col: 5, row: 22 },
  { col: 7, row: 28 },
  { col: 18, row: 22 },
  { col: 19, row: 30 },
  { col: 33, row: 24 },
  { col: 36, row: 28 },
  { col: 9, row: 34 },
  { col: 12, row: 37 },
  { col: 25, row: 35 },
  { col: 31, row: 32 },
];

export const REACTOR_CORE_CELL = { col: 6.5, row: 34.8 };
export const HOLO_TABLE_CELL = { col: 19.5, row: 14.5 };

export const PROP_COLLIDERS: { col: number; row: number; r: number }[] = [
  { col: HOLO_TABLE_CELL.col, row: HOLO_TABLE_CELL.row, r: 0.92 },
  { col: REACTOR_CORE_CELL.col, row: REACTOR_CORE_CELL.row, r: 1.45 },
];

export function cellToWorld(col: number, row: number): { x: number; z: number } {
  const halfCols = GRID_COLS / 2;
  const halfRows = GRID_ROWS / 2;
  return {
    x: (col - halfCols + 0.5) * CELL_SIZE,
    z: (row - halfRows + 0.5) * CELL_SIZE,
  };
}

export function worldToCell(x: number, z: number): { col: number; row: number } {
  const col = Math.floor(x / CELL_SIZE + GRID_COLS / 2);
  const row = Math.floor(z / CELL_SIZE + GRID_ROWS / 2);
  return { col, row };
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
  securityUnlocked: boolean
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

  for (let i = 0; i < PROP_COLLIDERS.length; i++) {
    const p = PROP_COLLIDERS[i];
    const center = cellToWorld(p.col, p.row);
    const dx = nx - center.x;
    const dz = nz - center.z;
    const minD = radius + p.r;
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

  return { x: nx, z: nz };
}

/**
 * O(1)-per-cell 2D/3D DDA Grid Raymarch against walls/doors/floor/ceiling.
 * Replaces expensive Three.js InstancedMesh triangle raycasting for flashlight bounce & weapons!
 */
export function raycastGridDistance(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  exitUnlocked: boolean,
  securityUnlocked: boolean
): number {
  let limit = maxDist;

  // Floor (y = 0) and Ceiling (y = WALL_HEIGHT) exact plane bounds
  if (dy < -0.0001 && oy > 0.01) {
    const tFloor = (0 - oy) / dy;
    if (tFloor > 0 && tFloor < limit) limit = tFloor;
  } else if (dy > 0.0001 && oy < WALL_HEIGHT - 0.01) {
    const tCeil = (WALL_HEIGHT - oy) / dy;
    if (tCeil > 0 && tCeil < limit) limit = tCeil;
  }

  const hLen = Math.hypot(dx, dz);
  if (hLen < 0.0001) return limit;

  // Map world coordinates to grid-space continuous units (1 unit = CELL_SIZE)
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
    x1,
    1.2,
    z1,
    dx * inv,
    0,
    dz * inv,
    dist,
    exitUnlocked,
    securityUnlocked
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
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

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
  if (row <= 9 && col <= 13) return 'RESEARCH LABS';
  if (row <= 9 && col >= 26) return 'SECURITY DEPT';
  if (row <= 18 && col >= 14 && col <= 25) return 'CENTRAL OPERATIONS';
  if (row >= 10 && row <= 19 && col <= 12) return 'MEDICAL FACILITY';
  if (row >= 10 && row <= 19 && col >= 27) return 'CREW QUARTERS';
  if (row >= 20 && row <= 29 && col <= 12) return 'ENGINEERING';
  if (row >= 30 && col <= 16) return 'REACTOR CORE';
  if (row >= 20 && row <= 31 && col >= 27) return 'STORAGE FACILITY';
  if (row >= 32 && col >= 27) return 'EMERGENCY ESCAPE';
  return 'MAINTENANCE TUNNELS';
}
