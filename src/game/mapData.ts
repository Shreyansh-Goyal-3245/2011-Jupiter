import { SupplyType } from './types';

export const CELL_SIZE = 3.2;
export const WALL_HEIGHT = 3.8;
export const GRID_ROWS = 24;
export const GRID_COLS = 24;

// Legend:
// '#' = solid bulkhead wall
// 'G' = reinforced bridge glass viewport (blocks movement, transparent to space)
// '.' = walkable deck
// 'X' = exit airlock trigger zone (walkable once blast door opens)
export const SHIP_MAP: string[] = [
  '##GGGG##################', // 0  (Bridge viewport at cols 2..5)
  '#......#......#..XXXX..#', // 1  (Bridge 1..6 | Armory 8..13 | Exit Airlock 17..20)
  '#......#......#........#', // 2
  '#......#......#........#', // 3
  '#..##..#..##..####..####', // 4  (Exit doorway at row 4, cols 18..19)
  '#......#...............#', // 5  (Upper corridor)
  '###..#####..######..####', // 6
  '#......................#', // 7  (North Grand Corridor)
  '#....##..........##....#', // 8
  '#....#............#....#', // 9  (Medbay W | Hub | Reactor E)
  '#....#...##..##...#....#', // 10
  '#........#....#........#', // 11 (Central Lab doorway N/S; W-to-E passage)
  '#....#...#....#...#....#', // 12
  '#....#...##..##...#....#', // 13
  '#....##..........##....#', // 14
  '#......................#', // 15 (South Grand Corridor)
  '###..#####....#####..###', // 16
  '#......#........#......#', // 17 (Cargo SW | Cryo Bay | Crew Quarters SE)
  '#......#........#......#', // 18
  '#......................#', // 19 (Lower Cross-Corridor)
  '#......#........#......#', // 20
  '#......#........#......#', // 21
  '#......#........#......#', // 22
  '########################', // 23
];

export const EXIT_DOOR_CELLS: [number, number][] = [
  [4, 18],
  [4, 19],
];

export interface DrawerPlacement {
  id: string;
  col: number;
  row: number;
  offsetX: number; // fraction of CELL_SIZE (-0.3..0.3)
  offsetZ: number;
  rotY: number; // facing direction (radians)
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

export const DRAWER_PLACEMENTS: DrawerPlacement[] = [
  // Medbay (West: rows 9..13, cols 1..4)
  { id: 'd_med_1', col: 1, row: 9, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2, loot: 'medkit' },
  { id: 'd_med_2', col: 1, row: 10, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2, loot: 'bandage' },
  { id: 'd_med_3', col: 1, row: 13, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2, loot: 'bandage' },
  // Bridge (North-West: rows 1..3, cols 1..6)
  { id: 'd_brg_1', col: 1, row: 2, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2, loot: 'battery' },
  { id: 'd_brg_2', col: 6, row: 2, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2, loot: 'shared_ammo' },
  // Armory (North-Mid: rows 1..3, cols 8..13)
  { id: 'd_arm_1', col: 8, row: 1, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2, loot: 'ammo_pickup' },
  { id: 'd_arm_2', col: 13, row: 1, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2, loot: 'shared_ammo' },
  { id: 'd_arm_3', col: 10, row: 1, offsetX: 0, offsetZ: -0.25, rotY: 0, loot: 'ammo_pickup' },
  // Central Lab (rows 11..12, cols 10..13)
  { id: 'd_lab_1', col: 10, row: 11, offsetX: -0.22, offsetZ: 0, rotY: Math.PI / 2, loot: 'medkit' },
  { id: 'd_lab_2', col: 13, row: 12, offsetX: 0.22, offsetZ: 0, rotY: -Math.PI / 2, loot: 'battery' },
  // Reactor (East: rows 9..13, cols 19..22)
  { id: 'd_rea_1', col: 22, row: 9, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2, loot: 'battery' },
  { id: 'd_rea_2', col: 22, row: 13, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2, loot: 'shared_ammo' },
  // Cargo Bay (SW: rows 17..22, cols 1..6)
  { id: 'd_crg_1', col: 1, row: 18, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2, loot: 'ammo_pickup' },
  { id: 'd_crg_2', col: 1, row: 21, offsetX: -0.25, offsetZ: 0, rotY: Math.PI / 2, loot: 'battery' },
  { id: 'd_crg_3', col: 5, row: 22, offsetX: 0, offsetZ: 0.25, rotY: Math.PI, loot: null },
  // Crew Quarters (SE: rows 17..22, cols 17..22)
  { id: 'd_crw_1', col: 22, row: 18, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2, loot: 'bandage' },
  { id: 'd_crw_2', col: 22, row: 21, offsetX: 0.25, offsetZ: 0, rotY: -Math.PI / 2, loot: 'battery' },
  { id: 'd_crw_3', col: 18, row: 22, offsetX: 0, offsetZ: 0.25, rotY: Math.PI, loot: 'medkit' },
  // Cryo Bay starter cabinets
  { id: 'd_cry_1', col: 8, row: 22, offsetX: -0.22, offsetZ: 0.22, rotY: Math.PI * 0.75, loot: 'bandage' },
  { id: 'd_cry_2', col: 15, row: 22, offsetX: 0.22, offsetZ: 0.22, rotY: -Math.PI * 0.75, loot: 'ammo_pickup' },
];

export const WORLD_SUPPLIES: WorldSupplyPlacement[] = [
  // Starter supplies in Cryo Bay & nearby corridors
  { id: 'ws_1', col: 11, row: 18, offsetX: -0.2, offsetZ: 0, loot: 'battery' },
  { id: 'ws_2', col: 12, row: 18, offsetX: 0.2, offsetZ: 0, loot: 'shared_ammo' },
  // Corridor & room pickups
  { id: 'ws_3', col: 9, row: 7, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_4', col: 3, row: 11, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_5', col: 20, row: 11, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_6', col: 12, row: 3, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
  { id: 'ws_7', col: 4, row: 20, offsetX: 0, offsetZ: 0, loot: 'shared_ammo' },
  { id: 'ws_8', col: 20, row: 20, offsetX: 0, offsetZ: 0, loot: 'bandage' },
  { id: 'ws_9', col: 16, row: 15, offsetX: 0, offsetZ: 0, loot: 'battery' },
  { id: 'ws_10', col: 7, row: 15, offsetX: 0, offsetZ: 0, loot: 'ammo_pickup' },
];

export const EMERGENCY_LIGHTS: LightPlacement[] = [
  { col: 11, row: 20, color: 0x38bdf8, intensity: 4.2, distance: 12 }, // Cryo Bay cool light
  { col: 3, row: 11, color: 0x2dd4bf, intensity: 3.4, distance: 11 }, // Medbay
  { col: 11, row: 2, color: 0xf59e0b, intensity: 3.2, distance: 11, flicker: true }, // Armory
  { col: 3, row: 2, color: 0x60a5fa, intensity: 3.8, distance: 12 }, // Bridge
  { col: 20, row: 11, color: 0x22d3ee, intensity: 4.8, distance: 13 }, // Reactor Core
  { col: 11, row: 11, color: 0xef4444, intensity: 3.2, distance: 11, flicker: true }, // Central Lab red alert
  { col: 11, row: 7, color: 0xd97706, intensity: 2.5, distance: 10, flicker: true }, // North corridor
  { col: 11, row: 15, color: 0xd97706, intensity: 2.5, distance: 10 }, // South corridor
  { col: 3, row: 20, color: 0xf97316, intensity: 2.6, distance: 10 }, // Cargo
  { col: 20, row: 20, color: 0x93c5fd, intensity: 2.6, distance: 10 }, // Crew Quarters
  { col: 18, row: 5, color: 0xef4444, intensity: 3.5, distance: 10, flicker: true }, // Exit Airlock approach
];

export const PLAYER_SPAWNS: { col: number; row: number; yaw: number }[] = [
  { col: 10.5, row: 20.5, yaw: 0 },
  { col: 12.5, row: 20.5, yaw: 0 },
  { col: 10.5, row: 21.5, yaw: 0 },
  { col: 12.5, row: 21.5, yaw: 0 },
];

export const KEY_SPAWN_CELLS: { col: number; row: number }[] = [
  { col: 4, row: 15 },
  { col: 19, row: 15 },
  { col: 7, row: 11 },
  { col: 16, row: 11 },
  { col: 11, row: 7 },
  { col: 3, row: 7 },
  { col: 19, row: 7 },
  { col: 10, row: 2 },
  { col: 3, row: 2 },
  { col: 20, row: 11 },
  { col: 3, row: 18 },
  { col: 20, row: 18 },
  { col: 11, row: 11 },
  { col: 17, row: 5 },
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

export function isWallCell(col: number, row: number, exitUnlocked: boolean): boolean {
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return true;
  const ch = SHIP_MAP[row][col];
  if (ch === '#' || ch === 'G') return true;
  if (!exitUnlocked) {
    if ((row === 4 && (col === 18 || col === 19))) return true;
  }
  return false;
}

export function isExitZone(x: number, z: number): boolean {
  const { col, row } = worldToCell(x, z);
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return false;
  return SHIP_MAP[row][col] === 'X' || (row <= 2 && col >= 17 && col <= 20);
}

export function resolveCircleGridCollision(
  x: number,
  z: number,
  radius: number,
  exitUnlocked: boolean
): { x: number; z: number } {
  let nx = x;
  let nz = z;
  const { col, row } = worldToCell(nx, nz);

  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) {
      if (!isWallCell(c, r, exitUnlocked)) continue;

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
          // Fallback push out along shallowest axis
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
    { col: 8.6, row: 17.6, r: 0.72 },
    { col: 14.4, row: 17.6, r: 0.72 },
    { col: 8.6, row: 21.6, r: 0.72 },
    { col: 14.4, row: 21.6, r: 0.72 },
    { col: 20.5, row: 11, r: 1.42 },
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
  exitUnlocked: boolean
): boolean {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.01) return true;
  const steps = Math.ceil(dist / 0.45);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const { col, row } = worldToCell(x1 + dx * t, z1 + dz * t);
    if (isWallCell(col, row, exitUnlocked)) return false;
  }
  return true;
}

// Pre-allocated BFS buffers for zero-GC Key pathfinding
const bfsVisited = new Int32Array(GRID_ROWS * GRID_COLS);
const bfsParent = new Int32Array(GRID_ROWS * GRID_COLS);
const bfsQueue = new Int32Array(GRID_ROWS * GRID_COLS);
let bfsToken = 1;

export function findNextPathTarget(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  exitUnlocked: boolean
): { x: number; z: number } {
  const start = worldToCell(fromX, fromZ);
  const goal = worldToCell(toX, toZ);
  if (start.col === goal.col && start.row === goal.row) {
    return { x: toX, z: toZ };
  }
  if (isWallCell(goal.col, goal.row, exitUnlocked)) {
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
      if (isWallCell(nc, nr, exitUnlocked)) continue;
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
  if (row <= 4 && col <= 6) return 'BRIDGE';
  if (row <= 4 && col >= 8 && col <= 13) return 'ARMORY';
  if (row <= 4 && col >= 16) return 'EXIT AIRLOCK';
  if (row >= 9 && row <= 13 && col <= 4) return 'MEDBAY';
  if (row >= 9 && row <= 13 && col >= 19) return 'REACTOR CORE';
  if (row >= 10 && row <= 13 && col >= 9 && col <= 14) return 'CENTRAL LAB';
  if (row >= 17 && col <= 6) return 'CARGO BAY';
  if (row >= 17 && col >= 8 && col <= 15) return 'CRYO BAY';
  if (row >= 17 && col >= 17) return 'CREW QUARTERS';
  return 'CORRIDOR DECK';
}
