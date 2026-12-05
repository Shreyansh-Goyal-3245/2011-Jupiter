import { SupplyType } from './types';

export const CELL_SIZE = 3.0;
export const WALL_HEIGHT = 3.7;
export const GRID_ROWS = 32;
export const GRID_COLS = 32;

// 32x32 Maze-like derelict spaceship deck (96m x 96m):
// '#' = bulkhead wall
// 'G' = bridge glass viewport
// 'S' = locked security armory door (unlockable at Security Terminal)
// 'D' = locked Exit Airlock blast door (unlocks when required Keys are defeated)
// 'X' = Exit Extraction Pad
// '.' = walkable corridor / room
export const SHIP_MAP: string[] = [
  '###GGGG#########################', // 00 Bridge Jupiter viewport (3..6)
  '#.......#......#........#..XX..#', // 01 Bridge | Offices | Storage N | Exit Airlock
  '#.......#..##..#..####..#..XX..#', // 02
  '#..###.....#......#.....#......#', // 03 Winding N corridor + dead-end alcove in Storage
  '#..#....#..#..##..#..######DD###', // 04 Exit Blast Door at cols 27..28
  '#..#..###..####...#.....#......#', // 05
  '#..........#......####..#..##..#', // 06 Maintenance N-W intersection
  '#####..##..#..##..#.....#..#...#', // 07
  '#.......#.....#...#..####..#.#.#', // 08 Dead end pocket (col 29) & winding halls
  '#..###..####..#......#.....#...#', // 09
  '#....#.....#..#####..#..#####..#', // 10
  '#.##.#.##..#......#..#......#..#', // 11 Medbay W (1..4) | Central Security Hub
  '#....#..#..#####..#..###.##.#..#', // 12
  '#.##....#..#...#..#......#..#..#', // 13 Locked Security Armory (11..13, 13..16)
  '#..######..S...#..#####..#.....#', // 14 Security Door 'S' at row 14, col 11
  '#..........#...#......#..####..#', // 15 Main East-West dark spine
  '####..###..#########..#........#', // 16 Reactor East (23..30)
  '#.......#..#.......#..#..####..#', // 17
  '#..###..#..######..#..#..#.....#', // 18
  '#....#.............#.....#..#..#', // 19 Winding maintenance crawl-loop
  '#.##.#####..#####..#######..#..#', // 20
  '#..#.....#..#......#........#..#', // 21 Cargo SW | Bedrooms/Cabins SE
  '#..####..#..#..##..#..####..#..#', // 22
  '#.....#........#......#.....#..#', // 23
  '####..#######..#######..###.#..#', // 24
  '#.......#...........#.....#....#', // 25 Cargo S | Cryo Bay (10..19) | Cabins S
  '#..###..#...........#..#..###..#', // 26
  '#..#....#...........#..#....#..#', // 27
  '#..#..###...........#..###..#..#', // 28
  '#.......#...........#.......#..#', // 29 Dead-end maintenance closet & bedroom suites
  '#.......#...........#..........#', // 30
  '################################', // 31
];

export const SECURITY_TERMINAL_CELL = { col: 16, row: 11 };

export const EXIT_DOOR_CELLS: [number, number][] = [
  [4, 27],
  [4, 28],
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
    // Bridge & Command Offices (North-West)
    { id: 'dr_brg_1', col: 1, row: 2, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_brg_2', col: 7, row: 2, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_off_1', col: 9, row: 1, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_off_2', col: 14, row: 1, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_off_3', col: 12, row: 3, offsetX: 0, offsetZ: -0.25, rotY: 0 },
    { id: 'dr_off_4', col: 10, row: 3, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    // Storage N & Maintenance Alcoves
    { id: 'dr_sto_n1', col: 17, row: 1, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sto_n2', col: 23, row: 1, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sto_n3', col: 19, row: 3, offsetX: -0.22, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_sto_n4', col: 21, row: 3, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_sto_n5', col: 17, row: 5, offsetX: 0.22, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_mnt_1', col: 21, row: 5, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_mnt_2', col: 28, row: 8, offsetX: 0, offsetZ: -0.2, rotY: 0 },
    { id: 'dr_mnt_3', col: 30, row: 5, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_mnt_4', col: 30, row: 9, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    // Medbay (West)
    { id: 'dr_med_1', col: 1, row: 8, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_2', col: 1, row: 11, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_3', col: 1, row: 14, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_4', col: 4, row: 13, offsetX: 0.22, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_med_5', col: 1, row: 5, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_med_6', col: 7, row: 13, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    // Central Security Hub & Locked Security Armory
    { id: 'dr_hub_1', col: 17, row: 11, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_hub_2', col: 24, row: 13, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sec_1', col: 12, row: 13, offsetX: 0, offsetZ: -0.22, rotY: 0 },
    { id: 'dr_sec_2', col: 14, row: 14, offsetX: 0.22, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_sec_3', col: 13, row: 15, offsetX: 0, offsetZ: 0.22, rotY: Math.PI },
    // Reactor Engineering (East) & Maintenance Loop
    { id: 'dr_rea_1', col: 30, row: 15, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_rea_2', col: 30, row: 18, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_rea_3', col: 26, row: 19, offsetX: 0, offsetZ: -0.22, rotY: 0 },
    { id: 'dr_loop_1', col: 11, row: 19, offsetX: 0, offsetZ: -0.24, rotY: 0 },
    { id: 'dr_loop_2', col: 18, row: 17, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    // Cargo Bay (South-West)
    { id: 'dr_crg_1', col: 1, row: 17, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_crg_2', col: 1, row: 23, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_crg_3', col: 1, row: 27, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_crg_4', col: 6, row: 30, offsetX: 0.22, offsetZ: 0.22, rotY: Math.PI },
    { id: 'dr_crg_5', col: 7, row: 17, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_crg_6', col: 1, row: 30, offsetX: -0.24, offsetZ: 0.22, rotY: Math.PI * 0.75 },
    { id: 'dr_crg_7', col: 7, row: 27, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    // Crew Bedrooms & Cabins (South-East)
    { id: 'dr_bed_1', col: 21, row: 21, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_bed_2', col: 27, row: 22, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_bed_3', col: 21, row: 27, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_bed_4', col: 26, row: 30, offsetX: 0, offsetZ: 0.25, rotY: Math.PI },
    { id: 'dr_bed_5', col: 30, row: 30, offsetX: 0.25, offsetZ: 0.22, rotY: -Math.PI * 0.75 },
    { id: 'dr_bed_6', col: 21, row: 23, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    { id: 'dr_bed_7', col: 27, row: 25, offsetX: -0.24, offsetZ: 0, rotY: Math.PI / 2 },
    { id: 'dr_bed_8', col: 30, row: 27, offsetX: 0.24, offsetZ: 0, rotY: -Math.PI / 2 },
    // Cryo Bay starter cabinets
    { id: 'dr_cry_1', col: 9, row: 29, offsetX: -0.22, offsetZ: 0.2, rotY: Math.PI * 0.75 },
    { id: 'dr_cry_2', col: 19, row: 29, offsetX: 0.22, offsetZ: 0.2, rotY: -Math.PI * 0.75 },
    { id: 'dr_cry_3', col: 14, row: 30, offsetX: 0, offsetZ: 0.25, rotY: Math.PI },
  ];

  // Guarantee essential supplies (including Flashlights across key areas) in fixed drawers
  const fixedLoot: Record<string, SupplyType | null> = {
    dr_cry_1: 'bandage',
    dr_cry_2: 'flashlight',
    dr_cry_3: 'ammo_pickup',
    dr_med_1: 'flashlight',
    dr_med_2: 'medkit',
    dr_med_3: 'bandage',
    dr_sec_1: 'shared_ammo',
    dr_sec_2: 'medkit',
    dr_sec_3: 'ammo_pickup',
    dr_brg_1: 'battery',
    dr_brg_2: 'flashlight',
    dr_sto_n1: 'flashlight',
    dr_rea_1: 'battery',
    dr_crg_5: 'shared_ammo',
    dr_bed_1: 'flashlight',
    dr_bed_7: 'medkit',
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
  { id: 'ws_1', col: 12, row: 26, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_2', col: 16, row: 26, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_3', col: 6, row: 15, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_4', col: 20, row: 15, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_5', col: 15, row: 8, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_6', col: 25, row: 5, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_7', col: 4, row: 21, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_8', col: 25, row: 25, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_9', col: 4, row: 6, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_10', col: 29, row: 16, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_11', col: 3, row: 2, offsetX: 0, offsetZ: 0, loot: 'medkit' },
  { id: 'ws_12', col: 12, row: 1, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_13', col: 21, row: 1, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_14', col: 2, row: 10, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_15', col: 12, row: 14, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_16', col: 14, row: 17, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_17', col: 14, row: 22, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_18', col: 3, row: 25, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_19', col: 29, row: 23, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_20', col: 26, row: 27, offsetX: 0, offsetZ: 0, loot: 'flashlight' },
  { id: 'ws_21', col: 27, row: 11, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_22', col: 16, row: 29, offsetX: 0, offsetZ: 0, loot: 'battery' },
];

export const EMERGENCY_LIGHTS: LightPlacement[] = [
  { col: 14, row: 28, color: 0x38bdf8, intensity: 3.4, distance: 12 }, // Cryo Bay
  { col: 4, row: 2, color: 0x60a5fa, intensity: 3.2, distance: 12 }, // Bridge
  { col: 11, row: 1, color: 0x93c5fd, intensity: 2.0, distance: 9, flicker: true }, // Admin Offices
  { col: 20, row: 1, color: 0xf59e0b, intensity: 1.9, distance: 9, flicker: true }, // North Storage
  { col: 2, row: 11, color: 0x2dd4bf, intensity: 2.5, distance: 10, flicker: true }, // Medbay
  { col: 16, row: 11, color: 0xf59e0b, intensity: 2.3, distance: 9 }, // Security Override Terminal
  { col: 13, row: 14, color: 0xef4444, intensity: 2.4, distance: 9, flicker: true }, // Security Armory
  { col: 26, row: 16, color: 0x22d3ee, intensity: 3.8, distance: 13 }, // Reactor
  { col: 18, row: 15, color: 0xd97706, intensity: 2.0, distance: 9, flicker: true }, // Spine junction
  { col: 7, row: 15, color: 0xef4444, intensity: 1.8, distance: 9, flicker: true }, // West spine
  { col: 15, row: 6, color: 0xef4444, intensity: 1.8, distance: 9, flicker: true }, // North hall
  { col: 27, row: 6, color: 0xef4444, intensity: 2.8, distance: 10, flicker: true }, // Exit approach
  { col: 23, row: 11, color: 0xf59e0b, intensity: 1.7, distance: 8, flicker: true }, // East maintenance
  { col: 4, row: 25, color: 0xf97316, intensity: 2.0, distance: 10, flicker: true }, // Cargo S
  { col: 4, row: 19, color: 0xd97706, intensity: 1.7, distance: 8, flicker: true }, // Cargo N
  { col: 14, row: 21, color: 0x64748b, intensity: 1.6, distance: 8, flicker: true }, // Maintenance loop
  { col: 25, row: 27, color: 0x93c5fd, intensity: 2.1, distance: 10 }, // Crew Cabins
  { col: 24, row: 21, color: 0x38bdf8, intensity: 1.7, distance: 9, flicker: true }, // Upper Cabins
];

export const PLAYER_SPAWNS: { col: number; row: number; yaw: number }[] = [
  { col: 13, row: 28, yaw: 0 },
  { col: 15, row: 28, yaw: 0 },
  { col: 13, row: 29, yaw: 0 },
  { col: 15, row: 29, yaw: 0 },
];

export const KEY_SPAWN_CELLS: { col: number; row: number }[] = [
  { col: 3, row: 15 },
  { col: 18, row: 15 },
  { col: 24, row: 16 },
  { col: 15, row: 19 },
  { col: 9, row: 19 },
  { col: 25, row: 21 },
  { col: 4, row: 21 },
  { col: 15, row: 9 },
  { col: 23, row: 9 },
  { col: 7, row: 6 },
  { col: 20, row: 5 },
  { col: 10, row: 3 },
  { col: 6, row: 3 },
  { col: 28, row: 9 },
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

  const propColliders = [
    { col: 10.6, row: 25.6, r: 0.68 },
    { col: 18.4, row: 25.6, r: 0.68 },
    { col: 10.6, row: 29.6, r: 0.68 },
    { col: 18.4, row: 29.6, r: 0.68 },
    { col: 27.5, row: 16, r: 1.35 },
    { col: 4.5, row: 1.7, r: 0.92 }, // Bridge Holo-Table
  ];

  for (let i = 0; i < propColliders.length; i++) {
    const p = propColliders[i];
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
  if (dist < 0.01) return true;
  const steps = Math.ceil(dist / 0.4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const { col, row } = worldToCell(x1 + dx * t, z1 + dz * t);
    if (isWallCell(col, row, exitUnlocked, securityUnlocked)) return false;
  }
  return true;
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
  if (row <= 5 && col <= 7) return 'BRIDGE';
  if (row <= 5 && col >= 9 && col <= 14) return 'ADMIN OFFICES';
  if (row <= 6 && col >= 16 && col <= 23) return 'NORTH STORAGE';
  if (row <= 5 && col >= 25) return 'EXIT AIRLOCK';
  if (row >= 7 && row <= 14 && col <= 6) return 'MEDBAY';
  if (row >= 13 && row <= 16 && col >= 11 && col <= 14) return 'SECURITY ARMORY';
  if (row >= 14 && row <= 20 && col >= 23) return 'REACTOR CORE';
  if (row >= 16 && col <= 7) return 'CARGO BAY';
  if (row >= 24 && col >= 9 && col <= 19) return 'CRYO BAY';
  if (row >= 21 && col >= 20) return 'CREW CABINS';
  return 'MAINTENANCE MAZE';
}
