import * as THREE from 'three';
import {
  CELL_SIZE,
  DRAWER_PLACEMENTS,
  EMERGENCY_LIGHTS,
  EXIT_DOOR_CELLS,
  GRID_COLS,
  GRID_ROWS,
  SHIP_MAP,
  WALL_HEIGHT,
  WORLD_SUPPLIES,
  cellToWorld,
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
  reactorGroup: THREE.Group;
  jupiterMesh: THREE.Mesh;
  setExitUnlocked: (unlocked: boolean) => void;
  update: (dt: number, elapsed: number, exitUnlocked: boolean) => void;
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
    roughness: 0.72,
    metalness: 0.55,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(shipWidth, shipDepth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // Ceiling
  const ceilMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingColor,
    roughness: 0.8,
    metalness: 0.4,
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(shipWidth, shipDepth), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = WALL_HEIGHT;
  root.add(ceiling);

  // Bulkhead Walls using InstancedMesh for performance
  const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallColor,
    bumpMap: textures.wallBump,
    bumpScale: 0.04,
    roughness: 0.6,
    metalness: 0.48,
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

    // Individual invisible raycast/wall blocker isn't needed if we raycast wallInstanced,
    // Three.js Raycaster supports InstancedMesh natively!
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
    opacity: 0.24,
    depthWrite: false,
  });

  glassCells.forEach((pos) => {
    const sillBottom = new THREE.Mesh(
      new THREE.BoxGeometry(CELL_SIZE, 1.05, CELL_SIZE * 0.6),
      glassFrameMat
    );
    sillBottom.position.set(pos.x, 0.525, pos.z);
    root.add(sillBottom);
    wallMeshes.push(sillBottom);

    const sillTop = new THREE.Mesh(
      new THREE.BoxGeometry(CELL_SIZE, 0.65, CELL_SIZE * 0.6),
      glassFrameMat
    );
    sillTop.position.set(pos.x, WALL_HEIGHT - 0.325, pos.z);
    root.add(sillTop);

    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT - 1.7, 0.12),
      viewportGlassMat
    );
    pane.position.set(pos.x, 1.05 + (WALL_HEIGHT - 1.7) * 0.5, pos.z);
    root.add(pane);
  });

  // Outer Deep Space Starfield + Giant Banded Jupiter visible from Bridge!
  const jupGeo = new THREE.SphereGeometry(26, 36, 24);
  const jupMat = new THREE.MeshStandardMaterial({
    map: textures.jupiterColor,
    roughness: 0.85,
    metalness: 0.05,
    emissive: 0x3b2214,
    emissiveIntensity: 0.32,
  });
  const jupiterMesh = new THREE.Mesh(jupGeo, jupMat);
  const bridgeCenter = cellToWorld(3.5, 0);
  jupiterMesh.position.set(bridgeCenter.x + 8, 6, bridgeCenter.z - 54);
  root.add(jupiterMesh);

  // Starfield points outside the Bridge
  const starCount = 450;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 180;
    starPos[i * 3 + 1] = (Math.random() - 0.3) * 90;
    starPos[i * 3 + 2] = bridgeCenter.z - 25 - Math.random() * 110;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starPoints = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.35, sizeAttenuation: true })
  );
  root.add(starPoints);

  // Structural Corridor Ribs / Overhead Pipes for rich depth
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x1c2430,
    roughness: 0.48,
    metalness: 0.72,
  });
  const ribGeo = new THREE.BoxGeometry(CELL_SIZE * 0.96, 0.18, 0.24);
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

  // Cryo Bay Props (4 Cryo Pods)
  const cryoCoords = [
    { col: 8.6, row: 17.6 },
    { col: 14.4, row: 17.6 },
    { col: 8.6, row: 21.6 },
    { col: 14.4, row: 21.6 },
  ];
  cryoCoords.forEach((cp) => {
    const pod = createCryoPodModel();
    const w = cellToWorld(cp.col, cp.row);
    pod.position.set(w.x, 0, w.z);
    root.add(pod);
  });

  // Reactor Core Prop in East Engineering Room
  const reactorGroup = createReactorCoreModel();
  const reactorPos = cellToWorld(20.5, 11);
  reactorGroup.position.set(reactorPos.x, 0, reactorPos.z);
  root.add(reactorGroup);

  // Hazard Trim around Exit Airlock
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

  // Sliding Double Blast Doors at Exit Airlock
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

  // Invisible blocker mesh for weapon/flashlight raycasts when door is closed
  const exitDoorHitBlocker = new THREE.Mesh(
    new THREE.BoxGeometry(doorWidth * 2, WALL_HEIGHT, 0.42),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  exitDoorHitBlocker.position.set(exitCenterX, WALL_HEIGHT * 0.5, exitCenterZ);
  root.add(exitDoorLeft, exitDoorRight, exitDoorHitBlocker);
  wallMeshes.push(exitDoorHitBlocker);

  // Exit Status Beacon above Airlock door
  const exitBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const exitBeaconMesh = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.55), exitBeaconMat);
  exitBeaconMesh.position.set(exitCenterX, WALL_HEIGHT - 0.35, exitCenterZ + 0.15);
  root.add(exitBeaconMesh);

  const exitBeaconLight = new THREE.PointLight(0xef4444, 4.5, 13, 2);
  exitBeaconLight.position.set(exitCenterX, WALL_HEIGHT - 0.7, exitCenterZ + 1.2);
  root.add(exitBeaconLight);

  // Inner Exit Extraction Pad glow
  const padPos = cellToWorld(18.5, 1.5);
  const extractPad = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.55, 24),
    new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
  );
  extractPad.rotation.x = -Math.PI / 2;
  extractPad.position.set(padPos.x, 0.025, padPos.z);
  root.add(extractPad);

  // Searchable Drawer Cabinets
  const drawers: DrawerInstance[] = DRAWER_PLACEMENTS.map((dp) => {
    const rig = createDrawerCabinetModel();
    const base = cellToWorld(dp.col, dp.row);
    const pos = new THREE.Vector3(base.x + dp.offsetX * CELL_SIZE, 0, base.z + dp.offsetZ * CELL_SIZE);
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

  // Open-World Floor/Crate Supply Pickups
  const worldSupplies: WorldSupplyInstance[] = WORLD_SUPPLIES.map((ws) => {
    const base = cellToWorld(ws.col, ws.row);
    const pos = new THREE.Vector3(base.x + ws.offsetX * CELL_SIZE, 0.38, base.z + ws.offsetZ * CELL_SIZE);

    // Small pedestal crate
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.38, 0.52),
      new THREE.MeshStandardMaterial({ color: 0x1f2733, roughness: 0.65, metalness: 0.4 })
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

  // Atmospheric Emergency Room Lights (dim enough so flashlights remain vital!)
  const flickerLights: FlickerLight[] = EMERGENCY_LIGHTS.map((lp, idx) => {
    const pos = cellToWorld(lp.col, lp.row);
    const light = new THREE.PointLight(lp.color, lp.intensity, lp.distance, 1.8);
    light.position.set(pos.x, WALL_HEIGHT - 0.55, pos.z);
    root.add(light);

    const fixture = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.08, 0.22),
      new THREE.MeshStandardMaterial({
        color: lp.color,
        emissive: lp.color,
        emissiveIntensity: 1.4,
      })
    );
    fixture.position.set(pos.x, WALL_HEIGHT - 0.06, pos.z);
    root.add(fixture);

    return {
      light,
      baseIntensity: lp.intensity,
      phase: idx * 1.73,
      flicker: Boolean(lp.flicker),
    };
  });

  // Subtle cool atmospheric fill (keeps darkness genuinely tense!)
  const hemi = new THREE.HemisphereLight(0x283854, 0x07090d, 0.24);
  root.add(hemi);

  let doorOpenAmount = 0;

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
    update: (dt: number, elapsed: number, exitUnlocked: boolean) => {
      // Animate Jupiter slow rotation
      jupiterMesh.rotation.y = elapsed * 0.018;

      // Animate reactor core subtle pulse
      reactorGroup.children.forEach((child, idx) => {
        if (idx >= 3) child.rotation.z = elapsed * (0.4 + idx * 0.15);
      });

      // Emergency light flicker
      for (let i = 0; i < flickerLights.length; i++) {
        const fl = flickerLights[i];
        if (!fl.flicker) continue;
        const wave =
          Math.sin(elapsed * 7.5 + fl.phase) * 0.5 +
          Math.sin(elapsed * 23.0 + fl.phase * 2.1) * 0.5;
        fl.light.intensity = wave > 0.72 ? fl.baseIntensity * 0.18 : fl.baseIntensity;
      }

      // Slide Exit Blast Doors when unlocked
      const targetDoor = exitUnlocked ? 1 : 0;
      doorOpenAmount = THREE.MathUtils.damp(doorOpenAmount, targetDoor, 4.5, dt);
      const slideOffset = doorOpenAmount * (doorWidth * 0.92);
      exitDoorLeft.position.x = exitCenterX - doorWidth * 0.5 - slideOffset;
      exitDoorRight.position.x = exitCenterX + doorWidth * 0.5 + slideOffset;

      // Animate opening drawers and floating world supply hover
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
