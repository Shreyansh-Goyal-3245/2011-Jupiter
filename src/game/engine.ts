import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioListenerPose, SpatialKeyPose, soundEngine } from './audio';
import { DynamicInputManager, PLAYER_SLOT_COLORS, PlayerInputFrame } from './inputManager';
import {
  CELL_SIZE,
  KEY_SPAWN_CELLS,
  PLAYER_SPAWNS,
  cellToWorld,
  findNextPathTarget,
  getSectorName,
  hasLineOfSight,
  isExitZone,
  isWallCell,
  resolveCircleGridCollision,
  worldToCell,
} from './mapData';
import {
  FlashlightViewmodelRig,
  KeyEnemyRig,
  PlayerAvatarRig,
  WeaponViewmodelRig,
  createConsumableViewmodel,
  createFlashlightViewmodel,
  createKeyEnemyModel,
  createPlayerAvatar,
  createWeaponViewmodel,
} from './models';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import {
  DEFAULT_SETTINGS,
  FLASHLIGHT_DRAIN_PER_SEC,
  GameHudSnapshot,
  GamePhase,
  GameSettings,
  INITIAL_FLASHLIGHT_CHARGE,
  INVENTORY_SLOT_COUNT,
  InputDeviceType,
  InventorySlotItem,
  KEY_MAX_HP,
  MAX_FLASHLIGHT_CHARGE,
  MAX_ITEM_STACK,
  MAX_PLAYER_HP,
  MenuNavEvent,
  PlayerCount,
  PlayerHudSnapshot,
  REQUIRED_KEYS_BY_PLAYERS,
  SUPPLY_META,
  SUPPLY_VALUES,
  SupplyType,
  WEAPON_ORDER,
  WEAPON_SPECS,
  WeaponId,
  getControlHintsForDevice,
} from './types';
import { SpaceshipWorld, buildSpaceshipWorld } from './worldBuilder';

const _dir = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

interface ParticleBurst {
  mesh: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
}

interface PlayerEntity {
  id: number;
  label: string;
  color: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  yaw: number;
  pitch: number;
  hp: number;
  downed: boolean;
  escaped: boolean;
  aiming: boolean;
  flashlightOn: boolean;
  flashlightCharge: number;
  weapon: WeaponId;
  magAmmo: Record<WeaponId, number>;
  reserveAmmo: number;
  fireCooldown: number;
  reloading: boolean;
  reloadTimer: number;
  slots: (InventorySlotItem | null)[];
  activeSlot: number; // 0..3
  prompt: string | null;
  toast: string | null;
  toastTimer: number;
  damageFlash: number;
  hitmarker: number;
  recoilOffset: number;
  muzzleFlashTimer: number;
  bobPhase: number;
  footstepAccum: number;
  kills: number;
  camera: THREE.PerspectiveCamera;
  flashlight: THREE.SpotLight;
  flashlightFill: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  bounceLight: THREE.PointLight;
  viewmodelRoot: THREE.Group;
  viewmodels: Record<WeaponId, WeaponViewmodelRig>;
  flashlightViewmodel: FlashlightViewmodelRig;
  bandageViewmodel: THREE.Group;
  medkitViewmodel: THREE.Group;
  avatar: PlayerAvatarRig;
}

interface KeyEnemyEntity {
  id: number;
  rig: KeyEnemyRig;
  x: number;
  z: number;
  yaw: number;
  hp: number;
  state: 'roam' | 'chase' | 'windup';
  targetPlayerId: number | null;
  memoryTimer: number;
  patrolCell: { col: number; row: number };
  freezeTimer: number;
  slowTimer: number;
  hitFlashTimer: number;
  attackCooldown: number;
  windupTimer: number;
  alertCooldown: number;
  stuckTimer: number;
  bobPhase: number;
}

export class JupiterGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;
  private world: SpaceshipWorld;
  private menuCamera: THREE.PerspectiveCamera;
  private inputManager: DynamicInputManager;

  private phase: GamePhase = 'menu';
  private playerCount: PlayerCount = 1;
  private settings: GameSettings = {
    ...DEFAULT_SETTINGS,
    keybinds: { ...DEFAULT_SETTINGS.keybinds },
  };
  private keysDefeated = 0;
  private keysRequired = 3;
  private exitUnlocked = false;
  private securityUnlocked = false;
  private elapsedSeconds = 0;

  private players: PlayerEntity[] = [];
  private keys: KeyEnemyEntity[] = [];
  private nextKeyId = 1;
  private particles: ParticleBurst[] = [];

  private frameId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private disposed = false;
  private unsubInputChange: (() => void) | null = null;

  private sharedParticleMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.09,
    transparent: true,
    opacity: 0.9,
  });

  constructor(container: HTMLElement, onHudUpdate: (snapshot: GameHudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // 1. Software WebGL probe
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.brightness;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Dynamic Input Manager
    this.inputManager = new DynamicInputManager();
    this.inputManager.attachCanvas(this.renderer.domElement);
    this.inputManager.setSettings(this.settings);
    this.unsubInputChange = this.inputManager.onChange(() => {
      this.handleInputDeviceChange();
    });

    // 4. Scene, RoomEnvironment & Deep Survival-Horror Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020306);
    this.scene.fog = new THREE.FogExp2(0x020306, 0.072);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 5. Textures & 32x32 Maze Spaceship World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildSpaceshipWorld(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.root);

    // 6. Menu Atmospheric Camera overlooking Bridge & Jupiter viewport
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.menuCamera = new THREE.PerspectiveCamera(68, w / Math.max(1, h), 0.1, 190);
    const bridgePos = cellToWorld(4.5, 2.5);
    this.menuCamera.position.set(bridgePos.x, 1.7, bridgePos.z);

    // Menu decorative Keys
    this.spawnKeyAt(cellToWorld(10, 3));
    this.spawnKeyAt(cellToWorld(4, 5));

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.menuCamera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('mousedown', this.handleCanvasClick);

    this.lastTime = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  public getInputManager(): DynamicInputManager {
    return this.inputManager;
  }

  public onMenuNav(cb: (ev: MenuNavEvent) => void): () => void {
    return this.inputManager.onMenuNav(cb);
  }

  public removePlayerSlot(slotIndex: number): void {
    this.inputManager.removeSlot(slotIndex);
    this.emitHud();
  }

  public resetPlayerSlots(): void {
    this.inputManager.resetAllSlots();
    this.emitHud();
  }

  private handleInputDeviceChange(): void {
    if (this.phase === 'playing') {
      // Dynamic mid-game drop-in when a new device joins (up to 4 players)
      const slotCount = this.inputManager.getSlotCount();
      if (slotCount > this.players.length && this.players.length < 4) {
        while (this.players.length < Math.min(4, slotCount)) {
          const newIdx = this.players.length;
          this.spawnSinglePlayer(newIdx, true);
        }
        this.playerCount = this.players.length as PlayerCount;
        const nextReq = REQUIRED_KEYS_BY_PLAYERS[this.playerCount];
        if (nextReq > this.keysRequired) {
          this.keysRequired = nextReq;
          this.topUpActiveKeys();
        }
      }
    }
    this.emitHud();
  }

  private handleCanvasClick = (): void => {
    soundEngine.unlock();
    if (this.phase === 'playing') {
      const hasKbPlayer = this.inputManager
        .getJoinedSlots()
        .some((s) => s.deviceType === 'keyboard_mouse');
      if (hasKbPlayer && !this.inputManager.isPointerLocked()) {
        this.inputManager.requestPointerLock();
      }
    }
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.menuCamera.aspect = w / Math.max(1, h);
    this.menuCamera.updateProjectionMatrix();
  };

  public requestPointerLock(): void {
    this.inputManager.requestPointerLock();
  }

  public releasePointerLock(): void {
    this.inputManager.releasePointerLock();
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next, keybinds: { ...next.keybinds } };
    this.inputManager.setSettings(this.settings);
    this.renderer.toneMappingExposure = next.brightness;
    soundEngine.setVolumes(next.masterVolume, next.ambienceVolume);
    for (const p of this.players) {
      p.camera.fov = p.aiming ? Math.max(48, next.fov - 12) : next.fov;
      p.camera.updateProjectionMatrix();
    }
    this.emitHud();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.releasePointerLock();
      soundEngine.silenceAllKeyVoices();
    }
    this.emitHud();
  }

  public startNewGame(requestedPlayerCount: PlayerCount): void {
    soundEngine.unlock();
    soundEngine.silenceAllKeyVoices();
    this.inputManager.ensureAtLeastOneKeyboardPlayer();

    const joinedCount = Math.min(4, Math.max(1, this.inputManager.getSlotCount()));
    const count = Math.min(4, Math.max(requestedPlayerCount, joinedCount)) as PlayerCount;

    this.playerCount = count;
    this.keysDefeated = 0;
    this.keysRequired = REQUIRED_KEYS_BY_PLAYERS[count];
    this.exitUnlocked = false;
    this.securityUnlocked = false;

    this.clearDynamicEntities();
    this.resetWorldObjects();
    this.createPlayers(count);
    this.spawnInitialKeys();

    this.phase = 'playing';
    this.emitHud();
  }

  public returnToMenu(): void {
    soundEngine.silenceAllKeyVoices();
    this.clearDynamicEntities();
    this.resetWorldObjects();
    this.spawnKeyAt(cellToWorld(10, 3));
    this.spawnKeyAt(cellToWorld(4, 5));
    this.phase = 'menu';
    this.releasePointerLock();
    this.emitHud();
  }

  private clearDynamicEntities(): void {
    for (const p of this.players) {
      this.scene.remove(p.camera);
      this.scene.remove(p.flashlight);
      this.scene.remove(p.flashlightFill);
      this.scene.remove(p.flashlightTarget);
      this.scene.remove(p.bounceLight);
      this.scene.remove(p.avatar.group);
    }
    this.players = [];

    for (const k of this.keys) {
      this.scene.remove(k.rig.group);
    }
    this.keys = [];

    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
      pt.mesh.geometry.dispose();
    }
    this.particles = [];
  }

  private resetWorldObjects(): void {
    this.world.setExitUnlocked(false);
    this.world.setSecurityUnlocked(false);
    this.world.resetLoot();
  }

  private createPlayers(count: PlayerCount): void {
    for (let i = 0; i < count; i++) {
      this.spawnSinglePlayer(i, false);
    }
  }

  private spawnSinglePlayer(slotIdx: number, midGameDropIn: boolean): void {
    const sp = PLAYER_SPAWNS[slotIdx % PLAYER_SPAWNS.length];
    let spawnWorld = cellToWorld(sp.col, sp.row);

    if (midGameDropIn && this.players[0] && !this.players[0].downed && !this.players[0].escaped) {
      // Spawn close to P1 if safe
      const p1 = this.players[0];
      const safe = resolveCircleGridCollision(
        p1.x + 0.9,
        p1.z + 0.9,
        0.42,
        this.exitUnlocked,
        this.securityUnlocked
      );
      spawnWorld = safe;
    }

    const color = PLAYER_SLOT_COLORS[slotIdx % PLAYER_SLOT_COLORS.length];
    const camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.08, 140);
    camera.position.set(spawnWorld.x, 1.62, spawnWorld.z);
    this.scene.add(camera);

    const viewmodelRoot = new THREE.Group();
    viewmodelRoot.position.set(0.22, -0.2, -0.32);
    const viewmodels: Record<WeaponId, WeaponViewmodelRig> = {
      pistol: createWeaponViewmodel('pistol'),
      rifle: createWeaponViewmodel('rifle'),
      smg: createWeaponViewmodel('smg'),
    };
    WEAPON_ORDER.forEach((wid) => {
      viewmodels[wid].group.visible = wid === 'pistol';
      viewmodelRoot.add(viewmodels[wid].group);
    });

    const flashlightViewmodel = createFlashlightViewmodel();
    flashlightViewmodel.group.visible = false;
    viewmodelRoot.add(flashlightViewmodel.group);

    const bandageViewmodel = createConsumableViewmodel('bandage');
    bandageViewmodel.visible = false;
    viewmodelRoot.add(bandageViewmodel);

    const medkitViewmodel = createConsumableViewmodel('medkit');
    medkitViewmodel.visible = false;
    viewmodelRoot.add(medkitViewmodel);

    camera.add(viewmodelRoot);

    const flashlight = new THREE.SpotLight(0xfff5e4, 0, 42, Math.PI / 4.1, 0.62, 1.15);
    flashlight.castShadow = !this.isSoftwareGl;
    flashlight.shadow.mapSize.width = 512;
    flashlight.shadow.mapSize.height = 512;
    flashlight.shadow.camera.near = 0.25;
    flashlight.shadow.camera.far = 42;
    flashlight.shadow.bias = -0.0005;

    const flashlightFill = new THREE.SpotLight(0xe6f2ff, 0, 22, Math.PI / 2.6, 0.85, 1.25);

    const flashlightTarget = new THREE.Object3D();
    this.scene.add(flashlight);
    this.scene.add(flashlightFill);
    this.scene.add(flashlightTarget);
    flashlight.target = flashlightTarget;
    flashlightFill.target = flashlightTarget;

    const bounceLight = new THREE.PointLight(0xfff4df, 0, 15.5, 1.35);
    this.scene.add(bounceLight);

    const avatar = createPlayerAvatar(color, this.textures.contactShadow);
    avatar.group.position.set(spawnWorld.x, 0, spawnWorld.z);
    this.scene.add(avatar.group);

    this.players.push({
      id: slotIdx,
      label: `P${slotIdx + 1}`,
      color,
      x: spawnWorld.x,
      y: 0,
      z: spawnWorld.z,
      vy: 0,
      grounded: true,
      yaw: sp.yaw,
      pitch: 0,
      hp: MAX_PLAYER_HP,
      downed: false,
      escaped: false,
      aiming: false,
      flashlightOn: false,
      flashlightCharge: INITIAL_FLASHLIGHT_CHARGE,
      weapon: 'pistol',
      magAmmo: {
        pistol: WEAPON_SPECS.pistol.magSize,
        rifle: WEAPON_SPECS.rifle.magSize,
        smg: WEAPON_SPECS.smg.magSize,
      },
      reserveAmmo: 48,
      fireCooldown: 0,
      reloading: false,
      reloadTimer: 0,
      slots: [{ type: 'gun', count: 1 }, null, null, null],
      activeSlot: 0,
      prompt: null,
      toast: midGameDropIn ? `P${slotIdx + 1} JOINED CREW!` : 'FIND A FLASHLIGHT IN CRYO BAY',
      toastTimer: 3.0,
      damageFlash: 0,
      hitmarker: 0,
      recoilOffset: 0,
      muzzleFlashTimer: 0,
      bobPhase: slotIdx * 1.1,
      footstepAccum: 0,
      kills: 0,
      camera,
      flashlight,
      flashlightFill,
      flashlightTarget,
      bounceLight,
      viewmodelRoot,
      viewmodels,
      flashlightViewmodel,
      bandageViewmodel,
      medkitViewmodel,
      avatar,
    });
  }

  private spawnInitialKeys(): void {
    const initialCount = Math.min(KEY_SPAWN_CELLS.length, this.keysRequired + 3);
    for (let i = 0; i < initialCount; i++) {
      const cell = KEY_SPAWN_CELLS[i];
      this.spawnKeyAt(cellToWorld(cell.col, cell.row));
    }
  }

  private topUpActiveKeys(): void {
    const targetActive = this.exitUnlocked
      ? 4
      : Math.min(10, Math.max(3, this.keysRequired - this.keysDefeated + 3));
    while (this.keys.length < targetActive) {
      const distant = KEY_SPAWN_CELLS.filter((cell) => {
        const w = cellToWorld(cell.col, cell.row);
        return this.players.every((pl) => Math.hypot(w.x - pl.x, w.z - pl.z) > 15);
      });
      const pool = distant.length > 0 ? distant : KEY_SPAWN_CELLS;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.spawnKeyAt(cellToWorld(pick.col, pick.row));
    }
  }

  private spawnKeyAt(pos: { x: number; z: number }): void {
    const rig = createKeyEnemyModel(this.textures.contactShadow);
    rig.group.position.set(pos.x, 0, pos.z);
    this.scene.add(rig.group);
    const patrol = KEY_SPAWN_CELLS[Math.floor(Math.random() * KEY_SPAWN_CELLS.length)];

    this.keys.push({
      id: this.nextKeyId++,
      rig,
      x: pos.x,
      z: pos.z,
      yaw: Math.random() * Math.PI * 2,
      hp: KEY_MAX_HP,
      state: 'roam',
      targetPlayerId: null,
      memoryTimer: 0,
      patrolCell: patrol,
      freezeTimer: 0,
      slowTimer: 0,
      hitFlashTimer: 0,
      attackCooldown: 0,
      windupTimer: 0,
      alertCooldown: 0,
      stuckTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 14): void {
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      vel[i * 3] = (Math.random() - 0.5) * 4.5;
      vel[i * 3 + 1] = Math.random() * 3.2;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 4.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = this.sharedParticleMat.clone();
    mat.color.setHex(colorHex);
    const mesh = new THREE.Points(geo, mat);
    this.scene.add(mesh);
    this.particles.push({ mesh, velocities: vel, life: 0.42, maxLife: 0.42 });
  }

  private isHoldingFlashlightLit(p: PlayerEntity): boolean {
    const held = p.slots[p.activeSlot];
    return Boolean(
      !p.downed &&
        !p.escaped &&
        held?.type === 'flashlight' &&
        p.flashlightOn &&
        p.flashlightCharge > 0
    );
  }

  private selectSlot(p: PlayerEntity, nextSlot: number): void {
    const idx = ((nextSlot % INVENTORY_SLOT_COUNT) + INVENTORY_SLOT_COUNT) % INVENTORY_SLOT_COUNT;
    if (p.activeSlot === idx) return;
    p.activeSlot = idx;
    const held = p.slots[p.activeSlot];
    if (held?.type !== 'gun') {
      p.reloading = false;
      p.reloadTimer = 0;
      p.aiming = false;
    }
    if (held?.type === 'flashlight') {
      p.flashlightOn = p.flashlightCharge > 0;
      soundEngine.playFlashlightClick(p.flashlightOn);
    }
  }

  private swapSlotItems(p: PlayerEntity, targetSlot: number): void {
    const targetIdx =
      ((targetSlot % INVENTORY_SLOT_COUNT) + INVENTORY_SLOT_COUNT) % INVENTORY_SLOT_COUNT;
    if (targetIdx === p.activeSlot) return;
    const tmp = p.slots[p.activeSlot];
    p.slots[p.activeSlot] = p.slots[targetIdx];
    p.slots[targetIdx] = tmp;
    this.selectSlot(p, targetIdx);
    this.showToast(p, `SLOT ${targetIdx + 1}`);
  }

  private switchWeapon(p: PlayerEntity, next: WeaponId): void {
    if (p.slots[p.activeSlot]?.type !== 'gun') {
      const gunIdx = p.slots.findIndex((s) => s?.type === 'gun');
      if (gunIdx === -1) {
        this.showToast(p, 'NO GUN IN INVENTORY');
        return;
      }
      this.selectSlot(p, gunIdx);
    }
    if (p.weapon === next) return;
    p.weapon = next;
    p.reloading = false;
    p.reloadTimer = 0;
    this.showToast(p, `${WEAPON_SPECS[next].name} (${WEAPON_SPECS[next].damage} DMG)`);
  }

  private cycleWeapon(p: PlayerEntity, dir = 1): void {
    if (p.slots[p.activeSlot]?.type !== 'gun') {
      const gunIdx = p.slots.findIndex((s) => s?.type === 'gun');
      if (gunIdx === -1) {
        this.showToast(p, 'NO GUN IN INVENTORY');
        return;
      }
      this.selectSlot(p, gunIdx);
      return;
    }
    const idx = WEAPON_ORDER.indexOf(p.weapon);
    const nextIdx = (idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(p, WEAPON_ORDER[nextIdx]);
  }

  private toggleFlashlight(p: PlayerEntity): void {
    if (p.downed || p.escaped) return;
    const held = p.slots[p.activeSlot];
    if (held?.type !== 'flashlight') {
      const flIdx = p.slots.findIndex((s) => s?.type === 'flashlight');
      if (flIdx === -1) {
        this.showToast(p, 'NO FLASHLIGHT FOUND — SEARCH SHIP');
        soundEngine.playFlashlightClick(false);
        return;
      }
      this.selectSlot(p, flIdx);
      return;
    }
    if (!p.flashlightOn && p.flashlightCharge <= 0) {
      this.showToast(p, 'BATTERY DEPLETED');
      soundEngine.playFlashlightClick(false);
      return;
    }
    p.flashlightOn = !p.flashlightOn;
    soundEngine.playFlashlightClick(p.flashlightOn);
  }

  private showToast(p: PlayerEntity, message: string): void {
    p.toast = message;
    p.toastTimer = 2.2;
  }

  private startReload(p: PlayerEntity): void {
    if (p.slots[p.activeSlot]?.type !== 'gun') return;
    const spec = WEAPON_SPECS[p.weapon];
    if (p.reloading) return;
    if (p.magAmmo[p.weapon] >= spec.magSize) return;
    if (p.reserveAmmo <= 0) {
      this.showToast(p, 'NO RESERVE AMMO');
      return;
    }
    p.reloading = true;
    p.reloadTimer = spec.reloadTime;
    soundEngine.playReload();
  }

  private fireWeapon(p: PlayerEntity): void {
    if (p.slots[p.activeSlot]?.type !== 'gun') return;
    const spec = WEAPON_SPECS[p.weapon];
    if (p.reloading || p.fireCooldown > 0) return;
    if (p.magAmmo[p.weapon] <= 0) {
      p.fireCooldown = 0.25;
      soundEngine.playDryFire();
      if (p.reserveAmmo > 0) this.startReload(p);
      else this.showToast(p, 'EMPTY — FIND AMMO');
      return;
    }

    p.magAmmo[p.weapon] -= 1;
    p.fireCooldown = spec.fireInterval;
    p.recoilOffset = Math.min(0.18, p.recoilOffset + (p.aiming ? spec.recoil * 0.65 : spec.recoil));
    p.muzzleFlashTimer = 0.045;
    soundEngine.playGunshot(p.weapon);

    const activeSpread = p.aiming ? spec.aimSpread : spec.spread;

    _origin.copy(p.camera.position);
    _euler.set(
      p.pitch + (Math.random() - 0.5) * activeSpread,
      p.yaw + (Math.random() - 0.5) * activeSpread,
      0,
      'YXZ'
    );
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();
    _raycaster.set(_origin, _dir);
    _raycaster.near = 0.1;
    _raycaster.far = spec.range;

    const wallHits = _raycaster.intersectObjects(this.world.wallMeshes, false);
    const closestWallDist = wallHits.length > 0 ? wallHits[0].distance : Infinity;

    const keyProxies = this.keys.map((k) => k.rig.hitProxy);
    const keyHits = _raycaster.intersectObjects(keyProxies, false);

    if (keyHits.length > 0 && keyHits[0].distance < closestWallDist) {
      const hitProxy = keyHits[0].object;
      const hitPoint = keyHits[0].point;
      const keyEntity = this.keys.find((k) => k.rig.hitProxy === hitProxy);
      if (keyEntity) {
        this.damageKey(keyEntity, spec.damage, p, hitPoint);
      }
    } else if (wallHits.length > 0) {
      const wp = wallHits[0].point;
      this.spawnBurst(wp.x, wp.y, wp.z, 0xfbbf24, 6);
    }

    // Gunfire alerts nearby Keys (with LoS or close proximity echo)
    for (const k of this.keys) {
      const d = Math.hypot(k.x - p.x, k.z - p.z);
      if (
        d < 10 ||
        (d < 21 && hasLineOfSight(k.x, k.z, p.x, p.z, this.exitUnlocked, this.securityUnlocked))
      ) {
        k.state = 'chase';
        k.targetPlayerId = p.id;
        k.memoryTimer = 7.0;
      }
    }
  }

  private damageKey(
    key: KeyEnemyEntity,
    damage: number,
    shooter: PlayerEntity,
    hitPoint: THREE.Vector3
  ): void {
    key.hp -= damage;
    key.hitFlashTimer = 0.14;
    // Brief freeze + temporary slow upon hit, then resumes chase
    key.freezeTimer = 0.28;
    key.slowTimer = 1.65;
    key.state = 'chase';
    key.targetPlayerId = shooter.id;
    key.memoryTimer = 7.5;

    shooter.hitmarker = 0.22;
    const killed = key.hp <= 0;
    soundEngine.playKeyHit(killed);
    this.spawnBurst(hitPoint.x, hitPoint.y, hitPoint.z, killed ? 0xffffff : 0xef4444, killed ? 26 : 12);

    if (killed) {
      this.scene.remove(key.rig.group);
      this.keys = this.keys.filter((k) => k !== key);
      this.keysDefeated += 1;
      shooter.kills += 1;

      if (!this.exitUnlocked && this.keysDefeated >= this.keysRequired) {
        this.exitUnlocked = true;
        this.world.setExitUnlocked(true);
        soundEngine.playExitUnlocked();
        for (const pl of this.players) {
          this.showToast(pl, 'EXIT AIRLOCK UNLOCKED!');
        }
      } else {
        this.showToast(shooter, `KEY DEFEATED (${this.keysDefeated}/${this.keysRequired})`);
      }

      this.topUpActiveKeys();
    }
  }

  private addItemToInventory(p: PlayerEntity, item: SupplyType): boolean {
    // Ammo and Battery never consume an inventory slot — applied directly on pickup
    if (item === 'ammo_pickup') {
      p.reserveAmmo += SUPPLY_VALUES.AMMO_PICKUP_BULLETS;
      soundEngine.playPickup('ammo');
      this.showToast(p, `+${SUPPLY_VALUES.AMMO_PICKUP_BULLETS} AMMO (RES: ${p.reserveAmmo})`);
      return true;
    }

    if (item === 'shared_ammo') {
      for (const pl of this.players) {
        pl.reserveAmmo += SUPPLY_VALUES.SHARED_AMMO_BULLETS;
        if (pl.id !== p.id) {
          this.showToast(pl, `+${SUPPLY_VALUES.SHARED_AMMO_BULLETS} SHARED AMMO (${p.label})`);
        }
      }
      soundEngine.playPickup('ammo');
      this.showToast(p, `SHARED AMMO +${SUPPLY_VALUES.SHARED_AMMO_BULLETS} ALL CREW`);
      return true;
    }

    if (item === 'battery') {
      if (p.flashlightCharge >= MAX_FLASHLIGHT_CHARGE) {
        this.showToast(p, `BATTERY AT MAX (${MAX_FLASHLIGHT_CHARGE}%)`);
        return false;
      }
      p.flashlightCharge = Math.min(
        MAX_FLASHLIGHT_CHARGE,
        p.flashlightCharge + SUPPLY_VALUES.BATTERY_CHARGE
      );
      soundEngine.playPickup('battery');
      this.showToast(p, `BATTERY +50% (${Math.round(p.flashlightCharge)}%)`);
      return true;
    }

    // Flashlight takes 1 dedicated slot (anywhere in 0..3)
    if (item === 'flashlight') {
      const targetIdx =
        p.slots[p.activeSlot] === null
          ? p.activeSlot
          : p.slots.findIndex((s) => s === null);
      if (targetIdx === -1) {
        this.showToast(p, 'INVENTORY FULL (4/4 SLOTS)');
        return false;
      }
      p.slots[targetIdx] = { type: 'flashlight', count: 1 };
      soundEngine.playPickup('supply');
      if (targetIdx === p.activeSlot) {
        p.flashlightOn = p.flashlightCharge > 0;
        this.showToast(p, 'FLASHLIGHT EQUIPPED');
      } else {
        this.showToast(p, `FLASHLIGHT IN SLOT ${targetIdx + 1}`);
      }
      return true;
    }

    // Bandages & Medkits are completely separate items, each stacking 1-64 in 1 slot
    if (item === 'bandage' || item === 'medkit') {
      const existingIdx = p.slots.findIndex(
        (s) => s?.type === item && s.count < MAX_ITEM_STACK
      );
      if (existingIdx !== -1) {
        const slotItem = p.slots[existingIdx]!;
        slotItem.count += 1;
        soundEngine.playPickup('supply');
        this.showToast(
          p,
          `${SUPPLY_META[item].label} ×${slotItem.count} (SLOT ${existingIdx + 1})`
        );
        return true;
      }

      const emptyIdx =
        p.slots[p.activeSlot] === null
          ? p.activeSlot
          : p.slots.findIndex((s) => s === null);
      if (emptyIdx === -1) {
        this.showToast(p, 'INVENTORY FULL (4/4 SLOTS)');
        return false;
      }
      p.slots[emptyIdx] = { type: item, count: 1 };
      soundEngine.playPickup('supply');
      this.showToast(p, `${SUPPLY_META[item].label} ×1 (SLOT ${emptyIdx + 1})`);
      return true;
    }

    return false;
  }

  private useSelectedConsumable(p: PlayerEntity): void {
    const selected = p.slots[p.activeSlot];
    if (!selected || (selected.type !== 'bandage' && selected.type !== 'medkit')) return;

    const itemType = selected.type;
    const downedMate = this.findNearestDownedTeammate(p, 2.5);
    if (downedMate) {
      const reviveHp =
        itemType === 'medkit' ? SUPPLY_VALUES.MEDKIT_REVIVE : SUPPLY_VALUES.BANDAGE_REVIVE;
      downedMate.downed = false;
      downedMate.hp = reviveHp;
      selected.count -= 1;
      if (selected.count <= 0) p.slots[p.activeSlot] = null;
      soundEngine.playPickup('heal');
      this.showToast(p, `REVIVED ${downedMate.label} (+${reviveHp} HP)`);
      this.showToast(downedMate, `REVIVED BY ${p.label} (${reviveHp} HP)`);
      return;
    }

    if (p.hp >= MAX_PLAYER_HP) {
      this.showToast(p, 'HP ALREADY 100');
      return;
    }

    const healAmount =
      itemType === 'medkit' ? SUPPLY_VALUES.MEDKIT_HEAL : SUPPLY_VALUES.BANDAGE_HEAL;
    const prevHp = p.hp;
    p.hp = Math.min(MAX_PLAYER_HP, p.hp + healAmount);
    selected.count -= 1;
    if (selected.count <= 0) p.slots[p.activeSlot] = null;
    soundEngine.playPickup('heal');
    this.showToast(p, `+${p.hp - prevHp} HP (${SUPPLY_META[itemType].label})`);
  }

  private useInventorySlot(p: PlayerEntity): void {
    if (p.downed || p.escaped) return;
    const selected = p.slots[p.activeSlot];
    if (!selected) {
      this.showToast(p, 'SLOT EMPTY');
      return;
    }

    if (selected.type === 'gun') {
      this.cycleWeapon(p, 1);
      return;
    }

    if (selected.type === 'flashlight') {
      this.toggleFlashlight(p);
      return;
    }

    if (selected.type === 'bandage' || selected.type === 'medkit') {
      this.useSelectedConsumable(p);
    }
  }

  private findNearestDownedTeammate(p: PlayerEntity, maxDist: number): PlayerEntity | null {
    let best: PlayerEntity | null = null;
    let bestD = maxDist;
    for (const other of this.players) {
      if (other.id === p.id || !other.downed || other.escaped) continue;
      const d = Math.hypot(other.x - p.x, other.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  }

  private getSlotDeviceType(slotIdx: number): InputDeviceType {
    const slot = this.inputManager.getJoinedSlots()[slotIdx];
    return slot?.deviceType ?? 'gamepad';
  }

  private updatePlayerInteraction(p: PlayerEntity, interactPressed: boolean): void {
    p.prompt = null;
    if (p.downed || p.escaped) return;

    const devType = this.getSlotDeviceType(p.id);
    const hintKey = getControlHintsForDevice(devType, this.settings.keybinds).interact;

    // 1. Check downed teammate revival (requires Bandage or Medkit to be SELECTED!)
    const downedMate = this.findNearestDownedTeammate(p, 2.5);
    if (downedMate) {
      const selected = p.slots[p.activeSlot];
      if (selected && (selected.type === 'medkit' || selected.type === 'bandage')) {
        const revHp =
          selected.type === 'medkit'
            ? SUPPLY_VALUES.MEDKIT_REVIVE
            : SUPPLY_VALUES.BANDAGE_REVIVE;
        p.prompt = `[${hintKey}] REVIVE ${downedMate.label} (${SUPPLY_META[selected.type].label} +${revHp} HP)`;
        if (interactPressed) {
          this.useSelectedConsumable(p);
        }
        return;
      }
      const ownsMed = p.slots.some((s) => s?.type === 'medkit' || s?.type === 'bandage');
      p.prompt = ownsMed
        ? `SELECT BANDAGE OR MEDKIT TO REVIVE ${downedMate.label}`
        : `${downedMate.label} DOWNED — NEED BANDAGE OR MEDKIT`;
    }

    // 2. Security Override Terminal
    if (!this.securityUnlocked) {
      const termDist = Math.hypot(
        this.world.securityTerminalPos.x - p.x,
        this.world.securityTerminalPos.z - p.z
      );
      if (termDist < 2.35) {
        p.prompt = `[${hintKey}] OVERRIDE SECURITY ARMORY LOCK`;
        if (interactPressed) {
          this.securityUnlocked = true;
          this.world.setSecurityUnlocked(true);
          soundEngine.playSecurityUnlocked();
          for (const pl of this.players) {
            this.showToast(pl, 'SECURITY ARMORY DOOR UNLOCKED!');
          }
        }
        return;
      }
    }

    // 3. Open-world supplies
    for (const ws of this.world.worldSupplies) {
      if (ws.collected) continue;
      const d = Math.hypot(ws.position.x - p.x, ws.position.z - p.z);
      if (d < 2.2) {
        p.prompt = `[${hintKey}] PICK UP ${SUPPLY_META[ws.type].label}`;
        if (interactPressed) {
          if (this.addItemToInventory(p, ws.type)) {
            ws.collected = true;
            ws.mesh.visible = false;
          }
        }
        return;
      }
    }

    // 4. Searchable Drawer Cabinets (strict single-collection lock)
    for (const dr of this.world.drawers) {
      const d = Math.hypot(dr.position.x - p.x, dr.position.z - p.z);
      if (d > 2.35) continue;

      if (!dr.opened) {
        p.prompt = `[${hintKey}] SEARCH DRAWER`;
        if (interactPressed) {
          dr.opened = true;
          dr.rig.ledMat.color.setHex(0x1f2937);
          dr.rig.ledMat.emissive.setHex(0x000000);
          soundEngine.playDrawerOpen();
          if (dr.loot && dr.lootMesh) {
            dr.lootMesh.visible = true;
            this.showToast(p, `FOUND ${SUPPLY_META[dr.loot].label}`);
          } else {
            this.showToast(p, 'DRAWER ALREADY EMPTY');
          }
        }
        return;
      } else if (dr.loot && !dr.lootTaken) {
        p.prompt = `[${hintKey}] TAKE ${SUPPLY_META[dr.loot].label}`;
        if (interactPressed) {
          if (this.addItemToInventory(p, dr.loot)) {
            dr.lootTaken = true;
            if (dr.lootMesh) dr.lootMesh.visible = false;
          }
        }
        return;
      } else {
        p.prompt = 'DRAWER ALREADY SEARCHED (EMPTY)';
        return;
      }
    }

    // 5. Exit Airlock status prompt when nearby (row 4, cols 27..28)
    const doorPos = cellToWorld(27.5, 4);
    const doorDist = Math.hypot(doorPos.x - p.x, doorPos.z - p.z);
    if (!this.exitUnlocked && doorDist < 4.0) {
      const rem = Math.max(0, this.keysRequired - this.keysDefeated);
      p.prompt = `AIRLOCK LOCKED — DEFEAT ${rem} MORE KEY${rem === 1 ? '' : 'S'}`;
    } else if (this.exitUnlocked && doorDist < 4.5 && !isExitZone(p.x, p.z)) {
      p.prompt = 'AIRLOCK OPEN — ENTER EXTRACTION BAY';
    }
  }

  private updatePlayers(dt: number): void {
    const joinedSlots = this.inputManager.getJoinedSlots();

    for (const p of this.players) {
      if (p.toastTimer > 0) {
        p.toastTimer -= dt;
        if (p.toastTimer <= 0) p.toast = null;
      }
      if (p.damageFlash > 0) p.damageFlash = Math.max(0, p.damageFlash - dt * 2.2);
      if (p.hitmarker > 0) p.hitmarker = Math.max(0, p.hitmarker - dt);
      if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer -= dt;
      p.recoilOffset = THREE.MathUtils.damp(p.recoilOffset, 0, 14, dt);

      const input: PlayerInputFrame = this.inputManager.samplePlayerInput(p.id, dt);

      if (p.reloading) {
        p.reloadTimer -= dt;
        if (p.reloadTimer <= 0) {
          const spec = WEAPON_SPECS[p.weapon];
          const needed = spec.magSize - p.magAmmo[p.weapon];
          const transfer = Math.min(needed, p.reserveAmmo);
          p.magAmmo[p.weapon] += transfer;
          p.reserveAmmo -= transfer;
          p.reloading = false;
          p.reloadTimer = 0;
        }
      }

      if (p.fireCooldown > 0) p.fireCooldown -= dt;

      if (!p.downed && !p.escaped) {
        // Independent Camera Look (Mouse for KB+M slot, Right Stick for Gamepad slot)
        p.yaw += input.lookYawDelta;
        p.pitch = THREE.MathUtils.clamp(p.pitch + input.lookPitchDelta, -1.15, 1.15);

        // Slot selection & item swapping (1-4 / Q / Wheel / LB-RB / G / Shift+1-4)
        if (input.swapTargetSlot !== null) {
          this.swapSlotItems(p, input.swapTargetSlot);
        } else if (input.swapSlotJust) {
          this.swapSlotItems(p, p.activeSlot + 1);
        } else if (input.directSlotIndex !== null) {
          this.selectSlot(p, input.directSlotIndex);
        } else if (input.cycleSlotJust !== 0) {
          this.selectSlot(p, p.activeSlot + input.cycleSlotJust);
        }

        const heldItem = p.slots[p.activeSlot];
        const holdingGun = heldItem?.type === 'gun';

        // Aim Down Sights (RMB / LT) ONLY works when Gun slot is selected
        p.aiming = holdingGun && input.aimHeld;
        const targetFov = p.aiming ? Math.max(48, this.settings.fov - 12) : this.settings.fov;
        if (Math.abs(p.camera.fov - targetFov) > 0.1) {
          p.camera.fov = THREE.MathUtils.damp(p.camera.fov, targetFov, 14, dt);
          p.camera.updateProjectionMatrix();
        }

        // Independent Character Movement (WASD / Left Stick)
        const len = Math.hypot(input.moveForward, input.moveRight);
        if (len > 0.01) {
          const normF = input.moveForward / Math.max(1, len);
          const normR = input.moveRight / Math.max(1, len);
          const speed = (p.aiming ? 3.85 : 5.25) * Math.min(1, len);
          const sinY = Math.sin(p.yaw);
          const cosY = Math.cos(p.yaw);
          const dx = (-sinY * normF + cosY * normR) * speed * dt;
          const dz = (-cosY * normF - sinY * normR) * speed * dt;

          const resolved = resolveCircleGridCollision(
            p.x + dx,
            p.z + dz,
            0.42,
            this.exitUnlocked,
            this.securityUnlocked
          );
          p.x = resolved.x;
          p.z = resolved.z;

          if (p.grounded) {
            p.bobPhase += dt * 9.8;
            p.footstepAccum += dt;
            if (p.footstepAccum >= 0.44) {
              p.footstepAccum = 0;
              soundEngine.playFootstep(false);
            }
          }
        }

        // Jump action (Space / Controller B)
        if (input.jumpJust && p.grounded) {
          p.vy = 6.1;
          p.grounded = false;
          soundEngine.playFootstep(true);
        }
        if (!p.grounded) {
          const prevVy = p.vy;
          p.vy -= 18.5 * dt;
          p.y += p.vy * dt;
          if (p.y <= 0) {
            p.y = 0;
            p.vy = 0;
            p.grounded = true;
            if (prevVy < -3.2) soundEngine.playFootstep(true);
          }
        }

        // Flashlight drains ONLY while actively holding & shining a flashlight
        if (heldItem?.type === 'flashlight' && p.flashlightOn) {
          p.flashlightCharge = Math.max(0, p.flashlightCharge - FLASHLIGHT_DRAIN_PER_SEC * dt);
          if (p.flashlightCharge <= 0) {
            p.flashlightOn = false;
            soundEngine.playFlashlightClick(false);
            this.showToast(p, 'FLASHLIGHT DEPLETED');
          }
        }

        // Independent item / weapon actions strictly bound to selected slot
        if (input.flashlightJust) this.toggleFlashlight(p);
        if (input.reloadJust && holdingGun) this.startReload(p);
        if (input.cycleWeaponJust) this.cycleWeapon(p, 1);
        if (input.useItemJust) this.useInventorySlot(p);

        this.updatePlayerInteraction(p, input.interactJust);

        const activeNow = p.slots[p.activeSlot];
        if (activeNow?.type === 'gun') {
          const spec = WEAPON_SPECS[p.weapon];
          if (spec.automatic ? input.fireHeld : input.fireJust) {
            this.fireWeapon(p);
          }
        } else if (activeNow?.type === 'flashlight') {
          if (input.fireJust) this.toggleFlashlight(p);
        } else if (activeNow?.type === 'bandage' || activeNow?.type === 'medkit') {
          if (input.fireJust) this.useSelectedConsumable(p);
        }

        if (this.exitUnlocked && isExitZone(p.x, p.z)) {
          p.escaped = true;
          this.showToast(p, 'EXTRACTED!');
        }
      } else if (p.downed) {
        p.aiming = false;
        p.prompt = 'DOWNED — TEAMMATE CAN REVIVE WITH BANDAGE OR MEDKIT';
      } else {
        p.aiming = false;
        p.prompt = 'EXTRACTED';
      }

      // Prompt unassigned controller slots clearly
      const slotInfo = joinedSlots[p.id];
      if (!slotInfo && !p.prompt) {
        p.prompt = `SLOT ${p.label}: PRESS ANY BUTTON ON CONTROLLER TO JOIN`;
      } else if (slotInfo && !slotInfo.connected && !p.prompt) {
        p.prompt = `${p.label} CONTROLLER DISCONNECTED — RECONNECT TO RESUME`;
      }

      // Sync Camera
      const bobY = p.downed ? 0.52 : 1.62 + Math.sin(p.bobPhase) * 0.032;
      p.camera.position.set(p.x, p.y + bobY, p.z);
      const shake = p.damageFlash * 0.05;
      p.camera.rotation.order = 'YXZ';
      p.camera.rotation.y = p.yaw + (shake > 0 ? (Math.random() - 0.5) * shake : 0);
      p.camera.rotation.x = p.downed ? -0.35 : p.pitch + p.recoilOffset * 0.45;
      p.camera.rotation.z = p.downed ? 0.42 : 0;

      // Sync Viewmodel strictly to currently selected slot item
      const activeSlotItem = p.slots[p.activeSlot];
      const activeType = activeSlotItem?.type ?? null;
      const litFlashlight = this.isHoldingFlashlightLit(p);

      WEAPON_ORDER.forEach((w) => {
        p.viewmodels[w].group.visible = activeType === 'gun' && p.weapon === w;
      });
      p.flashlightViewmodel.group.visible = activeType === 'flashlight';
      p.flashlightViewmodel.beamCone.visible = litFlashlight;
      p.flashlightViewmodel.lensMat.emissiveIntensity = litFlashlight ? 2.2 : 0.08;
      p.bandageViewmodel.visible = activeType === 'bandage';
      p.medkitViewmodel.visible = activeType === 'medkit';

      const reloadDrop = p.reloading
        ? Math.sin((p.reloadTimer / WEAPON_SPECS[p.weapon].reloadTime) * Math.PI) * 0.16
        : 0;
      const aimX = p.aiming ? 0.08 : 0.22;
      const aimY = p.aiming ? -0.155 : -0.2;
      p.viewmodelRoot.position.set(
        THREE.MathUtils.damp(p.viewmodelRoot.position.x, aimX, 16, dt),
        aimY - reloadDrop + Math.sin(p.bobPhase * 0.5) * 0.007,
        -0.32 + p.recoilOffset * 0.45
      );
      p.viewmodelRoot.rotation.x = p.recoilOffset * 1.4 - reloadDrop * 2.2;
      const activeVm = p.viewmodels[p.weapon];
      activeVm.muzzleFlash.visible = activeType === 'gun' && p.muzzleFlashTimer > 0;
      activeVm.muzzleFlash.rotation.z += 0.8;

      // High-visibility directional Flashlight beam (active ONLY when Flashlight slot is held & ON)
      if (litFlashlight) {
        const lowFlicker =
          p.flashlightCharge < 15 && Math.sin(this.elapsedSeconds * 31 + p.id) > 0.72 ? 0.3 : 1.0;
        p.flashlight.intensity = 68.0 * lowFlicker;
        p.flashlight.position.copy(p.camera.position);

        p.flashlightFill.intensity = 20.0 * lowFlicker;
        p.flashlightFill.position.copy(p.camera.position);

        _euler.set(p.pitch, p.yaw, 0, 'YXZ');
        _dir.set(0, 0, -1).applyEuler(_euler).normalize();
        p.flashlightTarget.position.copy(p.camera.position).addScaledVector(_dir, 14);

        _raycaster.set(p.camera.position, _dir);
        _raycaster.near = 0.2;
        _raycaster.far = 40;
        const wallHit = _raycaster.intersectObjects(this.world.wallMeshes, false);
        if (wallHit.length > 0) {
          const hitDist = Math.max(0.5, wallHit[0].distance - 0.55);
          p.bounceLight.position.copy(p.camera.position).addScaledVector(_dir, hitDist);
          p.bounceLight.intensity = 11.5 * lowFlicker * Math.max(0.35, 1 - hitDist / 38);
          p.flashlight.distance = Math.min(42, wallHit[0].distance + 2.2);
          p.flashlightFill.distance = Math.min(24, wallHit[0].distance + 1.8);
        } else {
          p.bounceLight.position.copy(p.camera.position).addScaledVector(_dir, 18);
          p.bounceLight.intensity = 4.2 * lowFlicker;
          p.flashlight.distance = 42;
          p.flashlightFill.distance = 22;
        }
      } else {
        p.flashlight.intensity = 0;
        p.flashlightFill.intensity = 0;
        p.bounceLight.intensity = 0;
      }

      // Sync teammate 3rd-person survivor avatar
      p.avatar.group.position.set(p.x, p.downed ? -0.45 : p.y, p.z);
      p.avatar.group.rotation.y = p.yaw;
      p.avatar.group.rotation.z = p.downed ? Math.PI * 0.44 : 0;
      p.avatar.headGroup.rotation.x = p.pitch;
    }
  }

  private pickWalkableNeighborCenter(x: number, z: number): { x: number; z: number } {
    const cell = worldToCell(x, z);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const open = dirs.filter(([dc, dr]) => !isWallCell(cell.col + dc, cell.row + dr, this.exitUnlocked, this.securityUnlocked));
    if (open.length === 0) return cellToWorld(cell.col, cell.row);
    const pick = open[Math.floor(Math.random() * open.length)];
    return cellToWorld(cell.col + pick[0], cell.row + pick[1]);
  }

  private updateKeys(dt: number): void {
    const livingPlayers = this.players.filter((pl) => !pl.downed && !pl.escaped);

    for (const k of this.keys) {
      k.bobPhase += dt * 4.8;
      if (k.attackCooldown > 0) k.attackCooldown -= dt;
      if (k.alertCooldown > 0) k.alertCooldown -= dt;
      if (k.hitFlashTimer > 0) k.hitFlashTimer -= dt;

      if (k.freezeTimer > 0) {
        k.freezeTimer -= dt;
        k.rig.bowGroup.rotation.z = Math.sin(this.elapsedSeconds * 45) * 0.14;
        k.rig.eyeMat.emissive.setHex(0x38bdf8);
        k.rig.whiteMat.emissive.setHex(k.hitFlashTimer > 0 ? 0xffffff : 0x0ea5e9);
        k.rig.whiteMat.emissiveIntensity = k.hitFlashTimer > 0 ? 1.4 : 0.35;
        continue;
      }

      const speedMult = k.slowTimer > 0 ? 0.35 : 1.0;
      if (k.slowTimer > 0) {
        k.slowTimer -= dt;
        k.rig.eyeMat.emissive.setHex(0x38bdf8);
        k.rig.whiteMat.emissive.setHex(0x000000);
      } else {
        k.rig.eyeMat.emissive.setHex(k.state === 'roam' ? 0xffffff : 0xff2e2e);
        k.rig.whiteMat.emissive.setHex(0x000000);
      }
      k.rig.bowGroup.rotation.z = Math.sin(k.bobPhase * 0.7) * 0.08;

      // Responsive multi-player detection
      let spottedPlayer: PlayerEntity | null = null;
      let spottedDist = Infinity;

      for (const pl of livingPlayers) {
        const dist = Math.hypot(pl.x - k.x, pl.z - k.z);
        const detectRange = this.isHoldingFlashlightLit(pl) ? 23.5 : 15.0;
        if (dist < detectRange && dist < spottedDist) {
          if (
            dist < 3.6 ||
            hasLineOfSight(k.x, k.z, pl.x, pl.z, this.exitUnlocked, this.securityUnlocked)
          ) {
            spottedDist = dist;
            spottedPlayer = pl;
          }
        }
      }

      if (spottedPlayer) {
        if (k.state === 'roam' && k.alertCooldown <= 0) {
          soundEngine.playKeyAlert();
          k.alertCooldown = 4.0;
        }
        k.state = k.state === 'windup' ? 'windup' : 'chase';
        k.targetPlayerId = spottedPlayer.id;
        k.memoryTimer = 7.2;
      } else if (k.state === 'chase') {
        k.memoryTimer -= dt;
        if (k.memoryTimer <= 0) {
          k.state = 'roam';
          k.targetPlayerId = null;
        }
      }

      const targetPlayer =
        k.targetPlayerId !== null
          ? livingPlayers.find((pl) => pl.id === k.targetPlayerId) ?? null
          : null;

      if (k.state === 'windup') {
        k.windupTimer -= dt;
        k.rig.leftArm.rotation.x = -1.65;
        k.rig.rightArm.rotation.x = -1.65;
        if (k.windupTimer <= 0) {
          if (targetPlayer) {
            const d = Math.hypot(targetPlayer.x - k.x, targetPlayer.z - k.z);
            if (d < 2.25) {
              this.damagePlayer(targetPlayer, 18);
            }
          }
          k.attackCooldown = 1.05;
          k.state = targetPlayer ? 'chase' : 'roam';
        }
        continue;
      }

      let moveTargetX = k.x;
      let moveTargetZ = k.z;
      let moveSpeed = 2.75 * speedMult;

      if (k.state === 'chase' && targetPlayer) {
        const dToTarget = Math.hypot(targetPlayer.x - k.x, targetPlayer.z - k.z);
        if (dToTarget < 1.65 && k.attackCooldown <= 0) {
          k.state = 'windup';
          k.windupTimer = 0.34;
          continue;
        }
        moveSpeed = 4.55 * speedMult;
        if (
          hasLineOfSight(
            k.x,
            k.z,
            targetPlayer.x,
            targetPlayer.z,
            this.exitUnlocked,
            this.securityUnlocked
          )
        ) {
          moveTargetX = targetPlayer.x;
          moveTargetZ = targetPlayer.z;
        } else {
          const nextStep = findNextPathTarget(
            k.x,
            k.z,
            targetPlayer.x,
            targetPlayer.z,
            this.exitUnlocked,
            this.securityUnlocked
          );
          moveTargetX = nextStep.x;
          moveTargetZ = nextStep.z;
        }
      } else {
        const patrolPos = cellToWorld(k.patrolCell.col, k.patrolCell.row);
        if (Math.hypot(patrolPos.x - k.x, patrolPos.z - k.z) < 1.45) {
          k.patrolCell = KEY_SPAWN_CELLS[Math.floor(Math.random() * KEY_SPAWN_CELLS.length)];
        }
        const nextStep = findNextPathTarget(
          k.x,
          k.z,
          patrolPos.x,
          patrolPos.z,
          this.exitUnlocked,
          this.securityUnlocked
        );
        moveTargetX = nextStep.x;
        moveTargetZ = nextStep.z;
      }

      // If stuck on a corner, steer toward an open neighbor cell center
      if (k.stuckTimer > 0.32) {
        const unstick = this.pickWalkableNeighborCenter(k.x, k.z);
        moveTargetX = unstick.x;
        moveTargetZ = unstick.z;
        if (k.stuckTimer > 0.75) {
          k.patrolCell = KEY_SPAWN_CELLS[Math.floor(Math.random() * KEY_SPAWN_CELLS.length)];
          k.stuckTimer = 0;
        }
      }

      const prevX = k.x;
      const prevZ = k.z;
      const dx = moveTargetX - k.x;
      const dz = moveTargetZ - k.z;
      const dist = Math.hypot(dx, dz);

      if (dist > 0.05) {
        const vx = (dx / dist) * moveSpeed * dt;
        const vz = (dz / dist) * moveSpeed * dt;
        const resolved = resolveCircleGridCollision(
          k.x + vx,
          k.z + vz,
          0.4,
          this.exitUnlocked,
          this.securityUnlocked
        );
        k.x = resolved.x;
        k.z = resolved.z;

        const movedDist = Math.hypot(k.x - prevX, k.z - prevZ);
        if (movedDist < moveSpeed * dt * 0.25) {
          k.stuckTimer += dt;
        } else {
          k.stuckTimer = Math.max(0, k.stuckTimer - dt * 2);
        }

        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - k.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        k.yaw += diff * Math.min(1, dt * 9);
      }

      k.rig.group.position.set(k.x, 0, k.z);
      k.rig.group.rotation.y = k.yaw;
      k.rig.coreGroup.position.y = 0.25 + Math.sin(k.bobPhase) * 0.08;
      const swing = Math.sin(k.bobPhase * 1.45) * (k.state === 'chase' ? 0.62 : 0.22);
      k.rig.leftArm.rotation.x = swing;
      k.rig.rightArm.rotation.x = -swing;
    }

    // Update spatial 3D "KEYS KEYS KEYS" + TV-static audio
    const listeners: AudioListenerPose[] = livingPlayers.map((pl) => ({
      x: pl.x,
      z: pl.z,
      yaw: pl.yaw,
    }));
    const spatialKeys: SpatialKeyPose[] = this.keys.map((k) => ({
      id: k.id,
      x: k.x,
      z: k.z,
      activeChasing: k.state === 'chase' || k.state === 'windup',
    }));
    soundEngine.updateKeySpatialAudio(listeners, spatialKeys, dt, this.phase === 'playing');
  }

  private damagePlayer(p: PlayerEntity, amount: number): void {
    if (p.downed || p.escaped) return;
    p.hp = Math.max(0, p.hp - amount);
    p.damageFlash = 1.0;
    soundEngine.playPlayerHurt();

    if (p.hp <= 0) {
      p.downed = true;
      p.flashlightOn = false;
      this.showToast(p, 'CRITICAL — DOWNED!');
    }
  }

  private checkEndConditions(): void {
    if (this.phase !== 'playing') return;

    const standing = this.players.filter((pl) => !pl.downed && !pl.escaped);
    const escaped = this.players.filter((pl) => pl.escaped);

    if (escaped.length > 0 && standing.length === 0) {
      this.phase = 'victory';
      this.releasePointerLock();
      soundEngine.silenceAllKeyVoices();
      soundEngine.playOutcome(true);
      this.emitHud();
      return;
    }

    if (standing.length === 0 && escaped.length === 0) {
      this.phase = 'gameover';
      this.releasePointerLock();
      soundEngine.silenceAllKeyVoices();
      soundEngine.playOutcome(false);
      this.emitHud();
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        pt.mesh.geometry.dispose();
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const posAttr = pt.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let j = 0; j < posAttr.count; j++) {
        const vx = pt.velocities[j * 3];
        const vy = pt.velocities[j * 3 + 1] - 6.0 * dt;
        const vz = pt.velocities[j * 3 + 2];
        pt.velocities[j * 3 + 1] = vy;
        posAttr.setXYZ(
          j,
          posAttr.getX(j) + vx * dt,
          Math.max(0.03, posAttr.getY(j) + vy * dt),
          posAttr.getZ(j) + vz * dt
        );
      }
      posAttr.needsUpdate = true;
      (pt.mesh.material as THREE.PointsMaterial).opacity = pt.life / pt.maxLife;
    }
  }

  private getViewportRects(count: PlayerCount, totalW: number, totalH: number) {
    if (count === 1) {
      return [{ x: 0, y: 0, w: totalW, h: totalH, leftPct: 0, topPct: 0, widthPct: 100, heightPct: 100 }];
    }
    if (count === 2) {
      const hw = Math.floor(totalW / 2);
      return [
        { x: 0, y: 0, w: hw, h: totalH, leftPct: 0, topPct: 0, widthPct: 50, heightPct: 100 },
        { x: hw, y: 0, w: totalW - hw, h: totalH, leftPct: 50, topPct: 0, widthPct: 50, heightPct: 100 },
      ];
    }
    const hw = Math.floor(totalW / 2);
    const hh = Math.floor(totalH / 2);
    const rects = [
      { x: 0, y: hh, w: hw, h: totalH - hh, leftPct: 0, topPct: 0, widthPct: 50, heightPct: 50 },
      { x: hw, y: hh, w: totalW - hw, h: totalH - hh, leftPct: 50, topPct: 0, widthPct: 50, heightPct: 50 },
      { x: 0, y: 0, w: hw, h: hh, leftPct: 0, topPct: 50, widthPct: 50, heightPct: 50 },
    ];
    if (count === 4) {
      rects.push({ x: hw, y: 0, w: totalW - hw, h: hh, leftPct: 50, topPct: 50, widthPct: 50, heightPct: 50 });
    }
    return rects;
  }

  private renderScene(): void {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;

    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.phase === 'menu' || this.players.length === 0) {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.renderer.render(this.scene, this.menuCamera);
      return;
    }

    const viewports = this.getViewportRects(this.playerCount, w, h);
    this.renderer.setScissorTest(true);

    this.renderer.setScissor(0, 0, w, h);
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.clear();

    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      const vp = viewports[i];
      p.camera.aspect = vp.w / Math.max(1, vp.h);
      p.camera.updateProjectionMatrix();

      for (let j = 0; j < this.players.length; j++) {
        this.players[j].viewmodelRoot.visible = j === i && !p.downed && !p.escaped;
        this.players[j].avatar.group.visible = j !== i;
      }

      this.renderer.setViewport(vp.x, vp.y, vp.w, vp.h);
      this.renderer.setScissor(vp.x, vp.y, vp.w, vp.h);
      this.renderer.render(this.scene, p.camera);
    }
    this.renderer.setScissorTest(false);
  }

  private emitHud(): void {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    const viewports = this.getViewportRects(this.playerCount, w, h);
    const joinedSlots = this.inputManager.getJoinedSlots();

    const playerSnapshots: PlayerHudSnapshot[] = this.players.map((p, idx) => {
      const slot = joinedSlots[idx];
      return {
        id: p.id,
        label: p.label,
        color: p.color,
        deviceType: slot?.deviceType ?? 'gamepad',
        deviceName: slot?.deviceName ?? 'Press Controller Button',
        connected: slot ? slot.connected : false,
        hp: Math.ceil(p.hp),
        maxHp: MAX_PLAYER_HP,
        downed: p.downed,
        escaped: p.escaped,
        aiming: p.aiming,
        flashlightOn: p.flashlightOn,
        flashlightCharge: Math.round(p.flashlightCharge),
        weapon: p.weapon,
        magAmmo: { ...p.magAmmo },
        reserveAmmo: p.reserveAmmo,
        reloading: p.reloading,
        reloadProgress: p.reloading
          ? 1 - p.reloadTimer / WEAPON_SPECS[p.weapon].reloadTime
          : 0,
        slots: p.slots.map((s) => (s ? { ...s } : null)),
        activeSlot: p.activeSlot,
        activeItemType: p.slots[p.activeSlot]?.type ?? null,
        prompt: p.prompt,
        toast: p.toast,
        damageFlash: p.damageFlash,
        hitmarker: p.hitmarker,
        sectorName: getSectorName(p.x, p.z),
        kills: p.kills,
        viewport: {
          leftPct: viewports[idx].leftPct,
          topPct: viewports[idx].topPct,
          widthPct: viewports[idx].widthPct,
          heightPct: viewports[idx].heightPct,
        },
      };
    });

    const exitPos = cellToWorld(27.5, 1.5);

    this.onHudUpdate({
      phase: this.phase,
      playerCount: this.playerCount,
      keysDefeated: this.keysDefeated,
      keysRequired: this.keysRequired,
      exitUnlocked: this.exitUnlocked,
      securityUnlocked: this.securityUnlocked,
      elapsedSeconds: this.elapsedSeconds,
      pointerLocked: this.inputManager.isPointerLocked(),
      joinedSlots,
      notifications: this.inputManager.getNotifications(),
      players: playerSnapshots,
      radarInfo:
        this.playerCount === 3
          ? {
              playerPositions: this.players.map((pl) => ({
                id: pl.id,
                x: pl.x,
                z: pl.z,
                yaw: pl.yaw,
                downed: pl.downed,
                color: pl.color,
              })),
              keyPositions: this.keys.map((k) => ({
                x: k.x,
                z: k.z,
                chasing: k.state !== 'roam',
              })),
              exitPos,
            }
          : undefined,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Poll dynamic device join/disconnect + controller menu navigation
    this.inputManager.pollGlobalDevices(dt, this.phase !== 'playing');

    if (this.phase === 'menu') {
      this.elapsedSeconds += dt;
      const bridgeCenter = cellToWorld(4.5, 2.5);
      this.menuCamera.position.x = bridgeCenter.x + Math.sin(this.elapsedSeconds * 0.22) * 2.2;
      this.menuCamera.position.z = bridgeCenter.z + Math.cos(this.elapsedSeconds * 0.16) * 1.4;
      this.menuCamera.lookAt(bridgeCenter.x + 1, 1.5, bridgeCenter.z - 22);
      this.world.update(dt, this.elapsedSeconds, false, false);
      for (const k of this.keys) {
        k.bobPhase += dt * 3;
        k.rig.coreGroup.position.y = 0.25 + Math.sin(k.bobPhase) * 0.08;
        k.rig.group.rotation.y = Math.sin(this.elapsedSeconds * 0.4 + k.id) * 0.5;
      }
    } else if (this.phase === 'playing') {
      this.elapsedSeconds += dt;
      this.world.update(dt, this.elapsedSeconds, this.exitUnlocked, this.securityUnlocked);
      this.updatePlayers(dt);
      this.updateKeys(dt);
      this.updateParticles(dt);
      this.checkEndConditions();

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.05) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }
    }

    this.inputManager.endFrame();
    this.renderScene();
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.unsubInputChange) this.unsubInputChange();
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('mousedown', this.handleCanvasClick);
    this.inputManager.dispose();
    soundEngine.silenceAllKeyVoices();
    this.clearDynamicEntities();
    this.textures.dispose();
    this.sharedParticleMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
