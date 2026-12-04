import * as THREE from 'three';
import { SupplyType, WeaponId } from './types';

export interface KeyEnemyRig {
  group: THREE.Group;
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

export function createKeyEnemyModel(contactShadowTex: THREE.Texture): KeyEnemyRig {
  const group = new THREE.Group();

  // Stark monochrome materials with strong roughness/metalness contrast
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

  // Soft bottom contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.55, 1.55);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  group.add(shadowPlane);

  // Core skeletal body group (hovers slightly above ground)
  const coreGroup = new THREE.Group();
  coreGroup.position.y = 0.25;
  group.add(coreGroup);

  // 1. Primary silhouette: Fluted key shaft spine
  const shaftGeo = new THREE.CylinderGeometry(0.14, 0.07, 1.25, 10);
  const shaftMesh = new THREE.Mesh(shaftGeo, blackMat);
  shaftMesh.position.y = 0.75;
  shaftMesh.castShadow = true;
  coreGroup.add(shaftMesh);

  // White metallic collar rings along shaft
  const collarGeo = new THREE.TorusGeometry(0.16, 0.032, 8, 18);
  for (let i = 0; i < 3; i++) {
    const collar = new THREE.Mesh(collarGeo, whiteMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.42 + i * 0.38;
    collar.scale.setScalar(1 - i * 0.08);
    coreGroup.add(collar);
  }

  // 2. Asymmetric key bit / teeth protruding from lower spine (iconic Key silhouette!)
  const toothSpecs = [
    { y: 0.34, len: 0.42, h: 0.12, side: 1 },
    { y: 0.56, len: 0.28, h: 0.09, side: 1 },
    { y: 0.78, len: 0.36, h: 0.11, side: -1 },
  ];
  toothSpecs.forEach((t) => {
    const toothGeo = new THREE.BoxGeometry(t.len, t.h, 0.08);
    const tooth = new THREE.Mesh(toothGeo, whiteMat);
    tooth.position.set(t.side * (0.14 + t.len * 0.5), t.y, 0);
    tooth.castShadow = true;
    coreGroup.add(tooth);
  });

  // 3. Key Bow (Head) — large monochrome ring with keyhole void & stark eye slit
  const bowGroup = new THREE.Group();
  bowGroup.position.y = 1.62;
  coreGroup.add(bowGroup);

  const outerBow = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.095, 12, 24), whiteMat);
  outerBow.castShadow = true;
  bowGroup.add(outerBow);

  const innerBow = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 10, 22), blackMat);
  bowGroup.add(innerBow);

  // Hollow black backing inside the bow with keyhole cutout feel
  const backDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16), blackMat);
  backDisc.rotation.x = Math.PI / 2;
  bowGroup.add(backDisc);

  // Keyhole slit + glowing sensor core
  const eyeCircle = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), eyeMat);
  eyeCircle.position.set(0, 0.05, 0.03);
  bowGroup.add(eyeCircle);

  const keyholeSlot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.18, 0.06), eyeMat);
  keyholeSlot.position.set(0, -0.06, 0.03);
  bowGroup.add(keyholeSlot);

  // Crown spikes on bow
  for (let i = -1; i <= 1; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), whiteMat);
    spike.position.set(i * 0.18, 0.44 - Math.abs(i) * 0.05, 0);
    spike.rotation.z = -i * 0.32;
    bowGroup.add(spike);
  }

  // 4. Articulated skeletal blade arms
  const makeArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.26, 1.24, 0);

    const shoulder = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), whiteMat);
    arm.add(shoulder);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.52, 8), blackMat);
    upper.position.set(side * 0.06, -0.24, 0.08);
    upper.rotation.z = side * 0.22;
    upper.rotation.x = -0.35;
    arm.add(upper);

    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.48, 4), whiteMat);
    blade.position.set(side * 0.12, -0.58, 0.26);
    blade.rotation.x = Math.PI * 0.72;
    blade.castShadow = true;
    arm.add(blade);

    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  coreGroup.add(leftArm, rightArm);

  // Invisible raycast proxy hitbox covering the creature generously for reliable FPS shooting
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 2.15, 0.78),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 1.12;
  group.add(hitProxy);

  return {
    group,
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
  const group = new THREE.Group();

  const gunMetal = new THREE.MeshStandardMaterial({
    color: 0x2a313d,
    roughness: 0.34,
    metalness: 0.85,
  });
  const polymer = new THREE.MeshStandardMaterial({
    color: 0x111419,
    roughness: 0.78,
    metalness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: weapon === 'rifle' ? 0x38bdf8 : weapon === 'smg' ? 0xf59e0b : 0xe2e8f0,
    emissive: weapon === 'rifle' ? 0x0ea5e9 : weapon === 'smg' ? 0xd97706 : 0x64748b,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.5,
  });

  if (weapon === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.28), gunMetal);
    slide.position.set(0, 0.02, -0.06);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.24), polymer);
    frame.position.set(0, -0.025, -0.04);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.13, 0.075), polymer);
    grip.position.set(0, -0.095, 0.05);
    grip.rotation.x = 0.22;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.02), accentMat);
    sight.position.set(0, 0.058, -0.18);
    group.add(slide, frame, grip, sight);
  } else if (weapon === 'rifle') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.38), polymer);
    receiver.position.set(0, 0, -0.08);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.36, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.015, -0.42);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.24), gunMetal);
    shroud.position.set(0, 0.012, -0.34);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.15, 0.07), gunMetal);
    mag.position.set(0, -0.1, -0.12);
    mag.rotation.x = -0.18;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.14), accentMat);
    rail.position.set(0, 0.058, -0.1);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.12, 0.065), polymer);
    grip.position.set(0, -0.09, 0.06);
    grip.rotation.x = 0.2;
    group.add(receiver, barrel, shroud, mag, rail, grip);
  } else {
    // SMG
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.082, 0.28), polymer);
    body.position.set(0, 0, -0.06);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.01, -0.26);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.045), gunMetal);
    mag.position.set(0, -0.12, -0.12);
    mag.rotation.x = 0.12;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.06), accentMat);
    sight.position.set(0, 0.052, -0.06);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.06), polymer);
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
  const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 6), muzzleFlashMat);
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.015, weapon === 'rifle' ? -0.66 : weapon === 'smg' ? -0.38 : -0.28);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  return { group, muzzleFlash };
}

export function createPlayerAvatar(colorHex: string, contactShadowTex: THREE.Texture): PlayerAvatarRig {
  const group = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x283240,
    roughness: 0.72,
    metalness: 0.22,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x455264,
    roughness: 0.35,
    metalness: 0.75,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.4,
  });

  // Contact shadow
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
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

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.78, 8);
  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.set(-0.15, 0.39, 0);
  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.set(0.15, 0.39, 0);
  group.add(leftLeg, rightLeg);

  // Torso + chest rig
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.28), suitMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.32), armorMat);
  chestPlate.position.y = 1.18;
  group.add(torso, chestPlate);

  // Head + visor + shoulder flashlight mount
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.56;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), armorMat);
  helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), visorMat);
  visor.position.set(0, 0.02, -0.15);
  headGroup.add(helmet, visor);

  // Weapon silhouette in hands
  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.42), armorMat);
  gun.position.set(0.22, -0.26, -0.32);
  headGroup.add(gun);

  const flashlightMount = new THREE.Object3D();
  flashlightMount.position.set(0.18, -0.1, -0.22);
  headGroup.add(flashlightMount);

  group.add(headGroup);

  return { group, headGroup, flashlightMount };
}

export function createDrawerCabinetModel(): DrawerCabinetRig {
  const group = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x252d3a,
    roughness: 0.62,
    metalness: 0.48,
  });
  const drawerMat = new THREE.MeshStandardMaterial({
    color: 0x364152,
    roughness: 0.38,
    metalness: 0.72,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.9,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.1,
    roughness: 0.3,
  });

  // Main desk/cabinet housing
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.92, 0.68), frameMat);
  body.position.y = 0.46;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Top beveled counter lip
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.07, 0.74), drawerMat);
  counterTop.position.y = 0.94;
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  group.add(counterTop);

  // Status LED
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), ledMat);
  led.position.set(0.42, 0.84, 0.35);
  group.add(led);

  // Sliding upper drawer
  const drawerGroup = new THREE.Group();
  drawerGroup.position.set(0, 0.64, 0.02);
  const drawerBox = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.26, 0.62), drawerMat);
  drawerBox.castShadow = true;
  const frontFace = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.28, 0.05), frameMat);
  frontFace.position.z = 0.31;
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.05), handleMat);
  handle.position.set(0, 0.02, 0.35);
  drawerGroup.add(drawerBox, frontFace, handle);

  const itemAnchor = new THREE.Object3D();
  itemAnchor.position.set(0, 0.18, 0.14);
  drawerGroup.add(itemAnchor);

  group.add(drawerGroup);

  return { group, drawerGroup, ledMat, itemAnchor };
}

export function createSupplyPickupModel(type: SupplyType): THREE.Group {
  const group = new THREE.Group();

  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.15 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 });

  if (type === 'medkit') {
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.16, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.42, metalness: 0.25 })
    );
    caseMesh.position.y = 0.08;
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.045), whiteMat);
    crossH.position.y = 0.165;
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.025, 0.14), whiteMat);
    crossV.position.y = 0.165;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI), darkMetal);
    handle.position.set(0, 0.08, 0.145);
    group.add(caseMesh, crossH, crossV, handle);
  } else if (type === 'bandage') {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 14), whiteMat);
    roll.position.y = 0.08;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.114, 0.114, 0.05, 14),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5, metalness: 0.1 })
    );
    band.position.y = 0.08;
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.14), whiteMat);
    tag.position.set(0.08, 0.02, 0);
    group.add(roll, band, tag);
  } else if (type === 'battery') {
    const cell = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.28, 14), darkMetal);
    cell.position.y = 0.14;
    const glowRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.102, 0.102, 0.09, 14),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 1.2,
        roughness: 0.25,
      })
    );
    glowRing.position.y = 0.15;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.04, 10),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.9 })
    );
    cap.position.y = 0.295;
    group.add(cell, glowRing, cap);
  } else if (type === 'ammo_pickup') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.18, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.45, metalness: 0.72 })
    );
    box.position.y = 0.09;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.045, 0.23),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 })
    );
    stripe.position.y = 0.12;
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.03), darkMetal);
    latch.position.set(0, 0.1, 0.115);
    group.add(box, stripe, latch);
  } else {
    // shared_ammo
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.2, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.4, metalness: 0.65 })
    );
    crate.position.y = 0.1;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.39, 0.05, 0.27),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      })
    );
    band.position.y = 0.14;
    const shell1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8), whiteMat);
    shell1.position.set(-0.05, 0.24, 0);
    const shell2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.1, 8), whiteMat);
    shell2.position.set(0.05, 0.24, 0);
    group.add(crate, band, shell1, shell2);
  }

  return group;
}

export function createCryoPodModel(): THREE.Group {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.7 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.45,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.52,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.76, 0.28, 12), baseMat);
  plinth.position.y = 0.14;
  const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 2.0, 14), glassMat);
  chamber.position.y = 1.28;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.26, 12), trimMat);
  cap.position.y = 2.4;
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.3, 0.24), baseMat);
  spine.position.set(0, 1.25, -0.52);

  group.add(plinth, chamber, cap, spine);
  return group;
}

export function createReactorCoreModel(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.42, metalness: 0.82 });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.3,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.45, 16), frameMat);
  base.position.y = 0.225;
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 3.2, 16), coreMat);
  column.position.y = 1.85;
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.1, 0.45, 16), frameMat);
  topCap.position.y = 3.55;

  group.add(base, column, topCap);
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.08, 10, 24), frameMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.0 + i * 0.85;
    group.add(ring);
  }
  return group;
}
