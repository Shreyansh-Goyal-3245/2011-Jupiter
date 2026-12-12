import * as THREE from 'three';
import {
  CELL_SIZE,
  EMERGENCY_LIGHTS,
  EXIT_DOOR_CELLS,
  EXIT_PAD_CENTER_CELL,
  GRID_COLS,
  GRID_ROWS,
  HOLO_TABLE_CELL,
  MISSION_STATION_SPECS,
  REACTOR_CORE_CELL,
  SECURITY_TERMINAL_CELL,
  SHIP_MAP,
  WALL_HEIGHT,
  WORLD_SUPPLIES,
  cellToWorld,
  generateDrawerPlacements,
} from './mapData';
import {
  DrawerCabinetRig,
  MissionStationRig,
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
import { GraphicsPresetConfig, MissionId, SupplyType } from './types';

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

  // Floor & Ceiling
  const isLow = preset.id === 'low';
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorColor,
    roughnessMap: textures.floorRoughness,
    normalMap: isLow ? null : textures.floorNormal,
    normalScale: isLow ? undefined : new THREE.Vector2(0.85, 0.85),
    aoMap: isLow ? null : textures.floorAO,
    aoMapIntensity: isLow ? 0 : 0.85,
    roughness: isLow ? 0.7 : 0.62,
    metalness: isLow ? 0.5 : 0.64,
    envMapIntensity: preset.envMapIntensity,
  });
  const floor = new THREE.Mesh(
    sharedGeo('world_floor_plane', () => new THREE.PlaneGeometry(shipWidth, shipDepth)),
    floorMat
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.updateMatrix();
  floor.matrixAutoUpdate = false;
  root.add(floor);

  const ceilMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingColor,
    normalMap: isLow ? null : textures.ceilingNormal,
    normalScale: isLow ? undefined : new THREE.Vector2(0.6, 0.6),
    aoMap: isLow ? null : textures.ceilingAO,
    aoMapIntensity: isLow ? 0 : 0.7,
    roughness: isLow ? 0.9 : 0.84,
    metalness: isLow ? 0.2 : 0.38,
    envMapIntensity: preset.envMapIntensity,
  });
  const ceiling = new THREE.Mesh(
    sharedGeo('world_ceil_plane', () => new THREE.PlaneGeometry(shipWidth, shipDepth)),
    ceilMat
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = WALL_HEIGHT;
  ceiling.updateMatrix();
  ceiling.matrixAutoUpdate = false;
  root.add(ceiling);

  // Bulkhead Walls (InstancedMesh + frozen)
  const wallGeo = sharedGeo('world_wall_box', () => new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE));
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallColor,
    bumpMap: textures.wallBump,
    bumpScale: isLow ? 0 : 0.04,
    normalMap: isLow ? null : textures.wallNormal,
    normalScale: isLow ? undefined : new THREE.Vector2(0.85, 0.85),
    aoMap: isLow ? null : textures.wallAO,
    aoMapIntensity: isLow ? 0 : 0.75,
    roughness: isLow ? 0.72 : 0.6,
    metalness: isLow ? 0.3 : 0.48,
    envMapIntensity: preset.envMapIntensity,
  });

  const wallCells: { x: number; z: number }[] = [];
  const glassCells: { x: number; z: number }[] = [];
  let secDoorCell = { col: 32, row: 4 };

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = SHIP_MAP[r][c];
      const pos = cellToWorld(c, r);
      if (ch === '#') wallCells.push(pos);
      else if (ch === 'G') glassCells.push(pos);
      else if (ch === 'S') secDoorCell = { col: c, row: r };
    }
  }

  const dummy = new THREE.Object3D();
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

  // Central Operations Observation Viewport ('G' cols 17..22, row 0) overlooking Jupiter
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

    const pane = new THREE.Mesh(paneGeo, viewportGlassMat);
    pane.position.set(pos.x, 1.0 + (WALL_HEIGHT - 1.65) * 0.5, pos.z);
    pane.updateMatrix();
    pane.matrixAutoUpdate = false;
    root.add(pane);
  });

  // Outer Deep Space Starfield + Giant Jupiter beyond North Observation Bridge (col 19.5, row 0)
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
  const bridgeCenter = cellToWorld(19.5, 0);
  jupiterMesh.position.set(bridgeCenter.x + 4, 6, bridgeCenter.z - 54);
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

  // Structural Ceiling Ribs & Overhead Pipes (InstancedMesh)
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

  // Industrial Stencil Bulkhead Sector Signage across ALL 10 sectors (matching reference A-1 / A-2 / B-1)
  [
    { col: 19.5, row: 11.2, ox: 0, oz: 0, rotY: 0, code: 'A-1', sub: 'CENTRAL OPS', accent: '#38bdf8' },
    { col: 12, row: 12, ox: -0.45, oz: 0, rotY: Math.PI / 2, code: 'A-2', sub: 'MEDICAL BAY', accent: '#2dd4bf' },
    { col: 15, row: 3, ox: -0.46, oz: 0, rotY: Math.PI / 2, code: 'B-1', sub: 'OBS BRIDGE', accent: '#60a5fa' },
    { col: 12, row: 32, ox: 0.45, oz: 0, rotY: -Math.PI / 2, code: 'B-2', sub: 'REACTOR CORE', accent: '#22d3ee' },
    { col: 13, row: 5, ox: 0.45, oz: 0, rotY: -Math.PI / 2, code: 'B-3', sub: 'RESEARCH LABS', accent: '#2dd4bf' },
    { col: 26, row: 5, ox: -0.45, oz: 0, rotY: Math.PI / 2, code: 'C-1', sub: 'SECURITY DEPT', accent: '#f59e0b' },
    { col: 27, row: 12, ox: 0.45, oz: 0, rotY: -Math.PI / 2, code: 'C-2', sub: 'CREW QUARTERS', accent: '#93c5fd' },
    { col: 10, row: 20, ox: 0.45, oz: 0, rotY: -Math.PI / 2, code: 'D-1', sub: 'ENGINEERING', accent: '#f97316' },
    { col: 28, row: 20, ox: -0.45, oz: 0, rotY: Math.PI / 2, code: 'D-2', sub: 'STORAGE DECK', accent: '#f59e0b' },
    { col: 15, row: 20, ox: -0.45, oz: 0, rotY: Math.PI / 2, code: 'M-1', sub: 'MAINTENANCE', accent: '#d97706' },
    { col: 34.5, row: 33.1, ox: 0, oz: 0, rotY: 0, code: 'E-1', sub: 'ESCAPE AIRLOCK', accent: '#ef4444' },
  ].forEach((sg) => {
    const tex = textures.createSectorSignTexture(sg.code, sg.sub, sg.accent);
    const plate = createSectorSignPlate(tex);
    const w = cellToWorld(sg.col, sg.row);
    plate.position.set(w.x + sg.ox * CELL_SIZE, 2.28, w.z + sg.oz * CELL_SIZE);
    plate.rotation.y = sg.rotY;
    freezeStaticTree(plate);
    root.add(plate);
  });

  // Animated Ceiling Ventilation Fans across key intersections
  const fanBlades: THREE.Group[] = [];
  [
    { col: 19.5, row: 14.5 },
    { col: 19.5, row: 4 },
    { col: 4, row: 3 },
    { col: 5, row: 14 },
    { col: 28, row: 4 },
    { col: 35, row: 3 },
    { col: 33, row: 14 },
    { col: 5, row: 24 },
    { col: 6.5, row: 35 },
    { col: 19, row: 26 },
    { col: 34, row: 24 },
    { col: 34.5, row: 32 },
  ].forEach((fc) => {
    const fan = createCeilingFanModel();
    const w = cellToWorld(fc.col, fc.row);
    fan.group.position.set(w.x, WALL_HEIGHT, w.z);
    root.add(fan.group);
    fanBlades.push(fan.blades);
  });

  // Wall Conduit & Electrical Junction Panels
  const animatedScreenMats: { mat: THREE.MeshStandardMaterial; phase: number; spark?: boolean }[] = [];
  const sparkCoords: { x: number; y: number; z: number; phase: number }[] = [];

  const conduitSpecs: {
    col: number;
    row: number;
    ox: number;
    oz: number;
    rotY: number;
    color: number;
    spark?: boolean;
  }[] = [
    { col: 17, row: 11, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 22, row: 11, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 1, row: 20, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf97316, spark: true },
    { col: 1, row: 32, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x22d3ee, spark: true },
    { col: 19, row: 22, ox: 0, oz: 0.45, rotY: Math.PI, color: 0xd97706, spark: true },
    { col: 29, row: 24, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 29, row: 33, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xef4444, spark: true },
    { col: 1, row: 14, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x2dd4bf },
    { col: 26, row: 3, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 13, row: 1, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x38bdf8 },
    { col: 38, row: 12, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x93c5fd },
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

  // Hazard Floor Decals (Security Armory Threshold + Exit Blast Doors)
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

  // Central Operations Holographic Tactical Table (19.5, 14.5)
  const holoTable = createBridgeHoloTableModel();
  const holoPos = cellToWorld(HOLO_TABLE_CELL.col, HOLO_TABLE_CELL.row);
  holoTable.group.position.set(holoPos.x, 0, holoPos.z);
  root.add(holoTable.group);

  // Console Desks across Central Ops, Research, Security, Escape Staging
  [
    { col: 16.5, row: 1.3, rotY: Math.PI, color: 0x38bdf8 },
    { col: 22.5, row: 1.3, rotY: Math.PI, color: 0x38bdf8 },
    { col: 28.0, row: 1.3, rotY: Math.PI, color: 0xf59e0b },
    { col: 11.2, row: 1.3, rotY: Math.PI, color: 0x2dd4bf },
    { col: 1.8, row: 5.2, rotY: Math.PI / 2, color: 0x38bdf8 },
    { col: 36.2, row: 14.8, rotY: 0, color: 0x93c5fd },
    { col: 36.5, row: 32.3, rotY: -Math.PI / 2, color: 0xef4444 },
  ].forEach((dc, idx) => {
    const desk = createConsoleDeskModel(dc.color);
    const w = cellToWorld(dc.col, dc.row);
    desk.group.position.set(w.x, 0, w.z);
    desk.group.rotation.y = dc.rotY;
    freezeStaticTree(desk.group);
    root.add(desk.group);
    animatedScreenMats.push({ mat: desk.screenMat, phase: idx * 0.9 });
  });

  // Medical Facility Surgical Gurneys & Cryo Pods
  [
    { col: 4.5, row: 12.2, rotY: 0 },
    { col: 8.2, row: 14.2, rotY: 0 },
    { col: 2.2, row: 18.0, rotY: Math.PI / 2 },
  ].forEach((gm, idx) => {
    const gurney = createMedbayGurneyModel();
    const w = cellToWorld(gm.col, gm.row);
    gurney.group.position.set(w.x, 0, w.z);
    gurney.group.rotation.y = gm.rotY;
    freezeStaticTree(gurney.group);
    root.add(gurney.group);
    animatedScreenMats.push({ mat: gurney.screenMat, phase: idx * 1.7 });
  });

  [
    { col: 10.6, row: 11.8 },
    { col: 12.2, row: 11.8 },
    { col: 6.2, row: 18.2 },
    { col: 11.8, row: 18.2 },
  ].forEach((cp) => {
    const pod = createCryoPodModel();
    const w = cellToWorld(cp.col, cp.row);
    pod.position.set(w.x, 0, w.z);
    freezeStaticTree(pod);
    root.add(pod);
  });

  // Research Laboratories Bio-Containment Specimen Tanks
  [
    { col: 2.2, row: 1.5 },
    { col: 5.8, row: 1.5 },
    { col: 11.8, row: 2.4 },
    { col: 1.6, row: 7.8 },
  ].forEach((lt) => {
    const tank = createLabTankModel();
    const w = cellToWorld(lt.col, lt.row);
    tank.position.set(w.x, 0, w.z);
    freezeStaticTree(tank);
    root.add(tank);
  });

  // Crew Quarters Bunk Beds
  [
    { col: 31.2, row: 10.4, rotY: 0 },
    { col: 36.2, row: 10.4, rotY: 0 },
    { col: 36.2, row: 18.4, rotY: Math.PI },
    { col: 28.4, row: 16.4, rotY: Math.PI / 2 },
  ].forEach((bk) => {
    const bunk = createBunkBedModel();
    const w = cellToWorld(bk.col, bk.row);
    bunk.position.set(w.x, 0, w.z);
    bunk.rotation.y = bk.rotY;
    freezeStaticTree(bunk);
    root.add(bunk);
  });

  // Reactor Core Turbine Column (SW Reactor Core Chamber)
  const reactorGroup = createReactorCoreModel();
  const reactorPos = cellToWorld(REACTOR_CORE_CELL.col, REACTOR_CORE_CELL.row);
  reactorGroup.position.set(reactorPos.x, 0, reactorPos.z);
  root.add(reactorGroup);

  // Instanced Cargo Stacks (Big Crates, Hazard Stripes, Top Crates, Coolant Barrels)
  const cargoPlacements = [
    { col: 30.2, row: 20.3, rotY: 0.2 },
    { col: 37.4, row: 21.3, rotY: 1.4 },
    { col: 33.4, row: 26.4, rotY: -0.4 },
    { col: 37.5, row: 28.4, rotY: 0.8 },
    { col: 29.4, row: 29.3, rotY: 0.1 },
    { col: 3.5, row: 22.3, rotY: 1.9 },
    { col: 9.4, row: 24.3, rotY: 0.5 },
    { col: 2.4, row: 28.3, rotY: -0.7 },
    { col: 9.6, row: 32.3, rotY: 0.4 },
    { col: 18.4, row: 24.4, rotY: -1.1 },
    { col: 24.2, row: 36.3, rotY: 0.6 },
    { col: 30.4, row: 35.4, rotY: 1.2 },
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
  const tmpPos = new THREE.Vector3();
  const unitScale = new THREE.Vector3(1, 1, 1);

  cargoPlacements.forEach((cs, idx) => {
    const w = cellToWorld(cs.col, cs.row);
    tmpEuler.set(0, cs.rotY, 0);
    tmpQuat.setFromEuler(tmpEuler);
    parentMat.compose(tmpPos.set(w.x, 0, w.z), tmpQuat, unitScale);

    // big crate
    childMat.compose(tmpPos.set(-0.18, 0.41, 0), tmpQuat.set(0, 0, 0, 1), unitScale);
    bigCrateInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));

    // stripe band
    childMat.compose(tmpPos.set(-0.18, 0.62, 0), tmpQuat.set(0, 0, 0, 1), unitScale);
    bandInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));

    // top crate
    tmpEuler.set(0, 0.28, 0);
    tmpQuat.setFromEuler(tmpEuler);
    childMat.compose(tmpPos.set(-0.22, 1.06, 0.04), tmpQuat, unitScale);
    topCrateInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));

    // red barrel
    childMat.compose(tmpPos.set(0.46, 0.39, 0.16), tmpQuat.set(0, 0, 0, 1), unitScale);
    barrelInst.setMatrixAt(idx, new THREE.Matrix4().multiplyMatrices(parentMat, childMat));
  });

  [bigCrateInst, bandInst, topCrateInst, barrelInst].forEach((inst) => {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.matrixAutoUpdate = false;
    root.add(inst);
  });

  // Security Armory Weapon Racks (Inside Vault cols 33..38, rows 1..5)
  [
    { col: 33.4, row: 2.2, rotY: Math.PI / 2 },
    { col: 33.4, row: 5.4, rotY: Math.PI / 2 },
    { col: 38.6, row: 3.5, rotY: -Math.PI / 2 },
  ].forEach((wr) => {
    const rack = createWeaponRackModel();
    const w = cellToWorld(wr.col, wr.row);
    rack.position.set(w.x, 0, w.z);
    rack.rotation.y = wr.rotY;
    freezeStaticTree(rack);
    root.add(rack);
  });

  // Crew & Armory Locker Banks
  [
    { col: 27.3, row: 11.2, rotY: Math.PI / 2 },
    { col: 38.6, row: 12.2, rotY: -Math.PI / 2 },
    { col: 31.2, row: 18.6, rotY: Math.PI },
    { col: 14.3, row: 1.5, rotY: Math.PI / 2 },
    { col: 24.7, row: 1.5, rotY: -Math.PI / 2 },
    { col: 26.3, row: 1.5, rotY: Math.PI / 2 },
    { col: 1.3, row: 11.2, rotY: Math.PI / 2 },
    { col: 1.3, row: 34.8, rotY: Math.PI / 2 },
    { col: 37.2, row: 32.3, rotY: Math.PI / 2 },
  ].forEach((lk) => {
    const locker = createLockerBankModel();
    const w = cellToWorld(lk.col, lk.row);
    locker.position.set(w.x, 0, w.z);
    locker.rotation.y = lk.rotY;
    freezeStaticTree(locker);
    root.add(locker);
  });

  // Wall Telemetry Monitors across all sectors
  [
    { col: 16, row: 11, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 23, row: 11, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 16, row: 16, ox: 0, oz: 0.45, rotY: Math.PI, color: 0x60a5fa },
    { col: 23, row: 16, ox: 0, oz: 0.45, rotY: Math.PI, color: 0x60a5fa },
    { col: 3, row: 10, ox: 0, oz: -0.45, rotY: 0, color: 0x2dd4bf },
    { col: 9, row: 16, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x2dd4bf },
    { col: 3, row: 1, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 27, row: 5, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 35, row: 1, ox: 0, oz: -0.45, rotY: 0, color: 0xef4444 },
    { col: 31, row: 14, ox: 0, oz: -0.45, rotY: 0, color: 0x93c5fd },
    { col: 5, row: 20, ox: 0, oz: -0.45, rotY: 0, color: 0xf97316 },
    { col: 8, row: 32, ox: 0, oz: -0.45, rotY: 0, color: 0x22d3ee },
    { col: 35, row: 32, ox: 0, oz: -0.45, rotY: 0, color: 0xef4444 },
  ].forEach((wm, idx) => {
    const mon = createWallMonitorModel(wm.color);
    const w = cellToWorld(wm.col, wm.row);
    mon.group.position.set(w.x + wm.ox * CELL_SIZE, 0, w.z + wm.oz * CELL_SIZE);
    mon.group.rotation.y = wm.rotY;
    freezeStaticTree(mon.group);
    root.add(mon.group);
    animatedScreenMats.push({ mat: mon.screenMat, phase: idx * 1.15 });
  });

  // Fire Extinguishers mounted near bulkheads
  [
    { col: 18, row: 12, ox: -0.46, oz: 0, rotY: Math.PI / 2 },
    { col: 21, row: 12, ox: 0.46, oz: 0, rotY: -Math.PI / 2 },
    { col: 5, row: 10, ox: 0, oz: -0.46, rotY: 0 },
    { col: 6, row: 3, ox: 0.46, oz: 0, rotY: -Math.PI / 2 },
    { col: 28, row: 7, ox: 0.46, oz: 0, rotY: -Math.PI / 2 },
    { col: 31, row: 16, ox: 0, oz: 0.46, rotY: Math.PI },
    { col: 4, row: 24, ox: 0, oz: 0.46, rotY: Math.PI },
    { col: 11, row: 33, ox: 0.46, oz: 0, rotY: -Math.PI / 2 },
    { col: 19, row: 26, ox: 0, oz: 0.46, rotY: Math.PI },
    { col: 31, row: 25, ox: 0, oz: -0.46, rotY: 0 },
    { col: 33, row: 32, ox: 0, oz: -0.46, rotY: 0 },
  ].forEach((fe) => {
    const ext = createFireExtinguisherModel();
    const w = cellToWorld(fe.col, fe.row);
    ext.position.set(w.x + fe.ox * CELL_SIZE, 0, w.z + fe.oz * CELL_SIZE);
    ext.rotation.y = fe.rotY;
    freezeStaticTree(ext);
    root.add(ext);
  });

  // Lab & Engineering Carts
  [
    { col: 3.4, row: 11.4, rotY: 0.4, color: 0x2dd4bf },
    { col: 11.4, row: 14.3, rotY: -0.3, color: 0x2dd4bf },
    { col: 3.4, row: 3.8, rotY: 0.7, color: 0x38bdf8 },
    { col: 11.2, row: 4.3, rotY: -0.5, color: 0x60a5fa },
    { col: 22.3, row: 14.3, rotY: 1.2, color: 0x38bdf8 },
    { col: 3.2, row: 24.4, rotY: 0.2, color: 0xf97316 },
    { col: 2.3, row: 36.2, rotY: -0.4, color: 0x22d3ee },
    { col: 16.3, row: 28.2, rotY: 0.5, color: 0xd97706 },
  ].forEach((lc) => {
    const cart = createLabCartModel(lc.color);
    const w = cellToWorld(lc.col, lc.row);
    cart.position.set(w.x, 0, w.z);
    cart.rotation.y = lc.rotY;
    freezeStaticTree(cart);
    root.add(cart);
  });

  // Debris Clusters
  [
    { col: 16.4, row: 7.4, rotY: 0.5 },
    { col: 22.6, row: 7.4, rotY: -0.8 },
    { col: 7.4, row: 16.4, rotY: 1.1 },
    { col: 31.4, row: 16.4, rotY: 0.3 },
    { col: 7.6, row: 22.4, rotY: -0.4 },
    { col: 18.6, row: 25.4, rotY: 0.9 },
    { col: 24.6, row: 26.4, rotY: -0.6 },
    { col: 31.4, row: 26.4, rotY: 0.2 },
    { col: 12.4, row: 35.4, rotY: 1.5 },
    { col: 22.6, row: 37.6, rotY: -1.1 },
    { col: 29.4, row: 33.4, rotY: 0.7 },
    { col: 37.4, row: 36.6, rotY: -0.3 },
  ].forEach((db) => {
    const cluster = createDebrisClusterModel();
    const w = cellToWorld(db.col, db.row);
    cluster.position.set(w.x, 0, w.z);
    cluster.rotation.y = db.rotY;
    freezeStaticTree(cluster);
    root.add(cluster);
  });

  // Instanced Deck Floor Grates (reduces draw calls vs 14x7 individual meshes)
  const floorGrateSpecs = [
    { col: 19, row: 12, color: 0x38bdf8 },
    { col: 19, row: 17, color: 0x38bdf8 },
    { col: 19, row: 7, color: 0x60a5fa },
    { col: 5, row: 3, color: 0x2dd4bf },
    { col: 5, row: 14, color: 0x2dd4bf },
    { col: 29, row: 4, color: 0xf59e0b },
    { col: 36, row: 4, color: 0xef4444 },
    { col: 33, row: 14, color: 0x93c5fd },
    { col: 6, row: 24, color: 0xf97316 },
    { col: 6, row: 32, color: 0x22d3ee },
    { col: 19, row: 22, color: 0xd97706 },
    { col: 19, row: 28, color: 0xd97706 },
    { col: 33, row: 24, color: 0xf59e0b },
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
  const tmpColor = new THREE.Color();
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

  // Ambient Dust Motes (GPU transform oscillation — zero per-frame CPU buffer mutation!)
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

  // Rising Coolant Steam Plumes (only visible & updated on HIGH preset effectsLevel === 2)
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

  // 3 Physical Interactive Mission Stations (Reactor Electrical Panel, Central Ops Comms, SE Escape Repair)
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
    return {
      missionId: ms.missionId,
      rig,
      position: pos,
      completed: false,
    };
  });

  // Locked Security Armory Door ('S' at row 4, col 32) + Security Override Terminal (27, 7)
  const secDoorMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.85,
  });
  // 'S' opens an E-W passage so align door thickness along X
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

  // Emergency Escape Airlock Blast Doors ('D' at row 34, cols 34..35)
  const exitLeftPos = cellToWorld(EXIT_DOOR_CELLS[0][1], EXIT_DOOR_CELLS[0][0]);
  const exitRightPos = cellToWorld(EXIT_DOOR_CELLS[1][1], EXIT_DOOR_CELLS[1][0]);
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

  // 50 Searchable Drawer Cabinets distributed across all 10 sectors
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

  // World Supplies + Instanced Support Crates (1 draw call for all 24 supply pedestals)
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

  // Pooled Emergency PointLights + Instanced Emergency Light Fixture Strips (1 draw call!)
  // Emissive fixture panels approximate ray-traced light glow (HIGH preset only).
  const fixtureInstMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: preset.id === 'high' ? 2.5 : preset.id === 'medium' ? 1.0 : 0.0,
    roughness: 0.25,
    metalness: 0.15,
    envMapIntensity: preset.envMapIntensity,
  });
  const fixtureInst = new THREE.InstancedMesh(
    sharedGeo('emerg_fixture_bar', () => new THREE.BoxGeometry(0.6, 0.08, 0.2)),
    fixtureInstMat,
    EMERGENCY_LIGHTS.length
  );

  const pooledLights: THREE.PointLight[] = [];
  for (let i = 0; i < POOL_LIGHT_COUNT; i++) {
    const pl = new THREE.PointLight(0xffffff, 0, 12, 2.0);
    root.add(pl);
    pooledLights.push(pl);
  }
  const pooledSparkLight = new THREE.PointLight(0x93c5fd, 0, 6.0, 2.0);
  root.add(pooledSparkLight);

  const fixtureSpecs: EmergencyFixtureSpec[] = EMERGENCY_LIGHTS.map((lp, idx) => {
    const pos = cellToWorld(lp.col, lp.row);
    dummy.position.set(pos.x, WALL_HEIGHT - 0.06, pos.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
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
  fixtureInst.instanceMatrix.needsUpdate = true;
  if (fixtureInst.instanceColor) fixtureInst.instanceColor.needsUpdate = true;
  fixtureInst.computeBoundingSphere();
  fixtureInst.matrixAutoUpdate = false;
  root.add(fixtureInst);

  const hemi = new THREE.HemisphereLight(0x1e2c42, 0x050608, 0.16);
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
      const pos = new THREE.Vector3(x, 0.16, z);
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

      const lightMult = preset.id === 'high' ? 1.4 : preset.id === 'medium' ? 1.1 : 0.8;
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
      floorMat.needsUpdate = true;

      ceilMat.map = nextTextures.ceilingColor;
      ceilMat.needsUpdate = true;

      wallMat.map = nextTextures.wallColor;
      wallMat.bumpMap = nextTextures.wallBump;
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

      reactorGroup.children.forEach((child, idx) => {
        if (idx >= 3) child.rotation.z = elapsed * (0.4 + idx * 0.15);
      });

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

      // Cheap transform-level dust drift (no per-frame GPU vertex buffer upload)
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
          const baseY = ws.isDrop ? 0.16 : 0.39;
          ws.mesh.position.y = baseY + Math.sin(elapsed * 2.4 + i) * 0.03;
        }
      }
    },
    dispose: () => {
      floorMat.dispose();
      ceilMat.dispose();
      wallMat.dispose();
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
      fixtureInstMat.dispose();
      dustGeo.dispose();
      steamPlumes.forEach((sp) => sp.points.geometry.dispose());
    },
  };
}
