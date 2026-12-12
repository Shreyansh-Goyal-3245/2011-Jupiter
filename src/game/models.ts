import * as THREE from 'three';
import { MissionId, SupplyType, WeaponId } from './types';

export interface KeyEnemyRig {
  group: THREE.Group;
  lod: THREE.LOD;
  hitProxy: THREE.Mesh;
  bowGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  coreGroup: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  whiteMat: THREE.MeshStandardMaterial;
  blackMat: THREE.MeshStandardMaterial;
}

export interface WeaponViewmodelRig {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
}

export interface FlashlightViewmodelRig {
  group: THREE.Group;
  lensMat: THREE.MeshStandardMaterial;
  beamCone: THREE.Mesh;
}

export interface PlayerAvatarRig {
  group: THREE.Group;
  headGroup: THREE.Group;
  flashlightMount: THREE.Object3D;
}

export interface DrawerCabinetRig {
  group: THREE.Group;
  drawerGroup: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  itemAnchor: THREE.Object3D;
}

export interface MissionStationRig {
  group: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  screenMat: THREE.MeshStandardMaterial;
  pipMats: THREE.MeshStandardMaterial[];
}

// Shared immutable geometries to prevent duplicate GPU buffer allocations
const sharedGeomCache = new Map<string, THREE.BufferGeometry>();
export function sharedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  const existing = sharedGeomCache.get(key);
  if (existing) return existing as T;
  const created = factory();
  sharedGeomCache.set(key, created);
  return created;
}

// Shared immutable materials to prevent duplicate shader compilations & GPU heap churn
let sharedMatsCache: {
  gunMetal: THREE.MeshStandardMaterial;
  polymer: THREE.MeshStandardMaterial;
  whitePlastic: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  cabFrame: THREE.MeshStandardMaterial;
  cabDrawer: THREE.MeshStandardMaterial;
  cabHandle: THREE.MeshStandardMaterial;
  medkitCase: THREE.MeshStandardMaterial;
  bandageBand: THREE.MeshStandardMaterial;
  batteryGlow: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  ammoBody: THREE.MeshStandardMaterial;
  ammoStripe: THREE.MeshStandardMaterial;
  sharedCrate: THREE.MeshStandardMaterial;
  sharedBand: THREE.MeshStandardMaterial;
  flashAccent: THREE.MeshStandardMaterial;
  flashLens: THREE.MeshStandardMaterial;
  goldKey: THREE.MeshStandardMaterial;
  goldKeyGlow: THREE.MeshStandardMaterial;
  cryoBase: THREE.MeshStandardMaterial;
  cryoGlass: THREE.MeshPhysicalMaterial;
  cryoTrim: THREE.MeshStandardMaterial;
  labGlass: THREE.MeshPhysicalMaterial;
  reactorFrame: THREE.MeshStandardMaterial;
  reactorCore: THREE.MeshStandardMaterial;
  bunkFrame: THREE.MeshStandardMaterial;
  bunkMattress: THREE.MeshStandardMaterial;
  bunkBlanket: THREE.MeshStandardMaterial;
  bunkPillow: THREE.MeshStandardMaterial;
  medSteel: THREE.MeshStandardMaterial;
  medPad: THREE.MeshStandardMaterial;
  crateBody: THREE.MeshStandardMaterial;
  crateStripe: THREE.MeshStandardMaterial;
  barrelRed: THREE.MeshStandardMaterial;
  fanHousing: THREE.MeshStandardMaterial;
  fanBlade: THREE.MeshStandardMaterial;
  rackBody: THREE.MeshStandardMaterial;
  rackGun: THREE.MeshStandardMaterial;
  rackAccent: THREE.MeshStandardMaterial;
  lockerDoor: THREE.MeshStandardMaterial;
  lockerTrim: THREE.MeshStandardMaterial;
  bezelDark: THREE.MeshStandardMaterial;
  cableDark: THREE.MeshStandardMaterial;
  extTank: THREE.MeshStandardMaterial;
  grateBar: THREE.MeshStandardMaterial;
  invisMat: THREE.MeshBasicMaterial;
} | null = null;

export function getSharedMaterials() {
  if (sharedMatsCache) return sharedMatsCache;
  sharedMatsCache = {
    gunMetal: new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.34, metalness: 0.85 }),
    polymer: new THREE.MeshStandardMaterial({ color: 0x111419, roughness: 0.78, metalness: 0.12 }),
    whitePlastic: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.15 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 }),
    cabFrame: new THREE.MeshStandardMaterial({ color: 0x252d3a, roughness: 0.62, metalness: 0.48 }),
    cabDrawer: new THREE.MeshStandardMaterial({ color: 0x364152, roughness: 0.38, metalness: 0.72 }),
    cabHandle: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.9 }),
    medkitCase: new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.42, metalness: 0.25 }),
    bandageBand: new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5, metalness: 0.1 }),
    batteryGlow: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.88 }),
    ammoBody: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.45, metalness: 0.72 }),
    ammoStripe: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }),
    sharedCrate: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.4, metalness: 0.65 }),
    sharedBand: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    }),
    flashAccent: new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.9,
      roughness: 0.28,
    }),
    flashLens: new THREE.MeshStandardMaterial({
      color: 0xfff7cc,
      emissive: 0xfef08a,
      emissiveIntensity: 1.5,
    }),
    goldKey: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.9,
    }),
    goldKeyGlow: new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.8,
      roughness: 0.15,
    }),
    cryoBase: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.7 }),
    cryoGlass: new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.52,
    }),
    cryoTrim: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 }),
    labGlass: new THREE.MeshPhysicalMaterial({
      color: 0x2dd4bf,
      emissive: 0x115e59,
      emissiveIntensity: 0.55,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.54,
    }),
    reactorFrame: new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.42, metalness: 0.82 }),
    reactorCore: new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.3,
    }),
    bunkFrame: new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.52, metalness: 0.72 }),
    bunkMattress: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.05 }),
    bunkBlanket: new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85, metalness: 0.05 }),
    bunkPillow: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 }),
    medSteel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 }),
    medPad: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.12 }),
    crateBody: new THREE.MeshStandardMaterial({ color: 0x2b3442, roughness: 0.68, metalness: 0.45 }),
    crateStripe: new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.2 }),
    barrelRed: new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.55, metalness: 0.4 }),
    fanHousing: new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.48, metalness: 0.78 }),
    fanBlade: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.8 }),
    rackBody: new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.45, metalness: 0.8 }),
    rackGun: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.85 }),
    rackAccent: new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9,
    }),
    lockerDoor: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 }),
    lockerTrim: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.6,
      roughness: 0.3,
    }),
    bezelDark: new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.52, metalness: 0.76 }),
    cableDark: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.15 }),
    extTank: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.55 }),
    grateBar: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.85 }),
    invisMat: new THREE.MeshBasicMaterial({ visible: false }),
  };
  return sharedMatsCache;
}

export function createKeyEnemyModel(contactShadowTex: THREE.Texture): KeyEnemyRig {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const lod = new THREE.LOD();
  lod.autoUpdate = false;
  group.add(lod);

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x0b0c10,
    roughness: 0.86,
    metalness: 0.12,
  });

  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.22,
    metalness: 0.78,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowPlane = new THREE.Mesh(
    sharedGeo('key_shadow_plane', () => new THREE.PlaneGeometry(1.55, 1.55)),
    shadowMat
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  // ---------------- LOD 0 (0m - 13m): Full Key Entity ----------------
  const highRoot = new THREE.Group();

  const coreGroup = new THREE.Group();
  coreGroup.position.y = 0.25;
  highRoot.add(coreGroup);

  const shaftMesh = new THREE.Mesh(
    sharedGeo('key_shaft_hi', () => new THREE.CylinderGeometry(0.14, 0.07, 1.25, 10)),
    blackMat
  );
  shaftMesh.position.y = 0.75;
  shaftMesh.castShadow = true;
  coreGroup.add(shaftMesh);

  const collarGeo = sharedGeo('key_collar_hi', () => new THREE.TorusGeometry(0.16, 0.032, 8, 16));
  for (let i = 0; i < 3; i++) {
    const collar = new THREE.Mesh(collarGeo, whiteMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.42 + i * 0.38;
    collar.scale.setScalar(1 - i * 0.08);
    coreGroup.add(collar);
  }

  [
    { y: 0.34, len: 0.42, h: 0.12, side: 1, key: 't1' },
    { y: 0.56, len: 0.28, h: 0.09, side: 1, key: 't2' },
    { y: 0.78, len: 0.36, h: 0.11, side: -1, key: 't3' },
  ].forEach((t) => {
    const tooth = new THREE.Mesh(
      sharedGeo(`key_tooth_${t.key}`, () => new THREE.BoxGeometry(t.len, t.h, 0.08)),
      whiteMat
    );
    tooth.position.set(t.side * (0.14 + t.len * 0.5), t.y, 0);
    coreGroup.add(tooth);
  });

  const bowGroup = new THREE.Group();
  bowGroup.position.y = 1.62;
  coreGroup.add(bowGroup);

  const outerBow = new THREE.Mesh(
    sharedGeo('key_bow_outer', () => new THREE.TorusGeometry(0.36, 0.095, 8, 20)),
    whiteMat
  );
  outerBow.castShadow = true;
  bowGroup.add(outerBow);

  const innerBow = new THREE.Mesh(
    sharedGeo('key_bow_inner', () => new THREE.TorusGeometry(0.27, 0.055, 6, 18)),
    blackMat
  );
  bowGroup.add(innerBow);

  const backDisc = new THREE.Mesh(
    sharedGeo('key_bow_disc', () => new THREE.CylinderGeometry(0.24, 0.24, 0.05, 12)),
    blackMat
  );
  backDisc.rotation.x = Math.PI / 2;
  bowGroup.add(backDisc);

  const eyeCircle = new THREE.Mesh(
    sharedGeo('key_eye_sphere', () => new THREE.SphereGeometry(0.085, 8, 8)),
    eyeMat
  );
  eyeCircle.position.set(0, 0.05, 0.03);
  bowGroup.add(eyeCircle);

  const keyholeSlot = new THREE.Mesh(
    sharedGeo('key_eye_slot', () => new THREE.BoxGeometry(0.055, 0.18, 0.06)),
    eyeMat
  );
  keyholeSlot.position.set(0, -0.06, 0.03);
  bowGroup.add(keyholeSlot);

  const spikeGeo = sharedGeo('key_spike', () => new THREE.ConeGeometry(0.045, 0.2, 5));
  for (let i = -1; i <= 1; i++) {
    const spike = new THREE.Mesh(spikeGeo, whiteMat);
    spike.position.set(i * 0.18, 0.44 - Math.abs(i) * 0.05, 0);
    spike.rotation.z = -i * 0.32;
    bowGroup.add(spike);
  }

  const shoulderGeo = sharedGeo('key_shoulder', () => new THREE.OctahedronGeometry(0.11, 0));
  const upperArmGeo = sharedGeo('key_upper_arm', () => new THREE.CylinderGeometry(0.045, 0.035, 0.52, 6));
  const bladeGeo = sharedGeo('key_blade', () => new THREE.ConeGeometry(0.055, 0.48, 4));

  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.26, 1.24, 0);

    const shoulder = new THREE.Mesh(shoulderGeo, whiteMat);
    arm.add(shoulder);

    const upper = new THREE.Mesh(upperArmGeo, blackMat);
    upper.position.set(side * 0.06, -0.24, 0.08);
    upper.rotation.z = side * 0.22;
    upper.rotation.x = -0.35;
    arm.add(upper);

    const blade = new THREE.Mesh(bladeGeo, whiteMat);
    blade.position.set(side * 0.12, -0.58, 0.26);
    blade.rotation.x = Math.PI * 0.72;
    arm.add(blade);

    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  coreGroup.add(leftArm, rightArm);

  // ---------------- LOD 1 (13m - 27m): Mid-detail Proxy (<120 tris) ----------------
  const midRoot = new THREE.Group();
  const midShaft = new THREE.Mesh(
    sharedGeo('key_shaft_mid', () => new THREE.CylinderGeometry(0.14, 0.08, 1.35, 6)),
    blackMat
  );
  midShaft.position.y = 0.92;
  const midBow = new THREE.Mesh(
    sharedGeo('key_bow_mid', () => new THREE.TorusGeometry(0.36, 0.095, 5, 10)),
    whiteMat
  );
  midBow.position.y = 1.85;
  const midEye = new THREE.Mesh(
    sharedGeo('key_eye_mid', () => new THREE.BoxGeometry(0.14, 0.22, 0.08)),
    eyeMat
  );
  midEye.position.set(0, 1.85, 0.02);
  const midArmGeo = sharedGeo('key_arm_mid', () => new THREE.BoxGeometry(0.09, 0.75, 0.09));
  const midArmL = new THREE.Mesh(midArmGeo, blackMat);
  midArmL.position.set(-0.32, 1.25, 0.1);
  midArmL.rotation.z = -0.22;
  const midArmR = new THREE.Mesh(midArmGeo, blackMat);
  midArmR.position.set(0.32, 1.25, 0.1);
  midArmR.rotation.z = 0.22;
  midRoot.add(midShaft, midBow, midEye, midArmL, midArmR);

  // ---------------- LOD 2 (27m+): Low-detail Silhouette (<24 tris) ----------------
  const lowRoot = new THREE.Group();
  const lowBody = new THREE.Mesh(
    sharedGeo('key_body_low', () => new THREE.BoxGeometry(0.28, 1.5, 0.24)),
    blackMat
  );
  lowBody.position.y = 0.85;
  const lowHead = new THREE.Mesh(
    sharedGeo('key_head_low', () => new THREE.BoxGeometry(0.68, 0.68, 0.16)),
    whiteMat
  );
  lowHead.position.y = 1.85;
  const lowEye = new THREE.Mesh(
    sharedGeo('key_eye_low', () => new THREE.BoxGeometry(0.18, 0.26, 0.18)),
    eyeMat
  );
  lowEye.position.set(0, 1.85, 0.02);
  lowRoot.add(lowBody, lowHead, lowEye);

  lod.addLevel(highRoot, 0);
  lod.addLevel(midRoot, 13);
  lod.addLevel(lowRoot, 27);

  // Keep hitProxy directly on root group so shooting raycasts stay deterministic across LOD levels
  const hitProxy = new THREE.Mesh(
    sharedGeo('key_hit_proxy', () => new THREE.BoxGeometry(0.94, 2.15, 0.8)),
    m.invisMat
  );
  hitProxy.position.y = 1.12;
  group.add(hitProxy);

  return {
    group,
    lod,
    hitProxy,
    bowGroup,
    leftArm,
    rightArm,
    coreGroup,
    eyeMat,
    whiteMat,
    blackMat,
  };
}

export function createWeaponViewmodel(weapon: WeaponId): WeaponViewmodelRig {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const accentMat = new THREE.MeshStandardMaterial({
    color: weapon === 'rifle' ? 0x38bdf8 : weapon === 'smg' ? 0xf59e0b : 0xe2e8f0,
    emissive: weapon === 'rifle' ? 0x0ea5e9 : weapon === 'smg' ? 0xd97706 : 0x64748b,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.5,
  });

  if (weapon === 'pistol') {
    const slide = new THREE.Mesh(
      sharedGeo('wpn_pistol_slide', () => new THREE.BoxGeometry(0.055, 0.065, 0.28)),
      m.gunMetal
    );
    slide.position.set(0, 0.02, -0.06);
    const frame = new THREE.Mesh(
      sharedGeo('wpn_pistol_frame', () => new THREE.BoxGeometry(0.05, 0.04, 0.24)),
      m.polymer
    );
    frame.position.set(0, -0.025, -0.04);
    const grip = new THREE.Mesh(
      sharedGeo('wpn_pistol_grip', () => new THREE.BoxGeometry(0.046, 0.13, 0.075)),
      m.polymer
    );
    grip.position.set(0, -0.095, 0.05);
    grip.rotation.x = 0.22;
    const sight = new THREE.Mesh(
      sharedGeo('wpn_pistol_sight', () => new THREE.BoxGeometry(0.014, 0.014, 0.02)),
      accentMat
    );
    sight.position.set(0, 0.058, -0.18);
    group.add(slide, frame, grip, sight);
  } else if (weapon === 'rifle') {
    const receiver = new THREE.Mesh(
      sharedGeo('wpn_rifle_recv', () => new THREE.BoxGeometry(0.068, 0.09, 0.38)),
      m.polymer
    );
    receiver.position.set(0, 0, -0.08);
    const barrel = new THREE.Mesh(
      sharedGeo('wpn_rifle_barrel', () => new THREE.CylinderGeometry(0.016, 0.018, 0.36, 8)),
      m.gunMetal
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.42);
    const shroud = new THREE.Mesh(
      sharedGeo('wpn_rifle_shroud', () => new THREE.BoxGeometry(0.055, 0.06, 0.24)),
      m.gunMetal
    );
    shroud.position.set(0, 0.012, -0.34);
    const mag = new THREE.Mesh(
      sharedGeo('wpn_rifle_mag', () => new THREE.BoxGeometry(0.042, 0.15, 0.07)),
      m.gunMetal
    );
    mag.position.set(0, -0.1, -0.12);
    mag.rotation.x = -0.18;
    const rail = new THREE.Mesh(
      sharedGeo('wpn_rifle_rail', () => new THREE.BoxGeometry(0.036, 0.026, 0.14)),
      accentMat
    );
    rail.position.set(0, 0.058, -0.1);
    const grip = new THREE.Mesh(
      sharedGeo('wpn_rifle_grip', () => new THREE.BoxGeometry(0.048, 0.12, 0.065)),
      m.polymer
    );
    grip.position.set(0, -0.09, 0.06);
    grip.rotation.x = 0.2;
    group.add(receiver, barrel, shroud, mag, rail, grip);
  } else {
    const body = new THREE.Mesh(
      sharedGeo('wpn_smg_body', () => new THREE.BoxGeometry(0.062, 0.082, 0.28)),
      m.polymer
    );
    body.position.set(0, 0, -0.06);
    const barrel = new THREE.Mesh(
      sharedGeo('wpn_smg_barrel', () => new THREE.CylinderGeometry(0.015, 0.015, 0.16, 8)),
      m.gunMetal
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.01, -0.26);
    const mag = new THREE.Mesh(
      sharedGeo('wpn_smg_mag', () => new THREE.BoxGeometry(0.036, 0.18, 0.045)),
      m.gunMetal
    );
    mag.position.set(0, -0.12, -0.12);
    mag.rotation.x = 0.12;
    const sight = new THREE.Mesh(
      sharedGeo('wpn_smg_sight', () => new THREE.BoxGeometry(0.028, 0.024, 0.06)),
      accentMat
    );
    sight.position.set(0, 0.052, -0.06);
    const grip = new THREE.Mesh(
      sharedGeo('wpn_smg_grip', () => new THREE.BoxGeometry(0.045, 0.11, 0.06)),
      m.polymer
    );
    grip.position.set(0, -0.085, 0.04);
    grip.rotation.x = 0.18;
    group.add(body, barrel, mag, sight, grip);
  }

  const muzzleFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27d,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(
    sharedGeo('wpn_muzzle_cone', () => new THREE.ConeGeometry(0.06, 0.22, 6)),
    muzzleFlashMat
  );
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.015, weapon === 'rifle' ? -0.66 : weapon === 'smg' ? -0.38 : -0.28);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  return { group, muzzleFlash };
}

export function createFlashlightViewmodel(): FlashlightViewmodelRig {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffe8a3,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const handle = new THREE.Mesh(
    sharedGeo('vm_fl_handle', () => new THREE.CylinderGeometry(0.032, 0.03, 0.24, 10)),
    m.polymer
  );
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0, -0.04);

  const bezel = new THREE.Mesh(
    sharedGeo('vm_fl_bezel', () => new THREE.CylinderGeometry(0.048, 0.034, 0.09, 10)),
    m.darkSteel
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, -0.195);

  const ring = new THREE.Mesh(
    sharedGeo('vm_fl_ring', () => new THREE.CylinderGeometry(0.036, 0.036, 0.025, 10)),
    m.flashAccent
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0, -0.145);

  const switchBtn = new THREE.Mesh(
    sharedGeo('vm_fl_switch', () => new THREE.BoxGeometry(0.018, 0.016, 0.032)),
    m.rackAccent
  );
  switchBtn.position.set(0, 0.034, -0.07);

  const lens = new THREE.Mesh(
    sharedGeo('vm_fl_lens', () => new THREE.CircleGeometry(0.041, 10)),
    lensMat
  );
  lens.rotation.y = Math.PI;
  lens.position.set(0, 0, -0.242);

  const beamGeo = sharedGeo('vm_fl_beam', () => {
    const g = new THREE.ConeGeometry(0.85, 3.6, 12, 1, true);
    g.translate(0, -1.8, 0);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff1c9,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(beamGeo, beamMat);
  beamCone.position.set(0, 0, -0.24);

  group.add(handle, bezel, ring, switchBtn, lens, beamCone);
  return { group, lensMat, beamCone };
}

export function createConsumableViewmodel(kind: 'bandage' | 'medkit'): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  if (kind === 'medkit') {
    const box = new THREE.Mesh(
      sharedGeo('vm_med_box', () => new THREE.BoxGeometry(0.22, 0.14, 0.16)),
      m.medkitCase
    );
    const crossH = new THREE.Mesh(
      sharedGeo('vm_med_crossH', () => new THREE.BoxGeometry(0.09, 0.025, 0.012)),
      m.whitePlastic
    );
    crossH.position.set(0, 0.01, 0.084);
    const crossV = new THREE.Mesh(
      sharedGeo('vm_med_crossV', () => new THREE.BoxGeometry(0.025, 0.09, 0.012)),
      m.whitePlastic
    );
    crossV.position.set(0, 0.01, 0.084);
    const handle = new THREE.Mesh(
      sharedGeo('vm_med_handle', () => new THREE.TorusGeometry(0.04, 0.009, 6, 10, Math.PI)),
      m.darkSteel
    );
    handle.position.set(0, 0.072, 0);
    group.add(box, crossH, crossV, handle);
    group.rotation.y = -0.35;
  } else {
    const roll = new THREE.Mesh(
      sharedGeo('vm_ban_roll', () => new THREE.CylinderGeometry(0.065, 0.065, 0.13, 10)),
      m.whitePlastic
    );
    roll.rotation.z = 0.25;
    const band = new THREE.Mesh(
      sharedGeo('vm_ban_band', () => new THREE.CylinderGeometry(0.068, 0.068, 0.042, 10)),
      m.bandageBand
    );
    band.rotation.z = 0.25;
    group.add(roll, band);
  }

  return group;
}

export function createEscapeKeyViewmodel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const bow = new THREE.Mesh(
    sharedGeo('vm_ekey_bow', () => new THREE.TorusGeometry(0.085, 0.024, 10, 24)),
    m.goldKey
  );
  bow.position.set(0, 0, 0.05);
  const bowInner = new THREE.Mesh(
    sharedGeo('vm_ekey_bow_inner', () => new THREE.TorusGeometry(0.055, 0.014, 8, 16)),
    m.polymer
  );
  bowInner.position.set(0, 0, 0.05);
  const shaft = new THREE.Mesh(
    sharedGeo('vm_ekey_shaft', () => new THREE.CylinderGeometry(0.024, 0.018, 0.26, 12)),
    m.goldKey
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, -0.13);
  const collar1 = new THREE.Mesh(
    sharedGeo('vm_ekey_collar1', () => new THREE.TorusGeometry(0.026, 0.008, 6, 12)),
    m.whitePlastic
  );
  collar1.rotation.x = Math.PI / 2;
  collar1.position.set(0, 0, -0.16);
  const collar2 = new THREE.Mesh(
    sharedGeo('vm_ekey_collar2', () => new THREE.TorusGeometry(0.026, 0.008, 6, 12)),
    m.whitePlastic
  );
  collar2.rotation.x = Math.PI / 2;
  collar2.position.set(0, 0, -0.19);
  const tooth1 = new THREE.Mesh(
    sharedGeo('vm_ekey_t1', () => new THREE.BoxGeometry(0.07, 0.022, 0.032)),
    m.goldKeyGlow
  );
  tooth1.position.set(0.042, 0, -0.21);
  const tooth2 = new THREE.Mesh(
    sharedGeo('vm_ekey_t2', () => new THREE.BoxGeometry(0.058, 0.02, 0.03)),
    m.goldKeyGlow
  );
  tooth2.position.set(0.034, 0, -0.165);
  const tooth3 = new THREE.Mesh(
    sharedGeo('vm_ekey_t3', () => new THREE.BoxGeometry(0.046, 0.018, 0.028)),
    m.goldKeyGlow
  );
  tooth3.position.set(0.026, 0, -0.12);
  const coreGem = new THREE.Mesh(
    sharedGeo('vm_ekey_gem', () => new THREE.SphereGeometry(0.05, 10, 8)),
    m.goldKeyGlow
  );
  coreGem.position.set(0, 0.02, 0.05);
  group.add(bow, bowInner, shaft, collar1, collar2, tooth1, tooth2, tooth3, coreGem);
  group.rotation.x = 0.18;
  group.rotation.y = -0.25;
  return group;
}

export function createPlayerAvatar(colorHex: string, contactShadowTex: THREE.Texture): PlayerAvatarRig {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const visorMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.4,
  });

  const shadowPlane = new THREE.Mesh(
    sharedGeo('plr_shadow_plane', () => new THREE.PlaneGeometry(1.1, 1.1)),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  group.add(shadowPlane);

  const legGeo = sharedGeo('plr_leg', () => new THREE.CylinderGeometry(0.11, 0.09, 0.78, 8));
  const leftLeg = new THREE.Mesh(legGeo, m.cabFrame);
  leftLeg.position.set(-0.15, 0.39, 0);
  const rightLeg = new THREE.Mesh(legGeo, m.cabFrame);
  rightLeg.position.set(0.15, 0.39, 0);
  group.add(leftLeg, rightLeg);

  const torso = new THREE.Mesh(
    sharedGeo('plr_torso', () => new THREE.BoxGeometry(0.5, 0.62, 0.28)),
    m.cabFrame
  );
  torso.position.y = 1.09;
  torso.castShadow = true;
  const chestPlate = new THREE.Mesh(
    sharedGeo('plr_chest', () => new THREE.BoxGeometry(0.46, 0.34, 0.32)),
    m.lockerDoor
  );
  chestPlate.position.y = 1.18;
  group.add(torso, chestPlate);

  const headGroup = new THREE.Group();
  headGroup.position.y = 1.56;
  const helmet = new THREE.Mesh(
    sharedGeo('plr_helmet', () => new THREE.SphereGeometry(0.19, 10, 8)),
    m.lockerDoor
  );
  helmet.castShadow = true;
  const visor = new THREE.Mesh(
    sharedGeo('plr_visor', () => new THREE.BoxGeometry(0.24, 0.08, 0.12)),
    visorMat
  );
  visor.position.set(0, 0.02, -0.15);
  headGroup.add(helmet, visor);

  const gun = new THREE.Mesh(
    sharedGeo('plr_gun', () => new THREE.BoxGeometry(0.08, 0.1, 0.42)),
    m.gunMetal
  );
  gun.position.set(0.22, -0.26, -0.32);
  headGroup.add(gun);

  const flashlightMount = new THREE.Object3D();
  flashlightMount.position.set(0.18, -0.1, -0.22);
  headGroup.add(flashlightMount);

  group.add(headGroup);
  return { group, headGroup, flashlightMount };
}

export function createDrawerCabinetModel(): DrawerCabinetRig {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
    roughness: 0.3,
  });

  const body = new THREE.Mesh(
    sharedGeo('cab_body', () => new THREE.BoxGeometry(1.15, 0.92, 0.68)),
    m.cabFrame
  );
  body.position.y = 0.46;
  body.receiveShadow = true;
  group.add(body);

  const counterTop = new THREE.Mesh(
    sharedGeo('cab_top', () => new THREE.BoxGeometry(1.22, 0.07, 0.74)),
    m.cabDrawer
  );
  counterTop.position.y = 0.94;
  counterTop.receiveShadow = true;
  group.add(counterTop);

  const led = new THREE.Mesh(
    sharedGeo('cab_led', () => new THREE.BoxGeometry(0.12, 0.03, 0.03)),
    ledMat
  );
  led.position.set(0.42, 0.84, 0.35);
  group.add(led);

  const drawerGroup = new THREE.Group();
  drawerGroup.position.set(0, 0.64, 0.02);
  const drawerBox = new THREE.Mesh(
    sharedGeo('cab_drw_box', () => new THREE.BoxGeometry(0.98, 0.26, 0.62)),
    m.cabDrawer
  );
  const frontFace = new THREE.Mesh(
    sharedGeo('cab_drw_face', () => new THREE.BoxGeometry(1.02, 0.28, 0.05)),
    m.cabFrame
  );
  frontFace.position.z = 0.31;
  const handle = new THREE.Mesh(
    sharedGeo('cab_drw_handle', () => new THREE.BoxGeometry(0.32, 0.04, 0.05)),
    m.cabHandle
  );
  handle.position.set(0, 0.02, 0.35);
  drawerGroup.add(drawerBox, frontFace, handle);

  const itemAnchor = new THREE.Object3D();
  itemAnchor.position.set(0, 0.18, 0.14);
  drawerGroup.add(itemAnchor);

  group.add(drawerGroup);
  return { group, drawerGroup, ledMat, itemAnchor };
}

export function createSupplyPickupModel(type: SupplyType): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  if (type === 'medkit') {
    const caseMesh = new THREE.Mesh(
      sharedGeo('sup_med_case', () => new THREE.BoxGeometry(0.38, 0.16, 0.28)),
      m.medkitCase
    );
    caseMesh.position.y = 0.08;
    const crossH = new THREE.Mesh(
      sharedGeo('sup_med_ch', () => new THREE.BoxGeometry(0.14, 0.025, 0.045)),
      m.whitePlastic
    );
    crossH.position.y = 0.165;
    const crossV = new THREE.Mesh(
      sharedGeo('sup_med_cv', () => new THREE.BoxGeometry(0.045, 0.025, 0.14)),
      m.whitePlastic
    );
    crossV.position.y = 0.165;
    const handle = new THREE.Mesh(
      sharedGeo('sup_med_h', () => new THREE.TorusGeometry(0.055, 0.012, 6, 10, Math.PI)),
      m.darkSteel
    );
    handle.position.set(0, 0.08, 0.145);
    group.add(caseMesh, crossH, crossV, handle);
  } else if (type === 'bandage') {
    const roll = new THREE.Mesh(
      sharedGeo('sup_ban_roll', () => new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10)),
      m.whitePlastic
    );
    roll.position.y = 0.08;
    const band = new THREE.Mesh(
      sharedGeo('sup_ban_band', () => new THREE.CylinderGeometry(0.114, 0.114, 0.05, 10)),
      m.bandageBand
    );
    band.position.y = 0.08;
    const tag = new THREE.Mesh(
      sharedGeo('sup_ban_tag', () => new THREE.BoxGeometry(0.08, 0.02, 0.14)),
      m.whitePlastic
    );
    tag.position.set(0.08, 0.02, 0);
    group.add(roll, band, tag);
  } else if (type === 'battery') {
    const cell = new THREE.Mesh(
      sharedGeo('sup_bat_cell', () => new THREE.CylinderGeometry(0.095, 0.095, 0.28, 10)),
      m.darkSteel
    );
    cell.position.y = 0.14;
    const glowRing = new THREE.Mesh(
      sharedGeo('sup_bat_ring', () => new THREE.CylinderGeometry(0.102, 0.102, 0.09, 10)),
      m.batteryGlow
    );
    glowRing.position.y = 0.15;
    const cap = new THREE.Mesh(
      sharedGeo('sup_bat_cap', () => new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8)),
      m.brass
    );
    cap.position.y = 0.295;
    group.add(cell, glowRing, cap);
  } else if (type === 'ammo_pickup') {
    const box = new THREE.Mesh(
      sharedGeo('sup_ammo_box', () => new THREE.BoxGeometry(0.34, 0.18, 0.22)),
      m.ammoBody
    );
    box.position.y = 0.09;
    const stripe = new THREE.Mesh(
      sharedGeo('sup_ammo_str', () => new THREE.BoxGeometry(0.35, 0.045, 0.23)),
      m.ammoStripe
    );
    stripe.position.y = 0.12;
    const latch = new THREE.Mesh(
      sharedGeo('sup_ammo_lth', () => new THREE.BoxGeometry(0.07, 0.06, 0.03)),
      m.darkSteel
    );
    latch.position.set(0, 0.1, 0.115);
    group.add(box, stripe, latch);
  } else if (type === 'flashlight') {
    const body = new THREE.Mesh(
      sharedGeo('sup_fl_body', () => new THREE.CylinderGeometry(0.055, 0.05, 0.3, 10)),
      m.darkSteel
    );
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.07;
    const bezel = new THREE.Mesh(
      sharedGeo('sup_fl_bez', () => new THREE.CylinderGeometry(0.078, 0.058, 0.1, 10)),
      m.darkSteel
    );
    bezel.rotation.z = Math.PI / 2;
    bezel.position.set(0.18, 0.07, 0);
    const accent = new THREE.Mesh(
      sharedGeo('sup_fl_acc', () => new THREE.CylinderGeometry(0.062, 0.062, 0.04, 10)),
      m.flashAccent
    );
    accent.rotation.z = Math.PI / 2;
    accent.position.set(0.11, 0.07, 0);
    const lens = new THREE.Mesh(
      sharedGeo('sup_fl_lens', () => new THREE.CircleGeometry(0.068, 10)),
      m.flashLens
    );
    lens.rotation.y = Math.PI / 2;
    lens.position.set(0.232, 0.07, 0);
    group.add(body, bezel, accent, lens);
  } else if (type === 'escape_key') {
    const bow = new THREE.Mesh(
      sharedGeo('sup_ekey_bow', () => new THREE.TorusGeometry(0.13, 0.036, 8, 14)),
      m.goldKey
    );
    bow.position.set(-0.14, 0.14, 0);
    const coreGem = new THREE.Mesh(
      sharedGeo('sup_ekey_gem', () => new THREE.SphereGeometry(0.045, 8, 6)),
      m.goldKeyGlow
    );
    coreGem.position.set(-0.14, 0.14, 0);
    const shaft = new THREE.Mesh(
      sharedGeo('sup_ekey_shaft', () => new THREE.CylinderGeometry(0.032, 0.026, 0.34, 8)),
      m.goldKey
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.12, 0.14, 0);
    const t1 = new THREE.Mesh(
      sharedGeo('sup_ekey_t1', () => new THREE.BoxGeometry(0.05, 0.09, 0.036)),
      m.goldKeyGlow
    );
    t1.position.set(0.24, 0.08, 0);
    const t2 = new THREE.Mesh(
      sharedGeo('sup_ekey_t2', () => new THREE.BoxGeometry(0.045, 0.065, 0.036)),
      m.goldKeyGlow
    );
    t2.position.set(0.15, 0.09, 0);
    const ringGlow = new THREE.Mesh(
      sharedGeo('sup_ekey_ring', () => new THREE.RingGeometry(0.22, 0.27, 16)),
      m.goldKeyGlow
    );
    ringGlow.rotation.x = -Math.PI / 2;
    ringGlow.position.y = 0.02;
    group.add(bow, coreGem, shaft, t1, t2, ringGlow);
  } else {
    const crate = new THREE.Mesh(
      sharedGeo('sup_sh_crate', () => new THREE.BoxGeometry(0.38, 0.2, 0.26)),
      m.sharedCrate
    );
    crate.position.y = 0.1;
    const band = new THREE.Mesh(
      sharedGeo('sup_sh_band', () => new THREE.BoxGeometry(0.39, 0.05, 0.27)),
      m.sharedBand
    );
    band.position.y = 0.14;
    const shellGeo = sharedGeo('sup_sh_shell', () => new THREE.CylinderGeometry(0.025, 0.025, 0.1, 6));
    const shell1 = new THREE.Mesh(shellGeo, m.whitePlastic);
    shell1.position.set(-0.05, 0.24, 0);
    const shell2 = new THREE.Mesh(shellGeo, m.whitePlastic);
    shell2.position.set(0.05, 0.24, 0);
    group.add(crate, band, shell1, shell2);
  }

  return group;
}

export function createMissionStationModel(missionId: MissionId): MissionStationRig {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const accentHex =
    missionId === 'electrical' ? 0xf59e0b : missionId === 'comms' ? 0x38bdf8 : 0xef4444;

  const ledMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const pipMats: THREE.MeshStandardMaterial[] = [];

  if (missionId === 'electrical') {
    const cabinet = new THREE.Mesh(
      sharedGeo('ms_elec_cab', () => new THREE.BoxGeometry(1.18, 1.75, 0.56)),
      m.cabFrame
    );
    cabinet.position.y = 0.875;
    cabinet.receiveShadow = true;
    const header = new THREE.Mesh(
      sharedGeo('ms_elec_hdr', () => new THREE.BoxGeometry(1.24, 0.14, 0.6)),
      m.crateStripe
    );
    header.position.y = 1.72;
    const face = new THREE.Mesh(
      sharedGeo('ms_elec_face', () => new THREE.BoxGeometry(0.86, 0.72, 0.04)),
      screenMat
    );
    face.position.set(0, 1.18, 0.28);
    const beacon = new THREE.Mesh(
      sharedGeo('ms_elec_bcn', () => new THREE.CylinderGeometry(0.09, 0.11, 0.14, 8)),
      ledMat
    );
    beacon.position.set(0, 1.86, 0.12);
    group.add(cabinet, header, face, beacon);

    const pipGeo = sharedGeo('ms_elec_pip', () => new THREE.BoxGeometry(0.14, 0.08, 0.05));
    for (let i = 0; i < 4; i++) {
      const pMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x1e293b,
        emissiveIntensity: 0.4,
      });
      pipMats.push(pMat);
      const pip = new THREE.Mesh(pipGeo, pMat);
      pip.position.set(-0.27 + i * 0.18, 0.68, 0.28);
      group.add(pip);
    }
  } else if (missionId === 'comms') {
    const desk = new THREE.Mesh(
      sharedGeo('ms_com_desk', () => new THREE.BoxGeometry(1.55, 0.92, 0.76)),
      m.cabFrame
    );
    desk.position.y = 0.46;
    const back = new THREE.Mesh(
      sharedGeo('ms_com_back', () => new THREE.BoxGeometry(1.48, 0.82, 0.14)),
      m.bezelDark
    );
    back.position.set(0, 1.32, -0.26);
    const screen = new THREE.Mesh(
      sharedGeo('ms_com_scr', () => new THREE.BoxGeometry(1.18, 0.52, 0.04)),
      screenMat
    );
    screen.position.set(0, 1.32, -0.18);
    const beacon = new THREE.Mesh(
      sharedGeo('ms_com_bcn', () => new THREE.BoxGeometry(0.9, 0.08, 0.08)),
      ledMat
    );
    beacon.position.set(0, 1.8, -0.22);
    group.add(desk, back, screen, beacon);

    const barGeo = sharedGeo('ms_com_bar', () => new THREE.BoxGeometry(0.24, 0.1, 0.05));
    for (let i = 0; i < 3; i++) {
      const pMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.3,
      });
      pipMats.push(pMat);
      const bar = new THREE.Mesh(barGeo, pMat);
      bar.position.set(-0.34 + i * 0.34, 0.98, 0.04);
      group.add(bar);
    }
  } else {
    const pillar = new THREE.Mesh(
      sharedGeo('ms_ext_pil', () => new THREE.BoxGeometry(0.92, 1.34, 0.62)),
      m.darkSteel
    );
    pillar.position.y = 0.67;
    const consoleTop = new THREE.Mesh(
      sharedGeo('ms_ext_top', () => new THREE.BoxGeometry(0.84, 0.44, 0.1)),
      screenMat
    );
    consoleTop.position.set(0, 1.48, 0.12);
    consoleTop.rotation.x = -0.35;
    const beacon = new THREE.Mesh(
      sharedGeo('ms_ext_bcn', () => new THREE.BoxGeometry(0.54, 0.09, 0.09)),
      ledMat
    );
    beacon.position.set(0, 1.76, -0.05);
    group.add(pillar, consoleTop, beacon);

    const pistonGeo = sharedGeo('ms_ext_pst', () => new THREE.CylinderGeometry(0.05, 0.05, 0.22, 6));
    for (let i = 0; i < 4; i++) {
      const pMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0xef4444,
        emissiveIntensity: 0.5,
      });
      pipMats.push(pMat);
      const piston = new THREE.Mesh(pistonGeo, pMat);
      piston.position.set(-0.27 + i * 0.18, 1.05, 0.32);
      group.add(piston);
    }
  }

  return { group, ledMat, screenMat, pipMats };
}

export function createSectorSignPlate(tex: THREE.CanvasTexture): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.52,
    metalness: 0.35,
  });
  return new THREE.Mesh(
    sharedGeo('sector_sign_plate', () => new THREE.BoxGeometry(1.75, 0.76, 0.05)),
    mat
  );
}

export function createCryoPodModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const plinth = new THREE.Mesh(
    sharedGeo('cryo_plinth', () => new THREE.CylinderGeometry(0.65, 0.76, 0.28, 10)),
    m.cryoBase
  );
  plinth.position.y = 0.14;
  const chamber = new THREE.Mesh(
    sharedGeo('cryo_chamber', () => new THREE.CylinderGeometry(0.52, 0.52, 2.0, 10)),
    m.cryoGlass
  );
  chamber.position.y = 1.28;
  const cap = new THREE.Mesh(
    sharedGeo('cryo_cap', () => new THREE.CylinderGeometry(0.62, 0.58, 0.26, 10)),
    m.cryoTrim
  );
  cap.position.y = 2.4;
  const spine = new THREE.Mesh(
    sharedGeo('cryo_spine', () => new THREE.BoxGeometry(0.24, 2.3, 0.24)),
    m.cryoBase
  );
  spine.position.set(0, 1.25, -0.52);

  group.add(plinth, chamber, cap, spine);
  return group;
}

export function createLabTankModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const base = new THREE.Mesh(
    sharedGeo('lab_base', () => new THREE.CylinderGeometry(0.52, 0.62, 0.26, 10)),
    m.cryoBase
  );
  base.position.y = 0.13;
  const tank = new THREE.Mesh(
    sharedGeo('lab_tank', () => new THREE.CylinderGeometry(0.4, 0.4, 1.9, 10)),
    m.labGlass
  );
  tank.position.y = 1.2;
  const cap = new THREE.Mesh(
    sharedGeo('lab_cap', () => new THREE.CylinderGeometry(0.5, 0.46, 0.22, 10)),
    m.cryoTrim
  );
  cap.position.y = 2.24;
  const specimen = new THREE.Mesh(
    sharedGeo('lab_specimen', () => new THREE.OctahedronGeometry(0.2, 0)),
    m.sharedBand
  );
  specimen.position.y = 1.22;
  group.add(base, tank, cap, specimen);
  return group;
}

export function createReactorCoreModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const base = new THREE.Mesh(
    sharedGeo('react_base', () => new THREE.CylinderGeometry(1.3, 1.5, 0.45, 14)),
    m.reactorFrame
  );
  base.position.y = 0.225;
  const column = new THREE.Mesh(
    sharedGeo('react_col', () => new THREE.CylinderGeometry(0.48, 0.48, 3.2, 12)),
    m.reactorCore
  );
  column.position.y = 1.85;
  const topCap = new THREE.Mesh(
    sharedGeo('react_cap', () => new THREE.CylinderGeometry(1.4, 1.1, 0.45, 14)),
    m.reactorFrame
  );
  topCap.position.y = 3.55;

  group.add(base, column, topCap);
  const ringGeo = sharedGeo('react_ring', () => new THREE.TorusGeometry(0.88, 0.08, 8, 18));
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(ringGeo, m.reactorFrame);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.0 + i * 0.85;
    group.add(ring);
  }
  return group;
}

export function createBridgeHoloTableModel(): {
  group: THREE.Group;
  holoCore: THREE.Group;
} {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const pedestal = new THREE.Mesh(
    sharedGeo('holo_ped', () => new THREE.CylinderGeometry(0.62, 0.82, 0.72, 12)),
    m.bezelDark
  );
  pedestal.position.y = 0.36;
  const tableTop = new THREE.Mesh(
    sharedGeo('holo_top', () => new THREE.CylinderGeometry(1.05, 0.92, 0.14, 12)),
    m.bezelDark
  );
  tableTop.position.y = 0.78;
  const holoRing = new THREE.Mesh(
    sharedGeo('holo_ring', () => new THREE.TorusGeometry(0.86, 0.03, 6, 18)),
    m.sharedBand
  );
  holoRing.rotation.x = Math.PI / 2;
  holoRing.position.y = 0.86;
  group.add(pedestal, tableTop, holoRing);

  const holoCore = new THREE.Group();
  holoCore.position.y = 1.24;
  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    wireframe: true,
    transparent: true,
    opacity: 0.65,
  });
  const sphere = new THREE.Mesh(
    sharedGeo('holo_sph', () => new THREE.SphereGeometry(0.26, 8, 6)),
    holoMat
  );
  const orbit = new THREE.Mesh(
    sharedGeo('holo_orb', () => new THREE.TorusGeometry(0.42, 0.015, 6, 16)),
    holoMat
  );
  orbit.rotation.x = 1.1;
  holoCore.add(sphere, orbit);
  group.add(holoCore);

  return { group, holoCore };
}

export function createConsoleDeskModel(accentHex = 0x38bdf8): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
} {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const screenMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });

  const legGeo = sharedGeo('desk_leg', () => new THREE.BoxGeometry(0.1, 0.76, 0.58));
  const leftLeg = new THREE.Mesh(legGeo, m.darkSteel);
  leftLeg.position.set(-0.62, 0.38, 0);
  const rightLeg = new THREE.Mesh(legGeo, m.darkSteel);
  rightLeg.position.set(0.62, 0.38, 0);
  const deskTop = new THREE.Mesh(
    sharedGeo('desk_top', () => new THREE.BoxGeometry(1.42, 0.08, 0.68)),
    m.lockerDoor
  );
  deskTop.position.set(0, 0.78, 0);

  const monitor = new THREE.Mesh(
    sharedGeo('desk_mon', () => new THREE.BoxGeometry(0.68, 0.42, 0.06)),
    m.darkSteel
  );
  monitor.position.set(-0.18, 1.08, -0.18);
  monitor.rotation.x = -0.14;
  const screen = new THREE.Mesh(
    sharedGeo('desk_scr', () => new THREE.BoxGeometry(0.6, 0.34, 0.02)),
    screenMat
  );
  screen.position.set(-0.18, 1.08, -0.145);
  screen.rotation.x = -0.14;

  const pad = new THREE.Mesh(
    sharedGeo('desk_pad', () => new THREE.BoxGeometry(0.36, 0.03, 0.22)),
    m.darkSteel
  );
  pad.position.set(0.28, 0.835, 0.12);

  group.add(leftLeg, rightLeg, deskTop, monitor, screen, pad);
  return { group, screenMat };
}

export function createBunkBedModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const postGeo = sharedGeo('bunk_post', () => new THREE.BoxGeometry(0.08, 1.85, 0.08));
  [
    [-0.92, -0.44],
    [0.92, -0.44],
    [-0.92, 0.44],
    [0.92, 0.44],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, m.bunkFrame);
    post.position.set(px, 0.925, pz);
    group.add(post);
  });

  const trayGeo = sharedGeo('bunk_tray', () => new THREE.BoxGeometry(1.9, 0.08, 0.92));
  const matGeo = sharedGeo('bunk_mat', () => new THREE.BoxGeometry(1.8, 0.12, 0.84));
  const blGeo = sharedGeo('bunk_bl', () => new THREE.BoxGeometry(1.22, 0.135, 0.85));
  const pilGeo = sharedGeo('bunk_pil', () => new THREE.BoxGeometry(0.36, 0.09, 0.56));

  [0.42, 1.38].forEach((by) => {
    const tray = new THREE.Mesh(trayGeo, m.bunkFrame);
    tray.position.y = by;
    const mat = new THREE.Mesh(matGeo, m.bunkMattress);
    mat.position.y = by + 0.1;
    const blanket = new THREE.Mesh(blGeo, m.bunkBlanket);
    blanket.position.set(0.26, by + 0.105, 0);
    const pillow = new THREE.Mesh(pilGeo, m.bunkPillow);
    pillow.position.set(-0.62, by + 0.18, 0);
    group.add(tray, mat, blanket, pillow);
  });

  return group;
}

export function createMedbayGurneyModel(): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
} {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });

  const frame = new THREE.Mesh(
    sharedGeo('med_frame', () => new THREE.BoxGeometry(1.82, 0.1, 0.82)),
    m.medSteel
  );
  frame.position.y = 0.68;
  const pad = new THREE.Mesh(
    sharedGeo('med_pad', () => new THREE.BoxGeometry(1.74, 0.12, 0.76)),
    m.medPad
  );
  pad.position.y = 0.79;

  const legGeo = sharedGeo('med_leg', () => new THREE.CylinderGeometry(0.035, 0.035, 0.66, 6));
  [
    [-0.74, -0.32],
    [0.74, -0.32],
    [-0.74, 0.32],
    [0.74, 0.32],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, m.medSteel);
    leg.position.set(lx, 0.33, lz);
    group.add(leg);
  });

  const ivPole = new THREE.Mesh(
    sharedGeo('med_iv', () => new THREE.CylinderGeometry(0.025, 0.03, 1.55, 6)),
    m.medSteel
  );
  ivPole.position.set(-0.78, 0.92, -0.45);
  const monitor = new THREE.Mesh(
    sharedGeo('med_mon', () => new THREE.BoxGeometry(0.38, 0.28, 0.14)),
    m.medSteel
  );
  monitor.position.set(-0.78, 1.48, -0.42);
  const vitals = new THREE.Mesh(
    sharedGeo('med_vit', () => new THREE.BoxGeometry(0.31, 0.2, 0.02)),
    screenMat
  );
  vitals.position.set(-0.78, 1.48, -0.34);

  group.add(frame, pad, ivPole, monitor, vitals);
  return { group, screenMat };
}

export function createCargoStackModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const bigCrate = new THREE.Mesh(
    sharedGeo('cargo_big', () => new THREE.BoxGeometry(0.95, 0.82, 0.88)),
    m.crateBody
  );
  bigCrate.position.set(-0.18, 0.41, 0);
  bigCrate.receiveShadow = true;

  const band = new THREE.Mesh(
    sharedGeo('cargo_band', () => new THREE.BoxGeometry(0.97, 0.12, 0.9)),
    m.crateStripe
  );
  band.position.set(-0.18, 0.62, 0);

  const topCrate = new THREE.Mesh(
    sharedGeo('cargo_top', () => new THREE.BoxGeometry(0.56, 0.48, 0.56)),
    m.crateBody
  );
  topCrate.position.set(-0.22, 1.06, 0.04);
  topCrate.rotation.y = 0.28;

  const barrel = new THREE.Mesh(
    sharedGeo('cargo_barrel', () => new THREE.CylinderGeometry(0.24, 0.24, 0.78, 8)),
    m.barrelRed
  );
  barrel.position.set(0.46, 0.39, 0.16);

  group.add(bigCrate, band, topCrate, barrel);
  return group;
}

export function createCeilingFanModel(): {
  group: THREE.Group;
  blades: THREE.Group;
} {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const collar = new THREE.Mesh(
    sharedGeo('fan_collar', () => new THREE.CylinderGeometry(0.62, 0.62, 0.14, 10)),
    m.fanHousing
  );
  collar.position.y = -0.07;
  group.add(collar);

  const blades = new THREE.Group();
  blades.position.y = -0.14;
  const hub = new THREE.Mesh(
    sharedGeo('fan_hub', () => new THREE.CylinderGeometry(0.14, 0.14, 0.1, 8)),
    m.fanHousing
  );
  blades.add(hub);

  const bladeGeo = sharedGeo('fan_blade', () => new THREE.BoxGeometry(0.46, 0.025, 0.12));
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(bladeGeo, m.fanBlade);
    const angle = (i * Math.PI) / 2;
    blade.position.set(Math.cos(angle) * 0.3, 0, Math.sin(angle) * 0.3);
    blade.rotation.y = -angle;
    blade.rotation.x = 0.22;
    blades.add(blade);
  }
  group.add(blades);
  return { group, blades };
}

export function createWallConduitPanelModel(ledColorHex: number): {
  group: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
} {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const ledMat = new THREE.MeshStandardMaterial({
    color: ledColorHex,
    emissive: ledColorHex,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const panel = new THREE.Mesh(
    sharedGeo('cnd_panel', () => new THREE.BoxGeometry(0.68, 0.92, 0.14)),
    m.cabFrame
  );
  panel.position.y = 1.45;
  const pipeGeo = sharedGeo('cnd_pipe', () => new THREE.CylinderGeometry(0.035, 0.035, 3.2, 6));
  const pipeL = new THREE.Mesh(pipeGeo, m.grateBar);
  pipeL.position.set(-0.22, 1.65, 0.04);
  const pipeR = new THREE.Mesh(pipeGeo, m.grateBar);
  pipeR.position.set(0.22, 1.65, 0.04);
  const beacon = new THREE.Mesh(
    sharedGeo('cnd_beacon', () => new THREE.BoxGeometry(0.18, 0.07, 0.06)),
    ledMat
  );
  beacon.position.set(0, 1.76, 0.08);

  group.add(panel, pipeL, pipeR, beacon);
  return { group, ledMat };
}

export function createWeaponRackModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const frame = new THREE.Mesh(
    sharedGeo('rack_frame', () => new THREE.BoxGeometry(1.2, 1.9, 0.24)),
    m.rackBody
  );
  frame.position.y = 0.95;
  const header = new THREE.Mesh(
    sharedGeo('rack_hdr', () => new THREE.BoxGeometry(0.9, 0.06, 0.06)),
    m.rackAccent
  );
  header.position.set(0, 1.82, 0.13);
  group.add(frame, header);

  const rifleGeo = sharedGeo('rack_gun', () => new THREE.BoxGeometry(0.08, 0.88, 0.14));
  for (let i = -1; i <= 1; i++) {
    const rifle = new THREE.Mesh(rifleGeo, m.rackGun);
    rifle.position.set(i * 0.3, 1.02, 0.14);
    group.add(rifle);
  }
  return group;
}

export function createLockerBankModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const frame = new THREE.Mesh(
    sharedGeo('lck_frame', () => new THREE.BoxGeometry(1.56, 2.02, 0.54)),
    m.bunkFrame
  );
  frame.position.y = 1.01;
  frame.receiveShadow = true;
  group.add(frame);

  const doorGeo = sharedGeo('lck_door', () => new THREE.BoxGeometry(0.46, 1.84, 0.04));
  const ventGeo = sharedGeo('lck_vent', () => new THREE.BoxGeometry(0.28, 0.14, 0.03));
  const handleGeo = sharedGeo('lck_hndl', () => new THREE.BoxGeometry(0.04, 0.18, 0.04));
  for (let i = -1; i <= 1; i++) {
    const door = new THREE.Mesh(doorGeo, m.lockerDoor);
    door.position.set(i * 0.49, 1.0, 0.27);
    const vent = new THREE.Mesh(ventGeo, m.bunkFrame);
    vent.position.set(i * 0.49, 1.66, 0.285);
    const handle = new THREE.Mesh(handleGeo, m.cabHandle);
    handle.position.set(i * 0.49 + 0.15, 1.05, 0.295);
    group.add(door, vent, handle);
  }

  const strip = new THREE.Mesh(
    sharedGeo('lck_strip', () => new THREE.BoxGeometry(1.48, 0.05, 0.04)),
    m.lockerTrim
  );
  strip.position.set(0, 1.98, 0.27);
  group.add(strip);
  return group;
}

export function createWallMonitorModel(accentHex = 0x38bdf8): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
} {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const screenMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.05,
    roughness: 0.2,
  });

  const bezel = new THREE.Mesh(
    sharedGeo('wmon_bezel', () => new THREE.BoxGeometry(0.92, 0.58, 0.12)),
    m.bezelDark
  );
  bezel.position.set(0, 1.56, 0.06);
  const screen = new THREE.Mesh(
    sharedGeo('wmon_scr', () => new THREE.BoxGeometry(0.8, 0.46, 0.03)),
    screenMat
  );
  screen.position.set(0, 1.56, 0.115);
  const keypad = new THREE.Mesh(
    sharedGeo('wmon_key', () => new THREE.BoxGeometry(0.54, 0.09, 0.18)),
    m.bezelDark
  );
  keypad.position.set(0, 1.18, 0.1);
  keypad.rotation.x = 0.3;

  const cableGeo = sharedGeo('wmon_cbl', () => new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6));
  const cableL = new THREE.Mesh(cableGeo, m.cableDark);
  cableL.position.set(-0.24, 0.65, 0.04);
  const cableR = new THREE.Mesh(cableGeo, m.cableDark);
  cableR.position.set(0.24, 0.65, 0.04);

  group.add(bezel, screen, keypad, cableL, cableR);
  return { group, screenMat };
}

export function createFireExtinguisherModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const plate = new THREE.Mesh(
    sharedGeo('ext_plate', () => new THREE.BoxGeometry(0.28, 0.66, 0.05)),
    m.cryoBase
  );
  plate.position.set(0, 1.24, 0.025);
  const tank = new THREE.Mesh(
    sharedGeo('ext_tank', () => new THREE.CylinderGeometry(0.09, 0.09, 0.48, 8)),
    m.extTank
  );
  tank.position.set(0, 1.18, 0.12);
  const dome = new THREE.Mesh(
    sharedGeo('ext_dome', () => new THREE.SphereGeometry(0.09, 8, 6)),
    m.extTank
  );
  dome.position.set(0, 1.42, 0.12);
  const valve = new THREE.Mesh(
    sharedGeo('ext_valve', () => new THREE.BoxGeometry(0.11, 0.08, 0.07)),
    m.brass
  );
  valve.position.set(0, 1.51, 0.12);
  const nozzle = new THREE.Mesh(
    sharedGeo('ext_noz', () => new THREE.ConeGeometry(0.035, 0.14, 6)),
    m.cryoBase
  );
  nozzle.rotation.x = Math.PI * 0.45;
  nozzle.position.set(0.06, 1.48, 0.19);

  group.add(plate, tank, dome, valve, nozzle);
  return group;
}

export function createLabCartModel(accentHex = 0x2dd4bf): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const glowMat =
    accentHex === 0x38bdf8
      ? m.sharedBand
      : new THREE.MeshStandardMaterial({
          color: accentHex,
          emissive: accentHex,
          emissiveIntensity: 0.9,
          roughness: 0.22,
        });

  const legGeo = sharedGeo('cart_leg', () => new THREE.CylinderGeometry(0.024, 0.024, 0.86, 6));
  const wheelGeo = sharedGeo('cart_whl', () => new THREE.CylinderGeometry(0.045, 0.045, 0.03, 6));
  [
    [-0.36, -0.22],
    [0.36, -0.22],
    [-0.36, 0.22],
    [0.36, 0.22],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, m.medSteel);
    leg.position.set(lx, 0.45, lz);
    const wheel = new THREE.Mesh(wheelGeo, m.darkSteel);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(lx, 0.045, lz);
    group.add(leg, wheel);
  });

  const trayGeo = sharedGeo('cart_tray', () => new THREE.BoxGeometry(0.8, 0.04, 0.5));
  const lowerTray = new THREE.Mesh(trayGeo, m.medSteel);
  lowerTray.position.y = 0.34;
  const upperTray = new THREE.Mesh(trayGeo, m.medSteel);
  upperTray.position.y = 0.84;
  const toolbox = new THREE.Mesh(
    sharedGeo('cart_tbox', () => new THREE.BoxGeometry(0.36, 0.18, 0.26)),
    m.darkSteel
  );
  toolbox.position.set(-0.14, 0.95, 0);
  const vialRack = new THREE.Mesh(
    sharedGeo('cart_vial', () => new THREE.BoxGeometry(0.2, 0.14, 0.18)),
    glowMat
  );
  vialRack.position.set(0.2, 0.93, 0.04);

  group.add(lowerTray, upperTray, toolbox, vialRack);
  return group;
}

export function createDebrisClusterModel(): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();

  const c1 = new THREE.Mesh(
    sharedGeo('deb_c1', () => new THREE.BoxGeometry(0.62, 0.38, 0.46)),
    m.crateBody
  );
  c1.position.set(-0.18, 0.19, 0.04);
  c1.rotation.y = 0.18;
  const band = new THREE.Mesh(
    sharedGeo('deb_band', () => new THREE.BoxGeometry(0.64, 0.06, 0.48)),
    m.crateStripe
  );
  band.position.set(-0.18, 0.29, 0.04);
  band.rotation.y = 0.18;

  const spool = new THREE.Mesh(
    sharedGeo('deb_spool', () => new THREE.CylinderGeometry(0.25, 0.25, 0.34, 8)),
    m.cabDrawer
  );
  spool.position.set(0.32, 0.17, -0.06);
  const topBox = new THREE.Mesh(
    sharedGeo('deb_top', () => new THREE.BoxGeometry(0.38, 0.22, 0.32)),
    m.crateBody
  );
  topBox.position.set(-0.15, 0.49, 0.02);
  topBox.rotation.y = -0.35;

  group.add(c1, band, spool, topBox);
  return group;
}

export function createFloorGrateModel(glowHex = 0x38bdf8): THREE.Group {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const glowMat =
    glowHex === 0x38bdf8
      ? m.sharedBand
      : new THREE.MeshStandardMaterial({
          color: glowHex,
          emissive: glowHex,
          emissiveIntensity: 0.45,
          roughness: 0.3,
        });

  const rim = new THREE.Mesh(
    sharedGeo('grate_rim', () => new THREE.BoxGeometry(1.36, 0.03, 1.36)),
    m.reactorFrame
  );
  rim.position.y = 0.015;
  const underGlow = new THREE.Mesh(
    sharedGeo('grate_glow', () => new THREE.BoxGeometry(1.1, 0.015, 1.1)),
    glowMat
  );
  underGlow.position.y = 0.012;
  group.add(rim, underGlow);

  const slatGeo = sharedGeo('grate_slat', () => new THREE.BoxGeometry(1.2, 0.024, 0.11));
  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(slatGeo, m.grateBar);
    slat.position.set(0, 0.025, i * 0.23);
    group.add(slat);
  }
  return group;
}
