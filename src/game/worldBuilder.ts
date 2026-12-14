import * as THREE from 'three';
import {
  CELL_SIZE,
  EMERGENCY_LIGHTS,
  EXIT_DOOR_CELLS,
  EXIT_PAD_CENTER_CELL,
  EXIT_DOOR_CENTER_CELL,
  GRID_COLS,
  GRID_ROWS,
  HOLO_TABLE_CELL,
  KEY_SPAWN_CELLS,
  MAP_ROOMS,
  MISSION_STATION_SPECS,
  PLAYER_SPAWNS,
  REACTOR_CORE_CELL,
  SECURITY_TERMINAL_CELL,
  SHIP_MAP,
  WALL_HEIGHT,
  WORLD_SUPPLIES,
  cellToWorld,
  generateDrawerPlacements,
  isVoidCell,
  worldToCell,
} from './mapData';
import {
  DrawerCabinetRig,
  MissionStationRig,
  createBarrelModel,
  createBridgeHoloTableModel,
  createBunkBedModel,
  createCeilingFanModel,
  createConsoleDeskModel,
  createCryoPodModel,
  createDebrisClusterModel,
  createDrawerCabinetModel,
  createFireExtinguisherModel,
  createLabCartModel,
  createLabTankModel,
  createLockerBankModel,
  createMedbayGurneyModel,
  createMissionStationModel,
  createReactorCoreModel,
  createSectorSignPlate,
  createSupplyPickupModel,
  createWallConduitPanelModel,
  createWallMonitorModel,
  createWeaponRackModel,
  getSharedMaterials,
  sharedGeo,
} from './models';
import { ProceduralTextureSet } from './textures';
import { GraphicsPresetConfig, MissionId, SupplyType, WorldCollider } from './types';

export interface DrawerInstance {
  id: string;
  rig: DrawerCabinetRig;
  position: THREE.Vector3;
  opened: boolean;
  openProgress: number;
  loot: SupplyType | null;
  lootTaken: boolean;
  lootMesh: THREE.Group | null;
}

export interface WorldSupplyInstance {
  id: string;
  type: SupplyType;
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
  isDrop?: boolean;
}

export interface MissionStationInstance {
  missionId: MissionId;
  rig: MissionStationRig;
  position: THREE.Vector3;
  completed: boolean;
}

interface EmergencyFixtureSpec {
  x: number;
  y: number;
  z: number;
  baseColor: number;
  baseIntensity: number;
  distance: number;
  flicker: boolean;
  phase: number;
  curIntensity: number;
}

interface SteamPlume {
  points: THREE.Points;
  basePos: THREE.Vector3;
  phases: Float32Array;
}

export interface SpaceshipWorld {
  root: THREE.Group;
  wallMeshes: THREE.Object3D[];
  drawers: DrawerInstance[];
  worldSupplies: WorldSupplyInstance[];
  missionStations: MissionStationInstance[];
  exitDoorLeft: THREE.Mesh;
  exitDoorRight: THREE.Mesh;
  exitDoorHitBlocker: THREE.Mesh;
  exitBeaconLight: THREE.PointLight;
  exitBeaconMat: THREE.MeshStandardMaterial;
  securityDoorMesh: THREE.Mesh;
  securityDoorBlocker: THREE.Mesh;
  securityTerminalPos: THREE.Vector3;
  securityLedMat: THREE.MeshStandardMaterial;
  reactorGroup: THREE.Group;
  jupiterMesh: THREE.Mesh;
  dustPoints: THREE.Points;
  steamPlumes: SteamPlume[];
  propColliders: WorldCollider[];
  setExitUnlocked: (unlocked: boolean) => void;
  setSecurityUnlocked: (unlocked: boolean) => void;
  setMissionProgressVisual: (missionId: MissionId, countDone: number, completed: boolean) => void;
  spawnDroppedSupply: (type: SupplyType, x: number, z: number) => void;
  assignLightsForCamera: (
    camX: number,
    camZ: number,
    escapePhase: boolean,
    maxLights: number,
    elapsed: number
  ) => void;
  setEffectsLevel: (level: 0 | 1 | 2) => void;
  rebuildTextures: (nextTextures: ProceduralTextureSet) => void;
  resetLoot: () => void;
  restoreWorldState: (state: {
    openedDrawers: { id: string; loot: SupplyType | null; lootTaken: boolean }[];
    collectedSupplyIds: string[];
    droppedSupplies: { type: SupplyType; x: number; z: number }[];
  }) => void;
  update: (
    dt: number,
    elapsed: number,
    exitUnlocked: boolean,
    securityUnlocked: boolean,
    escapePhase: boolean,
    effectsLevel: 0 | 1 | 2
  ) => void;
  dispose: () => void;
}

const POOL_LIGHT_COUNT = 8;

function freezeStaticTree(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    child.updateMatrix();
    child.matrixAutoUpdate = false;
  });
}

function addCollider(buckets: WorldCollider[][], col: number, row: number, collider: WorldCollider): void {
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return;
  buckets[row * GRID_COLS + col].push(collider);
}

export function buildSpaceshipWorld(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
  preset: GraphicsPresetConfig
): SpaceshipWorld {
  const root = new THREE.Group();
  const wallMeshes: THREE.Object3D[] = [];
  const mats = getSharedMaterials();

  const shipWidth = GRID_COLS * CELL_SIZE;
  const shipDepth = GRID_ROWS * CELL_SIZE;

  // Spatial bucket grid for collision (44x44 cells)
  const buckets: WorldCollider[][] = [];
  for (let i = 0; i < GRID_ROWS * GRID_COLS; i++) buckets.push([]);

  // =========================================================================
  // FLOOR & CEILING — per-tile instanced, only on non-void cells
  // =========================================================================
  const isLow = preset.id === 'low';

  const floorTiles: { x: number; z: number }[] = [];
  const ceilTiles: { x: number; z: number }[] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      if (isVoidCell(c, r)) continue;
      const pos = cellToWorld(c, r);
      floorTiles.push(pos);
      ceilTiles.push(pos);
    }
  }

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorColor,
    roughnessMap: textures.floorRoughness,
    metalnessMap: isLow ? null : textures.floorMetalness,
    normalMap: isLow ? null : textures.floorNormal,
    normalScale: isLow ? undefined : new THREE.Vector2(1.05, 1.05),
    aoMap: isLow ? null : textures.floorAO,
    aoMapIntensity: isLow ? 0 : 0.9,
    roughness: isLow ? 0.9 : 0.84,
    metalness: isLow ? 0.2 : 0.62,
    envMapIntensity: preset.envMapIntensity * 0.55,
  });
  const floorGeo = sharedGeo('world_floor_tile', () => {
    const g = new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE);
    g.setAttribute('uv2', g.attributes.uv);
    return g;
  });
  const floorInst = new THREE.InstancedMesh(floorGeo, floorMat, floorTiles.length);
  floorInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  floorTiles.forEach((pos, idx) => {
    dummy.position.set(pos.x, 0, pos.z);
    dummy.rotation.x = -Math.PI / 2;
    dummy.updateMatrix();
    floorInst.setMatrixAt(idx, dummy.matrix);
  });
  floorInst.instanceMatrix.needsUpdate = true;
  floorInst.computeBoundingSphere();
  floorInst.matrixAutoUpdate = false;
  root.add(floorInst);

  const ceilMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingColor,
    normalMap: isLow ? null : textures.ceilingNormal,
    normalScale: isLow ? undefined : new THREE.Vector2(0.75, 0.75),
    aoMap: isLow ? null : textures.ceilingAO,
    aoMapIntensity: isLow ? 0 : 0.78,
    roughness: 0.9,
    metalness: isLow ? 0.16 : 0.34,
    envMapIntensity: preset.envMapIntensity * 0.48,
  });
  const ceilGeo = sharedGeo('world_ceil_tile', () => {
    const g = new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE);
    g.setAttribute('uv2', g.attributes.uv);
    return g;
  });
  const ceilInst = new THREE.InstancedMesh(ceilGeo, ceilMat, ceilTiles.length);
  ceilTiles.forEach((pos, idx) => {
    dummy.position.set(pos.x, WALL_HEIGHT, pos.z);
    dummy.rotation.x = Math.PI / 2;
    dummy.updateMatrix();
    ceilInst.setMatrixAt(idx, dummy.matrix);
  });
  ceilInst.instanceMatrix.needsUpdate = true;
  ceilInst.computeBoundingSphere();
  ceilInst.matrixAutoUpdate = false;
  root.add(ceilInst);

  // =========================================================================
  // BULKHEAD WALLS — '#' cells only + 3D Instanced Architectural Trim
  // =========================================================================
  const wallGeo = sharedGeo('world_wall_box', () => {
    const g = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
    g.setAttribute('uv2', g.attributes.uv);
    return g;
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallColor,
    bumpMap: textures.wallBump,
    bumpScale: isLow ? 0 : 0.035,
    roughnessMap: isLow ? null : textures.wallRoughness,
    metalnessMap: isLow ? null : textures.wallMetalness,
    normalMap: isLow ? null : textures.wallNormal,
    normalScale: isLow ? undefined : new THREE.Vector2(1.05, 1.05),
    aoMap: isLow ? null : textures.wallAO,
    aoMapIntensity: isLow ? 0 : 0.85,
    roughness: isLow ? 0.82 : 0.85,
    metalness: isLow ? 0.25 : 0.65,
    envMapIntensity: preset.envMapIntensity * 0.72,
  });

  const wallCells: { x: number; z: number }[] = [];
  const glassCells: { x: number; z: number }[] = [];
  let secDoorCell = { col: 35, row: 6 };

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = SHIP_MAP[r][c];
      const pos = cellToWorld(c, r);
      if (ch === '#') wallCells.push(pos);
      else if (ch === 'G') glassCells.push(pos);
      else if (ch === 'S') secDoorCell = { col: c, row: r };
    }
  }

  const wallInstanced = new THREE.InstancedMesh(wallGeo, wallMat, wallCells.length);
  wallInstanced.castShadow = !isSoftwareGl;
  wallInstanced.receiveShadow = true;
  wallCells.forEach((pos, idx) => {
    dummy.position.set(pos.x, WALL_HEIGHT * 0.5, pos.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    wallInstanced.setMatrixAt(idx, dummy.matrix);
  });
  wallInstanced.instanceMatrix.needsUpdate = true;
  wallInstanced.computeBoundingSphere();
  wallInstanced.matrixAutoUpdate = false;
  root.add(wallInstanced);
  wallMeshes.push(wallInstanced);

  // Exposed bulkhead architectural trim: floor kickplates, upper cornice rails, and vertical pilasters
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x16202e,
    roughness: 0.42,
    metalness: 0.82,
    envMapIntensity: preset.envMapIntensity * 0.75,
  });
  const pilasterMat = new THREE.MeshStandardMaterial({
    color: 0x243247,
    roughness: 0.36,
    metalness: 0.86,
    envMapIntensity: preset.envMapIntensity * 0.8,
  });
  const sillMat = new THREE.MeshStandardMaterial({
    color: 0x283548,
    roughness: 0.45,
    metalness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const exposedFaces: { x: number; z: number; yaw: number }[] = [];
  const sillStrips: { x: number; z: number; yaw: number }[] = [];
  const isWalkTile = (c: number, r: number): boolean => {
    if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) return false;
    const ch = SHIP_MAP[r][c];
    return ch === '.' || ch === 'X';
  };
  const halfCell = CELL_SIZE * 0.5;
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = SHIP_MAP[r][c];
      if (ch === '#') {
        const w = cellToWorld(c, r);
        if (isWalkTile(c, r - 1)) exposedFaces.push({ x: w.x, z: w.z - halfCell, yaw: 0 });
        if (isWalkTile(c, r + 1)) exposedFaces.push({ x: w.x, z: w.z + halfCell, yaw: Math.PI });
        if (isWalkTile(c + 1, r)) exposedFaces.push({ x: w.x + halfCell, z: w.z, yaw: Math.PI / 2 });
        if (isWalkTile(c - 1, r)) exposedFaces.push({ x: w.x - halfCell, z: w.z, yaw: -Math.PI / 2 });
      } else if (ch === '.') {
        // Detect narrow 1-2 cell corridor/doorway thresholds bounded by opposite '#' walls
        const w = cellToWorld(c, r);
        const wallNS = SHIP_MAP[r - 1]?.[c] === '#' && SHIP_MAP[r + 1]?.[c] === '#';
        const wallEW = SHIP_MAP[r]?.[c - 1] === '#' && SHIP_MAP[r]?.[c + 1] === '#';
        if (wallNS && !wallEW && c % 4 === 0) {
          sillStrips.push({ x: w.x, z: w.z, yaw: Math.PI / 2 });
        } else if (wallEW && !wallNS && r % 4 === 0) {
          sillStrips.push({ x: w.x, z: w.z, yaw: 0 });
        }
      }
    }
  }

  if (exposedFaces.length > 0) {
    const baseboardGeo = sharedGeo('arch_baseboard', () => new THREE.BoxGeometry(CELL_SIZE, 0.14, 0.08));
    const corniceGeo = sharedGeo('arch_cornice', () => new THREE.BoxGeometry(CELL_SIZE, 0.12, 0.09));
    const pilasterGeo = sharedGeo('arch_pilaster', () => new THREE.BoxGeometry(0.18, WALL_HEIGHT, 0.11));

    const baseboardInst = new THREE.InstancedMesh(baseboardGeo, trimMat, exposedFaces.length);
    const corniceInst = new THREE.InstancedMesh(corniceGeo, trimMat, exposedFaces.length);
    const pilasterInst = new THREE.InstancedMesh(pilasterGeo, pilasterMat, exposedFaces.length);

    exposedFaces.forEach((f, idx) => {
      const cosY = Math.cos(f.yaw);
      const sinY = Math.sin(f.yaw);
      // Local +Z faces outward for yaw=0 (wait: r-1 has z = -halfCell, outward normal is -Z -> yaw=0 local -Z,
      // Wait: r-1 is north of '#' cell, so outward normal points -Z. For yaw=0, -Z offset uses -0.04)
      const signZ = f.yaw === 0 ? -1 : f.yaw === Math.PI ? 1 : 0;
      const signX = f.yaw === Math.PI / 2 ? 1 : f.yaw === -Math.PI / 2 ? -1 : 0;
      const rotY = Math.abs(sinY) > 0.5 ? Math.PI / 2 : 0;

      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(f.x + signX * 0.035, 0.07, f.z + signZ * 0.035);
      dummy.updateMatrix();
      baseboardInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(f.x + signX * 0.04, WALL_HEIGHT - 0.06, f.z + signZ * 0.04);
      dummy.updateMatrix();
      corniceInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(f.x + signX * 0.045 + cosY * 0, WALL_HEIGHT * 0.5, f.z + signZ * 0.045);
      dummy.updateMatrix();
      pilasterInst.setMatrixAt(idx, dummy.matrix);
    });

    [baseboardInst, corniceInst, pilasterInst].forEach((inst) => {
      inst.receiveShadow = true;
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.matrixAutoUpdate = false;
      root.add(inst);
    });
  }

  if (sillStrips.length > 0) {
    const sillGeo = sharedGeo('arch_floor_sill', () => new THREE.BoxGeometry(CELL_SIZE * 0.98, 0.016, 0.36));
    const sillInst = new THREE.InstancedMesh(sillGeo, sillMat, sillStrips.length);
    sillInst.receiveShadow = true;
    sillStrips.forEach((s, idx) => {
      dummy.position.set(s.x, 0.008, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sillInst.setMatrixAt(idx, dummy.matrix);
    });
    sillInst.instanceMatrix.needsUpdate = true;
    sillInst.computeBoundingSphere();
    sillInst.matrixAutoUpdate = false;
    root.add(sillInst);
  }
  dummy.rotation.set(0, 0, 0);

  // =========================================================================
  // OBSERVATION VIEWPORT GLASS ('G' cells)
  // Waist sill 0..1.0m, header 3.15..3.8m, transparent glass pane between
  // =========================================================================
  const glassFrameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.85,
  });
  const viewportGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });

  const sillBotGeo = sharedGeo('vp_sill_bot', () => new THREE.BoxGeometry(CELL_SIZE, 1.0, CELL_SIZE * 0.58));
  const sillTopGeo = sharedGeo('vp_sill_top', () => new THREE.BoxGeometry(CELL_SIZE, 0.65, CELL_SIZE * 0.58));
  const paneGeo = sharedGeo('vp_pane', () => new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT - 1.65, 0.12));

  glassCells.forEach((pos) => {
    const sillBottom = new THREE.Mesh(sillBotGeo, glassFrameMat);
    sillBottom.position.set(pos.x, 0.5, pos.z);
    sillBottom.updateMatrix();
    sillBottom.matrixAutoUpdate = false;
    root.add(sillBottom);
    wallMeshes.push(sillBottom);

    const sillTop = new THREE.Mesh(sillTopGeo, glassFrameMat);
    sillTop.position.set(pos.x, WALL_HEIGHT - 0.325, pos.z);
    sillTop.updateMatrix();
    sillTop.matrixAutoUpdate = false;
    root.add(sillTop);
    wallMeshes.push(sillTop);

    const pane = new THREE.Mesh(paneGeo, viewportGlassMat);
    pane.position.set(pos.x, 1.0 + (WALL_HEIGHT - 1.65) * 0.5, pos.z);
    pane.updateMatrix();
    pane.matrixAutoUpdate = false;
    root.add(pane);
  });

  // =========================================================================
  // JUPITER + STARFIELD beyond north viewport
  // bridgeCenter = cellToWorld(21.5, 0), Jupiter radius 28 at (x+4, 6, z-56)
  // =========================================================================
  const jupMat = new THREE.MeshStandardMaterial({
    map: textures.jupiterColor,
    roughness: 0.85,
    metalness: 0.05,
    emissive: 0x3b2214,
    emissiveIntensity: 0.38,
  });
  const jupiterMesh = new THREE.Mesh(
    sharedGeo('world_jupiter', () => new THREE.SphereGeometry(28, 28, 18)),
    jupMat
  );
  const bridgeCenter = cellToWorld(HOLO_TABLE_CELL.col, 0);
  jupiterMesh.position.set(bridgeCenter.x + 4, 6, bridgeCenter.z - 56);
  root.add(jupiterMesh);

  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 210;
    starPos[i * 3 + 1] = (Math.random() - 0.3) * 95;
    starPos[i * 3 + 2] = bridgeCenter.z - 22 - Math.random() * 115;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  root.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.35, sizeAttenuation: true })
    )
  );

  // =========================================================================
  // CEILING RIBS & OVERHEAD PIPES on '.' cells
  // =========================================================================
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x161d28,
    roughness: 0.52,
    metalness: 0.72,
  });
  const ribGeo = sharedGeo('world_rib', () => new THREE.BoxGeometry(CELL_SIZE * 0.96, 0.18, 0.22));
  const ribPositions: { x: number; z: number }[] = [];
  for (let r = 1; r < GRID_ROWS - 1; r += 2) {
    for (let c = 1; c < GRID_COLS - 1; c += 2) {
      if (SHIP_MAP[r][c] === '.') ribPositions.push(cellToWorld(c, r));
    }
  }
  const ribInstanced = new THREE.InstancedMesh(ribGeo, ribMat, ribPositions.length);
  ribPositions.forEach((p, idx) => {
    dummy.position.set(p.x, WALL_HEIGHT - 0.09, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribInstanced.setMatrixAt(idx, dummy.matrix);
  });
  ribInstanced.instanceMatrix.needsUpdate = true;
  ribInstanced.computeBoundingSphere();
  ribInstanced.matrixAutoUpdate = false;
  root.add(ribInstanced);

  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.82,
  });
  const pipeGeo = sharedGeo('world_pipe', () => new THREE.CylinderGeometry(0.06, 0.06, CELL_SIZE, 6));
  const pipePositions: { x: number; z: number }[] = [];
  for (let r = 2; r < GRID_ROWS - 2; r += 3) {
    for (let c = 1; c < GRID_COLS - 1; c++) {
      if (SHIP_MAP[r][c] === '.') pipePositions.push(cellToWorld(c, r));
    }
  }
  const pipeInstanced = new THREE.InstancedMesh(pipeGeo, pipeMat, pipePositions.length);
  pipePositions.forEach((p, idx) => {
    dummy.position.set(p.x - CELL_SIZE * 0.32, WALL_HEIGHT - 0.26, p.z);
    dummy.rotation.set(0, 0, Math.PI / 2);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pipeInstanced.setMatrixAt(idx, dummy.matrix);
  });
  pipeInstanced.instanceMatrix.needsUpdate = true;
  pipeInstanced.computeBoundingSphere();
  pipeInstanced.matrixAutoUpdate = false;
  root.add(pipeInstanced);

  const pipeNsPositions: { x: number; z: number }[] = [];
  for (let r = 1; r < GRID_ROWS - 1; r++) {
    for (let c = 2; c < GRID_COLS - 2; c += 3) {
      if (SHIP_MAP[r][c] === '.') pipeNsPositions.push(cellToWorld(c, r));
    }
  }
  const pipeNsInstanced = new THREE.InstancedMesh(pipeGeo, pipeMat, pipeNsPositions.length);
  pipeNsPositions.forEach((p, idx) => {
    dummy.position.set(p.x + CELL_SIZE * 0.34, WALL_HEIGHT - 0.34, p.z);
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pipeNsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  dummy.rotation.set(0, 0, 0);
  pipeNsInstanced.instanceMatrix.needsUpdate = true;
  pipeNsInstanced.computeBoundingSphere();
  pipeNsInstanced.matrixAutoUpdate = false;
  root.add(pipeNsInstanced);

  // =========================================================================
  // SECTOR SIGNAGE from MAP_ROOMS labels
  // =========================================================================
  MAP_ROOMS.forEach((room) => {
    const tex = textures.createSectorSignTexture(room.code, room.short, room.color);
    const plate = createSectorSignPlate(tex);
    const w = cellToWorld(room.labelX, room.labelZ);
    plate.position.set(w.x, 2.28, w.z);
    plate.rotation.y = 0;
    freezeStaticTree(plate);
    root.add(plate);
  });

  // =========================================================================
  // CEILING FANS
  // =========================================================================
  const fanBlades: THREE.Group[] = [];
  [
    { col: 21.5, row: 8.5 },
    { col: 21.5, row: 2 },
    { col: 2, row: 4 },
    { col: 5, row: 14 },
    { col: 33, row: 4 },
    { col: 40, row: 3 },
    { col: 37, row: 14 },
    { col: 4, row: 24 },
    { col: 5, row: 35 },
    { col: 19, row: 26 },
    { col: 37, row: 24 },
    { col: 34.5, row: 32 },
  ].forEach((fc) => {
    const fan = createCeilingFanModel();
    const w = cellToWorld(fc.col, fc.row);
    fan.group.position.set(w.x, WALL_HEIGHT, w.z);
    root.add(fan.group);
    fanBlades.push(fan.blades);
  });

  // =========================================================================
  // WALL CONDUIT & ELECTRICAL PANELS
  // =========================================================================
  const animatedScreenMats: { mat: THREE.MeshStandardMaterial; phase: number; spark?: boolean }[] = [];
  const sparkCoords: { x: number; y: number; z: number; phase: number }[] = [];
  const tmpColor = new THREE.Color();

  const conduitSpecs: {
    col: number;
    row: number;
    ox: number;
    oz: number;
    rotY: number;
    color: number;
    spark?: boolean;
  }[] = [
    { col: 20, row: 6, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 23, row: 6, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 1, row: 21, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf97316, spark: true },
    { col: 1, row: 32, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x22d3ee, spark: true },
    { col: 19, row: 22, ox: 0, oz: 0.45, rotY: Math.PI, color: 0xd97706, spark: true },
    { col: 29, row: 24, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 29, row: 33, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xef4444, spark: true },
    { col: 1, row: 14, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x2dd4bf },
    { col: 33, row: 4, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 2, row: 4, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x38bdf8 },
    { col: 42, row: 13, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x93c5fd },
    { col: 20, row: 28, ox: 0, oz: -0.45, rotY: 0, color: 0xef4444, spark: true },
  ];

  conduitSpecs.forEach((cs, idx) => {
    const { group, ledMat } = createWallConduitPanelModel(cs.color);
    const w = cellToWorld(cs.col, cs.row);
    group.position.set(w.x + cs.ox * CELL_SIZE, 0, w.z + cs.oz * CELL_SIZE);
    group.rotation.y = cs.rotY;
    freezeStaticTree(group);
    root.add(group);
    animatedScreenMats.push({ mat: ledMat, phase: idx * 1.4, spark: cs.spark });
    if (cs.spark) {
      sparkCoords.push({
        x: w.x + cs.ox * CELL_SIZE * 0.55,
        y: 1.7,
        z: w.z + cs.oz * CELL_SIZE * 0.55,
        phase: idx * 2.17,
      });
    }
  });

  // =========================================================================
  // SERVER RACKS — data/server racks in Engineering, Security, Reactor
  // =========================================================================
  const serverRackSpecs: { col: number; row: number; ox: number; oz: number; rotY: number }[] = [
    { col: 5, row: 24, ox: -0.4, oz: 0, rotY: Math.PI / 2 },
    { col: 10, row: 25, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 3, row: 29, ox: -0.4, oz: 0, rotY: Math.PI / 2 },
    { col: 8, row: 30, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 30, row: 8, ox: 0, oz: -0.45, rotY: 0 },
    { col: 33, row: 10, ox: 0, oz: -0.45, rotY: 0 },
    { col: 40, row: 10, ox: 0.45, oz: 0, rotY: -Math.PI / 2 },
    { col: 5, row: 36, ox: -0.4, oz: 0, rotY: Math.PI / 2 },
    { col: 11, row: 37, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 18, row: 28, ox: 0, oz: 0.45, rotY: Math.PI },
    { col: 25, row: 30, ox: 0, oz: -0.45, rotY: 0 },
    { col: 18, row: 4, ox: 0, oz: 0.45, rotY: Math.PI },
    { col: 26, row: 4, ox: 0, oz: 0.45, rotY: Math.PI },
  ];

  const serverRacks: THREE.Group[] = [];
  const serverRackGeo = sharedGeo('server_rack', () => new THREE.BoxGeometry(0.68, 1.8, 0.55));
  const serverRackMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.35,
    metalness: 0.88,
  });
  const serverBlinkMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.0,
    roughness: 0.2,
    metalness: 0.5,
  });

  serverRackSpecs.forEach((sr, idx) => {
    const rackGroup = new THREE.Group();
    const w = cellToWorld(sr.col, sr.row);

    const body = new THREE.Mesh(serverRackGeo, serverRackMat);
    body.position.set(0, 0.9, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    rackGroup.add(body);

    const panelCount = 8;
    for (let i = 0; i < panelCount; i++) {
      const panel = new THREE.Mesh(
        sharedGeo('server_panel', () => new THREE.BoxGeometry(0.52, 0.16, 0.02)),
        i % 3 === 0 ? serverBlinkMat : serverRackMat
      );
      panel.position.set(0, 0.1 + i * 0.22, 0.286);
      rackGroup.add(panel);
    }

    const vent = new THREE.Mesh(
      sharedGeo('server_vent', () => new THREE.BoxGeometry(0.6, 0.1, 0.45)),
      new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.4, metalness: 0.9 })
    );
    vent.position.set(0, 1.85, 0);
    rackGroup.add(vent);

    const conduit = new THREE.Mesh(
      sharedGeo('server_cond', () => new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6)),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.8 })
    );
    conduit.position.set(0, 0.35, -0.3);
    conduit.rotation.x = Math.PI / 2;
    rackGroup.add(conduit);

    rackGroup.position.set(w.x + sr.ox * CELL_SIZE, 0, w.z + sr.oz * CELL_SIZE);
    rackGroup.rotation.y = sr.rotY;
    freezeStaticTree(rackGroup);
    root.add(rackGroup);
    serverRacks.push(rackGroup);

    addCollider(buckets, sr.col, sr.row, {
      type: 'obb', x: rackGroup.position.x, z: rackGroup.position.z,
      halfW: 0.35, halfD: 0.3, yaw: sr.rotY, maxY: 1.8,
    });
  });

  let serverRackAnimTime = 0;
  const serverRackAnimate = (dt: number) => {
    serverRackAnimTime += dt;
    for (let i = 0; i < serverRacks.length; i++) {
      const rack = serverRacks[i];
      rack.children.forEach((child, idx) => {
        if (child instanceof THREE.Mesh && child.material === serverBlinkMat) {
          const flicker = Math.sin(serverRackAnimTime * (3 + idx * 0.5) + i) * 0.4 + 0.6;
          (child.material as THREE.MeshStandardMaterial).emissiveIntensity = flicker;
        }
      });
    }
  };

  // =========================================================================
  // FUSE BOXES — compact electrical distribution boxes
  // =========================================================================
  const fuseBoxSpecs: { col: number; row: number; ox: number; oz: number; rotY: number }[] = [
    { col: 17, row: 22, ox: -0.4, oz: 0, rotY: Math.PI / 2 },
    { col: 26, row: 22, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 16, row: 35, ox: -0.4, oz: 0, rotY: Math.PI / 2 },
    { col: 27, row: 35, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 4, row: 38, ox: 0, oz: 0.45, rotY: Math.PI },
    { col: 12, row: 39, ox: 0, oz: -0.45, rotY: 0 },
    { col: 6, row: 26, ox: -0.4, oz: 0, rotY: Math.PI / 2 },
    { col: 9, row: 27, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 38, row: 7, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 36, row: 26, ox: 0, oz: 0.45, rotY: Math.PI },
    { col: 41, row: 30, ox: 0.4, oz: 0, rotY: -Math.PI / 2 },
    { col: 30, row: 35, ox: -0.4, oz: 0, rotY: Math.PI / 2 },
  ];

  const fuseBoxes: { group: THREE.Group; indicatorMat: THREE.MeshStandardMaterial }[] = [];
  const fuseBoxGeo = sharedGeo('fuse_box', () => new THREE.BoxGeometry(0.45, 0.6, 0.15));
  const fuseBoxMat = new THREE.MeshStandardMaterial({
    color: 0x2d3748,
    roughness: 0.4,
    metalness: 0.8,
  });

  fuseBoxSpecs.forEach((fb, idx) => {
    const boxGroup = new THREE.Group();
    const w = cellToWorld(fb.col, fb.row);

    const box = new THREE.Mesh(fuseBoxGeo, fuseBoxMat);
    box.position.set(0, 1.1, 0);
    box.castShadow = true;
    box.receiveShadow = true;
    boxGroup.add(box);

    const fuseSlotGeo = sharedGeo('fuse_slot', () => new THREE.CylinderGeometry(0.018, 0.018, 0.08, 6));
    const fuseSlotMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.7,
    });
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const slot = new THREE.Mesh(fuseSlotGeo, fuseSlotMat);
        slot.position.set((c - 1.5) * 0.085, 1.1 + 0.1 - r * 0.15, 0.09);
        boxGroup.add(slot);
      }
    }

    const indicatorMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    const indicator = new THREE.Mesh(
      sharedGeo('fuse_ind', () => new THREE.BoxGeometry(0.06, 0.06, 0.03)),
      indicatorMat
    );
    indicator.position.set(0, 1.35, 0.09);
    boxGroup.add(indicator);

    const conduit = new THREE.Mesh(
      sharedGeo('fuse_cond', () => new THREE.CylinderGeometry(0.025, 0.025, 0.4, 6)),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.8 })
    );
    conduit.position.set(0, 0.55, 0.05);
    conduit.rotation.x = Math.PI / 2;
    boxGroup.add(conduit);

    boxGroup.position.set(w.x + fb.ox * CELL_SIZE, 0, w.z + fb.oz * CELL_SIZE);
    boxGroup.rotation.y = fb.rotY;
    freezeStaticTree(boxGroup);
    root.add(boxGroup);
    fuseBoxes.push({ group: boxGroup, indicatorMat });

    addCollider(buckets, fb.col, fb.row, {
      type: 'obb', x: boxGroup.position.x, z: boxGroup.position.z,
      halfW: 0.25, halfD: 0.1, yaw: fb.rotY, maxY: 1.3,
    });
  });

  let fuseBoxAnimTime = 0;
  const fuseBoxAnimate = (dt: number) => {
    fuseBoxAnimTime += dt;
    for (const fb of fuseBoxes) {
      const flicker = Math.sin(fuseBoxAnimTime * 1.5 + Math.random() * 0.1) * 0.15 + 0.85;
      fb.indicatorMat.emissiveIntensity = flicker;
    }
  };

  // =========================================================================
  // CONTROL PANELS — wall-mounted control interfaces with displays
  // =========================================================================
  const controlPanelSpecs: { col: number; row: number; ox: number; oz: number; rotY: number; color: number }[] = [
    { col: 19, row: 1, ox: 0, oz: 0.45, rotY: Math.PI, color: 0x38bdf8 },
    { col: 24, row: 1, ox: 0, oz: 0.45, rotY: Math.PI, color: 0x38bdf8 },
    { col: 17, row: 7, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x38bdf8 },
    { col: 26, row: 7, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x38bdf8 },
    { col: 4, row: 24, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf97316 },
    { col: 11, row: 26, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0xf97316 },
    { col: 3, row: 30, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf97316 },
    { col: 6, row: 34, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x22d3ee },
    { col: 10, row: 36, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x22d3ee },
    { col: 30, row: 9, ox: 0, oz: -0.45, rotY: 0, color: 0xf59e0b },
    { col: 38, row: 11, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0xf59e0b },
    { col: 4, row: 16, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x10b981 },
    { col: 9, row: 18, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x10b981 },
    { col: 17, row: 17, ox: 0, oz: 0.45, rotY: Math.PI, color: 0x0891b2 },
    { col: 26, row: 17, ox: 0, oz: 0.45, rotY: Math.PI, color: 0x0891b2 },
    { col: 37, row: 24, ox: 0, oz: -0.45, rotY: 0, color: 0xca8a04 },
    { col: 40, row: 28, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0xca8a04 },
  ];

  const controlPanels: { group: THREE.Group; screenMat: THREE.MeshStandardMaterial }[] = [];
  const cpPanelGeo = sharedGeo('cp_panel', () => new THREE.BoxGeometry(0.55, 0.7, 0.08));
  const cpScreenGeo = sharedGeo('cp_screen', () => new THREE.BoxGeometry(0.42, 0.3, 0.02));
  const cpButtonGeo = sharedGeo('cp_btn', () => new THREE.BoxGeometry(0.04, 0.04, 0.02));

  controlPanelSpecs.forEach((cp, idx) => {
    const panelGroup = new THREE.Group();
    const w = cellToWorld(cp.col, cp.row);

    const panel = new THREE.Mesh(cpPanelGeo, new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.85,
    }));
    panel.position.set(0, 1.25, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    panelGroup.add(panel);

    const screenMat = new THREE.MeshStandardMaterial({
      color: cp.color,
      emissive: cp.color,
      emissiveIntensity: 1.2,
      roughness: 0.15,
    });
    const screen = new THREE.Mesh(cpScreenGeo, screenMat);
    screen.position.set(0, 1.35, 0.05);
    panelGroup.add(screen);

    const buttonMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.3,
      metalness: 0.9,
    });
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        const btn = new THREE.Mesh(cpButtonGeo, buttonMat);
        btn.position.set((c - 0.5) * 0.12, 1.0 - r * 0.15, 0.05);
        panelGroup.add(btn);
      }
    }

    const conduit = new THREE.Mesh(
      sharedGeo('cp_cond', () => new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6)),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.8 })
    );
    conduit.position.set(0, 0.5, 0.05);
    conduit.rotation.x = Math.PI / 2;
    panelGroup.add(conduit);

    panelGroup.position.set(w.x + cp.ox * CELL_SIZE, 0, w.z + cp.oz * CELL_SIZE);
    panelGroup.rotation.y = cp.rotY;
    freezeStaticTree(panelGroup);
    root.add(panelGroup);
    controlPanels.push({ group: panelGroup, screenMat });

    addCollider(buckets, cp.col, cp.row, {
      type: 'obb', x: panelGroup.position.x, z: panelGroup.position.z,
      halfW: 0.3, halfD: 0.06, yaw: cp.rotY, maxY: 1.5,
    });
  });

  let controlPanelAnimTime = 0;
  const controlPanelAnimate = (dt: number) => {
    controlPanelAnimTime += dt;
    for (const cp of controlPanels) {
      const pulse = Math.sin(controlPanelAnimTime * 2) * 0.15 + 0.85;
      cp.screenMat.emissiveIntensity = pulse;
    }
  };

  // =========================================================================
  // WALL PIPE RUNS — horizontal pipe runs along walls
  // =========================================================================
  const wallPipeSpecs: { col: number; row: number; ox: number; oz: number; rotY: number; len: number }[] = [
    { col: 2, row: 23, ox: -0.48, oz: 0, rotY: 0, len: 4 },
    { col: 2, row: 28, ox: -0.48, oz: 0, rotY: 0, len: 4 },
    { col: 13, row: 24, ox: 0.48, oz: 0, rotY: 0, len: 3 },
    { col: 15, row: 26, ox: -0.48, oz: 0, rotY: 0, len: 5 },
    { col: 28, row: 26, ox: 0.48, oz: 0, rotY: 0, len: 5 },
    { col: 14, row: 33, ox: -0.48, oz: 0, rotY: 0, len: 4 },
    { col: 29, row: 33, ox: 0.48, oz: 0, rotY: 0, len: 4 },
    { col: 1, row: 35, ox: -0.48, oz: 0, rotY: 0, len: 6 },
    { col: 13, row: 37, ox: 0.48, oz: 0, rotY: 0, len: 5 },
    { col: 28, row: 24, ox: -0.48, oz: 0, rotY: 0, len: 4 },
    { col: 42, row: 28, ox: 0.48, oz: 0, rotY: 0, len: 3 },
  ];

  const wallPipeMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.88,
  });
  const pipeSupportMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.4,
    metalness: 0.8,
  });

  wallPipeSpecs.forEach((wp) => {
    const w = cellToWorld(wp.col, wp.row);
    const pipeGroup = new THREE.Group();

    const pipeLen = wp.len * CELL_SIZE * 0.9;
    const pipe = new THREE.Mesh(
      sharedGeo('wall_pipe_h', () => new THREE.CylinderGeometry(0.08, 0.08, pipeLen, 8)),
      wallPipeMat
    );
    pipe.position.set(0, 1.8, 0);
    pipe.rotation.z = Math.PI / 2;
    pipe.castShadow = true;
    pipe.receiveShadow = true;
    pipeGroup.add(pipe);

    for (let i = 0; i <= wp.len; i++) {
      const bracket = new THREE.Mesh(
        sharedGeo('pipe_bracket', () => new THREE.BoxGeometry(0.12, 0.25, 0.12)),
        pipeSupportMat
      );
      bracket.position.set((i - wp.len / 2) * CELL_SIZE * 0.9, 1.8, 0);
      bracket.castShadow = true;
      bracket.receiveShadow = true;
      pipeGroup.add(bracket);
    }

    const valve = new THREE.Mesh(
      sharedGeo('pipe_valve', () => new THREE.CylinderGeometry(0.12, 0.12, 0.1, 8)),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.9 })
    );
    valve.position.set(-pipeLen / 2 - 0.15, 1.8, 0);
    valve.rotation.z = Math.PI / 2;
    pipeGroup.add(valve);

    pipeGroup.position.set(w.x + wp.ox * CELL_SIZE, 0, w.z + wp.oz * CELL_SIZE);
    pipeGroup.rotation.y = wp.rotY;
    freezeStaticTree(pipeGroup);
    root.add(pipeGroup);
  });

  // =========================================================================
  // CEILING SPRINKLER HEADS — fire suppression system
  // =========================================================================
  const sprinklerMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.9,
  });
  const sprinklerGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.3,
  });

  const sprinklerPositions: { x: number; z: number }[] = [];
  for (let r = 2; r < GRID_ROWS - 2; r += 4) {
    for (let c = 2; c < GRID_COLS - 2; c += 4) {
      if (SHIP_MAP[r][c] === '.') {
        const pos = cellToWorld(c, r);
        if (r % 8 !== 0 || c % 8 !== 0) {
          sprinklerPositions.push(pos);
        }
      }
    }
  }

  sprinklerPositions.forEach((pos) => {
    const sprinklerGroup = new THREE.Group();

    const base = new THREE.Mesh(
      sharedGeo('sprink_base', () => new THREE.CylinderGeometry(0.08, 0.06, 0.08, 8)),
      sprinklerMat
    );
    base.position.set(0, WALL_HEIGHT - 0.04, 0);
    sprinklerGroup.add(base);

    const deflector = new THREE.Mesh(
      sharedGeo('sprink_def', () => new THREE.ConeGeometry(0.18, 0.06, 8)),
      sprinklerMat
    );
    deflector.position.set(0, WALL_HEIGHT - 0.14, 0);
    deflector.rotation.x = Math.PI;
    sprinklerGroup.add(deflector);

    const bulb = new THREE.Mesh(
      sharedGeo('sprink_bulb', () => new THREE.SphereGeometry(0.025, 8, 6)),
      sprinklerGlassMat
    );
    bulb.position.set(0, WALL_HEIGHT - 0.17, 0);
    sprinklerGroup.add(bulb);

    const connector = new THREE.Mesh(
      sharedGeo('sprink_conn', () => new THREE.CylinderGeometry(0.025, 0.025, 0.15, 6)),
      sprinklerMat
    );
    connector.position.set(0, WALL_HEIGHT + 0.05, 0);
    sprinklerGroup.add(connector);

    freezeStaticTree(sprinklerGroup);
    root.add(sprinklerGroup);
  });

  // =========================================================================
  // FLOOR CABLE RUNS — cable trays along floor in maintenance areas
  // =========================================================================
  const floorCableSpecs: { col: number; row: number; ox: number; oz: number; rotY: number; len: number }[] = [
    { col: 16, row: 23, ox: 0, oz: 0.45, rotY: Math.PI / 2, len: 4 },
    { col: 27, row: 23, ox: 0, oz: -0.45, rotY: -Math.PI / 2, len: 4 },
    { col: 15, row: 31, ox: 0, oz: 0.45, rotY: Math.PI / 2, len: 5 },
    { col: 28, row: 31, ox: 0, oz: -0.45, rotY: -Math.PI / 2, len: 5 },
    { col: 2, row: 25, ox: -0.45, oz: 0, rotY: 0, len: 3 },
    { col: 13, row: 33, ox: 0.45, oz: 0, rotY: 0, len: 3 },
    { col: 3, row: 38, ox: -0.45, oz: 0, rotY: 0, len: 3 },
    { col: 11, row: 38, ox: 0.45, oz: 0, rotY: 0, len: 3 },
  ];

  const floorCableTrayMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.5,
    metalness: 0.7,
  });
  const floorCableMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.8,
  });

  floorCableSpecs.forEach((fc) => {
    const w = cellToWorld(fc.col, fc.row);
    const cableGroup = new THREE.Group();

    const trayLen = fc.len * CELL_SIZE * 0.9;
    const tray = new THREE.Mesh(
      sharedGeo('floor_tray', () => new THREE.BoxGeometry(trayLen, 0.06, 0.25)),
      floorCableTrayMat
    );
    tray.position.set(0, 0.03, 0);
    tray.receiveShadow = true;
    cableGroup.add(tray);

    for (let i = 0; i < 3; i++) {
      const cable = new THREE.Mesh(
        sharedGeo('floor_cable', () => new THREE.CylinderGeometry(0.02, 0.02, trayLen, 6)),
        floorCableMat
      );
      cable.position.set(0, 0.08, (i - 1) * 0.07);
      cable.rotation.x = Math.PI / 2;
      cableGroup.add(cable);
    }

    cableGroup.position.set(w.x + fc.ox * CELL_SIZE, 0, w.z + fc.oz * CELL_SIZE);
    cableGroup.rotation.y = fc.rotY;
    freezeStaticTree(cableGroup);
    root.add(cableGroup);
  });

  // =========================================================================
  // HAZARD FLOOR DECALS — Security Armory threshold + Exit Blast Doors
  // =========================================================================
  const hazardMat = new THREE.MeshStandardMaterial({
    map: textures.hazardColor,
    roughness: 0.6,
    metalness: 0.3,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const secHazFloor = new THREE.Mesh(
    sharedGeo('haz_sec', () => new THREE.PlaneGeometry(CELL_SIZE * 0.65, CELL_SIZE)),
    hazardMat
  );
  secHazFloor.rotation.x = -Math.PI / 2;
  const secDoorWorld = cellToWorld(secDoorCell.col, secDoorCell.row);
  secHazFloor.position.set(secDoorWorld.x, 0.016, secDoorWorld.z);
  secHazFloor.updateMatrix();
  secHazFloor.matrixAutoUpdate = false;
  root.add(secHazFloor);

  // =========================================================================
  // CENTRAL OPERATIONS HOLOGRAPHIC TACTICAL TABLE
  // (col: 21.5, row: 8.5) — circular collider radius 0.94, height 1.15m
  // =========================================================================
  const holoTable = createBridgeHoloTableModel();
  const holoPos = cellToWorld(HOLO_TABLE_CELL.col, HOLO_TABLE_CELL.row);
  holoTable.group.position.set(holoPos.x, 0, holoPos.z);
  root.add(holoTable.group);

  addCollider(buckets, Math.floor(HOLO_TABLE_CELL.col), Math.floor(HOLO_TABLE_CELL.row), {
    type: 'circle', x: holoPos.x, z: holoPos.z, r: 0.94, maxY: 1.15,
  });

  // =========================================================================
  // CONSOLE DESKS
  // =========================================================================
  [
    { col: 20, row: 1, ox: -0.25, oz: 0, rotY: Math.PI, color: 0x38bdf8 },
    { col: 23, row: 1, ox: -0.25, oz: 0, rotY: Math.PI, color: 0x38bdf8 },
    { col: 17, row: 6, ox: -0.28, oz: 0, rotY: Math.PI / 2, color: 0x38bdf8 },
    { col: 26, row: 6, ox: 0.28, oz: 0, rotY: -Math.PI / 2, color: 0x38bdf8 },
    { col: 17, row: 15, ox: -0.24, oz: 0, rotY: 0, color: 0x38bdf8 },
    { col: 26, row: 15, ox: -0.24, oz: 0, rotY: 0, color: 0x38bdf8 },
    { col: 29, row: 5, ox: -0.25, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 5, row: 29, ox: 0.25, oz: 0, rotY: Math.PI, color: 0xf97316 },
    { col: 10, row: 40, ox: 0.24, oz: 0, rotY: Math.PI, color: 0x22d3ee },
    { col: 36, row: 33, ox: -0.24, oz: 0, rotY: 0, color: 0xef4444 },
  ].forEach((dc, idx) => {
    const desk = createConsoleDeskModel(dc.color);
    const w = cellToWorld(dc.col, dc.row);
    desk.group.position.set(w.x + dc.ox * CELL_SIZE, 0, w.z + dc.oz * CELL_SIZE);
    desk.group.rotation.y = dc.rotY;
    freezeStaticTree(desk.group);
    root.add(desk.group);
    animatedScreenMats.push({ mat: desk.screenMat, phase: idx * 0.9 });

    addCollider(buckets, dc.col, dc.row, {
      type: 'obb', x: desk.group.position.x, z: desk.group.position.z,
      halfW: 0.5, halfD: 0.5, yaw: dc.rotY, maxY: 0.8,
    });
  });

  // =========================================================================
  // MEDICAL FACILITY — GURNEYS & CRYO PODS
  // =========================================================================
  [
    { col: 2, row: 15, ox: 0.15, oz: 0, rotY: 0 },
    { col: 5, row: 15, ox: 0, oz: 0, rotY: 0 },
  ].forEach((gm, idx) => {
    const gurney = createMedbayGurneyModel();
    const w = cellToWorld(gm.col, gm.row);
    gurney.group.position.set(w.x + gm.ox * CELL_SIZE, 0, w.z + gm.oz * CELL_SIZE);
    gurney.group.rotation.y = gm.rotY;
    freezeStaticTree(gurney.group);
    root.add(gurney.group);
    animatedScreenMats.push({ mat: gurney.screenMat, phase: idx * 1.7 });

    addCollider(buckets, gm.col, gm.row, {
      type: 'obb', x: gurney.group.position.x, z: gurney.group.position.z,
      halfW: 0.5, halfD: 1.0, yaw: gm.rotY, maxY: 1.0,
    });
  });

  [
    { col: 9, row: 15, ox: -0.25, oz: 0, rotY: 0 },
    { col: 8, row: 17, ox: 0, oz: 0, rotY: Math.PI },
  ].forEach((cp) => {
    const pod = createCryoPodModel();
    const w = cellToWorld(cp.col, cp.row);
    pod.position.set(w.x + cp.ox * CELL_SIZE, 0, w.z + cp.oz * CELL_SIZE);
    freezeStaticTree(pod);
    root.add(pod);

    addCollider(buckets, cp.col, cp.row, {
      type: 'circle', x: pod.position.x, z: pod.position.z, r: 0.6, maxY: 2.0,
    });
  });

  // =========================================================================
  // RESEARCH LABS — BIO-CONTAINMENT SPECIMEN TANKS & CARTS
  // =========================================================================
  [
    { col: 5, row: 6 },
    { col: 12, row: 5 },
  ].forEach((lt) => {
    const tank = createLabTankModel();
    const w = cellToWorld(lt.col, lt.row);
    tank.position.set(w.x, 0, w.z);
    freezeStaticTree(tank);
    root.add(tank);

    addCollider(buckets, lt.col, lt.row, {
      type: 'circle', x: tank.position.x, z: tank.position.z, r: 0.7, maxY: 1.8,
    });
  });

  [
    { col: 6, row: 8, ox: 0, oz: 0, rotY: 0.35 },
    { col: 3, row: 8, ox: -0.2, oz: 0, rotY: -0.25 },
    { col: 6, row: 17, ox: 0.2, oz: 0, rotY: 0.2 },
  ].forEach((lc) => {
    const cart = createLabCartModel(0x2dd4bf);
    const w = cellToWorld(lc.col, lc.row);
    cart.position.set(w.x + lc.ox * CELL_SIZE, 0, w.z + lc.oz * CELL_SIZE);
    cart.rotation.y = lc.rotY;
    freezeStaticTree(cart);
    root.add(cart);

    addCollider(buckets, lc.col, lc.row, {
      type: 'obb',
      x: cart.position.x,
      z: cart.position.z,
      halfW: 0.44,
      halfD: 0.28,
      yaw: lc.rotY,
      maxY: 0.96,
    });
  });

  // =========================================================================
  // CREW QUARTERS — BUNK BEDS & LOCKER BANKS
  // =========================================================================
  [
    { col: 35, row: 15, ox: 0.15, oz: 0, rotY: 0 },
    { col: 39, row: 13, ox: -0.22, oz: 0, rotY: 0 },
  ].forEach((bk) => {
    const bunk = createBunkBedModel();
    const w = cellToWorld(bk.col, bk.row);
    bunk.position.set(w.x + bk.ox * CELL_SIZE, 0, w.z + bk.oz * CELL_SIZE);
    bunk.rotation.y = bk.rotY;
    freezeStaticTree(bunk);
    root.add(bunk);

    addCollider(buckets, bk.col, bk.row, {
      type: 'obb', x: bunk.position.x, z: bunk.position.z,
      halfW: 0.6, halfD: 1.1, yaw: bk.rotY, maxY: 1.6,
    });
  });

  [
    { col: 34, row: 9, ox: 0.32, oz: 0, rotY: Math.PI },
    { col: 35, row: 17, ox: 0.3, oz: 0, rotY: Math.PI },
    { col: 40, row: 17, ox: 0.28, oz: 0, rotY: -Math.PI / 2 },
  ].forEach((lk) => {
    const locker = createLockerBankModel();
    const w = cellToWorld(lk.col, lk.row);
    locker.position.set(w.x + lk.ox * CELL_SIZE, 0, w.z + lk.oz * CELL_SIZE);
    locker.rotation.y = lk.rotY;
    freezeStaticTree(locker);
    root.add(locker);

    addCollider(buckets, lk.col, lk.row, {
      type: 'obb', x: locker.position.x, z: locker.position.z,
      halfW: 0.6, halfD: 0.8, yaw: lk.rotY, maxY: 1.8,
    });
  });

  // =========================================================================
  // SECURITY ARMORY — WEAPON RACKS
  // =========================================================================
  [
    { col: 37, row: 4, ox: -0.34, oz: 0, rotY: 0 },
    { col: 39, row: 4, ox: -0.34, oz: 0, rotY: 0 },
  ].forEach((wr) => {
    const rack = createWeaponRackModel();
    const w = cellToWorld(wr.col, wr.row);
    rack.position.set(w.x + wr.ox * CELL_SIZE, 0, w.z + wr.oz * CELL_SIZE);
    rack.rotation.y = wr.rotY;
    freezeStaticTree(rack);
    root.add(rack);

    addCollider(buckets, wr.col, wr.row, {
      type: 'obb', x: rack.position.x, z: rack.position.z,
      halfW: 0.7, halfD: 0.4, yaw: wr.rotY, maxY: 1.6,
    });
  });

  // =========================================================================
  // CARGO STACKS
  // =========================================================================
  const cargoPlacements = [
    { col: 22, row: 17, ox: 0.15, oz: 0.15, rotY: 0.2 },
    { col: 37, row: 7, ox: -0.1, oz: 0.1, rotY: 0.1 },
    { col: 3, row: 23, ox: -0.1, oz: 0.2, rotY: 1.9 },
    { col: 35, row: 23, ox: 0, oz: 0.1, rotY: 0 },
    { col: 40, row: 25, ox: 0, oz: -0.25, rotY: -0.25 },
    { col: 39, row: 29, ox: 0.1, oz: 0.35, rotY: 0.35 },
    { col: 39, row: 35, ox: 0.1, oz: 0.1, rotY: -0.15 },
    { col: 7, row: 25, ox: -0.1, oz: 0.1, rotY: 0.6 },
    { col: 11, row: 34, ox: 0.1, oz: -0.1, rotY: 0.4 },
    { col: 4, row: 40, ox: -0.1, oz: 0.1, rotY: 1.1 },
    { col: 25, row: 25, ox: 0, oz: 0.2, rotY: 0.2 },
    { col: 35, row: 27, ox: 0.1, oz: 0, rotY: 0.7 },
    { col: 32, row: 35, ox: -0.1, oz: 0.1, rotY: 0.3 },
  ];
  const bigCrateInst = new THREE.InstancedMesh(
    sharedGeo('cargo_big', () => new THREE.BoxGeometry(0.95, 0.82, 0.88)),
    mats.crateBody,
    cargoPlacements.length
  );
  const bandInst = new THREE.InstancedMesh(
    sharedGeo('cargo_band', () => new THREE.BoxGeometry(0.97, 0.12, 0.9)),
    mats.crateStripe,
    cargoPlacements.length
  );
  const topCrateInst = new THREE.InstancedMesh(
    sharedGeo('cargo_top', () => new THREE.BoxGeometry(0.56, 0.48, 0.56)),
    mats.crateBody,
    cargoPlacements.length
  );
  const barrelInst = new THREE.InstancedMesh(
    sharedGeo('cargo_barrel', () => new THREE.CylinderGeometry(0.24, 0.24, 0.78, 8)),
    mats.barrelRed,
    cargoPlacements.length
  );

  const parentMat = new THREE.Matrix4();
  const childMat = new THREE.Matrix4();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const unitScale = new THREE.Vector3(1, 1, 1);

  cargoPlacements.forEach((cs, idx) => {
    const w = cellToWorld(cs.col, cs.row);
    tmpEuler.set(0, cs.rotY, 0);
    tmpQuat.setFromEuler(tmpEuler);
    parentMat.compose(new THREE.Vector3(w.x + (cs.ox ?? 0) * CELL_SIZE, 0, w.z + (cs.oz ?? 0) * CELL_SIZE), tmpQuat, unitScale);

    childMat.compose(new THREE.Vector3(-0.18, 0.41, 0), tmpQuat.set(0, 0, 0, 1), unitScale);
    bigCrateInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));

    childMat.compose(new THREE.Vector3(-0.18, 0.62, 0), tmpQuat.set(0, 0, 0, 1), unitScale);
    bandInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));

    tmpEuler.set(0, 0.28, 0);
    tmpQuat.setFromEuler(tmpEuler);
    childMat.compose(new THREE.Vector3(-0.22, 1.06, 0.04), tmpQuat, unitScale);
    topCrateInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));

    childMat.compose(new THREE.Vector3(0.46, 0.39, 0.16), tmpQuat.set(0, 0, 0, 1), unitScale);
    barrelInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));

    addCollider(buckets, cs.col, cs.row, {
      type: 'obb', x: w.x + (cs.ox ?? 0) * CELL_SIZE, z: w.z + (cs.oz ?? 0) * CELL_SIZE,
      halfW: 0.6, halfD: 0.6, yaw: cs.rotY, maxY: 1.2,
    });
  });

  [bigCrateInst, bandInst, topCrateInst, barrelInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    root.add(inst);
  });

  // =========================================================================
  // REACTOR CORE TURBINE COLUMN
  // =========================================================================
  const reactorGroup = createReactorCoreModel();
  const reactorPos = cellToWorld(REACTOR_CORE_CELL.col, REACTOR_CORE_CELL.row);
  reactorGroup.position.set(reactorPos.x, 0, reactorPos.z);
  root.add(reactorGroup);

  addCollider(buckets, REACTOR_CORE_CELL.col, REACTOR_CORE_CELL.row, {
    type: 'circle', x: reactorGroup.position.x, z: reactorGroup.position.z, r: 1.48, maxY: WALL_HEIGHT,
  });

  // =========================================================================
  // BARREL CLUSTERS (Grounded y=0 on open non-overlapping walkable cells)
  // =========================================================================
  const barrelPlacements = [
    { col: 8, row: 25, ox: 0.1, oz: -0.1, scale: 1.0 },
    { col: 9, row: 34, ox: -0.1, oz: 0.1, scale: 0.94 },
    { col: 4, row: 38, ox: 0.15, oz: -0.1, scale: 1.04 },
    { col: 22, row: 25, ox: 0, oz: 0.1, scale: 0.96 },
    { col: 37, row: 27, ox: -0.1, oz: 0.1, scale: 1.02 },
    { col: 32, row: 36, ox: 0.1, oz: 0.1, scale: 0.95 },
  ];
  barrelPlacements.forEach((bp) => {
    const w = cellToWorld(bp.col, bp.row);
    const barrel = createBarrelModel();
    barrel.position.set(w.x + bp.ox * CELL_SIZE, 0, w.z + bp.oz * CELL_SIZE);
    barrel.scale.setScalar(bp.scale);
    freezeStaticTree(barrel);
    root.add(barrel);

    addCollider(buckets, bp.col, bp.row, {
      type: 'circle',
      x: barrel.position.x,
      z: barrel.position.z,
      r: 0.3 * bp.scale,
      maxY: 0.86 * bp.scale,
    });
  });

  // =========================================================================
  // DEBRIS CLUSTERS
  // =========================================================================
  const debrisPlacements = [
    { col: 12, row: 8, ox: 0.1, oz: -0.1, rotY: 0.4 },
    { col: 3, row: 27, ox: 0, oz: 0, rotY: 0.5 },
    { col: 18, row: 23, ox: 0, oz: 0, rotY: 0.8 },
    { col: 17, row: 34, ox: 0, oz: 0, rotY: 1.4 },
  ];
  debrisPlacements.forEach((db) => {
    const cluster = createDebrisClusterModel();
    const w = cellToWorld(db.col, db.row);
    cluster.position.set(w.x + (db.ox ?? 0) * CELL_SIZE, 0, w.z + (db.oz ?? 0) * CELL_SIZE);
    cluster.rotation.y = db.rotY;
    freezeStaticTree(cluster);
    root.add(cluster);

    addCollider(buckets, db.col, db.row, {
      type: 'circle', x: cluster.position.x, z: cluster.position.z, r: 0.5, maxY: 0.6,
    });
  });

  // =========================================================================
  // FLOOR GRATES
  // =========================================================================
  const floorGrateSpecs = [
    { col: 21, row: 8, color: 0x38bdf8 },
    { col: 21, row: 15, color: 0x38bdf8 },
    { col: 21, row: 4, color: 0x60a5fa },
    { col: 5, row: 3, color: 0x2dd4bf },
    { col: 5, row: 14, color: 0x2dd4bf },
    { col: 33, row: 4, color: 0xf59e0b },
    { col: 40, row: 4, color: 0xef4444 },
    { col: 37, row: 14, color: 0x93c5fd },
    { col: 4, row: 24, color: 0xf97316 },
    { col: 5, row: 32, color: 0x22d3ee },
    { col: 21, row: 22, color: 0xd97706 },
    { col: 21, row: 28, color: 0xd97706 },
    { col: 37, row: 24, color: 0xf59e0b },
    { col: 34, row: 32, color: 0xef4444 },
  ];
  const grateRimInst = new THREE.InstancedMesh(
    sharedGeo('grate_rim', () => new THREE.BoxGeometry(1.36, 0.03, 1.36)),
    mats.reactorFrame,
    floorGrateSpecs.length
  );
  const grateSlatInst = new THREE.InstancedMesh(
    sharedGeo('grate_slat', () => new THREE.BoxGeometry(1.2, 0.024, 0.11)),
    mats.grateBar,
    floorGrateSpecs.length * 5
  );
  const grateGlowInst = new THREE.InstancedMesh(
    sharedGeo('grate_glow', () => new THREE.BoxGeometry(1.1, 0.015, 1.1)),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    floorGrateSpecs.length
  );
  floorGrateSpecs.forEach((fg, idx) => {
    const w = cellToWorld(fg.col, fg.row);
    dummy.position.set(w.x, 0.015, w.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    grateRimInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(w.x, 0.012, w.z);
    dummy.updateMatrix();
    grateGlowInst.setMatrixAt(idx, dummy.matrix);
    grateGlowInst.setColorAt(idx, tmpColor.setHex(fg.color));

    for (let s = -2; s <= 2; s++) {
      dummy.position.set(w.x, 0.025, w.z + s * 0.23);
      dummy.updateMatrix();
      grateSlatInst.setMatrixAt(idx * 5 + (s + 2), dummy.matrix);
    }
  });
  [grateRimInst, grateGlowInst, grateSlatInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    root.add(inst);
  });
  if (grateGlowInst.instanceColor) grateGlowInst.instanceColor.needsUpdate = true;

  // =========================================================================
  // AMBIENT DUST MOTES
  // =========================================================================
  const dustCount = isSoftwareGl ? 140 : 320;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * (shipWidth - 8);
    dustPositions[i * 3 + 1] = 0.25 + Math.random() * (WALL_HEIGHT - 0.5);
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * (shipDepth - 8);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.055,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    })
  );
  root.add(dustPoints);

  // =========================================================================
  // RISING COOLANT STEAM PLUMES
  // =========================================================================
  const steamPlumes: SteamPlume[] = [
    { col: 5.5, row: 32.5 },
    { col: 2.5, row: 24.5 },
    { col: 19.2, row: 24.5 },
    { col: 19.2, row: 28.5 },
    { col: 33.5, row: 24.5 },
    { col: 34.5, row: 33.5 },
  ].map((sp) => {
    const count = 10;
    const pos = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const base = cellToWorld(sp.col, sp.row);
    const baseVec = new THREE.Vector3(base.x, 0.2, base.z);
    for (let i = 0; i < count; i++) {
      phases[i] = i / count;
      pos[i * 3] = baseVec.x + (Math.random() - 0.5) * 0.42;
      pos[i * 3 + 1] = baseVec.y + phases[i] * 2.4;
      pos[i * 3 + 2] = baseVec.z + (Math.random() - 0.5) * 0.42;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xa5f3fc,
        size: 0.24,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    root.add(points);
    return { points, basePos: baseVec, phases };
  });

  // =========================================================================
  // MISSION STATIONS
  // =========================================================================
  const missionStations: MissionStationInstance[] = MISSION_STATION_SPECS.map((ms) => {
    const rig = createMissionStationModel(ms.missionId);
    const base = cellToWorld(ms.col, ms.row);
    const pos = new THREE.Vector3(
      base.x + ms.offsetX * CELL_SIZE,
      0,
      base.z + ms.offsetZ * CELL_SIZE
    );
    rig.group.position.copy(pos);
    rig.group.rotation.y = ms.rotY;
    freezeStaticTree(rig.group);
    root.add(rig.group);

    addCollider(buckets, ms.col, ms.row, {
      type: 'obb', x: pos.x, z: pos.z,
      halfW: 0.5, halfD: 0.5, yaw: ms.rotY, maxY: 1.1,
    });

    return {
      missionId: ms.missionId,
      rig,
      position: pos,
      completed: false,
    };
  });

  // =========================================================================
  // SECURITY ARMORY DOOR ('S' at col 35, row 6) + SECURITY OVERRIDE TERMINAL (col 30, row 5)
  // =========================================================================
  const secDoorMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.85,
  });
  const securityDoorMesh = new THREE.Mesh(
    sharedGeo('sec_door_mesh', () => new THREE.BoxGeometry(0.38, WALL_HEIGHT, CELL_SIZE)),
    secDoorMat
  );
  securityDoorMesh.position.set(secDoorWorld.x, WALL_HEIGHT * 0.5, secDoorWorld.z);
  securityDoorMesh.receiveShadow = true;

  const securityDoorBlocker = new THREE.Mesh(
    sharedGeo('sec_door_blk', () => new THREE.BoxGeometry(0.42, WALL_HEIGHT, CELL_SIZE)),
    mats.invisMat
  );
  securityDoorBlocker.position.copy(securityDoorMesh.position);
  root.add(securityDoorMesh, securityDoorBlocker);
  wallMeshes.push(securityDoorBlocker);

  const termWorld = cellToWorld(SECURITY_TERMINAL_CELL.col, SECURITY_TERMINAL_CELL.row);
  const securityTerminalPos = new THREE.Vector3(termWorld.x, 0, termWorld.z);
  const terminalGroup = new THREE.Group();
  terminalGroup.position.copy(securityTerminalPos);
  const termPedestal = new THREE.Mesh(
    sharedGeo('sec_term_ped', () => new THREE.BoxGeometry(0.7, 1.15, 0.5)),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7 })
  );
  termPedestal.position.y = 0.575;
  const securityLedMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
  });
  const termScreen = new THREE.Mesh(
    sharedGeo('sec_term_scr', () => new THREE.BoxGeometry(0.56, 0.34, 0.08)),
    securityLedMat
  );
  termScreen.position.set(0, 1.28, 0.14);
  termScreen.rotation.x = -0.35;
  terminalGroup.add(termPedestal, termScreen);
  freezeStaticTree(terminalGroup);
  root.add(terminalGroup);

  addCollider(buckets, SECURITY_TERMINAL_CELL.col, SECURITY_TERMINAL_CELL.row, {
    type: 'obb', x: securityTerminalPos.x, z: securityTerminalPos.z,
    halfW: 0.55, halfD: 0.35, yaw: 0, maxY: 1.55,
  });

  // =========================================================================
  // EMERGENCY ESCAPE BLAST DOORS ('D' at col 34 & 35, row 37)
  // =========================================================================
  const exitLeftPos = cellToWorld(EXIT_DOOR_CELLS[0][0], EXIT_DOOR_CELLS[0][1]);
  const exitRightPos = cellToWorld(EXIT_DOOR_CELLS[1][0], EXIT_DOOR_CELLS[1][1]);
  const exitCenterX = (exitLeftPos.x + exitRightPos.x) * 0.5;
  const exitCenterZ = exitLeftPos.z;

  const hazFloor = new THREE.Mesh(
    sharedGeo('haz_exit', () => new THREE.PlaneGeometry(CELL_SIZE * 2, CELL_SIZE * 0.9)),
    hazardMat
  );
  hazFloor.rotation.x = -Math.PI / 2;
  hazFloor.position.set(exitCenterX, 0.018, exitCenterZ - CELL_SIZE * 0.45);
  hazFloor.updateMatrix();
  hazFloor.matrixAutoUpdate = false;
  root.add(hazFloor);

  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x2b3340,
    roughness: 0.38,
    metalness: 0.82,
  });
  const doorWidth = CELL_SIZE;
  const exitDoorGeo = sharedGeo('exit_door_wing', () => new THREE.BoxGeometry(doorWidth, WALL_HEIGHT, 0.38));
  const exitDoorLeft = new THREE.Mesh(exitDoorGeo, doorMat);
  exitDoorLeft.position.set(exitCenterX - doorWidth * 0.5, WALL_HEIGHT * 0.5, exitCenterZ);
  exitDoorLeft.receiveShadow = true;

  const exitDoorRight = new THREE.Mesh(exitDoorGeo, doorMat);
  exitDoorRight.position.set(exitCenterX + doorWidth * 0.5, WALL_HEIGHT * 0.5, exitCenterZ);
  exitDoorRight.receiveShadow = true;

  const exitDoorHitBlocker = new THREE.Mesh(
    sharedGeo('exit_door_blk', () => new THREE.BoxGeometry(doorWidth * 2, WALL_HEIGHT, 0.42)),
    mats.invisMat
  );
  exitDoorHitBlocker.position.set(exitCenterX, WALL_HEIGHT * 0.5, exitCenterZ);
  root.add(exitDoorLeft, exitDoorRight, exitDoorHitBlocker);
  wallMeshes.push(exitDoorHitBlocker);

  const exitBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const exitBeaconMesh = new THREE.Mesh(
    sharedGeo('exit_beacon_bar', () => new THREE.BoxGeometry(1.6, 0.22, 0.55)),
    exitBeaconMat
  );
  exitBeaconMesh.position.set(exitCenterX, WALL_HEIGHT - 0.35, exitCenterZ - 0.15);
  exitBeaconMesh.updateMatrix();
  exitBeaconMesh.matrixAutoUpdate = false;
  root.add(exitBeaconMesh);

  const exitBeaconLight = new THREE.PointLight(0xef4444, 4.0, 12, 2);
  exitBeaconLight.position.set(exitCenterX, WALL_HEIGHT - 0.7, exitCenterZ - 1.2);
  root.add(exitBeaconLight);

  const padPos = cellToWorld(EXIT_PAD_CENTER_CELL.col, EXIT_PAD_CENTER_CELL.row);
  const extractPad = new THREE.Mesh(
    sharedGeo('extract_pad_ring', () => new THREE.RingGeometry(1.1, 1.55, 24)),
    new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
  );
  extractPad.rotation.x = -Math.PI / 2;
  extractPad.position.set(padPos.x, 0.025, padPos.z);
  extractPad.updateMatrix();
  extractPad.matrixAutoUpdate = false;
  root.add(extractPad);

  // =========================================================================
  // SEARCHABLE DRAWERS (52)
  // =========================================================================
  const drawerPlacements = generateDrawerPlacements();
  const drawers: DrawerInstance[] = drawerPlacements.map((dp) => {
    const rig = createDrawerCabinetModel();
    const base = cellToWorld(dp.col, dp.row);
    const pos = new THREE.Vector3(
      base.x + dp.offsetX * CELL_SIZE,
      0,
      base.z + dp.offsetZ * CELL_SIZE
    );
    rig.group.position.copy(pos);
    rig.group.rotation.y = dp.rotY;
    root.add(rig.group);

    addCollider(buckets, dp.col, dp.row, {
      type: 'obb', x: pos.x, z: pos.z,
      halfW: 0.5, halfD: 0.4, yaw: dp.rotY, maxY: 0.9,
    });

    let lootMesh: THREE.Group | null = null;
    if (dp.loot) {
      lootMesh = createSupplyPickupModel(dp.loot);
      lootMesh.visible = false;
      rig.itemAnchor.add(lootMesh);
    }

    return {
      id: dp.id,
      rig,
      position: pos,
      opened: false,
      openProgress: 0,
      loot: dp.loot,
      lootTaken: dp.loot === null,
      lootMesh,
    };
  });

  // =========================================================================
  // WORLD SUPPLIES (26)
  // =========================================================================
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x1b222d, roughness: 0.7, metalness: 0.35 });
  const supplyCrateInst = new THREE.InstancedMesh(
    sharedGeo('ws_crate_pedestal', () => new THREE.BoxGeometry(0.62, 0.38, 0.52)),
    crateMat,
    WORLD_SUPPLIES.length
  );
  supplyCrateInst.receiveShadow = true;

  const worldSupplies: WorldSupplyInstance[] = WORLD_SUPPLIES.map((ws, idx) => {
    const base = cellToWorld(ws.col, ws.row);
    const pos = new THREE.Vector3(
      base.x + ws.offsetX * CELL_SIZE,
      0.38,
      base.z + ws.offsetZ * CELL_SIZE
    );
    dummy.position.set(pos.x, 0.19, pos.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    supplyCrateInst.setMatrixAt(idx, dummy.matrix);

    addCollider(buckets, ws.col, ws.row, {
      type: 'circle', x: pos.x, z: pos.z, r: 0.35, maxY: 0.7,
    });

    const mesh = createSupplyPickupModel(ws.loot);
    mesh.position.copy(pos);
    root.add(mesh);

    return {
      id: ws.id,
      type: ws.loot,
      mesh,
      position: pos,
      collected: false,
      isDrop: false,
    };
  });
  supplyCrateInst.instanceMatrix.needsUpdate = true;
  supplyCrateInst.computeBoundingSphere();
  supplyCrateInst.matrixAutoUpdate = false;
  root.add(supplyCrateInst);

  // =========================================================================
  // EMERGENCY LIGHTS (17)
  // =========================================================================
  const fixtureInstMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: preset.id === 'high' ? 1.35 : preset.id === 'medium' ? 0.85 : 0.35,
    roughness: 0.35,
    metalness: 0.15,
    envMapIntensity: preset.envMapIntensity * 0.5,
  });
  const fixtureFrameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.82,
  });
  const fixtureHousingInst = new THREE.InstancedMesh(
    sharedGeo('emerg_fixture_housing', () => new THREE.BoxGeometry(0.78, 0.06, 0.34)),
    fixtureFrameMat,
    EMERGENCY_LIGHTS.length
  );
  const fixtureInst = new THREE.InstancedMesh(
    sharedGeo('emerg_fixture_bar', () => new THREE.BoxGeometry(0.6, 0.08, 0.2)),
    fixtureInstMat,
    EMERGENCY_LIGHTS.length
  );

  const pooledLights: THREE.PointLight[] = [];
  for (let i = 0; i < POOL_LIGHT_COUNT; i++) {
    const pl = new THREE.PointLight(0xffffff, 0, 12, 1.65);
    root.add(pl);
    pooledLights.push(pl);
  }
  const pooledSparkLight = new THREE.PointLight(0x93c5fd, 0, 6.0, 1.8);
  root.add(pooledSparkLight);

  const fixtureSpecs: EmergencyFixtureSpec[] = EMERGENCY_LIGHTS.map((lp, idx) => {
    const pos = cellToWorld(lp.col, lp.row);
    dummy.position.set(pos.x, WALL_HEIGHT - 0.03, pos.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    fixtureHousingInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(pos.x, WALL_HEIGHT - 0.06, pos.z);
    dummy.updateMatrix();
    fixtureInst.setMatrixAt(idx, dummy.matrix);
    fixtureInst.setColorAt(idx, tmpColor.setHex(lp.color));

    return {
      x: pos.x,
      y: WALL_HEIGHT - 0.55,
      z: pos.z,
      baseColor: lp.color,
      baseIntensity: lp.intensity,
      distance: lp.distance,
      flicker: Boolean(lp.flicker),
      phase: idx * 1.91,
      curIntensity: lp.intensity,
    };
  });
  fixtureHousingInst.instanceMatrix.needsUpdate = true;
  fixtureHousingInst.computeBoundingSphere();
  fixtureHousingInst.matrixAutoUpdate = false;
  fixtureInst.instanceMatrix.needsUpdate = true;
  if (fixtureInst.instanceColor) fixtureInst.instanceColor.needsUpdate = true;
  fixtureInst.computeBoundingSphere();
  fixtureInst.matrixAutoUpdate = false;
  root.add(fixtureHousingInst, fixtureInst);

  const hemi = new THREE.HemisphereLight(0x2c405e, 0x080c12, 0.28);
  root.add(hemi);

  let doorOpenAmount = 0;
  let secDoorOpenAmount = 0;
  let nextDropId = 1;

  const distScratch = fixtureSpecs.map((_, idx) => ({ idx, distSq: 0 }));

  return {
    root,
    wallMeshes,
    drawers,
    worldSupplies,
    missionStations,
    exitDoorLeft,
    exitDoorRight,
    exitDoorHitBlocker,
    exitBeaconLight,
    exitBeaconMat,
    securityDoorMesh,
    securityDoorBlocker,
    securityTerminalPos,
    securityLedMat,
    reactorGroup,
    jupiterMesh,
    dustPoints,
    steamPlumes,
    propColliders: buckets.flat(),
    setExitUnlocked: (unlocked: boolean) => {
      if (unlocked) {
        exitBeaconMat.color.setHex(0x10b981);
        exitBeaconMat.emissive.setHex(0x10b981);
        exitBeaconLight.color.setHex(0x10b981);
        exitDoorHitBlocker.visible = false;
      } else {
        exitBeaconMat.color.setHex(0xef4444);
        exitBeaconMat.emissive.setHex(0xef4444);
        exitBeaconLight.color.setHex(0xef4444);
        exitDoorHitBlocker.visible = true;
      }
    },
    setSecurityUnlocked: (unlocked: boolean) => {
      securityDoorBlocker.visible = !unlocked;
      securityLedMat.color.setHex(unlocked ? 0x10b981 : 0xf59e0b);
      securityLedMat.emissive.setHex(unlocked ? 0x10b981 : 0xf59e0b);
    },
    setMissionProgressVisual: (missionId: MissionId, countDone: number, completed: boolean) => {
      const station = missionStations.find((m) => m.missionId === missionId);
      if (!station) return;
      station.completed = completed;
      if (completed) {
        station.rig.ledMat.color.setHex(0x10b981);
        station.rig.ledMat.emissive.setHex(0x10b981);
        station.rig.screenMat.color.setHex(0x10b981);
        station.rig.screenMat.emissive.setHex(0x10b981);
      }
      station.rig.pipMats.forEach((pm, idx) => {
        const lit = completed || idx < countDone;
        pm.color.setHex(lit ? 0x10b981 : 0x1e293b);
        pm.emissive.setHex(lit ? 0x10b981 : 0x1e293b);
        pm.emissiveIntensity = lit ? 1.5 : 0.25;
      });
    },
    spawnDroppedSupply: (type: SupplyType, x: number, z: number) => {
      const mesh = createSupplyPickupModel(type);
      const pos = new THREE.Vector3(x, 0.015, z);
      mesh.position.copy(pos);
      root.add(mesh);
      worldSupplies.push({
        id: `drop_${nextDropId++}`,
        type,
        mesh,
        position: pos,
        collected: false,
        isDrop: true,
      });
    },
    assignLightsForCamera: (
      camX: number,
      camZ: number,
      escapePhase: boolean,
      maxLights: number,
      elapsed: number
    ) => {
      const budget = Math.min(POOL_LIGHT_COUNT, Math.max(1, maxLights));
      for (let i = 0; i < fixtureSpecs.length; i++) {
        const f = fixtureSpecs[i];
        const dx = f.x - camX;
        const dz = f.z - camZ;
        distScratch[i].idx = i;
        distScratch[i].distSq = dx * dx + dz * dz;
      }
      distScratch.sort((a, b) => a.distSq - b.distSq);

      const lightMult = preset.id === 'high' ? 0.92 : preset.id === 'medium' ? 0.78 : 0.62;
      const alarmPulse = 0.55 + Math.sin(elapsed * 5.2) * 0.45;
      for (let slot = 0; slot < POOL_LIGHT_COUNT; slot++) {
        const pl = pooledLights[slot];
        if (slot < budget) {
          const spec = fixtureSpecs[distScratch[slot].idx];
          pl.position.set(spec.x, spec.y, spec.z);
          pl.distance = spec.distance;
          if (escapePhase && distScratch[slot].idx % 2 === 0) {
            pl.color.setHex(0xdc2626);
            pl.intensity = spec.curIntensity * (0.95 + alarmPulse * 0.75) * lightMult;
          } else {
            pl.color.setHex(spec.baseColor);
            pl.intensity = spec.curIntensity * lightMult;
          }
        } else {
          pl.intensity = 0;
        }
      }

      if (maxLights >= 4 && sparkCoords.length > 0) {
        let bestSp = sparkCoords[0];
        let bestD = Infinity;
        for (let i = 0; i < sparkCoords.length; i++) {
          const s = sparkCoords[i];
          const d = (s.x - camX) ** 2 + (s.z - camZ) ** 2;
          if (d < bestD) {
            bestD = d;
            bestSp = s;
          }
        }
        const burst = Math.sin(elapsed * 33 + bestSp.phase) * Math.sin(elapsed * 5.7 + bestSp.phase);
        pooledSparkLight.position.set(bestSp.x, bestSp.y, bestSp.z);
        pooledSparkLight.intensity = burst > 0.78 && bestD < 320 ? 3.5 : 0;
      } else {
        pooledSparkLight.intensity = 0;
      }
    },
    setEffectsLevel: (level: 0 | 1 | 2) => {
      dustPoints.visible = level >= 1;
      for (const sp of steamPlumes) {
        sp.points.visible = level >= 2;
      }
    },
    rebuildTextures: (nextTextures: ProceduralTextureSet) => {
      floorMat.map = nextTextures.floorColor;
      floorMat.roughnessMap = nextTextures.floorRoughness;
      floorMat.metalnessMap = isLow ? null : nextTextures.floorMetalness;
      if (!isLow) {
        floorMat.normalMap = nextTextures.floorNormal;
        floorMat.aoMap = nextTextures.floorAO;
      }
      floorMat.needsUpdate = true;

      ceilMat.map = nextTextures.ceilingColor;
      if (!isLow) {
        ceilMat.normalMap = nextTextures.ceilingNormal;
        ceilMat.aoMap = nextTextures.ceilingAO;
      }
      ceilMat.needsUpdate = true;

      wallMat.map = nextTextures.wallColor;
      wallMat.bumpMap = nextTextures.wallBump;
      wallMat.roughnessMap = isLow ? null : nextTextures.wallRoughness;
      wallMat.metalnessMap = isLow ? null : nextTextures.wallMetalness;
      if (!isLow) {
        wallMat.normalMap = nextTextures.wallNormal;
        wallMat.aoMap = nextTextures.wallAO;
      }
      wallMat.needsUpdate = true;

      hazardMat.map = nextTextures.hazardColor;
      hazardMat.needsUpdate = true;

      jupMat.map = nextTextures.jupiterColor;
      jupMat.needsUpdate = true;
    },
    resetLoot: () => {
      for (let i = worldSupplies.length - 1; i >= 0; i--) {
        if (worldSupplies[i].isDrop) {
          root.remove(worldSupplies[i].mesh);
          worldSupplies.splice(i, 1);
        }
      }
      const nextPlacements = generateDrawerPlacements();
      drawers.forEach((d, idx) => {
        const nextLoot = nextPlacements[idx]?.loot ?? null;
        d.opened = false;
        d.openProgress = 0;
        d.rig.drawerGroup.position.z = 0.02;
        d.rig.ledMat.color.setHex(0xf59e0b);
        d.rig.ledMat.emissive.setHex(0xf59e0b);
        d.loot = nextLoot;
        d.lootTaken = nextLoot === null;
        if (d.lootMesh) {
          d.rig.itemAnchor.remove(d.lootMesh);
          d.lootMesh = null;
        }
        if (nextLoot) {
          d.lootMesh = createSupplyPickupModel(nextLoot);
          d.lootMesh.visible = false;
          d.rig.itemAnchor.add(d.lootMesh);
        }
      });
      for (const ws of worldSupplies) {
        ws.collected = false;
        ws.mesh.visible = true;
      }
      missionStations.forEach((ms) => {
        ms.completed = false;
        const baseHex =
          ms.missionId === 'electrical'
            ? 0xf59e0b
            : ms.missionId === 'comms'
              ? 0x38bdf8
              : 0xef4444;
        ms.rig.ledMat.color.setHex(baseHex);
        ms.rig.ledMat.emissive.setHex(baseHex);
        ms.rig.screenMat.color.setHex(baseHex);
        ms.rig.screenMat.emissive.setHex(baseHex);
        ms.rig.pipMats.forEach((pm) => {
          pm.color.setHex(0x1e293b);
          pm.emissive.setHex(ms.missionId === 'exit_repair' ? 0xef4444 : 0x1e293b);
          pm.emissiveIntensity = 0.35;
        });
      });
    },
    restoreWorldState: (saved) => {
      const openedMap = new Map(saved.openedDrawers.map((d) => [d.id, d]));
      for (const d of drawers) {
        const entry = openedMap.get(d.id);
        if (!entry) continue;
        d.opened = true;
        d.openProgress = 1;
        d.rig.drawerGroup.position.z = 0.46;
        d.loot = entry.loot;
        d.lootTaken = entry.lootTaken;
        if (d.lootMesh) {
          d.rig.itemAnchor.remove(d.lootMesh);
          d.lootMesh = null;
        }
        if (entry.loot && !entry.lootTaken) {
          d.lootMesh = createSupplyPickupModel(entry.loot);
          d.lootMesh.visible = true;
          d.rig.itemAnchor.add(d.lootMesh);
        }
        const emptyOrTaken = !entry.loot || entry.lootTaken;
        d.rig.ledMat.color.setHex(emptyOrTaken ? 0x334155 : 0x10b981);
        d.rig.ledMat.emissive.setHex(emptyOrTaken ? 0x1e293b : 0x10b981);
      }

      const collectedSet = new Set(saved.collectedSupplyIds);
      for (const ws of worldSupplies) {
        if (collectedSet.has(ws.id)) {
          ws.collected = true;
          ws.mesh.visible = false;
        }
      }

      for (const ds of saved.droppedSupplies) {
        const mesh = createSupplyPickupModel(ds.type);
        const pos = new THREE.Vector3(ds.x, 0.015, ds.z);
        mesh.position.copy(pos);
        root.add(mesh);
        worldSupplies.push({
          id: `drop_${nextDropId++}`,
          type: ds.type,
          mesh,
          position: pos,
          collected: false,
          isDrop: true,
        });
      }
    },
    update: (
      dt: number,
      elapsed: number,
      exitUnlocked: boolean,
      securityUnlocked: boolean,
      escapePhase: boolean,
      effectsLevel: 0 | 1 | 2
    ) => {
      jupiterMesh.rotation.y = elapsed * 0.018;
      holoTable.holoCore.rotation.y = elapsed * 0.55;
      holoTable.holoCore.position.y = 1.24 + Math.sin(elapsed * 2.1) * 0.04;

      for (let i = 0; i < fanBlades.length; i++) {
        fanBlades[i].rotation.y += dt * (4.2 + (i % 3) * 1.1);
      }

      for (let i = 0; i < animatedScreenMats.length; i++) {
        const am = animatedScreenMats[i];
        if (am.spark) {
          const burst = Math.sin(elapsed * 29 + am.phase) * Math.sin(elapsed * 7.3 + am.phase);
          am.mat.emissiveIntensity = burst > 0.72 ? 3.2 : 0.45;
        } else {
          am.mat.emissiveIntensity = 0.85 + Math.sin(elapsed * 2.5 + am.phase) * 0.25;
        }
      }

      if (effectsLevel >= 1 && dustPoints.visible) {
        dustPoints.position.y = Math.sin(elapsed * 0.42) * 0.14;
        dustPoints.rotation.y = Math.sin(elapsed * 0.08) * 0.03;
      }

      if (effectsLevel >= 2) {
        for (let s = 0; s < steamPlumes.length; s++) {
          const plume = steamPlumes[s];
          if (!plume.points.visible) continue;
          const pAttr = plume.points.geometry.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < pAttr.count; i++) {
            plume.phases[i] = (plume.phases[i] + dt * 0.32) % 1;
            const ph = plume.phases[i];
            const swirl = Math.sin(elapsed * 1.8 + i + s) * 0.25 * ph;
            pAttr.setXYZ(
              i,
              plume.basePos.x + swirl,
              plume.basePos.y + ph * 2.6,
              plume.basePos.z + Math.cos(elapsed * 1.6 + i) * 0.25 * ph
            );
          }
          pAttr.needsUpdate = true;
        }
      }

      const alarmPulse = 0.55 + Math.sin(elapsed * 5.2) * 0.45;
      let fixtureColorsDirty = false;
      for (let i = 0; i < fixtureSpecs.length; i++) {
        const f = fixtureSpecs[i];
        if (escapePhase && i % 2 === 0) {
          fixtureInst.setColorAt(i, tmpColor.setHex(0xdc2626).multiplyScalar(0.55 + alarmPulse * 0.65));
          fixtureColorsDirty = true;
        } else if (escapePhase) {
          fixtureInst.setColorAt(i, tmpColor.setHex(f.baseColor));
          fixtureColorsDirty = true;
        }
        if (f.flicker) {
          const wave =
            Math.sin(elapsed * 8.2 + f.phase) * 0.5 +
            Math.sin(elapsed * 27.0 + f.phase * 2.3) * 0.5;
          f.curIntensity = wave > 0.65 ? f.baseIntensity * 0.14 : f.baseIntensity;
        } else {
          f.curIntensity = f.baseIntensity;
        }
      }
      if (fixtureColorsDirty && fixtureInst.instanceColor) {
        fixtureInst.instanceColor.needsUpdate = true;
      }

      const targetDoor = exitUnlocked ? 1 : 0;
      doorOpenAmount = THREE.MathUtils.damp(doorOpenAmount, targetDoor, 4.5, dt);
      const slideOffset = doorOpenAmount * (doorWidth * 0.92);
      exitDoorLeft.position.x = exitCenterX - doorWidth * 0.5 - slideOffset;
      exitDoorRight.position.x = exitCenterX + doorWidth * 0.5 + slideOffset;

      const targetSec = securityUnlocked ? 1 : 0;
      secDoorOpenAmount = THREE.MathUtils.damp(secDoorOpenAmount, targetSec, 5.5, dt);
      securityDoorMesh.position.y = WALL_HEIGHT * 0.5 + secDoorOpenAmount * (WALL_HEIGHT * 0.92);

      for (let i = 0; i < drawers.length; i++) {
        const d = drawers[i];
        if (d.opened && d.openProgress < 0.999) {
          d.openProgress = THREE.MathUtils.damp(d.openProgress, 1, 9.0, dt);
          d.rig.drawerGroup.position.z = 0.02 + d.openProgress * 0.44;
        }
      }
      for (let i = 0; i < worldSupplies.length; i++) {
        const ws = worldSupplies[i];
        if (!ws.collected) {
          ws.mesh.rotation.y = elapsed * 1.1 + i;
          if (ws.isDrop) {
            ws.mesh.position.y = 0.015 + Math.abs(Math.sin(elapsed * 2.2 + i)) * 0.012;
          } else {
            ws.mesh.position.y = 0.385 + Math.abs(Math.sin(elapsed * 2.4 + i)) * 0.015;
          }
        }
      }
    },
    dispose: () => {
      floorMat.dispose();
      ceilMat.dispose();
      wallMat.dispose();
      trimMat.dispose();
      pilasterMat.dispose();
      sillMat.dispose();
      glassFrameMat.dispose();
      viewportGlassMat.dispose();
      jupMat.dispose();
      starGeo.dispose();
      ribMat.dispose();
      pipeMat.dispose();
      hazardMat.dispose();
      crateMat.dispose();
      secDoorMat.dispose();
      doorMat.dispose();
      fixtureFrameMat.dispose();
      fixtureInstMat.dispose();
      dustGeo.dispose();
      steamPlumes.forEach((sp) => sp.points.geometry.dispose());
    },
  };
}
