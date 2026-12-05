import * as THREE from 'three';
import {
  CELL_SIZE,
  EMERGENCY_LIGHTS,
  EXIT_DOOR_CELLS,
  GRID_COLS,
  GRID_ROWS,
  SECURITY_TERMINAL_CELL,
  SHIP_MAP,
  WALL_HEIGHT,
  WORLD_SUPPLIES,
  cellToWorld,
  generateDrawerPlacements,
} from './mapData';
import {
  DrawerCabinetRig,
  createBridgeHoloTableModel,
  createBunkBedModel,
  createCargoStackModel,
  createCeilingFanModel,
  createConsoleDeskModel,
  createCryoPodModel,
  createDebrisClusterModel,
  createDrawerCabinetModel,
  createFireExtinguisherModel,
  createFloorGrateModel,
  createLabCartModel,
  createLockerBankModel,
  createMedbayGurneyModel,
  createReactorCoreModel,
  createSupplyPickupModel,
  createWallConduitPanelModel,
  createWallMonitorModel,
  createWeaponRackModel,
} from './models';
import { ProceduralTextureSet } from './textures';
import { SupplyType } from './types';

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
}

export interface FlickerLight {
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
  flicker: boolean;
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
  flickerLights: FlickerLight[];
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
  setExitUnlocked: (unlocked: boolean) => void;
  setSecurityUnlocked: (unlocked: boolean) => void;
  resetLoot: () => void;
  update: (dt: number, elapsed: number, exitUnlocked: boolean, securityUnlocked: boolean) => void;
}

export function buildSpaceshipWorld(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): SpaceshipWorld {
  const root = new THREE.Group();
  const wallMeshes: THREE.Object3D[] = [];

  const shipWidth = GRID_COLS * CELL_SIZE;
  const shipDepth = GRID_ROWS * CELL_SIZE;

  // Floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorColor,
    roughnessMap: textures.floorRoughness,
    roughness: 0.74,
    metalness: 0.52,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(shipWidth, shipDepth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Ceiling
  const ceilMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingColor,
    roughness: 0.84,
    metalness: 0.38,
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(shipWidth, shipDepth), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = WALL_HEIGHT;
  root.add(ceiling);

  // Bulkhead Walls using InstancedMesh
  const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallColor,
    bumpMap: textures.wallBump,
    bumpScale: 0.04,
    roughness: 0.62,
    metalness: 0.45,
  });

  const wallCells: { x: number; z: number }[] = [];
  const glassCells: { x: number; z: number }[] = [];

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = SHIP_MAP[r][c];
      const pos = cellToWorld(c, r);
      if (ch === '#') wallCells.push(pos);
      else if (ch === 'G') glassCells.push(pos);
    }
  }

  const wallInstanced = new THREE.InstancedMesh(wallGeo, wallMat, wallCells.length);
  wallInstanced.castShadow = !isSoftwareGl;
  wallInstanced.receiveShadow = true;

  const dummy = new THREE.Object3D();
  wallCells.forEach((pos, idx) => {
    dummy.position.set(pos.x, WALL_HEIGHT * 0.5, pos.z);
    dummy.updateMatrix();
    wallInstanced.setMatrixAt(idx, dummy.matrix);
  });
  wallInstanced.instanceMatrix.needsUpdate = true;
  wallInstanced.computeBoundingSphere();
  root.add(wallInstanced);
  wallMeshes.push(wallInstanced);

  // Bridge Space Viewport Glass (`G` cells)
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
    opacity: 0.22,
    depthWrite: false,
  });

  glassCells.forEach((pos) => {
    const sillBottom = new THREE.Mesh(
      new THREE.BoxGeometry(CELL_SIZE, 1.0, CELL_SIZE * 0.6),
      glassFrameMat
    );
    sillBottom.position.set(pos.x, 0.5, pos.z);
    root.add(sillBottom);
    wallMeshes.push(sillBottom);

    const sillTop = new THREE.Mesh(
      new THREE.BoxGeometry(CELL_SIZE, 0.65, CELL_SIZE * 0.6),
      glassFrameMat
    );
    sillTop.position.set(pos.x, WALL_HEIGHT - 0.325, pos.z);
    root.add(sillTop);

    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT - 1.65, 0.12),
      viewportGlassMat
    );
    pane.position.set(pos.x, 1.0 + (WALL_HEIGHT - 1.65) * 0.5, pos.z);
    root.add(pane);
  });

  // Outer Deep Space Starfield + Jupiter visible from Bridge
  const jupGeo = new THREE.SphereGeometry(28, 36, 24);
  const jupMat = new THREE.MeshStandardMaterial({
    map: textures.jupiterColor,
    roughness: 0.85,
    metalness: 0.05,
    emissive: 0x3b2214,
    emissiveIntensity: 0.35,
  });
  const jupiterMesh = new THREE.Mesh(jupGeo, jupMat);
  const bridgeCenter = cellToWorld(4.5, 0);
  jupiterMesh.position.set(bridgeCenter.x + 6, 6, bridgeCenter.z - 56);
  root.add(jupiterMesh);

  const starCount = 560;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 200;
    starPos[i * 3 + 1] = (Math.random() - 0.3) * 95;
    starPos[i * 3 + 2] = bridgeCenter.z - 25 - Math.random() * 110;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  root.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.35, sizeAttenuation: true })
    )
  );

  // Structural Corridor Ribs + Overhead Conduit Pipes
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x161d28,
    roughness: 0.52,
    metalness: 0.72,
  });
  const ribGeo = new THREE.BoxGeometry(CELL_SIZE * 0.96, 0.18, 0.22);
  const ribPositions: { x: number; z: number }[] = [];
  for (let r = 1; r < GRID_ROWS - 1; r += 2) {
    for (let c = 1; c < GRID_COLS - 1; c += 2) {
      if (SHIP_MAP[r][c] === '.') ribPositions.push(cellToWorld(c, r));
    }
  }
  const ribInstanced = new THREE.InstancedMesh(ribGeo, ribMat, ribPositions.length);
  ribPositions.forEach((p, idx) => {
    dummy.position.set(p.x, WALL_HEIGHT - 0.09, p.z);
    dummy.updateMatrix();
    ribInstanced.setMatrixAt(idx, dummy.matrix);
  });
  ribInstanced.instanceMatrix.needsUpdate = true;
  ribInstanced.computeBoundingSphere();
  root.add(ribInstanced);

  // Overhead horizontal industrial pipes running along walkable rows AND columns
  const pipeMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.38,
    metalness: 0.82,
  });
  const pipeGeo = new THREE.CylinderGeometry(0.06, 0.06, CELL_SIZE, 8);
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
    dummy.updateMatrix();
    pipeInstanced.setMatrixAt(idx, dummy.matrix);
  });
  dummy.rotation.set(0, 0, 0);
  pipeInstanced.instanceMatrix.needsUpdate = true;
  pipeInstanced.computeBoundingSphere();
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
    dummy.updateMatrix();
    pipeNsInstanced.setMatrixAt(idx, dummy.matrix);
  });
  dummy.rotation.set(0, 0, 0);
  pipeNsInstanced.instanceMatrix.needsUpdate = true;
  pipeNsInstanced.computeBoundingSphere();
  root.add(pipeNsInstanced);

  // Animated Ceiling Ventilation Fans in intersections & rooms
  const fanBlades: THREE.Group[] = [];
  [
    { col: 14, row: 27 },
    { col: 4, row: 2 },
    { col: 11, row: 1 },
    { col: 20, row: 1 },
    { col: 4, row: 11 },
    { col: 18, row: 15 },
    { col: 7, row: 15 },
    { col: 26, row: 16 },
    { col: 25, row: 27 },
    { col: 4, row: 25 },
    { col: 15, row: 6 },
    { col: 27, row: 5 },
  ].forEach((fc) => {
    const fan = createCeilingFanModel();
    const w = cellToWorld(fc.col, fc.row);
    fan.group.position.set(w.x, WALL_HEIGHT, w.z);
    root.add(fan.group);
    fanBlades.push(fan.blades);
  });

  // Wall Conduit & Electrical Junction Panels (flush to walls, lively glowing beacons & occasional sparks)
  const animatedScreenMats: { mat: THREE.MeshStandardMaterial; phase: number; spark?: boolean }[] = [];
  const sparkLights: { light: THREE.PointLight; phase: number }[] = [];

  const conduitSpecs: { col: number; row: number; ox: number; oz: number; rotY: number; color: number; spark?: boolean }[] = [
    { col: 11, row: 25, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 17, row: 25, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 7, row: 15, ox: 0, oz: 0.45, rotY: Math.PI, color: 0xf59e0b, spark: true },
    { col: 18, row: 15, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0xef4444, spark: true },
    { col: 12, row: 11, ox: 0, oz: -0.45, rotY: 0, color: 0xf59e0b },
    { col: 22, row: 11, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x22d3ee },
    { col: 15, row: 6, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xef4444, spark: true },
    { col: 27, row: 5, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0xef4444 },
    { col: 4, row: 21, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 25, row: 21, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 14, row: 21, ox: 0, oz: -0.45, rotY: 0, color: 0xf59e0b, spark: true },
    { col: 23, row: 9, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 6, row: 3, ox: 0, oz: -0.45, rotY: 0, color: 0x22d3ee },
    { col: 29, row: 15, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x22d3ee },
  ];

  conduitSpecs.forEach((cs, idx) => {
    const { group, ledMat } = createWallConduitPanelModel(cs.color);
    const w = cellToWorld(cs.col, cs.row);
    group.position.set(w.x + cs.ox * CELL_SIZE, 0, w.z + cs.oz * CELL_SIZE);
    group.rotation.y = cs.rotY;
    root.add(group);
    animatedScreenMats.push({ mat: ledMat, phase: idx * 1.4, spark: cs.spark });

    if (cs.spark && !isSoftwareGl) {
      const spLight = new THREE.PointLight(0x93c5fd, 0, 5.5, 2);
      spLight.position.set(w.x + cs.ox * CELL_SIZE * 0.6, 1.7, w.z + cs.oz * CELL_SIZE * 0.6);
      root.add(spLight);
      sparkLights.push({ light: spLight, phase: idx * 2.17 });
    }
  });

  // Floor Hazard Strips at key sectors (Armory entrance, Reactor entrance, Cryo exit)
  const secHazFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(CELL_SIZE, CELL_SIZE * 0.65),
    new THREE.MeshStandardMaterial({
      map: textures.hazardColor,
      roughness: 0.6,
      metalness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  secHazFloor.rotation.x = -Math.PI / 2;
  const secEntryPos = cellToWorld(11, 15);
  secHazFloor.position.set(secEntryPos.x, 0.016, secEntryPos.z - CELL_SIZE * 0.15);
  root.add(secHazFloor);

  // Bridge Holo-Table + Helm & Sensor Consoles
  const holoTable = createBridgeHoloTableModel();
  const holoPos = cellToWorld(4.5, 1.7);
  holoTable.group.position.set(holoPos.x, 0, holoPos.z);
  root.add(holoTable.group);

  [
    { col: 2.3, row: 1.15, rotY: Math.PI, color: 0x38bdf8 },
    { col: 6.7, row: 1.15, rotY: Math.PI, color: 0x38bdf8 },
    // Admin Offices workstations
    { col: 10.2, row: 1.15, rotY: 0, color: 0x60a5fa },
    { col: 13.7, row: 1.15, rotY: 0, color: 0xf59e0b },
    // Reactor & Cabins terminals
    { col: 24.4, row: 15.1, rotY: 0, color: 0x22d3ee },
    { col: 29.6, row: 25.15, rotY: Math.PI, color: 0x38bdf8 },
  ].forEach((dc, idx) => {
    const desk = createConsoleDeskModel(dc.color);
    const w = cellToWorld(dc.col, dc.row);
    desk.group.position.set(w.x, 0, w.z);
    desk.group.rotation.y = dc.rotY;
    root.add(desk.group);
    animatedScreenMats.push({ mat: desk.screenMat, phase: idx * 0.9 });
  });

  // Medbay Examination Gurneys + Bio-Monitors
  [
    { col: 4.2, row: 8.18, rotY: 0 },
    { col: 3.1, row: 12.18, rotY: 0 },
  ].forEach((gm, idx) => {
    const gurney = createMedbayGurneyModel();
    const w = cellToWorld(gm.col, gm.row);
    gurney.group.position.set(w.x, 0, w.z);
    gurney.group.rotation.y = gm.rotY;
    root.add(gurney.group);
    animatedScreenMats.push({ mat: gurney.screenMat, phase: idx * 1.7 });
  });

  // Crew Cabins / Bedrooms Bunk Beds
  [
    { col: 23.5, row: 21.22, rotY: 0 },
    { col: 23.0, row: 25.18, rotY: 0 },
    { col: 23.2, row: 30.2, rotY: Math.PI },
    { col: 25.0, row: 29.2, rotY: 0 },
  ].forEach((bk) => {
    const bunk = createBunkBedModel();
    const w = cellToWorld(bk.col, bk.row);
    bunk.position.set(w.x, 0, w.z);
    bunk.rotation.y = bk.rotY;
    root.add(bunk);
  });

  // Cargo Bay, North Storage, Maintenance & Reactor Crate/Barrel Stacks
  [
    { col: 6.2, row: 17.2, rotY: 0.2 },
    { col: 1.4, row: 21.3, rotY: 1.4 },
    { col: 6.2, row: 29.5, rotY: -0.4 },
    { col: 2.2, row: 29.8, rotY: 0.8 },
    { col: 20.5, row: 1.25, rotY: 0.1 },
    { col: 22.8, row: 5.15, rotY: 1.9 },
    { col: 29.8, row: 19.2, rotY: 0.5 },
    { col: 4.5, row: 17.8, rotY: -0.7 },
    { col: 16.4, row: 5.2, rotY: 0.4 },
    { col: 29.6, row: 6.2, rotY: -1.1 },
    { col: 20.4, row: 21.3, rotY: 0.6 },
    { col: 29.7, row: 13.8, rotY: 1.2 },
  ].forEach((cs) => {
    const stack = createCargoStackModel();
    const w = cellToWorld(cs.col, cs.row);
    stack.position.set(w.x, 0, w.z);
    stack.rotation.y = cs.rotY;
    root.add(stack);
  });

  // Security Armory Weapon Racks (visible once Security Door opens!)
  [
    { col: 14.32, row: 13.3, rotY: -Math.PI / 2 },
    { col: 14.32, row: 14.7, rotY: -Math.PI / 2 },
  ].forEach((wr) => {
    const rack = createWeaponRackModel();
    const w = cellToWorld(wr.col, wr.row);
    rack.position.set(w.x, 0, w.z);
    rack.rotation.y = wr.rotY;
    root.add(rack);
  });

  // Cryo Bay Pods
  [
    { col: 10.6, row: 25.6 },
    { col: 18.4, row: 25.6 },
    { col: 10.6, row: 29.6 },
    { col: 18.4, row: 29.6 },
  ].forEach((cp) => {
    const pod = createCryoPodModel();
    const w = cellToWorld(cp.col, cp.row);
    pod.position.set(w.x, 0, w.z);
    root.add(pod);
  });

  // Reactor Core
  const reactorGroup = createReactorCoreModel();
  const reactorPos = cellToWorld(27.5, 16);
  reactorGroup.position.set(reactorPos.x, 0, reactorPos.z);
  root.add(reactorGroup);

  // Crew Locker Banks lining Cryo Bay, Bridge flanks, Cabins, Storage & Cargo
  [
    { col: 9.8, row: 25.18, rotY: 0 },
    { col: 17.6, row: 25.18, rotY: 0 },
    { col: 1.22, row: 1.5, rotY: Math.PI / 2 },
    { col: 7.78, row: 1.5, rotY: -Math.PI / 2 },
    { col: 25.2, row: 21.18, rotY: 0 },
    { col: 25.4, row: 27.2, rotY: 0 },
    { col: 22.8, row: 3.8, rotY: Math.PI },
    { col: 16.2, row: 1.8, rotY: Math.PI / 2 },
    { col: 1.22, row: 25.5, rotY: Math.PI / 2 },
    { col: 25.2, row: 1.2, rotY: Math.PI / 2 },
  ].forEach((lk) => {
    const locker = createLockerBankModel();
    const w = cellToWorld(lk.col, lk.row);
    locker.position.set(w.x, 0, w.z);
    locker.rotation.y = lk.rotY;
    root.add(locker);
  });

  // Recessed Wall Diagnostic Monitors across corridors and hubs
  [
    { col: 13, row: 25, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 15, row: 25, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 9, row: 27, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0x22d3ee },
    { col: 19, row: 27, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x22d3ee },
    { col: 3, row: 15, ox: 0, oz: -0.45, rotY: 0, color: 0xef4444 },
    { col: 9, row: 15, ox: 0, oz: 0.45, rotY: Math.PI, color: 0xf59e0b },
    { col: 16, row: 15, ox: 0, oz: -0.45, rotY: 0, color: 0xf59e0b },
    { col: 20, row: 13, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x38bdf8 },
    { col: 25, row: 16, ox: 0, oz: -0.45, rotY: 0, color: 0x22d3ee },
    { col: 12, row: 7, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0x60a5fa },
    { col: 6, row: 6, ox: 0, oz: -0.45, rotY: 0, color: 0x38bdf8 },
    { col: 19, row: 9, ox: -0.45, oz: 0, rotY: Math.PI / 2, color: 0xf59e0b },
    { col: 25, row: 5, ox: 0, oz: -0.45, rotY: 0, color: 0xef4444 },
    { col: 26, row: 6, ox: 0.45, oz: 0, rotY: -Math.PI / 2, color: 0xef4444 },
    { col: 4, row: 19, ox: 0, oz: 0.45, rotY: Math.PI, color: 0xf59e0b },
    { col: 25, row: 23, ox: 0, oz: 0.45, rotY: Math.PI, color: 0x60a5fa },
  ].forEach((wm, idx) => {
    const mon = createWallMonitorModel(wm.color);
    const w = cellToWorld(wm.col, wm.row);
    mon.group.position.set(w.x + wm.ox * CELL_SIZE, 0, w.z + wm.oz * CELL_SIZE);
    mon.group.rotation.y = wm.rotY;
    root.add(mon.group);
    animatedScreenMats.push({ mat: mon.screenMat, phase: idx * 1.15 });
  });

  // Wall-Mounted Fire Extinguishers near doors, intersections & high-risk rooms
  [
    { col: 14, row: 25, ox: 0, oz: -0.46, rotY: 0 },
    { col: 5, row: 15, ox: 0, oz: 0.46, rotY: Math.PI },
    { col: 12, row: 11, ox: -0.46, oz: 0, rotY: Math.PI / 2 },
    { col: 15, row: 11, ox: 0, oz: -0.46, rotY: 0 },
    { col: 21, row: 15, ox: 0.46, oz: 0, rotY: -Math.PI / 2 },
    { col: 26, row: 16, ox: 0, oz: -0.46, rotY: 0 },
    { col: 26, row: 5, ox: 0, oz: 0.46, rotY: Math.PI },
    { col: 14, row: 3, ox: 0, oz: 0.46, rotY: Math.PI },
    { col: 7, row: 3, ox: 0.46, oz: 0, rotY: -Math.PI / 2 },
    { col: 4, row: 11, ox: -0.46, oz: 0, rotY: Math.PI / 2 },
    { col: 6, row: 25, ox: 0, oz: -0.46, rotY: 0 },
    { col: 24, row: 27, ox: -0.46, oz: 0, rotY: Math.PI / 2 },
  ].forEach((fe) => {
    const ext = createFireExtinguisherModel();
    const w = cellToWorld(fe.col, fe.row);
    ext.position.set(w.x + fe.ox * CELL_SIZE, 0, w.z + fe.oz * CELL_SIZE);
    ext.rotation.y = fe.rotY;
    root.add(ext);
  });

  // Mobile Lab & Engineering Carts tucked against room edges
  [
    { col: 2.1, row: 9.2, rotY: 0.4, color: 0x2dd4bf },
    { col: 2.2, row: 12.2, rotY: -0.3, color: 0x2dd4bf },
    { col: 6.6, row: 3.1, rotY: 0.7, color: 0x38bdf8 },
    { col: 13.8, row: 3.1, rotY: -0.5, color: 0x60a5fa },
    { col: 16.8, row: 13.8, rotY: 1.2, color: 0xf59e0b },
    { col: 23.6, row: 17.8, rotY: 0.2, color: 0x22d3ee },
    { col: 11.4, row: 28.1, rotY: -0.4, color: 0x38bdf8 },
    { col: 17.6, row: 28.1, rotY: 0.5, color: 0x38bdf8 },
  ].forEach((lc) => {
    const cart = createLabCartModel(lc.color);
    const w = cellToWorld(lc.col, lc.row);
    cart.position.set(w.x, 0, w.z);
    cart.rotation.y = lc.rotY;
    root.add(cart);
  });

  // Low-profile Debris & Cable Spool Clusters in corners and dead ends
  [
    { col: 7.4, row: 6.3, rotY: 0.5 },
    { col: 22.7, row: 7.3, rotY: -0.8 },
    { col: 28.3, row: 9.2, rotY: 1.1 },
    { col: 29.7, row: 10.6, rotY: 0.3 },
    { col: 19.3, row: 11.7, rotY: -0.4 },
    { col: 8.6, row: 19.3, rotY: 0.9 },
    { col: 18.6, row: 23.3, rotY: -0.6 },
    { col: 13.3, row: 21.2, rotY: 0.2 },
    { col: 4.3, row: 27.6, rotY: 1.5 },
    { col: 1.4, row: 19.3, rotY: -1.1 },
    { col: 10.3, row: 10.7, rotY: 0.7 },
    { col: 21.3, row: 29.7, rotY: -0.3 },
  ].forEach((db) => {
    const cluster = createDebrisClusterModel();
    const w = cellToWorld(db.col, db.row);
    cluster.position.set(w.x, 0, w.z);
    cluster.rotation.y = db.rotY;
    root.add(cluster);
  });

  // Flush Industrial Floor Ventilation Grates along spine & rooms (walkable!)
  [
    { col: 14, row: 27, color: 0x38bdf8 },
    { col: 14, row: 24, color: 0x38bdf8 },
    { col: 14, row: 19, color: 0xf59e0b },
    { col: 10, row: 15, color: 0xf59e0b },
    { col: 18, row: 15, color: 0xf59e0b },
    { col: 24, row: 16, color: 0x22d3ee },
    { col: 28, row: 16, color: 0x22d3ee },
    { col: 2, row: 12, color: 0x2dd4bf },
    { col: 6, row: 3, color: 0x38bdf8 },
    { col: 13, row: 3, color: 0x60a5fa },
    { col: 20, row: 3, color: 0xf59e0b },
    { col: 27, row: 5, color: 0xef4444 },
    { col: 4, row: 23, color: 0xf97316 },
    { col: 25, row: 25, color: 0x38bdf8 },
  ].forEach((fg) => {
    const grate = createFloorGrateModel(fg.color);
    const w = cellToWorld(fg.col, fg.row);
    grate.position.set(w.x, 0, w.z);
    root.add(grate);
  });

  // Drifting Ambient Ship Dust Motes (catches flashlight beams across corridors!)
  const dustCount = isSoftwareGl ? 180 : 420;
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
      opacity: 0.34,
      depthWrite: false,
    })
  );
  root.add(dustPoints);

  // Rising Coolant & Cryo Steam Plumes
  const steamPlumes: SteamPlume[] = [
    { col: 11.2, row: 26.2 },
    { col: 17.8, row: 28.8 },
    { col: 26.4, row: 16.0 },
    { col: 18.0, row: 15.0 },
    { col: 6.8, row: 15.0 },
    { col: 4.0, row: 11.0 },
  ].map((sp) => {
    const count = 16;
    const pos = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const base = cellToWorld(sp.col, sp.row);
    const baseVec = new THREE.Vector3(base.x, 0.2, base.z);
    for (let i = 0; i < count; i++) {
      phases[i] = i / count;
      pos[i * 3] = baseVec.x + (Math.random() - 0.5) * 0.45;
      pos[i * 3 + 1] = baseVec.y + phases[i] * 2.5;
      pos[i * 3 + 2] = baseVec.z + (Math.random() - 0.5) * 0.45;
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

  // Locked Security Armory Door ('S' at row 14, col 11) + Override Terminal
  const secDoorPos = cellToWorld(11, 14);
  const secDoorMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.85,
  });
  const securityDoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, 0.36),
    secDoorMat
  );
  securityDoorMesh.position.set(secDoorPos.x, WALL_HEIGHT * 0.5, secDoorPos.z);
  securityDoorMesh.castShadow = !isSoftwareGl;
  securityDoorMesh.receiveShadow = true;

  const securityDoorBlocker = new THREE.Mesh(
    new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, 0.4),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  securityDoorBlocker.position.copy(securityDoorMesh.position);
  root.add(securityDoorMesh, securityDoorBlocker);
  wallMeshes.push(securityDoorBlocker);

  // Security Override Terminal Console
  const termWorld = cellToWorld(SECURITY_TERMINAL_CELL.col, SECURITY_TERMINAL_CELL.row);
  const securityTerminalPos = new THREE.Vector3(termWorld.x, 0, termWorld.z - 0.85);
  const terminalGroup = new THREE.Group();
  terminalGroup.position.copy(securityTerminalPos);
  const termPedestal = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 1.15, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7 })
  );
  termPedestal.position.y = 0.575;
  const securityLedMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
  });
  const termScreen = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.08), securityLedMat);
  termScreen.position.set(0, 1.28, 0.14);
  termScreen.rotation.x = -0.35;
  terminalGroup.add(termPedestal, termScreen);
  root.add(terminalGroup);

  // Exit Airlock Blast Doors ('D' at row 4, cols 27..28)
  const exitLeftPos = cellToWorld(EXIT_DOOR_CELLS[0][1], EXIT_DOOR_CELLS[0][0]);
  const exitRightPos = cellToWorld(EXIT_DOOR_CELLS[1][1], EXIT_DOOR_CELLS[1][0]);
  const exitCenterX = (exitLeftPos.x + exitRightPos.x) * 0.5;
  const exitCenterZ = exitLeftPos.z;

  const hazFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(CELL_SIZE * 2, CELL_SIZE * 0.9),
    new THREE.MeshStandardMaterial({
      map: textures.hazardColor,
      roughness: 0.6,
      metalness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  hazFloor.rotation.x = -Math.PI / 2;
  hazFloor.position.set(exitCenterX, 0.018, exitCenterZ + CELL_SIZE * 0.45);
  root.add(hazFloor);

  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x2b3340,
    roughness: 0.38,
    metalness: 0.82,
  });
  const doorWidth = CELL_SIZE;
  const exitDoorLeft = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, WALL_HEIGHT, 0.38), doorMat);
  exitDoorLeft.position.set(exitCenterX - doorWidth * 0.5, WALL_HEIGHT * 0.5, exitCenterZ);
  exitDoorLeft.castShadow = !isSoftwareGl;
  exitDoorLeft.receiveShadow = true;

  const exitDoorRight = new THREE.Mesh(new THREE.BoxGeometry(doorWidth, WALL_HEIGHT, 0.38), doorMat);
  exitDoorRight.position.set(exitCenterX + doorWidth * 0.5, WALL_HEIGHT * 0.5, exitCenterZ);
  exitDoorRight.castShadow = !isSoftwareGl;
  exitDoorRight.receiveShadow = true;

  const exitDoorHitBlocker = new THREE.Mesh(
    new THREE.BoxGeometry(doorWidth * 2, WALL_HEIGHT, 0.42),
    new THREE.MeshBasicMaterial({ visible: false })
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
  const exitBeaconMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.55), exitBeaconMat);
  exitBeaconMesh.position.set(exitCenterX, WALL_HEIGHT - 0.35, exitCenterZ + 0.15);
  root.add(exitBeaconMesh);

  const exitBeaconLight = new THREE.PointLight(0xef4444, 4.0, 12, 2);
  exitBeaconLight.position.set(exitCenterX, WALL_HEIGHT - 0.7, exitCenterZ + 1.2);
  root.add(exitBeaconLight);

  const padPos = cellToWorld(27.5, 1.5);
  const extractPad = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.55, 24),
    new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
  );
  extractPad.rotation.x = -Math.PI / 2;
  extractPad.position.set(padPos.x, 0.025, padPos.z);
  root.add(extractPad);

  // 32 Searchable Drawer Cabinets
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

  // World Supplies
  const worldSupplies: WorldSupplyInstance[] = WORLD_SUPPLIES.map((ws) => {
    const base = cellToWorld(ws.col, ws.row);
    const pos = new THREE.Vector3(
      base.x + ws.offsetX * CELL_SIZE,
      0.38,
      base.z + ws.offsetZ * CELL_SIZE
    );
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.38, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x1b222d, roughness: 0.7, metalness: 0.35 })
    );
    crate.position.set(pos.x, 0.19, pos.z);
    crate.castShadow = !isSoftwareGl;
    crate.receiveShadow = true;
    root.add(crate);

    const mesh = createSupplyPickupModel(ws.loot);
    mesh.position.copy(pos);
    root.add(mesh);

    return {
      id: ws.id,
      type: ws.loot,
      mesh,
      position: pos,
      collected: false,
    };
  });

  // Sparse, dim flickering lights for horror tension
  const flickerLights: FlickerLight[] = EMERGENCY_LIGHTS.map((lp, idx) => {
    const pos = cellToWorld(lp.col, lp.row);
    const light = new THREE.PointLight(lp.color, lp.intensity, lp.distance, 2.0);
    light.position.set(pos.x, WALL_HEIGHT - 0.55, pos.z);
    root.add(light);

    const fixture = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.08, 0.2),
      new THREE.MeshStandardMaterial({
        color: lp.color,
        emissive: lp.color,
        emissiveIntensity: 1.2,
      })
    );
    fixture.position.set(pos.x, WALL_HEIGHT - 0.06, pos.z);
    root.add(fixture);

    return {
      light,
      baseIntensity: lp.intensity,
      phase: idx * 1.91,
      flicker: Boolean(lp.flicker),
    };
  });

  const hemi = new THREE.HemisphereLight(0x1e2c42, 0x050608, 0.13);
  root.add(hemi);

  let doorOpenAmount = 0;
  let secDoorOpenAmount = 0;

  return {
    root,
    wallMeshes,
    drawers,
    worldSupplies,
    flickerLights,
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
    resetLoot: () => {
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
    },
    update: (dt: number, elapsed: number, exitUnlocked: boolean, securityUnlocked: boolean) => {
      jupiterMesh.rotation.y = elapsed * 0.018;
      holoTable.holoCore.rotation.y = elapsed * 0.55;
      holoTable.holoCore.position.y = 1.24 + Math.sin(elapsed * 2.1) * 0.04;

      reactorGroup.children.forEach((child, idx) => {
        if (idx >= 3) child.rotation.z = elapsed * (0.4 + idx * 0.15);
      });

      // Spin overhead ventilation fans
      for (let i = 0; i < fanBlades.length; i++) {
        fanBlades[i].rotation.y += dt * (4.2 + (i % 3) * 1.1);
      }

      // Pulse console screens & sparking wall conduit beacons
      for (let i = 0; i < animatedScreenMats.length; i++) {
        const am = animatedScreenMats[i];
        if (am.spark) {
          const burst = Math.sin(elapsed * 29 + am.phase) * Math.sin(elapsed * 7.3 + am.phase);
          am.mat.emissiveIntensity = burst > 0.72 ? 3.2 : 0.45;
        } else {
          am.mat.emissiveIntensity = 0.85 + Math.sin(elapsed * 2.5 + am.phase) * 0.25;
        }
      }
      for (let i = 0; i < sparkLights.length; i++) {
        const sl = sparkLights[i];
        const burst = Math.sin(elapsed * 33 + sl.phase) * Math.sin(elapsed * 5.7 + sl.phase);
        sl.light.intensity = burst > 0.78 ? 3.6 : 0;
      }

      // Gently drift ambient dust motes
      const dAttr = dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < dAttr.count; i++) {
        let dy = dAttr.getY(i) + Math.sin(elapsed * 0.8 + i) * 0.08 * dt;
        if (dy > WALL_HEIGHT - 0.3) dy = 0.3;
        if (dy < 0.2) dy = WALL_HEIGHT - 0.4;
        dAttr.setY(i, dy);
      }
      dAttr.needsUpdate = true;

      // Animate rising coolant/cryo steam plumes
      for (let s = 0; s < steamPlumes.length; s++) {
        const plume = steamPlumes[s];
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

      for (let i = 0; i < flickerLights.length; i++) {
        const fl = flickerLights[i];
        if (!fl.flicker) continue;
        const wave =
          Math.sin(elapsed * 8.2 + fl.phase) * 0.5 +
          Math.sin(elapsed * 27.0 + fl.phase * 2.3) * 0.5;
        fl.light.intensity = wave > 0.65 ? fl.baseIntensity * 0.12 : fl.baseIntensity;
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
          ws.mesh.position.y = 0.39 + Math.sin(elapsed * 2.4 + i) * 0.03;
        }
      }
    },
  };
}
