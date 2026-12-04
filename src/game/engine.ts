import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  CELL_SIZE,
  KEY_SPAWN_CELLS,
  PLAYER_SPAWNS,
  cellToWorld,
  findNextPathTarget,
  getSectorName,
  hasLineOfSight,
  isExitZone,
  resolveCircleGridCollision,
} from './mapData';
import {
  KeyEnemyRig,
  PlayerAvatarRig,
  WeaponViewmodelRig,
  createKeyEnemyModel,
  createPlayerAvatar,
  createWeaponViewmodel,
} from './models';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import {
  DEFAULT_PLAYER_CONTROLS,
  DEFAULT_SETTINGS,
  FLASHLIGHT_DRAIN_PER_SEC,
  GameHudSnapshot,
  GamePhase,
  GameSettings,
  INITIAL_FLASHLIGHT_CHARGE,
  KEY_MAX_HP,
  MAX_FLASHLIGHT_CHARGE,
  MAX_PLAYER_HP,
  PLAYER_CONTROL_HINTS,
  PlayerCount,
  PlayerHudSnapshot,
  REQUIRED_KEYS_BY_PLAYERS,
  SUPPLY_META,
  SUPPLY_VALUES,
  SupplyType,
  WEAPON_ORDER,
  WEAPON_SPECS,
  WeaponId,
} from './types';
import { SpaceshipWorld, buildSpaceshipWorld } from './worldBuilder';

const PLAYER_COLORS = ['#38bdf8', '#f59e0b', '#34d399', '#f472b6'];

// Pre-allocated scratch math helpers (zero per-frame GC)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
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
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  downed: boolean;
  escaped: boolean;
  flashlightOn: boolean;
  flashlightCharge: number;
  weapon: WeaponId;
  magAmmo: Record<WeaponId, number>;
  reserveAmmo: number;
  fireCooldown: number;
  reloading: boolean;
  reloadTimer: number;
  inventory: (SupplyType | null)[];
  activeSlot: number;
  prompt: string | null;
  toast: string | null;
  toastTimer: number;
  damageFlash: number;
  hitmarker: number;
  recoilOffset: number;
  muzzleFlashTimer: number;
  bobPhase: number;
  kills: number;
  camera: THREE.PerspectiveCamera;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  bounceLight: THREE.PointLight;
  viewmodelRoot: THREE.Group;
  viewmodels: Record<WeaponId, WeaponViewmodelRig>;
  avatar: PlayerAvatarRig;
  prevGamepadButtons: boolean[];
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

  private phase: GamePhase = 'menu';
  private playerCount: PlayerCount = 1;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private keysDefeated = 0;
  private keysRequired = 3;
  private exitUnlocked = false;
  private elapsedSeconds = 0;
  private pointerLocked = false;

  private players: PlayerEntity[] = [];
  private keys: KeyEnemyEntity[] = [];
  private nextKeyId = 1;
  private particles: ParticleBurst[] = [];

  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  private mouseFireHeld = false;
  private mouseFireJustPressed = false;

  private frameId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private disposed = false;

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
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Scene, RoomEnvironment & Horror Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060a);
    this.scene.fog = new THREE.FogExp2(0x04060a, 0.058);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. Textures & Spaceship World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildSpaceshipWorld(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.root);

    // 5. Menu Atmospheric Camera
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.menuCamera = new THREE.PerspectiveCamera(68, w / h, 0.1, 180);
    const bridgePos = cellToWorld(3.5, 2.5);
    this.menuCamera.position.set(bridgePos.x, 1.7, bridgePos.z);

    // Spawn 2 atmospheric Keys for the live menu background
    this.spawnKeyAt(cellToWorld(11, 7));
    this.spawnKeyAt(cellToWorld(3.5, 5));

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.menuCamera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('wheel', this.handleWheel);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.menuCamera.aspect = w / Math.max(1, h);
    this.menuCamera.updateProjectionMatrix();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.heldKeys.has(e.code)) {
      this.justPressedKeys.add(e.code);
    }
    this.heldKeys.add(e.code);

    if (this.phase === 'playing') {
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      // In 1P mode, allow 1/2/3 direct weapon switching
      if (this.playerCount === 1 && this.players[0]) {
        if (e.code === 'Digit1') this.switchWeapon(this.players[0], 'pistol');
        if (e.code === 'Digit2') this.switchWeapon(this.players[0], 'rifle');
        if (e.code === 'Digit3') this.switchWeapon(this.players[0], 'smg');
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
    this.justPressedKeys.clear();
    this.mouseFireHeld = false;
    this.mouseFireJustPressed = false;
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || !this.pointerLocked || this.playerCount !== 1) return;
    const p1 = this.players[0];
    if (!p1 || p1.downed || p1.escaped) return;
    const sens = 0.0022 * this.settings.mouseSensitivity;
    p1.yaw -= e.movementX * sens;
    const ySign = this.settings.invertY ? 1 : -1;
    p1.pitch = THREE.MathUtils.clamp(p1.pitch + e.movementY * sens * ySign, -1.12, 1.12);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    soundEngine.unlock();
    if (this.phase !== 'playing') return;

    if (this.playerCount === 1 && !this.pointerLocked) {
      this.requestPointerLock();
    }

    if (this.playerCount === 1 && this.players[0]) {
      if (e.button === 0) {
        if (!this.mouseFireHeld) this.mouseFireJustPressed = true;
        this.mouseFireHeld = true;
      } else if (e.button === 2) {
        this.toggleFlashlight(this.players[0]);
      }
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseFireHeld = false;
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing' || this.playerCount !== 1 || !this.players[0]) return;
    if (Math.abs(e.deltaY) < 4) return;
    this.cycleWeapon(this.players[0], e.deltaY > 0 ? 1 : -1);
  };

  public requestPointerLock(): void {
    if (this.playerCount !== 1) return;
    try {
      this.renderer.domElement.requestPointerLock();
    } catch {
      // Ignore browser blocks in automated environments
    }
  }

  public releasePointerLock(): void {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.renderer.toneMappingExposure = next.brightness;
    soundEngine.setVolumes(next.masterVolume, next.ambienceVolume);
    for (const p of this.players) {
      p.camera.fov = next.fov;
      p.camera.updateProjectionMatrix();
    }
    this.emitHud();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.heldKeys.clear();
      this.mouseFireHeld = false;
      this.releasePointerLock();
    }
    this.emitHud();
  }

  public startNewGame(playerCount: PlayerCount): void {
    soundEngine.unlock();
    this.playerCount = playerCount;
    this.keysDefeated = 0;
    this.keysRequired = REQUIRED_KEYS_BY_PLAYERS[playerCount];
    this.exitUnlocked = false;
    this.elapsedSeconds = 0;
    this.heldKeys.clear();
    this.justPressedKeys.clear();
    this.mouseFireHeld = false;

    this.clearDynamicEntities();
    this.resetWorldObjects();
    this.createPlayers(playerCount);
    this.spawnInitialKeys();

    this.phase = 'playing';
    this.emitHud();
  }

  public returnToMenu(): void {
    this.clearDynamicEntities();
    this.resetWorldObjects();
    this.spawnKeyAt(cellToWorld(11, 7));
    this.spawnKeyAt(cellToWorld(3.5, 5));
    this.phase = 'menu';
    this.releasePointerLock();
    this.emitHud();
  }

  private clearDynamicEntities(): void {
    for (const p of this.players) {
      this.scene.remove(p.camera);
      this.scene.remove(p.flashlight);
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
    for (const d of this.world.drawers) {
      d.opened = false;
      d.openProgress = 0;
      d.rig.drawerGroup.position.z = 0.02;
      d.rig.ledMat.color.setHex(0xf59e0b);
      d.rig.ledMat.emissive.setHex(0xf59e0b);
      d.lootTaken = d.loot === null;
      if (d.lootMesh) d.lootMesh.visible = false;
    }
    for (const ws of this.world.worldSupplies) {
      ws.collected = false;
      ws.mesh.visible = true;
    }
  }

  private createPlayers(count: PlayerCount): void {
    for (let i = 0; i < count; i++) {
      const sp = PLAYER_SPAWNS[i];
      const worldPos = cellToWorld(sp.col, sp.row);

      const camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.08, 130);
      camera.position.set(worldPos.x, 1.62, worldPos.z);
      this.scene.add(camera);

      // Viewmodels attached to camera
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
      camera.add(viewmodelRoot);

      // Flashlight SpotLight (walls block light via shadows + raycast bounce)
      const flashlight = new THREE.SpotLight(0xfff4e0, 18.0, 26, Math.PI / 5.4, 0.48, 1.45);
      flashlight.castShadow = !this.isSoftwareGl;
      flashlight.shadow.mapSize.width = 512;
      flashlight.shadow.mapSize.height = 512;
      flashlight.shadow.camera.near = 0.25;
      flashlight.shadow.camera.far = 26;
      flashlight.shadow.bias = -0.0005;

      const flashlightTarget = new THREE.Object3D();
      this.scene.add(flashlight);
      this.scene.add(flashlightTarget);
      flashlight.target = flashlightTarget;

      // Subtle bounce light at surface hit point so flashlight feel is rich on all hardware
      const bounceLight = new THREE.PointLight(0xfff1d6, 2.2, 8.5, 2.0);
      this.scene.add(bounceLight);

      // Teammate 3D survivor avatar
      const avatar = createPlayerAvatar(PLAYER_COLORS[i], this.textures.contactShadow);
      avatar.group.position.set(worldPos.x, 0, worldPos.z);
      this.scene.add(avatar.group);

      this.players.push({
        id: i,
        label: `P${i + 1}`,
        color: PLAYER_COLORS[i],
        x: worldPos.x,
        z: worldPos.z,
        yaw: sp.yaw,
        pitch: 0,
        hp: MAX_PLAYER_HP,
        downed: false,
        escaped: false,
        flashlightOn: true,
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
        inventory: [null, null, null],
        activeSlot: 0,
        prompt: null,
        toast: null,
        toastTimer: 0,
        damageFlash: 0,
        hitmarker: 0,
        recoilOffset: 0,
        muzzleFlashTimer: 0,
        bobPhase: i * 1.1,
        kills: 0,
        camera,
        flashlight,
        flashlightTarget,
        bounceLight,
        viewmodelRoot,
        viewmodels,
        avatar,
        prevGamepadButtons: [],
      });
    }
  }

  private spawnInitialKeys(): void {
    const initialCount = Math.min(KEY_SPAWN_CELLS.length, this.keysRequired + 2);
    for (let i = 0; i < initialCount; i++) {
      const cell = KEY_SPAWN_CELLS[i];
      this.spawnKeyAt(cellToWorld(cell.col, cell.row));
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

  private isActionHeld(playerId: number, action: keyof typeof DEFAULT_PLAYER_CONTROLS[0]): boolean {
    const codes = DEFAULT_PLAYER_CONTROLS[playerId]?.[action];
    if (!codes) return false;
    for (let i = 0; i < codes.length; i++) {
      if (this.heldKeys.has(codes[i])) return true;
    }
    return false;
  }

  private isActionJustPressed(playerId: number, action: keyof typeof DEFAULT_PLAYER_CONTROLS[0]): boolean {
    const codes = DEFAULT_PLAYER_CONTROLS[playerId]?.[action];
    if (!codes) return false;
    for (let i = 0; i < codes.length; i++) {
      if (this.justPressedKeys.has(codes[i])) return true;
    }
    return false;
  }

  private switchWeapon(p: PlayerEntity, next: WeaponId): void {
    if (p.weapon === next) return;
    p.weapon = next;
    p.reloading = false;
    p.reloadTimer = 0;
    WEAPON_ORDER.forEach((w) => {
      p.viewmodels[w].group.visible = w === next;
    });
    this.showToast(p, `${WEAPON_SPECS[next].name} (${WEAPON_SPECS[next].damage} DMG)`);
  }

  private cycleWeapon(p: PlayerEntity, dir = 1): void {
    const idx = WEAPON_ORDER.indexOf(p.weapon);
    const nextIdx = (idx + dir + WEAPON_ORDER.length) % WEAPON_ORDER.length;
    this.switchWeapon(p, WEAPON_ORDER[nextIdx]);
  }

  private toggleFlashlight(p: PlayerEntity): void {
    if (p.downed || p.escaped) return;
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
    p.toastTimer = 2.1;
  }

  private startReload(p: PlayerEntity): void {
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
    p.recoilOffset = Math.min(0.18, p.recoilOffset + spec.recoil);
    p.muzzleFlashTimer = 0.045;
    soundEngine.playGunshot(p.weapon);

    // Raycast from camera center with slight spread
    _origin.copy(p.camera.position);
    _euler.set(
      p.pitch + (Math.random() - 0.5) * spec.spread,
      p.yaw + (Math.random() - 0.5) * spec.spread,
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

    // Alert nearby Keys to gunfire
    for (const k of this.keys) {
      const d = Math.hypot(k.x - p.x, k.z - p.z);
      if (d < 16 && hasLineOfSight(k.x, k.z, p.x, p.z, this.exitUnlocked)) {
        k.state = 'chase';
        k.targetPlayerId = p.id;
        k.memoryTimer = 5.5;
      }
    }
  }

  private damageKey(key: KeyEnemyEntity, damage: number, shooter: PlayerEntity, hitPoint: THREE.Vector3): void {
    key.hp -= damage;
    key.hitFlashTimer = 0.14;
    // Freeze briefly and slow down upon hit, then recover
    key.freezeTimer = 0.28;
    key.slowTimer = 1.65;
    key.state = 'chase';
    key.targetPlayerId = shooter.id;
    key.memoryTimer = 6.5;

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

      // Ensure enough Keys remain in ship to reach required count + maintain horror tension
      const targetActive = this.exitUnlocked
        ? 3
        : Math.min(8, Math.max(2, this.keysRequired - this.keysDefeated + 2));
      while (this.keys.length < targetActive) {
        const distant = KEY_SPAWN_CELLS.filter((cell) => {
          const w = cellToWorld(cell.col, cell.row);
          return this.players.every((pl) => Math.hypot(w.x - pl.x, w.z - pl.z) > 15);
        });
        const pick = (distant.length > 0 ? distant : KEY_SPAWN_CELLS)[
          Math.floor(Math.random() * (distant.length > 0 ? distant.length : KEY_SPAWN_CELLS.length))
        ];
        this.spawnKeyAt(cellToWorld(pick.col, pick.row));
      }
    }
  }

  private addItemToInventory(p: PlayerEntity, item: SupplyType): boolean {
    const emptyIdx = p.inventory.findIndex((s) => s === null);
    if (emptyIdx !== -1) {
      p.inventory[emptyIdx] = item;
      p.activeSlot = emptyIdx;
      soundEngine.playPickup('supply');
      this.showToast(p, `STORED ${SUPPLY_META[item].label}`);
      return true;
    }

    // If all 3 slots are occupied, allow immediate consumption for ammo/battery if needed, else warn
    if (item === 'ammo_pickup') {
      p.reserveAmmo += SUPPLY_VALUES.AMMO_PICKUP_BULLETS;
      soundEngine.playPickup('ammo');
      this.showToast(p, `+${SUPPLY_VALUES.AMMO_PICKUP_BULLETS} AMMO (AUTO-LOADED)`);
      return true;
    }
    if (item === 'shared_ammo') {
      for (const pl of this.players) {
        pl.reserveAmmo += SUPPLY_VALUES.SHARED_AMMO_BULLETS;
      }
      soundEngine.playPickup('ammo');
      this.showToast(p, `SHARED AMMO +${SUPPLY_VALUES.SHARED_AMMO_BULLETS} ALL`);
      return true;
    }

    this.showToast(p, 'INVENTORY FULL (3/3)');
    return false;
  }

  private useInventorySlot(p: PlayerEntity): void {
    if (p.downed || p.escaped) return;
    const item = p.inventory[p.activeSlot];
    if (!item) {
      this.showToast(p, 'SLOT EMPTY');
      return;
    }

    // Check nearby downed teammate for Bandage / Medkit revival first!
    if (item === 'bandage' || item === 'medkit') {
      const downedMate = this.findNearestDownedTeammate(p, 2.5);
      if (downedMate) {
        const reviveHp =
          item === 'medkit' ? SUPPLY_VALUES.MEDKIT_REVIVE : SUPPLY_VALUES.BANDAGE_REVIVE;
        downedMate.downed = false;
        downedMate.hp = reviveHp;
        p.inventory[p.activeSlot] = null;
        soundEngine.playPickup('heal');
        this.showToast(p, `REVIVED ${downedMate.label} (+${reviveHp} HP)`);
        this.showToast(downedMate, `REVIVED BY ${p.label} (${reviveHp} HP)`);
        return;
      }

      if (p.hp >= MAX_PLAYER_HP) {
        this.showToast(p, 'HP ALREADY 100');
        return;
      }
      const healAmount = item === 'medkit' ? SUPPLY_VALUES.MEDKIT_HEAL : SUPPLY_VALUES.BANDAGE_HEAL;
      const prevHp = p.hp;
      p.hp = Math.min(MAX_PLAYER_HP, p.hp + healAmount);
      p.inventory[p.activeSlot] = null;
      soundEngine.playPickup('heal');
      this.showToast(p, `+${p.hp - prevHp} HP HEALED`);
      return;
    }

    if (item === 'battery') {
      if (p.flashlightCharge >= MAX_FLASHLIGHT_CHARGE) {
        this.showToast(p, 'CHARGE AT MAX');
        return;
      }
      p.flashlightCharge = Math.min(
        MAX_FLASHLIGHT_CHARGE,
        p.flashlightCharge + SUPPLY_VALUES.BATTERY_CHARGE
      );
      p.inventory[p.activeSlot] = null;
      soundEngine.playPickup('battery');
      this.showToast(p, `BATTERY +50% (${Math.round(p.flashlightCharge)}%)`);
      return;
    }

    if (item === 'shared_ammo') {
      for (const pl of this.players) {
        pl.reserveAmmo += SUPPLY_VALUES.SHARED_AMMO_BULLETS;
        if (pl.id !== p.id) {
          this.showToast(pl, `+${SUPPLY_VALUES.SHARED_AMMO_BULLETS} SHARED AMMO FROM ${p.label}`);
        }
      }
      p.inventory[p.activeSlot] = null;
      soundEngine.playPickup('ammo');
      this.showToast(p, `ALL PLAYERS +${SUPPLY_VALUES.SHARED_AMMO_BULLETS} AMMO`);
      return;
    }

    if (item === 'ammo_pickup') {
      p.reserveAmmo += SUPPLY_VALUES.AMMO_PICKUP_BULLETS;
      p.inventory[p.activeSlot] = null;
      soundEngine.playPickup('ammo');
      this.showToast(p, `+${SUPPLY_VALUES.AMMO_PICKUP_BULLETS} BULLETS`);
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

  private updatePlayerInteraction(p: PlayerEntity, interactPressed: boolean): void {
    p.prompt = null;
    if (p.downed || p.escaped) return;

    const hintKey = PLAYER_CONTROL_HINTS[p.id]?.interact ?? 'E';

    // 1. Check downed teammate revival
    const downedMate = this.findNearestDownedTeammate(p, 2.5);
    if (downedMate) {
      const hasMed = p.inventory.includes('medkit');
      const hasBand = p.inventory.includes('bandage');
      if (hasMed || hasBand) {
        const useType: SupplyType = hasMed ? 'medkit' : 'bandage';
        const revHp = useType === 'medkit' ? SUPPLY_VALUES.MEDKIT_REVIVE : SUPPLY_VALUES.BANDAGE_REVIVE;
        p.prompt = `[${hintKey}] REVIVE ${downedMate.label} (${SUPPLY_META[useType].label} +${revHp} HP)`;
        if (interactPressed) {
          const slotIdx = p.inventory.indexOf(useType);
          p.inventory[slotIdx] = null;
          downedMate.downed = false;
          downedMate.hp = revHp;
          soundEngine.playPickup('heal');
          this.showToast(p, `REVIVED ${downedMate.label}`);
          this.showToast(downedMate, `REVIVED (+${revHp} HP)`);
        }
        return;
      } else {
        p.prompt = `${downedMate.label} DOWNED — NEED BANDAGE OR MEDKIT`;
      }
    }

    // 2. Check open-world supplies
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

    // 3. Check searchable drawers
    for (const dr of this.world.drawers) {
      const d = Math.hypot(dr.position.x - p.x, dr.position.z - p.z);
      if (d > 2.3) continue;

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
            this.showToast(p, 'DRAWER EMPTY');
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
      }
    }

    // 4. Check Exit Airlock status prompt when nearby
    const doorPos = cellToWorld(18.5, 4);
    const doorDist = Math.hypot(doorPos.x - p.x, doorPos.z - p.z);
    if (!this.exitUnlocked && doorDist < 3.8) {
      const rem = Math.max(0, this.keysRequired - this.keysDefeated);
      p.prompt = `AIRLOCK LOCKED — DEFEAT ${rem} MORE KEY${rem === 1 ? '' : 'S'}`;
    } else if (this.exitUnlocked && doorDist < 4.5 && !isExitZone(p.x, p.z)) {
      p.prompt = 'AIRLOCK OPEN — ENTER EXTRACTION BAY';
    }
  }

  private pollGamepad(playerIdx: number): {
    moveX: number;
    moveY: number;
    turnX: number;
    fire: boolean;
    fireJust: boolean;
    interact: boolean;
    flash: boolean;
    reload: boolean;
    cycleWeapon: boolean;
    cycleSlot: boolean;
    useItem: boolean;
  } | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads[playerIdx];
    if (!pad || !pad.connected) return null;

    const p = this.players[playerIdx];
    const prev = p?.prevGamepadButtons ?? [];
    const just = (idx: number) => Boolean(pad.buttons[idx]?.pressed && !prev[idx]);
    const deadzone = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);

    const res = {
      moveX: deadzone(pad.axes[0] || 0),
      moveY: deadzone(pad.axes[1] || 0),
      turnX: deadzone(pad.axes[2] || 0),
      fire: Boolean(pad.buttons[7]?.pressed || pad.buttons[0]?.pressed),
      fireJust: just(7) || just(0),
      interact: just(2), // X / Square
      flash: just(3), // Y / Triangle
      reload: just(1), // B / Circle
      cycleWeapon: just(5), // RB
      cycleSlot: just(4), // LB
      useItem: just(12) || just(6), // D-pad Up or LT
    };

    if (p) {
      p.prevGamepadButtons = pad.buttons.map((b) => b.pressed);
    }
    return res;
  }

  private updatePlayers(dt: number): void {
    for (const p of this.players) {
      if (p.toastTimer > 0) {
        p.toastTimer -= dt;
        if (p.toastTimer <= 0) p.toast = null;
      }
      if (p.damageFlash > 0) p.damageFlash = Math.max(0, p.damageFlash - dt * 2.2);
      if (p.hitmarker > 0) p.hitmarker = Math.max(0, p.hitmarker - dt);
      if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer -= dt;
      p.recoilOffset = THREE.MathUtils.damp(p.recoilOffset, 0, 14, dt);

      const gp = this.pollGamepad(p.id);

      // Reload timer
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
        // Movement & Turning
        const turnSpeed = 2.35 * this.settings.turnSpeed;
        let turnInput = 0;
        if (this.isActionHeld(p.id, 'turnLeft')) turnInput += 1;
        if (this.isActionHeld(p.id, 'turnRight')) turnInput -= 1;
        if (gp) turnInput -= gp.turnX * 1.15;
        p.yaw += turnInput * turnSpeed * dt;

        // 1P optional Arrow-key pitch/turn fallback if someone uses Arrows in 1P
        if (this.playerCount === 1) {
          if (this.heldKeys.has('ArrowLeft')) p.yaw += turnSpeed * dt;
          if (this.heldKeys.has('ArrowRight')) p.yaw -= turnSpeed * dt;
          if (this.heldKeys.has('ArrowUp')) p.pitch = Math.min(1.0, p.pitch + 1.5 * dt);
          if (this.heldKeys.has('ArrowDown')) p.pitch = Math.max(-1.0, p.pitch - 1.5 * dt);
        }

        let moveForward = 0;
        let moveRight = 0;
        if (this.isActionHeld(p.id, 'forward')) moveForward += 1;
        if (this.isActionHeld(p.id, 'backward')) moveForward -= 1;
        if (this.isActionHeld(p.id, 'right')) moveRight += 1;
        if (this.isActionHeld(p.id, 'left')) moveRight -= 1;
        if (gp) {
          moveForward -= gp.moveY;
          moveRight += gp.moveX;
        }

        const len = Math.hypot(moveForward, moveRight);
        if (len > 0.01) {
          const normF = moveForward / Math.max(1, len);
          const normR = moveRight / Math.max(1, len);
          const speed = 5.15;
          const sinY = Math.sin(p.yaw);
          const cosY = Math.cos(p.yaw);
          const dx = (-sinY * normF + cosY * normR) * speed * dt;
          const dz = (-cosY * normF - sinY * normR) * speed * dt;

          const resolved = resolveCircleGridCollision(
            p.x + dx,
            p.z + dz,
            0.42,
            this.exitUnlocked
          );
          p.x = resolved.x;
          p.z = resolved.z;
          p.bobPhase += dt * 9.5;
        }

        // Flashlight drain & flicker
        if (p.flashlightOn) {
          p.flashlightCharge = Math.max(0, p.flashlightCharge - FLASHLIGHT_DRAIN_PER_SEC * dt);
          if (p.flashlightCharge <= 0) {
            p.flashlightOn = false;
            soundEngine.playFlashlightClick(false);
            this.showToast(p, 'FLASHLIGHT DEPLETED');
          }
        }

        // Actions
        if (this.isActionJustPressed(p.id, 'flashlight') || gp?.flash) {
          this.toggleFlashlight(p);
        }
        if (this.isActionJustPressed(p.id, 'reload') || gp?.reload) {
          this.startReload(p);
        }
        if (this.isActionJustPressed(p.id, 'cycleWeapon') || gp?.cycleWeapon) {
          this.cycleWeapon(p, 1);
        }
        if (this.isActionJustPressed(p.id, 'cycleSlot') || gp?.cycleSlot) {
          p.activeSlot = (p.activeSlot + 1) % 3;
        }
        if (this.isActionJustPressed(p.id, 'useItem') || gp?.useItem) {
          this.useInventorySlot(p);
        }

        const interactPressed = this.isActionJustPressed(p.id, 'interact') || Boolean(gp?.interact);
        this.updatePlayerInteraction(p, interactPressed);

        // Weapon firing
        const spec = WEAPON_SPECS[p.weapon];
        const fireHeld =
          this.isActionHeld(p.id, 'fire') ||
          (this.playerCount === 1 && this.mouseFireHeld) ||
          Boolean(gp?.fire);
        const fireJust =
          this.isActionJustPressed(p.id, 'fire') ||
          (this.playerCount === 1 && this.mouseFireJustPressed) ||
          Boolean(gp?.fireJust);

        if (spec.automatic ? fireHeld : fireJust) {
          this.fireWeapon(p);
        }

        // Check Extraction Exit Zone
        if (this.exitUnlocked && isExitZone(p.x, p.z)) {
          p.escaped = true;
          this.showToast(p, 'EXTRACTED!');
        }
      } else {
        p.prompt = p.downed ? 'DOWNED — TEAMMATE CAN REVIVE WITH BANDAGE OR MEDKIT' : 'EXTRACTED';
      }

      // Sync Camera, Flashlight, Bounce Light & Avatar Transforms
      const bobY = p.downed ? 0.52 : 1.62 + Math.sin(p.bobPhase) * 0.032;
      p.camera.position.set(p.x, bobY, p.z);
      const shake = p.damageFlash * 0.05;
      p.camera.rotation.order = 'YXZ';
      p.camera.rotation.y = p.yaw + (shake > 0 ? (Math.random() - 0.5) * shake : 0);
      p.camera.rotation.x = p.downed ? -0.35 : p.pitch + p.recoilOffset * 0.45;
      p.camera.rotation.z = p.downed ? 0.42 : 0;

      // Viewmodel recoil & reload tilt
      const reloadDrop = p.reloading ? Math.sin((p.reloadTimer / WEAPON_SPECS[p.weapon].reloadTime) * Math.PI) * 0.16 : 0;
      p.viewmodelRoot.position.set(
        0.22,
        -0.2 - reloadDrop + Math.sin(p.bobPhase * 0.5) * 0.008,
        -0.32 + p.recoilOffset * 0.45
      );
      p.viewmodelRoot.rotation.x = p.recoilOffset * 1.4 - reloadDrop * 2.2;
      const activeVm = p.viewmodels[p.weapon];
      activeVm.muzzleFlash.visible = p.muzzleFlashTimer > 0;
      activeVm.muzzleFlash.rotation.z += 0.8;

      // Flashlight orientation & wall-occlusion bounce
      if (p.flashlightOn && !p.downed && !p.escaped) {
        const lowFlicker =
          p.flashlightCharge < 15 && Math.sin(this.elapsedSeconds * 31 + p.id) > 0.72 ? 0.25 : 1.0;
        p.flashlight.intensity = 20.0 * lowFlicker;
        p.flashlight.position.copy(p.camera.position);

        _euler.set(p.pitch, p.yaw, 0, 'YXZ');
        _dir.set(0, 0, -1).applyEuler(_euler).normalize();
        p.flashlightTarget.position.copy(p.camera.position).addScaledVector(_dir, 10);

        // Raycast against walls so wall blocks visibility distance & places realistic bounce
        _raycaster.set(p.camera.position, _dir);
        _raycaster.near = 0.2;
        _raycaster.far = 25;
        const wallHit = _raycaster.intersectObjects(this.world.wallMeshes, false);
        if (wallHit.length > 0) {
          const hitDist = Math.max(0.4, wallHit[0].distance - 0.35);
          p.bounceLight.position.copy(p.camera.position).addScaledVector(_dir, hitDist);
          p.bounceLight.intensity = 2.6 * lowFlicker * Math.max(0.25, 1 - hitDist / 24);
          p.flashlight.distance = Math.min(26, wallHit[0].distance + 1.2);
        } else {
          p.bounceLight.position.copy(p.camera.position).addScaledVector(_dir, 14);
          p.bounceLight.intensity = 0.8 * lowFlicker;
          p.flashlight.distance = 26;
        }
      } else {
        p.flashlight.intensity = 0;
        p.bounceLight.intensity = 0;
      }

      // Sync teammate avatar
      p.avatar.group.position.set(p.x, p.downed ? -0.45 : 0, p.z);
      p.avatar.group.rotation.y = p.yaw;
      p.avatar.group.rotation.z = p.downed ? Math.PI * 0.44 : 0;
      p.avatar.headGroup.rotation.x = p.pitch;
    }
  }

  private updateKeys(dt: number): void {
    const livingPlayers = this.players.filter((pl) => !pl.downed && !pl.escaped);

    for (const k of this.keys) {
      k.bobPhase += dt * 4.2;
      if (k.attackCooldown > 0) k.attackCooldown -= dt;
      if (k.alertCooldown > 0) k.alertCooldown -= dt;
      if (k.hitFlashTimer > 0) k.hitFlashTimer -= dt;

      // Hit freeze / slow recovery
      if (k.freezeTimer > 0) {
        k.freezeTimer -= dt;
        k.rig.bowGroup.rotation.z = Math.sin(this.elapsedSeconds * 45) * 0.14;
        k.rig.eyeMat.emissive.setHex(0x38bdf8);
        k.rig.whiteMat.emissive.setHex(k.hitFlashTimer > 0 ? 0xffffff : 0x0ea5e9);
        k.rig.whiteMat.emissiveIntensity = k.hitFlashTimer > 0 ? 1.4 : 0.35;
        continue;
      }

      const speedMult = k.slowTimer > 0 ? 0.32 : 1.0;
      if (k.slowTimer > 0) {
        k.slowTimer -= dt;
        k.rig.eyeMat.emissive.setHex(0x38bdf8);
        k.rig.whiteMat.emissive.setHex(0x000000);
      } else {
        k.rig.eyeMat.emissive.setHex(k.state === 'roam' ? 0xffffff : 0xff2e2e);
        k.rig.whiteMat.emissive.setHex(0x000000);
      }
      k.rig.bowGroup.rotation.z = Math.sin(k.bobPhase * 0.7) * 0.08;

      // Detection check against living players
      let spottedPlayer: PlayerEntity | null = null;
      let spottedDist = Infinity;

      for (const pl of livingPlayers) {
        const dist = Math.hypot(pl.x - k.x, pl.z - k.z);
        const detectRange = pl.flashlightOn ? 21 : 13.5;
        if (dist < detectRange && dist < spottedDist) {
          if (hasLineOfSight(k.x, k.z, pl.x, pl.z, this.exitUnlocked)) {
            spottedDist = dist;
            spottedPlayer = pl;
          }
        }
      }

      if (spottedPlayer) {
        if (k.state === 'roam' && k.alertCooldown <= 0) {
          soundEngine.playKeyAlert();
          k.alertCooldown = 4.5;
        }
        k.state = 'chase';
        k.targetPlayerId = spottedPlayer.id;
        k.memoryTimer = 5.5;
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

      // Windup & Attack state
      if (k.state === 'windup') {
        k.windupTimer -= dt;
        k.rig.leftArm.rotation.x = -1.6;
        k.rig.rightArm.rotation.x = -1.6;
        if (k.windupTimer <= 0) {
          if (targetPlayer) {
            const d = Math.hypot(targetPlayer.x - k.x, targetPlayer.z - k.z);
            if (d < 2.15) {
              this.damagePlayer(targetPlayer, 18);
            }
          }
          k.attackCooldown = 1.15;
          k.state = targetPlayer ? 'chase' : 'roam';
        }
        continue;
      }

      let moveTargetX = k.x;
      let moveTargetZ = k.z;
      let moveSpeed = 2.05 * speedMult;

      if (k.state === 'chase' && targetPlayer) {
        const dToTarget = Math.hypot(targetPlayer.x - k.x, targetPlayer.z - k.z);
        if (dToTarget < 1.55 && k.attackCooldown <= 0) {
          k.state = 'windup';
          k.windupTimer = 0.38;
          continue;
        }
        moveSpeed = 3.55 * speedMult;
        if (hasLineOfSight(k.x, k.z, targetPlayer.x, targetPlayer.z, this.exitUnlocked)) {
          moveTargetX = targetPlayer.x;
          moveTargetZ = targetPlayer.z;
        } else {
          const nextStep = findNextPathTarget(k.x, k.z, targetPlayer.x, targetPlayer.z, this.exitUnlocked);
          moveTargetX = nextStep.x;
          moveTargetZ = nextStep.z;
        }
      } else {
        // Roaming patrol
        const patrolPos = cellToWorld(k.patrolCell.col, k.patrolCell.row);
        if (Math.hypot(patrolPos.x - k.x, patrolPos.z - k.z) < 1.4) {
          k.patrolCell = KEY_SPAWN_CELLS[Math.floor(Math.random() * KEY_SPAWN_CELLS.length)];
        }
        const nextStep = findNextPathTarget(k.x, k.z, patrolPos.x, patrolPos.z, this.exitUnlocked);
        moveTargetX = nextStep.x;
        moveTargetZ = nextStep.z;
      }

      const dx = moveTargetX - k.x;
      const dz = moveTargetZ - k.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05) {
        const vx = (dx / dist) * moveSpeed * dt;
        const vz = (dz / dist) * moveSpeed * dt;
        const resolved = resolveCircleGridCollision(k.x + vx, k.z + vz, 0.42, this.exitUnlocked);
        k.x = resolved.x;
        k.z = resolved.z;

        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - k.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        k.yaw += diff * Math.min(1, dt * 8);
      }

      k.rig.group.position.set(k.x, 0, k.z);
      k.rig.group.rotation.y = k.yaw;
      k.rig.coreGroup.position.y = 0.25 + Math.sin(k.bobPhase) * 0.08;
      const swing = Math.sin(k.bobPhase * 1.4) * (k.state === 'chase' ? 0.55 : 0.2);
      k.rig.leftArm.rotation.x = swing;
      k.rig.rightArm.rotation.x = -swing;
    }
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

    // Victory if all non-downed players have escaped (and at least 1 escaped)
    if (escaped.length > 0 && standing.length === 0) {
      this.phase = 'victory';
      this.releasePointerLock();
      soundEngine.playOutcome(true);
      this.emitHud();
      return;
    }

    // Game Over if no standing players and nobody escaped
    if (standing.length === 0 && escaped.length === 0) {
      this.phase = 'gameover';
      this.releasePointerLock();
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
    // 3 or 4 players: 2x2 grid (WebGL Y=0 is bottom!)
    const hw = Math.floor(totalW / 2);
    const hh = Math.floor(totalH / 2);
    const rects = [
      { x: 0, y: hh, w: hw, h: totalH - hh, leftPct: 0, topPct: 0, widthPct: 50, heightPct: 50 }, // Top-Left P1
      { x: hw, y: hh, w: totalW - hw, h: totalH - hh, leftPct: 50, topPct: 0, widthPct: 50, heightPct: 50 }, // Top-Right P2
      { x: 0, y: 0, w: hw, h: hh, leftPct: 0, topPct: 50, widthPct: 50, heightPct: 50 }, // Bottom-Left P3
    ];
    if (count === 4) {
      rects.push({ x: hw, y: 0, w: totalW - hw, h: hh, leftPct: 50, topPct: 50, widthPct: 50, heightPct: 50 }); // Bottom-Right P4
    }
    return rects;
  }

  private renderScene(): void {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;

    if (this.phase === 'menu' || this.players.length === 0) {
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      this.renderer.render(this.scene, this.menuCamera);
      return;
    }

    const viewports = this.getViewportRects(this.playerCount, w, h);
    this.renderer.setScissorTest(true);

    // Clear whole screen first (important for 3P 4th quadrant)
    this.renderer.setScissor(0, 0, w, h);
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.clear();

    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[i];
      const vp = viewports[i];
      p.camera.aspect = vp.w / Math.max(1, vp.h);
      p.camera.updateProjectionMatrix();

      // Show only this player's viewmodel and hide their own 3rd-person avatar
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

    const playerSnapshots: PlayerHudSnapshot[] = this.players.map((p, idx) => ({
      id: p.id,
      label: p.label,
      color: p.color,
      hp: Math.ceil(p.hp),
      maxHp: MAX_PLAYER_HP,
      downed: p.downed,
      escaped: p.escaped,
      flashlightOn: p.flashlightOn,
      flashlightCharge: Math.round(p.flashlightCharge),
      weapon: p.weapon,
      magAmmo: { ...p.magAmmo },
      reserveAmmo: p.reserveAmmo,
      reloading: p.reloading,
      reloadProgress: p.reloading
        ? 1 - p.reloadTimer / WEAPON_SPECS[p.weapon].reloadTime
        : 0,
      inventory: [...p.inventory],
      activeSlot: p.activeSlot,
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
    }));

    const exitPos = cellToWorld(18.5, 1.5);

    this.onHudUpdate({
      phase: this.phase,
      playerCount: this.playerCount,
      keysDefeated: this.keysDefeated,
      keysRequired: this.keysRequired,
      exitUnlocked: this.exitUnlocked,
      elapsedSeconds: this.elapsedSeconds,
      pointerLocked: this.pointerLocked,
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

    if (this.phase === 'menu') {
      this.elapsedSeconds += dt;
      const bridgeCenter = cellToWorld(3.5, 2.5);
      this.menuCamera.position.x = bridgeCenter.x + Math.sin(this.elapsedSeconds * 0.22) * 2.2;
      this.menuCamera.position.z = bridgeCenter.z + Math.cos(this.elapsedSeconds * 0.16) * 1.4;
      this.menuCamera.lookAt(bridgeCenter.x + 2, 1.5, bridgeCenter.z - 22);
      this.world.update(dt, this.elapsedSeconds, false);
      for (const k of this.keys) {
        k.bobPhase += dt * 3;
        k.rig.coreGroup.position.y = 0.25 + Math.sin(k.bobPhase) * 0.08;
        k.rig.group.rotation.y = Math.sin(this.elapsedSeconds * 0.4 + k.id) * 0.5;
      }
    } else if (this.phase === 'playing') {
      this.elapsedSeconds += dt;
      this.world.update(dt, this.elapsedSeconds, this.exitUnlocked);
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

    this.justPressedKeys.clear();
    this.mouseFireJustPressed = false;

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
    this.unbindEvents();
    this.clearDynamicEntities();
    this.textures.dispose();
    this.sharedParticleMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
