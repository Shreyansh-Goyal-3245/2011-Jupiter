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
  createCryoPodModel,
  createDrawerCabinetModel,
  createReactorCoreModel,
  createSupplyPickupModel,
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
    emissiveIntensity: 0.32,
  });
  const jupiterMesh = new THREE.Mesh(jupGeo, jupMat);
  const bridgeCenter = cellToWorld(4.5, 0);
  jupiterMesh.position.set(bridgeCenter.x + 6, 6, bridgeCenter.z - 56);
  root.add(jupiterMesh);

  const starCount = 500;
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

  // Structural Corridor Ribs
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

  // Sparse, dim flickering lights for genuine horror darkness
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

  // Very dim ambient fill so dark corridors stay tense and scary
  const hemi = new THREE.HemisphereLight(0x1e2c42, 0x050608, 0.11);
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
      reactorGroup.children.forEach((child, idx) => {
        if (idx >= 3) child.rotation.z = elapsed * (0.4 + idx * 0.15);
      });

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
