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

export function createFlashlightViewmodel(): FlashlightViewmodelRig {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.36,
    metalness: 0.86,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.82,
    metalness: 0.18,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.3,
    metalness: 0.6,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffe8a3,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.24, 14), gripMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0, -0.04);

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.034, 0.09, 14), bodyMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, -0.195);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.025, 14), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0, -0.145);

  const switchBtn = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.016, 0.032),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  switchBtn.position.set(0, 0.034, -0.07);

  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.041, 14), lensMat);
  lens.rotation.y = Math.PI;
  lens.position.set(0, 0, -0.242);

  // Subtle translucent beam cone emanating from the torch head
  const beamGeo = new THREE.ConeGeometry(0.85, 3.6, 18, 1, true);
  beamGeo.translate(0, -1.8, 0);
  beamGeo.rotateX(Math.PI / 2);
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
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.12 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.8 });

  if (kind === 'medkit') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.14, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.4, metalness: 0.28 })
    );
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.012), whiteMat);
    crossH.position.set(0, 0.01, 0.084);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.09, 0.012), whiteMat);
    crossV.position.set(0, 0.01, 0.084);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 6, 12, Math.PI), darkMetal);
    handle.position.set(0, 0.072, 0);
    group.add(box, crossH, crossV, handle);
    group.rotation.y = -0.35;
  } else {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.13, 14), whiteMat);
    roll.rotation.z = 0.25;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.042, 14),
      new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.48, metalness: 0.1 })
    );
    band.rotation.z = 0.25;
    group.add(roll, band);
  }

  return group;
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
  } else if (type === 'flashlight') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.05, 0.3, 14),
      darkMetal
    );
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.07;
    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.058, 0.1, 14),
      darkMetal
    );
    bezel.rotation.z = Math.PI / 2;
    bezel.position.set(0.18, 0.07, 0);
    const accent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.04, 14),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 0.9,
        roughness: 0.28,
      })
    );
    accent.rotation.z = Math.PI / 2;
    accent.position.set(0.11, 0.07, 0);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.068, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfff7cc,
        emissive: 0xfef08a,
        emissiveIntensity: 1.5,
      })
    );
    lens.rotation.y = Math.PI / 2;
    lens.position.set(0.232, 0.07, 0);
    group.add(body, bezel, accent, lens);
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

export function createBridgeHoloTableModel(): {
  group: THREE.Group;
  holoCore: THREE.Group;
} {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1a2332, roughness: 0.45, metalness: 0.78 });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.82, 0.72, 16), baseMat);
  pedestal.position.y = 0.36;
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.92, 0.14, 16), baseMat);
  tableTop.position.y = 0.78;
  const holoRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.03, 8, 24), rimMat);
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
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), holoMat);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.015, 6, 24), holoMat);
  orbit.rotation.x = 1.1;
  holoCore.add(sphere, orbit);
  group.add(holoCore);

  return { group, holoCore };
}

export function createConsoleDeskModel(accentHex = 0x38bdf8): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.6 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.58), frameMat);
  leftLeg.position.set(-0.62, 0.38, 0);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.76, 0.58), frameMat);
  rightLeg.position.set(0.62, 0.38, 0);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 0.68), topMat);
  deskTop.position.set(0, 0.78, 0);

  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.06), frameMat);
  monitor.position.set(-0.18, 1.08, -0.18);
  monitor.rotation.x = -0.14;
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.34, 0.02), screenMat);
  screen.position.set(-0.18, 1.08, -0.145);
  screen.rotation.x = -0.14;

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.22), frameMat);
  pad.position.set(0.28, 0.835, 0.12);

  group.add(leftLeg, rightLeg, deskTop, monitor, screen, pad);
  return { group, screenMat };
}

export function createBunkBedModel(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.52, metalness: 0.72 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.05 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.85, metalness: 0.05 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 });

  const postGeo = new THREE.BoxGeometry(0.08, 1.85, 0.08);
  [
    [-0.92, -0.44],
    [0.92, -0.44],
    [-0.92, 0.44],
    [0.92, 0.44],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(px, 0.925, pz);
    group.add(post);
  });

  [0.42, 1.38].forEach((by) => {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.92), frameMat);
    tray.position.y = by;
    const mat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.84), mattressMat);
    mat.position.y = by + 0.1;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.135, 0.85), blanketMat);
    blanket.position.set(0.26, by + 0.105, 0);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.56), pillowMat);
    pillow.position.set(-0.62, by + 0.18, 0);
    group.add(tray, mat, blanket, pillow);
  });

  return group;
}

export function createMedbayGurneyModel(): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.12 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.1, 0.82), metalMat);
  frame.position.y = 0.68;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.12, 0.76), padMat);
  pad.position.y = 0.79;

  [
    [-0.74, -0.32],
    [0.74, -0.32],
    [-0.74, 0.32],
    [0.74, 0.32],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.66, 8), metalMat);
    leg.position.set(lx, 0.33, lz);
    group.add(leg);
  });

  const ivPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.55, 8), metalMat);
  ivPole.position.set(-0.78, 0.92, -0.45);
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.14), metalMat);
  monitor.position.set(-0.78, 1.48, -0.42);
  const vitals = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.2, 0.02), screenMat);
  vitals.position.set(-0.78, 1.48, -0.34);

  group.add(frame, pad, ivPole, monitor, vitals);
  return { group, screenMat };
}

export function createCargoStackModel(): THREE.Group {
  const group = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x2b3442, roughness: 0.68, metalness: 0.45 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5, metalness: 0.2 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.55, metalness: 0.4 });

  const bigCrate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.82, 0.88), crateMat);
  bigCrate.position.set(-0.18, 0.41, 0);
  bigCrate.castShadow = true;
  bigCrate.receiveShadow = true;

  const band = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.12, 0.9), stripeMat);
  band.position.set(-0.18, 0.62, 0);

  const topCrate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.56), crateMat);
  topCrate.position.set(-0.22, 1.06, 0.04);
  topCrate.rotation.y = 0.28;

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.78, 12), barrelMat);
  barrel.position.set(0.46, 0.39, 0.16);
  barrel.castShadow = true;

  group.add(bigCrate, band, topCrate, barrel);
  return group;
}

export function createCeilingFanModel(): {
  group: THREE.Group;
  blades: THREE.Group;
} {
  const group = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.48, metalness: 0.78 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.8 });

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 16), housingMat);
  collar.position.y = -0.07;
  group.add(collar);

  const blades = new THREE.Group();
  blades.position.y = -0.14;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 10), housingMat);
  blades.add(hub);

  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.025, 0.12), bladeMat);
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
  const group = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x1f2733, roughness: 0.55, metalness: 0.72 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x3f4c5e, roughness: 0.35, metalness: 0.85 });
  const ledMat = new THREE.MeshStandardMaterial({
    color: ledColorHex,
    emissive: ledColorHex,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.14), boxMat);
  panel.position.y = 1.45;
  const pipeL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 8), pipeMat);
  pipeL.position.set(-0.22, 1.65, 0.04);
  const pipeR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 3.2, 8), pipeMat);
  pipeR.position.set(0.22, 1.65, 0.04);
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.06), ledMat);
  beacon.position.set(0, 1.76, 0.08);

  group.add(panel, pipeL, pipeR, beacon);
  return { group, ledMat };
}

export function createWeaponRackModel(): THREE.Group {
  const group = new THREE.Group();
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.45, metalness: 0.8 });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.9,
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.9, 0.24), rackMat);
  frame.position.y = 0.95;
  const header = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), accentMat);
  header.position.set(0, 1.82, 0.13);
  group.add(frame, header);

  for (let i = -1; i <= 1; i++) {
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.88, 0.14), gunMat);
    rifle.position.set(i * 0.3, 1.02, 0.14);
    group.add(rifle);
  }
  return group;
}

export function createLockerBankModel(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.56, metalness: 0.62 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.72 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.02, 0.54), bodyMat);
  frame.position.y = 1.01;
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  for (let i = -1; i <= 1; i++) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.84, 0.04), doorMat);
    door.position.set(i * 0.49, 1.0, 0.27);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.03), bodyMat);
    vent.position.set(i * 0.49, 1.66, 0.285);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), handleMat);
    handle.position.set(i * 0.49 + 0.15, 1.05, 0.295);
    group.add(door, vent, handle);
  }

  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.05, 0.04), trimMat);
  strip.position.set(0, 1.98, 0.27);
  group.add(strip);
  return group;
}

export function createWallMonitorModel(accentHex = 0x38bdf8): {
  group: THREE.Group;
  screenMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.52, metalness: 0.76 });
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.15 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.05,
    roughness: 0.2,
  });

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 0.12), bezelMat);
  bezel.position.set(0, 1.56, 0.06);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.46, 0.03), screenMat);
  screen.position.set(0, 1.56, 0.115);
  const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.18), bezelMat);
  keypad.position.set(0, 1.18, 0.1);
  keypad.rotation.x = 0.3;

  const cableL = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), cableMat);
  cableL.position.set(-0.24, 0.65, 0.04);
  const cableR = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), cableMat);
  cableR.position.set(0.24, 0.65, 0.04);

  group.add(bezel, screen, keypad, cableL, cableR);
  return { group, screenMat };
}

export function createFireExtinguisherModel(): THREE.Group {
  const group = new THREE.Group();
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.32, metalness: 0.55 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.88 });
  const mountMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.65, metalness: 0.5 });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.66, 0.05), mountMat);
  plate.position.set(0, 1.24, 0.025);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 12), tankMat);
  tank.position.set(0, 1.18, 0.12);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), tankMat);
  dome.position.set(0, 1.42, 0.12);
  const valve = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.07), brassMat);
  valve.position.set(0, 1.51, 0.12);
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 8), mountMat);
  nozzle.rotation.x = Math.PI * 0.45;
  nozzle.position.set(0.06, 1.48, 0.19);

  group.add(plate, tank, dome, valve, nozzle);
  return group;
}

export function createLabCartModel(accentHex = 0x2dd4bf): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.86 });
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.45 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.9,
    roughness: 0.22,
  });

  [
    [-0.36, -0.22],
    [0.36, -0.22],
    [-0.36, 0.22],
    [0.36, 0.22],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.86, 8), steelMat);
    leg.position.set(lx, 0.45, lz);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), caseMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(lx, 0.045, lz);
    group.add(leg, wheel);
  });

  const lowerTray = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.5), steelMat);
  lowerTray.position.y = 0.34;
  const upperTray = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.5), steelMat);
  upperTray.position.y = 0.84;
  const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.26), caseMat);
  toolbox.position.set(-0.14, 0.95, 0);
  const vialRack = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.18), glowMat);
  vialRack.position.set(0.2, 0.93, 0.04);

  group.add(lowerTray, upperTray, toolbox, vialRack);
  return group;
}

export function createDebrisClusterModel(): THREE.Group {
  const group = new THREE.Group();
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x222b38, roughness: 0.68, metalness: 0.4 });
  const spoolMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.55, metalness: 0.58 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.25 });

  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.46), caseMat);
  c1.position.set(-0.18, 0.19, 0.04);
  c1.rotation.y = 0.18;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.48), trimMat);
  band.position.set(-0.18, 0.29, 0.04);
  band.rotation.y = 0.18;

  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.34, 12), spoolMat);
  spool.position.set(0.32, 0.17, -0.06);
  const topBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.32), caseMat);
  topBox.position.set(-0.15, 0.49, 0.02);
  topBox.rotation.y = -0.35;

  group.add(c1, band, spool, topBox);
  return group;
}

export function createFloorGrateModel(glowHex = 0x38bdf8): THREE.Group {
  const group = new THREE.Group();
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.55, metalness: 0.78 });
  const barMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: glowHex,
    emissive: glowHex,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });

  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.03, 1.36), rimMat);
  rim.position.y = 0.015;
  const underGlow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.015, 1.1), glowMat);
  underGlow.position.y = 0.012;
  group.add(rim, underGlow);

  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.024, 0.11), barMat);
    slat.position.set(0, 0.025, i * 0.23);
    group.add(slat);
  }
  return group;
}


