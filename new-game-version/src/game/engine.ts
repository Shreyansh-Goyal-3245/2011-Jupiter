import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { AudioListenerPose, SpatialKeyPose, soundEngine } from './audio';
import { DynamicInputManager, PLAYER_SLOT_COLORS, PlayerInputFrame } from './inputManager';
import {
  CELL_SIZE,
  EXIT_DOOR_CENTER_CELL,
  EXIT_PAD_CENTER_CELL,
  KEY_SPAWN_CELLS,
  PLAYER_SPAWNS,
  cellToWorld,
  findNextPathTarget,
  getSectorName,
  hasLineOfSight,
  isExitZone,
  isWallCell,
  raycastGridDistance,
  resolveCircleGridCollision,
  worldToCell,
} from './mapData';
import {
  FlashlightViewmodelRig,
  KeyEnemyRig,
  PlayerAvatarRig,
  WeaponViewmodelRig,
  createConsumableViewmodel,
  createEscapeKeyViewmodel,
  createFlashlightViewmodel,
  createKeyEnemyModel,
  createPlayerAvatar,
  createSupplyPickupModel,
  createWeaponViewmodel,
} from './models';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import { getMissionLabelForSave, upsertOfflineSave } from './saveSystem';
import {
  ActivePuzzleSession,
  DEFAULT_SETTINGS,
  FLASHLIGHT_DRAIN_PER_SEC,
  GRAPHICS_PRESETS,
  GameHudSnapshot,
  GamePhase,
  GameSettings,
  GraphicsPresetConfig,
  INITIAL_FLASHLIGHT_CHARGE,
  INVENTORY_SLOT_COUNT,
  InputDeviceType,
  InventorySlotItem,
  JoinedDeviceSlot,
  KEY_MAX_HP,
  LanGameAction,
  LanPlayerInfo,
  MAX_FLASHLIGHT_CHARGE,
  MAX_ITEM_STACK,
  MAX_PLAYER_HP,
  MISSION_SEQUENCE,
  MenuNavEvent,
  MinimapSnapshot,
  MissionId,
  NetKeyPose,
  NetMatchState,
  NetPlayerPose,
  OfflineSaveRecord,
  PlayerCount,
  PlayerHudSnapshot,
  REQUIRED_KEYS_BY_PLAYERS,
  SUPPLY_META,
  SUPPLY_VALUES,
  SavedGameData,
  SavedPlayerSlotState,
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

const PARTICLE_POOL_SIZE = 16;
const PARTICLE_POINTS = 20;

interface PooledParticleBurst {
  mesh: THREE.Points;
  mat: THREE.PointsMaterial;
  positions: Float32Array;
  velocities: Float32Array;
  activeCount: number;
  life: number;
  maxLife: number;
  active: boolean;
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
  escapeRank: number | null;
  escapeTime: number | null;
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
  activeSlot: number; // 0..2
  prompt: string | null;
  toast: string | null;
  toastTimer: number;
  damageFlash: number;
  hitmarker: number;
  recoilOffset: number;
  muzzleFlashTimer: number;
  swayX: number;
  swayY: number;
  equipAnim: number;
  slideKick: number;
  bobPhase: number;
  footstepAccum: number;
  kills: number;
  isRemote: boolean;
  remoteTargetX: number;
  remoteTargetY: number;
  remoteTargetZ: number;
  remoteTargetYaw: number;
  remoteTargetPitch: number;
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
  escapeKeyViewmodel: THREE.Group;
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
  stridePhaseStep: number;
  chaseRoarTimer: number;
  pathTargetX: number;
  pathTargetZ: number;
  pathCooldown: number;
}

export interface LanEngineCallbacks {
  onHostMatchState?: (state: NetMatchState) => void;
  onClientPose?: (pose: NetPlayerPose) => void;
  onClientAction?: (action: LanGameAction) => void;
}

export class JupiterGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private fog: THREE.FogExp2;
  private isSoftwareGl: boolean;
  private currentTextureScale: number;
  private bloomComposer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private renderPass: RenderPass | null = null;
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

  // 3-Mission Cooperative State & Escape Phase
  private currentMissionIdx = 0; // 0, 1, 2 -> 3 means all complete
  private escapePhase = false;
  private escapeKeyClaimedWorld = false;
  private escapeKeyDrawerId: string | null = null;
  private missionBannerText: string | null = null;
  private missionBannerTimer = 0;
  private wireMatched = [false, false, false, false, false];
  private wireRightOrder = [2, 4, 0, 3, 1];
  private wireStrippedMask = [1, 2, 4];
  private commsBands = [16, 84, 32, 68];
  private commsTargets = [72, 26, 64, 42];
  private commsLocked = [false, false, false, false];
  private exitValves = [false, false, false, false, false, false];
  private exitValvePressures = [240, 600, 120, 480, 720, 360];
  private puzzleAlert: string | null = null;
  private puzzleAlertSeq = 0;
  private activePuzzlePlayerId: number | null = null;
  private escapeOrder: number[] = [];

  private players: PlayerEntity[] = [];
  private activeSlotIndices: number[] | null = null;
  private keys: KeyEnemyEntity[] = [];
  private nextKeyId = 1;
  private particlePool: PooledParticleBurst[] = [];

  // LAN Network Multiplayer State
  private lanMode: 'none' | 'host' | 'client' = 'none';
  private lanRoomId: string | null = null;
  private lanLocalSlotIndex = 0;
  private lanHostUsername: string | null = null;
  private lanCallbacks: LanEngineCallbacks = {};
  private netSyncTimer = 0;

  // Offline & Online Save Preservation State
  private currentSaveId: string | null = null;
  private currentSaveName = '1P Sector Run';
  private autosaveTimer = 0;
  private dormantOfflineSlots: SavedPlayerSlotState[] = [];
  private dormantOnlineSlots: NetPlayerPose[] = [];

  // Telemetry
  private frameId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private fpsAccumTime = 0;
  private fpsAccumFrames = 0;
  private measuredFps = 60;
  private measuredFrameMs = 16.7;

  private onHudUpdate: (snapshot: GameHudSnapshot) => void;
  private disposed = false;
  private unsubInputChange: (() => void) | null = null;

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
      antialias: !this.isSoftwareGl && this.settings.graphicsPreset !== 'low',
      powerPreference: 'high-performance',
    });
    const initPreset = GRAPHICS_PRESETS[this.settings.graphicsPreset] ?? GRAPHICS_PRESETS.medium;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.settings.brightness * initPreset.toneExposure;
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

    // 4. Scene, RoomEnvironment & Horror Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020306);
    this.fog = new THREE.FogExp2(0x020306, 0.068);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = initPreset.envMapIntensity;
    pmrem.dispose();

    // 5. Textures & New 40x40 10-Sector Ship World
    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.currentTextureScale = initPreset.textureScale;
    this.textures = createProceduralTextures(maxAniso, this.currentTextureScale);
    this.world = buildSpaceshipWorld(this.textures, this.isSoftwareGl, initPreset);
    this.scene.add(this.world.root);

    // 6. Pooled Particle Bursts (zero GC during gunfire & kills)
    this.initParticlePool();

    // 7. Apply Initial Graphics Preset
    this.applyGraphicsSettings();

    // 8. Menu Atmospheric Camera overlooking Central Operations Bridge & Jupiter viewport
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.menuCamera = new THREE.PerspectiveCamera(68, w / Math.max(1, h), 0.1, 190);
    const bridgePos = cellToWorld(21.5, 4.0);
    this.menuCamera.position.set(bridgePos.x, 1.72, bridgePos.z);

    // Menu decorative Keys patrolling Central Ops Overlook
    this.spawnKeyAt(cellToWorld(17, 2), 'roam', null);
    this.spawnKeyAt(cellToWorld(22, 4), 'roam', null);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.menuCamera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('mousedown', this.handleCanvasClick);

    this.lastTime = performance.now();
    this.emitHud();
    this.scheduleNextFrame();
  }

  private initParticlePool(): void {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const positions = new Float32Array(PARTICLE_POINTS * 3);
      const velocities = new Float32Array(PARTICLE_POINTS * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.09,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      });
      const mesh = new THREE.Points(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.particlePool.push({
        mesh,
        mat,
        positions,
        velocities,
        activeCount: 0,
        life: 0,
        maxLife: 0.4,
        active: false,
      });
    }
  }

  private applyGraphicsSettings(): void {
    const presetCfg = GRAPHICS_PRESETS[this.settings.graphicsPreset] ?? GRAPHICS_PRESETS.medium;
    const dpr = window.devicePixelRatio || 1;
    const effectiveRatio = this.isSoftwareGl
      ? 1
      : Math.max(0.5, Math.min(presetCfg.maxDpr, dpr * this.settings.resolutionScale));
    this.renderer.setPixelRatio(effectiveRatio);

    // Re-apply draw size so the scaled pixelRatio actually shrinks the render target
    // on low/medium presets (faster on old phones & laptops).
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);

    if (Math.abs(presetCfg.textureScale - this.currentTextureScale) > 0.01) {
      this.currentTextureScale = presetCfg.textureScale;
      const oldTextures = this.textures;
      const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      this.textures = createProceduralTextures(maxAniso, this.currentTextureScale);
      this.world.rebuildTextures(this.textures);
      oldTextures.dispose();
    }

    const shadowsOn = !this.isSoftwareGl && this.settings.shadowsEnabled;
    this.renderer.shadowMap.enabled = shadowsOn;
    for (const p of this.players) {
      p.flashlight.castShadow = shadowsOn;
      if (p.flashlight.shadow.mapSize.width !== presetCfg.shadowSize) {
        p.flashlight.shadow.mapSize.set(presetCfg.shadowSize, presetCfg.shadowSize);
        if (p.flashlight.shadow.map) {
          p.flashlight.shadow.map.dispose();
          p.flashlight.shadow.map = null;
        }
      }
      p.camera.far = Math.max(60, this.settings.renderDistance + 25);
      p.camera.fov = p.aiming ? Math.max(48, this.settings.fov - 12) : this.settings.fov;
      p.camera.updateProjectionMatrix();
    }

    for (const k of this.keys) {
      if (k.rig.lod.levels.length >= 3) {
        k.rig.lod.levels[1].distance = 13 * presetCfg.lodScale;
        k.rig.lod.levels[2].distance = 27 * presetCfg.lodScale;
      }
    }

    const baseFogDensity = Math.max(0.028, Math.min(0.088, 3.6 / Math.max(28, this.settings.renderDistance)));
    this.fog.density = baseFogDensity;
    this.fog.color.setHex(this.escapePhase ? 0x100305 : 0x020306);
    (this.scene.background as THREE.Color).setHex(this.escapePhase ? 0x0b0204 : 0x020306);
    this.world.setEffectsLevel(this.settings.effectsLevel);

    // Tone-mapping exposure & env reflection strength per preset (fixes over-brightness on HIGH)
    this.renderer.toneMappingExposure = this.settings.brightness * presetCfg.toneExposure;
    if (this.scene.environment) {
      this.scene.environmentIntensity = presetCfg.envMapIntensity;
    }

    // Bloom post-processing (scaled by preset: LOW = off, MEDIUM = mild, HIGH = strong)
    if (presetCfg.bloomStrength > 0) {
      this.setupBloomComposer(w, h, presetCfg);
    } else if (this.bloomComposer) {
      this.disposeBloomComposer();
    }
  }

  private setupBloomComposer(w: number, h: number, presetCfg: GraphicsPresetConfig): void {
    if (this.bloomComposer) {
      this.disposeBloomComposer();
    }
    this.renderPass = new RenderPass(this.scene, this.players.length ? this.players[0].camera : this.menuCamera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      presetCfg.bloomStrength,   // strength
      0.32,                      // radius
      1.15                       // threshold (blooms true bright sources only)
    );
    this.bloomComposer = new EffectComposer(this.renderer);
    this.bloomComposer.addPass(this.renderPass);
    this.bloomComposer.addPass(this.bloomPass);
    this.bloomComposer.addPass(new OutputPass());
  }

  private disposeBloomComposer(): void {
    if (this.bloomComposer) {
      this.bloomComposer.dispose();
      this.bloomComposer = null;
    }
    this.bloomPass = null;
    this.renderPass = null;
  }

  public setLanCallbacks(cbs: LanEngineCallbacks): void {
    this.lanCallbacks = cbs;
  }

  public getInputManager(): DynamicInputManager {
    return this.inputManager;
  }

  public onMenuNav(cb: (ev: MenuNavEvent) => void): () => void {
    return this.inputManager.onMenuNav(cb);
  }

  public onDevicePing(cb: (deviceId: string) => void): () => void {
    return this.inputManager.onDevicePing(cb);
  }

  public setAllowJoining(allow: boolean): void {
    this.inputManager.setAllowJoining(allow);
  }

  public rejoinPrimaryInput(mode: 'keyboard_mouse' | 'touch'): void {
    this.inputManager.rejoinPrimaryInput(mode);
  }

  public removePlayerSlot(slotIndex: number): void {
    this.inputManager.removeSlot(slotIndex);
    this.emitHud();
  }

  public resetPlayerSlots(): void {
    this.inputManager.resetAllSlots();
    this.emitHud();
  }

  private getSlotForPlayer(playerId: number): JoinedDeviceSlot | undefined {
    const joinedSlots = this.inputManager.getJoinedSlots();
    if (this.lanMode !== 'none') {
      if (this.activeSlotIndices && this.activeSlotIndices.length > 0) {
        const mapped = this.activeSlotIndices[0];
        return joinedSlots.find((s) => s.slotIndex === mapped) ?? joinedSlots[0];
      }
      return joinedSlots[0];
    }
    if (this.activeSlotIndices) {
      const mappedIdx = this.activeSlotIndices[playerId];
      if (mappedIdx === undefined) return undefined;
      return joinedSlots.find((s) => s.slotIndex === mappedIdx);
    }
    return joinedSlots[playerId];
  }

  private handleInputDeviceChange(): void {
    this.emitHud();
  }

  private getPuzzleDeviceSlotIndex(): number | null {
    if (this.phase !== 'playing' || this.activePuzzlePlayerId === null) return null;
    const lookupId = this.lanMode !== 'none' ? 0 : this.activePuzzlePlayerId;
    return this.getSlotForPlayer(lookupId)?.slotIndex ?? null;
  }

  private isKbMouseDoingPuzzle(): boolean {
    const slotIdx = this.getPuzzleDeviceSlotIndex();
    if (slotIdx === null) return false;
    const slot = this.inputManager.getJoinedSlots().find((s) => s.slotIndex === slotIdx);
    return slot?.deviceType === 'keyboard_mouse';
  }

  private handleCanvasClick = (): void => {
    soundEngine.unlock();
    if (this.phase === 'playing' && !this.isKbMouseDoingPuzzle()) {
      const hasKbPlayer = this.players.some(
        (p) => !p.isRemote && this.getSlotForPlayer(p.id)?.deviceType === 'keyboard_mouse'
      );
      if (hasKbPlayer && !this.inputManager.isPointerLocked()) {
        this.inputManager.requestPointerLock();
      }
    }
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    if (this.bloomComposer) this.bloomComposer.setSize(w, h);
    this.menuCamera.aspect = w / Math.max(1, h);
    this.menuCamera.updateProjectionMatrix();
    this.applyGraphicsSettings();
    this.emitHud();
  };

  public requestPointerLock(): void {
    if (this.isKbMouseDoingPuzzle()) return;
    this.inputManager.requestPointerLock();
  }

  public releasePointerLock(): void {
    this.inputManager.releasePointerLock();
  }

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next, keybinds: { ...next.keybinds } };
    this.inputManager.setSettings(this.settings);
    soundEngine.setVolumes(next.masterVolume, next.ambienceVolume);
    this.applyGraphicsSettings();
    this.emitHud();
  }

  public setPhase(phase: GamePhase): void {
    const prevPhase = this.phase;
    this.phase = phase;
    if (phase !== 'playing') {
      this.activePuzzlePlayerId = null;
      this.releasePointerLock();
      soundEngine.silenceAllKeyVoices();
      if (prevPhase === 'playing' && phase === 'paused' && this.lanMode === 'none') {
        this.saveOfflineProgressNow();
      }
    }
    this.emitHud();
  }

  public startNewGame(
    requestedPlayerCount: PlayerCount,
    selectedDeviceIds?: string[]
  ): { ok: boolean; error?: string } {
    const joinedSlots = this.inputManager.getJoinedSlots();
    const count = requestedPlayerCount;

    let chosenSlots: JoinedDeviceSlot[] = [];
    if (selectedDeviceIds && selectedDeviceIds.length > 0) {
      for (const devId of selectedDeviceIds) {
        const match = joinedSlots.find((s) => s.deviceId === devId);
        if (match && !chosenSlots.some((c) => c.slotIndex === match.slotIndex)) {
          chosenSlots.push(match);
        }
      }
    } else if (this.activeSlotIndices && this.activeSlotIndices.length === count) {
      for (const slotIdx of this.activeSlotIndices) {
        const match = joinedSlots.find((s) => s.slotIndex === slotIdx);
        if (match) chosenSlots.push(match);
      }
    } else {
      chosenSlots = joinedSlots.slice(0, count);
    }

    if (chosenSlots.length < count) {
      return {
        ok: false,
        error: `Need ${count} input device${count > 1 ? 's' : ''} in Dynamic Input Roster for ${count}P (${joinedSlots.length}/${count} ready).`,
      };
    }
    chosenSlots = chosenSlots.slice(0, count);

    soundEngine.unlock();
    soundEngine.silenceAllKeyVoices();
    this.lanMode = 'none';
    this.lanRoomId = null;
    this.lanLocalSlotIndex = 0;
    this.lanHostUsername = null;

    this.activeSlotIndices = chosenSlots.map((s) => s.slotIndex);
    this.inputManager.setAllowJoining(false);
    this.inputManager.setActiveMatchSlotIndices(this.activeSlotIndices);

    this.currentSaveId = `offline_${count}p_${Date.now().toString(36)}`;
    this.currentSaveName = count === 1 ? '1P Solo Run' : `${count}P Split-Screen Run`;
    this.autosaveTimer = 0;
    this.dormantOfflineSlots = [];
    this.dormantOnlineSlots = [];

    this.initMatchState(count);
    this.createPlayers(count, null, 0);
    this.applyGraphicsSettings();
    this.spawnInitialKeys();

    this.phase = 'playing';
    this.saveOfflineProgressNow();
    this.emitHud();
    return { ok: true };
  }

  public continueOfflineSavedGame(
    save: OfflineSaveRecord,
    requestedPlayerCount?: PlayerCount,
    selectedDeviceIds?: string[]
  ): { ok: boolean; error?: string } {
    if (!save || !Array.isArray(save.players) || save.players.length === 0) {
      return { ok: false, error: 'Saved run data is missing crew state.' };
    }

    const targetCount = (requestedPlayerCount ?? save.playerCount) as PlayerCount;
    if (targetCount < 1 || targetCount > 4) {
      return { ok: false, error: 'Invalid player count requested.' };
    }
    if (targetCount > save.playerCount) {
      return {
        ok: false,
        error: `Cannot add new players when continuing a ${save.playerCount}P save.`,
      };
    }

    const joinedSlots = this.inputManager.getJoinedSlots();
    let chosenSlots: JoinedDeviceSlot[] = [];
    if (selectedDeviceIds && selectedDeviceIds.length > 0) {
      for (const devId of selectedDeviceIds) {
        const match = joinedSlots.find((s) => s.deviceId === devId);
        if (match && !chosenSlots.some((c) => c.slotIndex === match.slotIndex)) {
          chosenSlots.push(match);
        }
      }
    } else {
      chosenSlots = joinedSlots.slice(0, targetCount);
    }

    if (chosenSlots.length < targetCount) {
      return {
        ok: false,
        error: `Need ${targetCount} input device${targetCount > 1 ? 's' : ''} in Dynamic Input Roster for ${targetCount}P (${joinedSlots.length}/${targetCount} ready).`,
      };
    }
    chosenSlots = chosenSlots.slice(0, targetCount);

    soundEngine.unlock();
    soundEngine.silenceAllKeyVoices();
    this.lanMode = 'none';
    this.lanRoomId = null;
    this.lanLocalSlotIndex = 0;
    this.lanHostUsername = null;

    this.activeSlotIndices = chosenSlots.map((s) => s.slotIndex);
    this.inputManager.setAllowJoining(false);
    this.inputManager.setActiveMatchSlotIndices(this.activeSlotIndices);

    this.currentSaveId = save.saveId;
    this.currentSaveName = save.saveName || `${save.playerCount}P Sector Run`;
    this.autosaveTimer = 0;
    this.dormantOfflineSlots = save.players
      .slice(targetCount)
      .map((s) => ({
        ...s,
        magAmmo: { ...s.magAmmo },
        slots: s.slots.map((item) => (item ? { ...item } : null)),
      }));
    this.dormantOnlineSlots = [];

    this.initMatchState(targetCount);
    this.keysRequired = save.keysRequired;
    this.keysDefeated = save.keysDefeated;
    this.securityUnlocked = save.securityUnlocked;
    this.exitUnlocked = save.exitUnlocked;
    this.elapsedSeconds = save.elapsedSeconds;
    this.currentMissionIdx = save.currentMissionIdx;
    this.escapePhase = save.escapePhase;
    this.escapeKeyClaimedWorld = save.escapeKeyClaimedWorld;
    this.escapeKeyDrawerId = save.escapeKeyDrawerId ?? null;
    this.escapeOrder = [...(save.escapeOrder ?? [])];
    this.normalizeLoadedPuzzleArrays(
      save.wireMatched,
      save.wireRightOrder,
      save.wireStrippedMask,
      save.commsBands,
      save.commsTargets,
      save.commsLocked,
      save.exitValves,
      save.exitValvePressures
    );

    this.world.setSecurityUnlocked(this.securityUnlocked);
    this.world.setExitUnlocked(this.exitUnlocked);
    this.world.setMissionProgressVisual(
      'electrical',
      this.wireMatched.filter(Boolean).length,
      this.currentMissionIdx > 0
    );
    this.world.setMissionProgressVisual(
      'comms',
      this.commsLocked.filter(Boolean).length,
      this.currentMissionIdx > 1
    );
    this.world.setMissionProgressVisual(
      'exit_repair',
      this.exitValves.filter(Boolean).length,
      this.currentMissionIdx > 2
    );
    this.world.restoreWorldState({
      openedDrawers: save.openedDrawers,
      collectedSupplyIds: save.collectedSupplyIds,
      droppedSupplies: save.droppedSupplies,
    });
    if (this.escapePhase && !this.escapeKeyClaimedWorld && !this.escapeKeyDrawerId) {
      this.assignEscapeKeyDrawer();
    }

    this.createPlayers(targetCount, null, 0);
    for (let i = 0; i < targetCount; i++) {
      const p = this.players[i];
      const sp = save.players[i];
      if (!p || !sp) continue;
      p.label = sp.label || `P${i + 1}`;
      p.x = sp.x;
      p.y = sp.y;
      p.z = sp.z;
      p.yaw = sp.yaw;
      p.pitch = sp.pitch;
      p.hp = sp.hp;
      p.downed = sp.downed;
      p.escaped = sp.escaped;
      p.escapeRank = sp.escapeRank;
      p.escapeTime = sp.escapeTime;
      p.flashlightOn = sp.flashlightOn;
      p.flashlightCharge = sp.flashlightCharge;
      p.weapon = sp.weapon;
      p.magAmmo = { ...sp.magAmmo };
      p.reserveAmmo = sp.reserveAmmo;
      p.slots = sp.slots.map((item) => (item ? { ...item } : null));
      p.activeSlot = sp.activeSlot;
      p.kills = sp.kills;
      p.toast = `RESUMED ${this.currentSaveName.toUpperCase()}`;
      p.toastTimer = 3.0;
    }

    let maxKeyId = 0;
    for (const sk of save.activeKeys) {
      if (sk.id > maxKeyId) maxKeyId = sk.id;
      const ent = this.spawnKeyAt(
        { x: sk.x, z: sk.z },
        sk.state === 'roam' ? 'roam' : 'chase',
        null,
        sk.id
      );
      ent.yaw = sk.yaw;
      ent.hp = sk.hp;
      if (sk.state === 'windup') ent.state = 'windup';
    }
    this.nextKeyId = Math.max(this.nextKeyId, maxKeyId + 1);

    this.applyGraphicsSettings();
    this.phase = 'playing';
    this.emitHud();
    return { ok: true };
  }

  public continueSavedGame(
    save: OfflineSaveRecord | SavedGameData,
    requestedPlayerCount?: PlayerCount
  ): boolean {
    if (save.version === 2) {
      return this.continueOfflineSavedGame(save, requestedPlayerCount).ok;
    }
    const v2: OfflineSaveRecord = {
      version: 2,
      saveId: 'offline_1p_legacy',
      saveName: '1P Solo Run',
      savedAt: save.savedAt,
      playerCount: 1,
      elapsedSeconds: save.elapsedSeconds,
      keysDefeated: save.keysDefeated,
      keysRequired: save.keysRequired,
      securityUnlocked: save.securityUnlocked,
      exitUnlocked: save.exitUnlocked,
      currentMissionIdx: save.currentMissionIdx,
      escapePhase: save.escapePhase,
      escapeKeyClaimedWorld: save.escapeKeyClaimedWorld,
      escapeOrder: [],
      wireMatched: save.wireMatched,
      wireRightOrder: save.wireRightOrder,
      commsBands: save.commsBands,
      commsTargets: save.commsTargets,
      exitValves: save.exitValves,
      openedDrawers: save.openedDrawers,
      collectedSupplyIds: save.collectedSupplyIds,
      droppedSupplies: save.droppedSupplies,
      players: [
        {
          slotIndex: 0,
          label: 'P1',
          x: save.player.x,
          y: save.player.y,
          z: save.player.z,
          yaw: save.player.yaw,
          pitch: save.player.pitch,
          hp: save.player.hp,
          downed: save.player.downed,
          escaped: save.player.escaped,
          escapeRank: null,
          escapeTime: null,
          flashlightOn: save.player.flashlightOn,
          flashlightCharge: save.player.flashlightCharge,
          weapon: save.player.weapon,
          magAmmo: { ...save.player.magAmmo },
          reserveAmmo: save.player.reserveAmmo,
          slots: save.player.slots.map((s) => (s ? { ...s } : null)),
          activeSlot: save.player.activeSlot,
          kills: save.player.kills,
          sectorName: save.player.sectorName,
        },
      ],
      activeKeys: save.activeKeys,
      summary: {
        sectorName: save.player.sectorName,
        missionLabel: getMissionLabelForSave(save.currentMissionIdx, save.escapePhase),
        playersSummary: `P1 ${Math.round(save.player.hp)} HP`,
      },
    };
    return this.continueOfflineSavedGame(v2, requestedPlayerCount).ok;
  }

  public saveOfflineProgressNow(): boolean {
    if (this.lanMode !== 'none' || this.players.length === 0) return false;
    if (this.phase !== 'playing' && this.phase !== 'paused') return false;

    const activeSaved: SavedPlayerSlotState[] = this.players.map((p) => ({
      slotIndex: p.id,
      label: p.label,
      x: +p.x.toFixed(2),
      y: +p.y.toFixed(2),
      z: +p.z.toFixed(2),
      yaw: +p.yaw.toFixed(3),
      pitch: +p.pitch.toFixed(3),
      hp: Math.round(p.hp),
      downed: p.downed,
      escaped: p.escaped,
      escapeRank: p.escapeRank,
      escapeTime: p.escapeTime,
      flashlightOn: p.flashlightOn,
      flashlightCharge: Math.round(p.flashlightCharge),
      weapon: p.weapon,
      magAmmo: { ...p.magAmmo },
      reserveAmmo: p.reserveAmmo,
      slots: p.slots.map((s) => (s ? { ...s } : null)),
      activeSlot: p.activeSlot,
      kills: p.kills,
      sectorName: getSectorName(p.x, p.z),
    }));

    const activeIds = new Set(activeSaved.map((s) => s.slotIndex));
    const mergedPlayers = [
      ...activeSaved,
      ...this.dormantOfflineSlots
        .filter((d) => !activeIds.has(d.slotIndex))
        .map((d) => ({
          ...d,
          magAmmo: { ...d.magAmmo },
          slots: d.slots.map((s) => (s ? { ...s } : null)),
        })),
    ].sort((a, b) => a.slotIndex - b.slotIndex);

    const totalCount = Math.max(1, Math.min(4, mergedPlayers.length)) as PlayerCount;
    const lead = mergedPlayers[0];
    const missionLabel = getMissionLabelForSave(this.currentMissionIdx, this.escapePhase);
    const saveId = this.currentSaveId ?? `offline_${totalCount}p_${Date.now().toString(36)}`;
    this.currentSaveId = saveId;

    const record: OfflineSaveRecord = {
      version: 2,
      saveId,
      saveName:
        this.currentSaveName || (totalCount === 1 ? '1P Solo Run' : `${totalCount}P Split-Screen Run`),
      savedAt: Date.now(),
      playerCount: totalCount,
      elapsedSeconds: +this.elapsedSeconds.toFixed(1),
      keysDefeated: this.keysDefeated,
      keysRequired: this.keysRequired,
      securityUnlocked: this.securityUnlocked,
      exitUnlocked: this.exitUnlocked,
      currentMissionIdx: this.currentMissionIdx,
      escapePhase: this.escapePhase,
      escapeKeyClaimedWorld: this.escapeKeyClaimedWorld,
      escapeKeyDrawerId: this.escapeKeyDrawerId,
      escapeOrder: [...this.escapeOrder],
      wireMatched: [...this.wireMatched],
      wireRightOrder: [...this.wireRightOrder],
      wireStrippedMask: [...this.wireStrippedMask],
      commsBands: [...this.commsBands],
      commsTargets: [...this.commsTargets],
      commsLocked: [...this.commsLocked],
      exitValves: [...this.exitValves],
      exitValvePressures: [...this.exitValvePressures],
      openedDrawers: this.world.drawers
        .filter((d) => d.opened)
        .map((d) => ({ id: d.id, loot: d.loot, lootTaken: d.lootTaken })),
      collectedSupplyIds: this.world.worldSupplies
        .filter((ws) => !ws.isDrop && ws.collected)
        .map((ws) => ws.id),
      droppedSupplies: this.world.worldSupplies
        .filter((ws) => ws.isDrop && !ws.collected)
        .map((ws) => ({
          type: ws.type,
          x: +ws.position.x.toFixed(2),
          z: +ws.position.z.toFixed(2),
        })),
      players: mergedPlayers,
      activeKeys: this.keys.map((k) => ({
        id: k.id,
        x: +k.x.toFixed(2),
        z: +k.z.toFixed(2),
        yaw: +k.yaw.toFixed(2),
        hp: k.hp,
        state: k.state,
      })),
      settingsSnapshot: {
        graphicsPreset: this.settings.graphicsPreset,
        fov: this.settings.fov,
      },
      summary: {
        sectorName: lead?.sectorName ?? 'CENTRAL OPERATIONS',
        missionLabel,
        playersSummary: mergedPlayers
          .map((mp) => `${mp.label} ${mp.downed ? 'DOWN' : `${Math.round(mp.hp)}HP`}`)
          .join(' · '),
      },
    };

    return upsertOfflineSave(record);
  }

  public getOnlineSaveSnapshot(): NetMatchState | null {
    if (this.lanMode === 'none' || this.players.length === 0) return null;
    return this.buildNetMatchState();
  }

  public startLanMatch(
    role: 'host' | 'client',
    roomId: string,
    localSlotIndex: number,
    hostUsername: string,
    roster: LanPlayerInfo[],
    initialState?: NetMatchState
  ): void {
    soundEngine.unlock();
    soundEngine.silenceAllKeyVoices();
    const joinedSlots = this.inputManager.getJoinedSlots();
    this.activeSlotIndices = joinedSlots.length > 0 ? [joinedSlots[0].slotIndex] : [];
    this.inputManager.setAllowJoining(false);
    this.inputManager.setActiveMatchSlotIndices(this.activeSlotIndices);

    const count = Math.max(1, Math.min(4, roster.length)) as PlayerCount;
    this.lanMode = role;
    this.lanRoomId = roomId;
    this.lanLocalSlotIndex = localSlotIndex;
    this.lanHostUsername = hostUsername;
    this.netSyncTimer = 0;
    this.dormantOfflineSlots = [];
    this.dormantOnlineSlots = [];

    this.initMatchState(count);
    this.createPlayers(count, roster, localSlotIndex);
    this.applyGraphicsSettings();

    if (initialState) {
      this.applyRestoredOnlineState(initialState, role === 'host');
    } else if (role === 'host') {
      this.spawnInitialKeys();
    }

    this.phase = 'playing';
    this.emitHud();
    if (role === 'host') {
      this.lanCallbacks.onHostMatchState?.(this.buildNetMatchState());
    }
  }

  private initMatchState(count: PlayerCount): void {
    this.playerCount = count;
    this.keysDefeated = 0;
    this.keysRequired = REQUIRED_KEYS_BY_PLAYERS[count];
    this.exitUnlocked = false;
    this.securityUnlocked = false;
    this.elapsedSeconds = 0;

    this.currentMissionIdx = 0;
    this.escapePhase = false;
    this.escapeKeyClaimedWorld = false;
    this.escapeKeyDrawerId = null;
    this.missionBannerText = null;
    this.missionBannerTimer = 0;
    this.activePuzzlePlayerId = null;
    this.puzzleAlert = null;
    this.puzzleAlertSeq = 0;
    this.escapeOrder = [];

    this.wireMatched = [false, false, false, false, false];
    this.wireRightOrder = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
    if (this.wireRightOrder.every((v, i) => v === i)) {
      this.wireRightOrder = [2, 4, 0, 3, 1];
    }
    const maskIndices = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5);
    this.wireStrippedMask = maskIndices.slice(0, 3);

    this.commsBands = [16, 84, 30, 74];
    this.commsTargets = [
      18 + Math.floor(Math.random() * 64),
      18 + Math.floor(Math.random() * 64),
      18 + Math.floor(Math.random() * 64),
      18 + Math.floor(Math.random() * 64),
    ];
    this.commsLocked = [false, false, false, false];

    this.exitValves = [false, false, false, false, false, false];
    const basePsi = [120, 240, 360, 480, 600, 720].sort(() => Math.random() - 0.5);
    if (basePsi.every((v, i) => v === (i + 1) * 120)) {
      this.exitValvePressures = [360, 120, 600, 240, 720, 480];
    } else {
      this.exitValvePressures = basePsi;
    }

    this.clearDynamicEntities();
    this.resetWorldObjects();
  }

  private normalizeLoadedPuzzleArrays(
    wireMatched?: boolean[],
    wireRightOrder?: number[],
    wireStrippedMask?: number[],
    commsBands?: number[],
    commsTargets?: number[],
    commsLocked?: boolean[],
    exitValves?: boolean[],
    exitValvePressures?: number[]
  ): void {
    if (Array.isArray(wireMatched) && wireMatched.length === 5) {
      this.wireMatched = [...wireMatched];
    } else {
      const legacy = wireMatched ?? [];
      this.wireMatched = [0, 1, 2, 3, 4].map((i) => Boolean(legacy[i]));
    }
    if (Array.isArray(wireRightOrder) && wireRightOrder.length === 5) {
      this.wireRightOrder = [...wireRightOrder];
    } else {
      this.wireRightOrder = [2, 4, 0, 3, 1];
    }
    if (Array.isArray(wireStrippedMask) && wireStrippedMask.length > 0) {
      this.wireStrippedMask = [...wireStrippedMask];
    } else {
      this.wireStrippedMask = [1, 2, 4];
    }

    if (Array.isArray(commsBands) && commsBands.length === 4) {
      this.commsBands = [...commsBands];
    } else {
      const legacy = commsBands ?? [16, 84, 30];
      this.commsBands = [legacy[0] ?? 16, legacy[1] ?? 84, legacy[2] ?? 30, 74];
    }
    if (Array.isArray(commsTargets) && commsTargets.length === 4) {
      this.commsTargets = [...commsTargets];
    } else {
      const legacy = commsTargets ?? [72, 26, 64];
      this.commsTargets = [legacy[0] ?? 72, legacy[1] ?? 26, legacy[2] ?? 64, 42];
    }
    if (Array.isArray(commsLocked) && commsLocked.length === 4) {
      this.commsLocked = [...commsLocked];
    } else {
      this.commsLocked = this.commsBands.map((b, i) => Math.abs(b - this.commsTargets[i]) <= 3);
    }

    if (Array.isArray(exitValves) && exitValves.length === 6) {
      this.exitValves = [...exitValves];
    } else {
      const legacy = exitValves ?? [];
      this.exitValves = [0, 1, 2, 3, 4, 5].map((i) => Boolean(legacy[i]));
    }
    if (Array.isArray(exitValvePressures) && exitValvePressures.length === 6) {
      this.exitValvePressures = [...exitValvePressures];
    } else {
      this.exitValvePressures = [360, 120, 600, 240, 720, 480];
    }
  }

  public returnToMenu(): void {
    if (this.lanMode === 'none' && (this.phase === 'playing' || this.phase === 'paused')) {
      this.saveOfflineProgressNow();
    }
    soundEngine.silenceAllKeyVoices();
    this.lanMode = 'none';
    this.lanRoomId = null;
    this.lanHostUsername = null;
    this.currentSaveId = null;
    this.activeSlotIndices = null;
    this.inputManager.setActiveMatchSlotIndices(null);
    this.inputManager.setAllowJoining(true);
    this.dormantOfflineSlots = [];
    this.dormantOnlineSlots = [];
    this.activePuzzlePlayerId = null;
    this.escapePhase = false;
    this.escapeKeyDrawerId = null;
    this.clearDynamicEntities();
    this.resetWorldObjects();
    this.applyGraphicsSettings();
    this.spawnKeyAt(cellToWorld(17, 2), 'roam', null);
    this.spawnKeyAt(cellToWorld(22, 4), 'roam', null);
    this.phase = 'menu';
    this.releasePointerLock();
    this.emitHud();
  }

  // =========================================================================
  // MISSION PUZZLE API (Mouse, Keyboard, Controller, Touch + LAN Client Sync)
  // =========================================================================

  public closeMissionPuzzle(): void {
    this.activePuzzlePlayerId = null;
    this.puzzleAlert = null;
    this.emitHud();
  }

  public connectWirePuzzle(leftIdx: number, rightIdx: number): void {
    if (this.currentMissionIdx !== 0 || this.activePuzzlePlayerId === null) return;
    if (leftIdx < 0 || leftIdx > 4 || rightIdx < 0 || rightIdx > 4) return;
    if (this.lanMode === 'client') {
      this.lanCallbacks.onClientAction?.({
        type: 'puzzle_wire',
        slotIndex: this.lanLocalSlotIndex,
        leftIdx,
        rightIdx,
      });
      return;
    }
    this.executeWirePuzzle(leftIdx, rightIdx);
  }

  private executeWirePuzzle(leftIdx: number, rightIdx: number): void {
    if (this.currentMissionIdx !== 0) return;
    if (leftIdx < 0 || leftIdx > 4 || rightIdx < 0 || rightIdx > 4) return;
    if (this.wireRightOrder[rightIdx] === leftIdx && !this.wireMatched[leftIdx]) {
      this.wireMatched[leftIdx] = true;
      this.puzzleAlert = null;
      soundEngine.playMissionProgress();
      const doneCount = this.wireMatched.filter(Boolean).length;
      this.world.setMissionProgressVisual('electrical', doneCount, doneCount >= 5);
      if (doneCount >= 5) {
        this.completeCurrentMission('electrical');
      } else {
        this.emitHud();
      }
    } else {
      soundEngine.playDryFire();
      let tripped = false;
      for (let i = 4; i >= 0; i--) {
        if (this.wireMatched[i]) {
          this.wireMatched[i] = false;
          tripped = true;
          break;
        }
      }
      this.puzzleAlert = tripped
        ? 'SHORT CIRCUIT! CONDUIT TRIPPED — CHECK VOLTAGE!'
        : 'SHORT CIRCUIT! VOLTAGE MISMATCH!';
      this.puzzleAlertSeq += 1;
      const doneCount = this.wireMatched.filter(Boolean).length;
      this.world.setMissionProgressVisual('electrical', doneCount, false);
      this.emitHud();
    }
  }

  public setCommsBandPuzzle(bandIdx: number, val: number): void {
    if (this.currentMissionIdx !== 1 || this.activePuzzlePlayerId === null) return;
    if (bandIdx < 0 || bandIdx > 3) return;
    if (this.commsLocked[bandIdx]) return;
    if (this.lanMode === 'client') {
      this.lanCallbacks.onClientAction?.({
        type: 'puzzle_comms',
        slotIndex: this.lanLocalSlotIndex,
        bandIdx,
        val,
      });
      this.commsBands[bandIdx] = Math.max(0, Math.min(100, Math.round(val)));
      this.emitHud();
      return;
    }
    this.executeCommsBandPuzzle(bandIdx, val);
  }

  private executeCommsBandPuzzle(bandIdx: number, val: number): void {
    if (this.currentMissionIdx !== 1) return;
    if (bandIdx < 0 || bandIdx > 3 || this.commsLocked[bandIdx]) return;
    const prevVal = this.commsBands[bandIdx];
    const nextVal = Math.max(0, Math.min(100, Math.round(val)));
    const delta = nextVal - prevVal;
    this.commsBands[bandIdx] = nextVal;

    // Harmonic bleed subtly shifts next unlocked transceiver band unless locked
    if (Math.abs(delta) >= 2) {
      for (let step = 1; step <= 3; step++) {
        const neighbor = (bandIdx + step) % 4;
        if (!this.commsLocked[neighbor]) {
          const bleed = delta > 0 ? -1 : 1;
          this.commsBands[neighbor] = Math.max(0, Math.min(100, this.commsBands[neighbor] + bleed));
          break;
        }
      }
    }

    this.puzzleAlert = null;
    this.emitHud();
  }

  public lockCommsBandPuzzle(bandIdx: number): void {
    if (this.currentMissionIdx !== 1 || this.activePuzzlePlayerId === null) return;
    if (bandIdx < 0 || bandIdx > 3) return;
    if (this.lanMode === 'client') {
      this.lanCallbacks.onClientAction?.({
        type: 'puzzle_comms_lock',
        slotIndex: this.lanLocalSlotIndex,
        bandIdx,
      });
      return;
    }
    this.executeCommsLockPuzzle(bandIdx);
  }

  private executeCommsLockPuzzle(bandIdx: number): void {
    if (this.currentMissionIdx !== 1) return;
    if (bandIdx < 0 || bandIdx > 3 || this.commsLocked[bandIdx]) return;
    const aligned = Math.abs(this.commsBands[bandIdx] - this.commsTargets[bandIdx]) <= 3;
    if (aligned) {
      this.commsLocked[bandIdx] = true;
      this.puzzleAlert = null;
      soundEngine.playMissionProgress();
      const lockedCount = this.commsLocked.filter(Boolean).length;
      this.world.setMissionProgressVisual('comms', lockedCount, lockedCount >= 4);
      if (lockedCount >= 4) {
        this.completeCurrentMission('comms');
      } else {
        this.emitHud();
      }
    } else {
      soundEngine.playDryFire();
      this.puzzleAlert = `BAND 0${bandIdx + 1} OUT OF ±3 MHz SYNC WINDOW!`;
      this.puzzleAlertSeq += 1;
      this.emitHud();
    }
  }

  public toggleExitValvePuzzle(valveIdx: number): void {
    if (this.currentMissionIdx !== 2 || this.activePuzzlePlayerId === null) return;
    if (valveIdx < 0 || valveIdx > 5) return;
    if (this.lanMode === 'client') {
      this.lanCallbacks.onClientAction?.({
        type: 'puzzle_valve',
        slotIndex: this.lanLocalSlotIndex,
        valveIdx,
      });
      return;
    }
    this.executeExitValvePuzzle(valveIdx);
  }

  private executeExitValvePuzzle(valveIdx: number): void {
    if (this.currentMissionIdx !== 2) return;
    if (valveIdx < 0 || valveIdx > 5 || this.exitValves[valveIdx]) return;

    let minUnengagedPsi = Infinity;
    for (let i = 0; i < 6; i++) {
      if (!this.exitValves[i] && this.exitValvePressures[i] < minUnengagedPsi) {
        minUnengagedPsi = this.exitValvePressures[i];
      }
    }

    if (this.exitValvePressures[valveIdx] === minUnengagedPsi) {
      this.exitValves[valveIdx] = true;
      this.puzzleAlert = null;
      soundEngine.playMissionProgress();
      const doneCount = this.exitValves.filter(Boolean).length;
      this.world.setMissionProgressVisual('exit_repair', doneCount, doneCount >= 6);
      if (doneCount >= 6) {
        this.completeCurrentMission('exit_repair');
      } else {
        this.emitHud();
      }
    } else {
      soundEngine.playDryFire();
      this.exitValves = [false, false, false, false, false, false];
      this.puzzleAlert = 'PRESSURE SURGE! ENGAGE LOWEST PSI FIRST — SEALS RESET!';
      this.puzzleAlertSeq += 1;
      this.world.setMissionProgressVisual('exit_repair', 0, false);
      this.emitHud();
    }
  }

  private completeCurrentMission(missionId: MissionId): void {
    const def = MISSION_SEQUENCE.find((m) => m.id === missionId);
    this.activePuzzlePlayerId = null;
    this.puzzleAlert = null;
    this.currentMissionIdx = Math.min(MISSION_SEQUENCE.length, this.currentMissionIdx + 1);
    soundEngine.playMissionComplete();

    if (this.currentMissionIdx >= MISSION_SEQUENCE.length) {
      this.triggerEscapePhase();
    } else {
      const nextDef = MISSION_SEQUENCE[this.currentMissionIdx];
      this.missionBannerText = `${def?.shortTitle ?? 'OBJECTIVE'} COMPLETE — NEXT: ${nextDef.title.toUpperCase()}`;
      this.missionBannerTimer = 4.5;
      this.inputManager.pushNotification(
        `MISSION COMPLETE: ${def?.shortTitle ?? missionId}`,
        'mission'
      );
      for (const pl of this.players) {
        this.showToast(pl, `NEXT OBJECTIVE: ${nextDef.shortTitle}`);
      }
      this.emitHud();
    }
  }

  private assignEscapeKeyDrawer(): void {
    if (this.escapeKeyClaimedWorld) return;
    const isDeepPrefix = (id: string) =>
      id.startsWith('dr_arm_') ||
      id.startsWith('dr_sec_') ||
      id.startsWith('dr_rea_') ||
      id.startsWith('dr_sto_') ||
      id.startsWith('dr_eng_') ||
      id.startsWith('dr_med_') ||
      id.startsWith('dr_lab_') ||
      id.startsWith('dr_qtr_') ||
      id.startsWith('dr_comm_') ||
      id.startsWith('dr_mnt_');

    const distToNearestPlayer = (x: number, z: number): number => {
      if (this.players.length === 0) return 999;
      return Math.min(...this.players.map((pl) => Math.hypot(pl.x - x, pl.z - z)));
    };

    const deepFar = this.world.drawers.filter(
      (dr) => !dr.opened && isDeepPrefix(dr.id) && distToNearestPlayer(dr.position.x, dr.position.z) >= 18
    );
    const deepAny = this.world.drawers.filter((dr) => !dr.opened && isDeepPrefix(dr.id));
    const anyUnopened = this.world.drawers.filter((dr) => !dr.opened);

    const pool = deepFar.length > 0 ? deepFar : deepAny.length > 0 ? deepAny : anyUnopened;
    if (pool.length > 0) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.escapeKeyDrawerId = pick.id;
      return;
    }

    // Fallback if player exhausted all 53 drawers prior to Escape Phase: re-seal a deep vault drawer
    const deepAll = this.world.drawers.filter((dr) => isDeepPrefix(dr.id));
    const candidates = deepAll.length > 0 ? deepAll : this.world.drawers;
    if (candidates.length > 0) {
      const sorted = [...candidates].sort(
        (a, b) =>
          distToNearestPlayer(b.position.x, b.position.z) -
          distToNearestPlayer(a.position.x, a.position.z)
      );
      const chosen = sorted[0];
      chosen.opened = false;
      chosen.openProgress = 0;
      chosen.rig.drawerGroup.position.z = 0.02;
      chosen.rig.ledMat.color.setHex(0xf59e0b);
      chosen.rig.ledMat.emissive.setHex(0xf59e0b);
      chosen.loot = 'escape_key';
      chosen.lootTaken = false;
      if (chosen.lootMesh) chosen.rig.itemAnchor.remove(chosen.lootMesh);
      chosen.lootMesh = createSupplyPickupModel('escape_key');
      chosen.lootMesh.visible = false;
      chosen.rig.itemAnchor.add(chosen.lootMesh);
      this.escapeKeyDrawerId = chosen.id;
    }
  }

  private triggerEscapePhase(): void {
    if (this.escapePhase) return;
    this.escapePhase = true;
    this.missionBannerText =
      'ESCAPE PHASE ACTIVE — SEARCH SHIP SECTORS TO LOCATE THE ESCAPE KEY!';
    this.missionBannerTimer = 6.5;

    soundEngine.playEscapePhaseAlarm();
    this.inputManager.pushNotification(
      'ALL MISSIONS COMPLETE — ESCAPE KEY HIDDEN IN SHIP SECTORS!',
      'warn'
    );

    for (const pl of this.players) {
      this.showToast(pl, 'SEARCH DECK DRAWERS FOR HIDDEN ESCAPE KEY!');
    }

    // Shift ship atmosphere into emergency crimson tension
    this.fog.color.setHex(0x100305);
    (this.scene.background as THREE.Color).setHex(0x0b0204);

    if (this.lanMode === 'client') {
      this.emitHud();
      return;
    }

    if (!this.escapeKeyDrawerId && !this.escapeKeyClaimedWorld) {
      this.assignEscapeKeyDrawer();
    }

    // Spawn additional dynamic Keys with the strict 45% active-awareness rule
    const spawnCount = Math.min(8, 3 + this.playerCount);
    const awareCount = Math.round(spawnCount * 0.45);
    const livingPlayers = this.players.filter((pl) => !pl.downed && !pl.escaped);

    const validCells = KEY_SPAWN_CELLS.filter((cell) => {
      const w = cellToWorld(cell.col, cell.row);
      return this.players.every((pl) => Math.hypot(w.x - pl.x, w.z - pl.z) >= 14);
    });
    const pool = validCells.length > 0 ? validCells : KEY_SPAWN_CELLS;

    for (let i = 0; i < spawnCount; i++) {
      const cell = pool[Math.floor(Math.random() * pool.length)];
      const pos = cellToWorld(cell.col, cell.row);
      const isAware = i < awareCount && livingPlayers.length > 0;
      const nearestPlayer = isAware
        ? livingPlayers.reduce((best, cur) =>
            Math.hypot(cur.x - pos.x, cur.z - pos.z) <
            Math.hypot(best.x - pos.x, best.z - pos.z)
              ? cur
              : best
          )
        : null;
      this.spawnKeyAt(
        pos,
        isAware ? 'chase' : 'roam',
        nearestPlayer ? nearestPlayer.id : null
      );
    }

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

    for (const pt of this.particlePool) {
      pt.active = false;
      pt.mesh.visible = false;
    }
  }

  private resetWorldObjects(): void {
    this.world.setExitUnlocked(false);
    this.world.setSecurityUnlocked(false);
    this.world.resetLoot();
  }

  private findPlayerBySlot(slotIdx: number): PlayerEntity | undefined {
    return this.players.find((p) => p.id === slotIdx);
  }

  private createPlayers(
    count: PlayerCount,
    roster: LanPlayerInfo[] | null,
    localSlotIndex: number
  ): void {
    if (roster !== null) {
      const sorted = [...roster].sort((a, b) => a.slotIndex - b.slotIndex);
      for (const rInfo of sorted) {
        const isRemote = rInfo.slotIndex !== localSlotIndex;
        this.spawnSinglePlayer(rInfo.slotIndex, false, isRemote, rInfo.username);
      }
      return;
    }
    for (let i = 0; i < count; i++) {
      this.spawnSinglePlayer(i, false, false, `P${i + 1}`);
    }
  }

  private spawnSinglePlayer(
    slotIdx: number,
    midGameDropIn: boolean,
    isRemote: boolean,
    label: string
  ): void {
    const sp = PLAYER_SPAWNS[slotIdx % PLAYER_SPAWNS.length];
    let spawnWorld = cellToWorld(sp.col, sp.row);

    if (midGameDropIn && this.players[0] && !this.players[0].downed && !this.players[0].escaped) {
      const p1 = this.players[0];
      spawnWorld = resolveCircleGridCollision(
        p1.x + 0.9,
        p1.z + 0.9,
        0.42,
        this.exitUnlocked,
        this.securityUnlocked,
        this.world.propColliders
      );
    }

    const color = PLAYER_SLOT_COLORS[slotIdx % PLAYER_SLOT_COLORS.length];
    const farDist = Math.max(60, this.settings.renderDistance + 25);
    const camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.045, farDist);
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

    const escapeKeyViewmodel = createEscapeKeyViewmodel();
    escapeKeyViewmodel.visible = false;
    viewmodelRoot.add(escapeKeyViewmodel);

    camera.add(viewmodelRoot);

    const presetCfg = GRAPHICS_PRESETS[this.settings.graphicsPreset] ?? GRAPHICS_PRESETS.medium;
    const flashlight = new THREE.SpotLight(0xfff5e4, 0, 42, Math.PI / 4.1, 0.68, 1.45);
    flashlight.castShadow = !this.isSoftwareGl && this.settings.shadowsEnabled && !isRemote;
    flashlight.shadow.mapSize.set(presetCfg.shadowSize, presetCfg.shadowSize);
    flashlight.shadow.camera.near = 0.25;
    flashlight.shadow.camera.far = 42;
    flashlight.shadow.bias = -0.0005;

    const flashlightFill = new THREE.SpotLight(0xe6f2ff, 0, 22, Math.PI / 2.6, 0.85, 1.5);
    const flashlightTarget = new THREE.Object3D();
    this.scene.add(flashlight);
    this.scene.add(flashlightFill);
    this.scene.add(flashlightTarget);
    flashlight.target = flashlightTarget;
    flashlightFill.target = flashlightTarget;

    const bounceLight = new THREE.PointLight(0xfff4df, 0, 15.5, 1.55);
    this.scene.add(bounceLight);

    const avatar = createPlayerAvatar(color, this.textures.contactShadow);
    avatar.group.position.set(spawnWorld.x, 0, spawnWorld.z);
    this.scene.add(avatar.group);

    this.players.push({
      id: slotIdx,
      label,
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
      escapeRank: null,
      escapeTime: null,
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
      slots: [{ type: 'gun', count: 1 }, null, null], // 3 slots, NO starting flashlight
      activeSlot: 0,
      prompt: null,
      toast: midGameDropIn ? `${label} JOINED CREW!` : 'COMPLETE REACTOR ELECTRICAL PANEL',
      toastTimer: 3.0,
      damageFlash: 0,
      hitmarker: 0,
      recoilOffset: 0,
      muzzleFlashTimer: 0,
      swayX: 0,
      swayY: 0,
      equipAnim: 0.8,
      slideKick: 0,
      bobPhase: slotIdx * 1.1,
      footstepAccum: 0,
      kills: 0,
      isRemote,
      remoteTargetX: spawnWorld.x,
      remoteTargetY: 0,
      remoteTargetZ: spawnWorld.z,
      remoteTargetYaw: sp.yaw,
      remoteTargetPitch: 0,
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
      escapeKeyViewmodel,
      avatar,
    });
  }

  private spawnInitialKeys(): void {
    const initialCount = Math.min(KEY_SPAWN_CELLS.length, this.keysRequired + 3);
    for (let i = 0; i < initialCount; i++) {
      const cell = KEY_SPAWN_CELLS[i];
      this.spawnKeyAt(cellToWorld(cell.col, cell.row), 'roam', null);
    }
  }

  private topUpActiveKeys(): void {
    if (this.lanMode === 'client') return;
    const targetActive = this.exitUnlocked
      ? 5
      : this.escapePhase
        ? Math.min(12, Math.max(5, this.keysRequired - this.keysDefeated + 5))
        : Math.min(10, Math.max(3, this.keysRequired - this.keysDefeated + 3));

    while (this.keys.length < targetActive) {
      const distant = KEY_SPAWN_CELLS.filter((cell) => {
        const w = cellToWorld(cell.col, cell.row);
        return this.players.every((pl) => Math.hypot(w.x - pl.x, w.z - pl.z) > 15);
      });
      const pool = distant.length > 0 ? distant : KEY_SPAWN_CELLS;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.spawnKeyAt(cellToWorld(pick.col, pick.row), 'roam', null);
    }
  }

  private spawnKeyAt(
    pos: { x: number; z: number },
    initialState: 'roam' | 'chase',
    targetPlayerId: number | null,
    forcedId?: number
  ): KeyEnemyEntity {
    const rig = createKeyEnemyModel(this.textures.contactShadow);
    rig.group.position.set(pos.x, 0, pos.z);
    const presetCfg = GRAPHICS_PRESETS[this.settings.graphicsPreset] ?? GRAPHICS_PRESETS.medium;
    if (rig.lod.levels.length >= 3) {
      rig.lod.levels[1].distance = 13 * presetCfg.lodScale;
      rig.lod.levels[2].distance = 27 * presetCfg.lodScale;
    }
    this.scene.add(rig.group);
    const patrol = KEY_SPAWN_CELLS[Math.floor(Math.random() * KEY_SPAWN_CELLS.length)];

    const ent: KeyEnemyEntity = {
      id: forcedId ?? this.nextKeyId++,
      rig,
      x: pos.x,
      z: pos.z,
      yaw: Math.random() * Math.PI * 2,
      hp: KEY_MAX_HP,
      state: initialState,
      targetPlayerId: initialState === 'chase' ? targetPlayerId : null,
      memoryTimer: initialState === 'chase' ? 8.0 : 0,
      patrolCell: patrol,
      freezeTimer: 0,
      slowTimer: 0,
      hitFlashTimer: 0,
      attackCooldown: 0,
      windupTimer: 0,
      alertCooldown: 0,
      stuckTimer: 0,
      bobPhase: Math.random() * Math.PI * 2,
      stridePhaseStep: 0,
      chaseRoarTimer: 2.2 + Math.random() * 2.4,
      pathTargetX: pos.x,
      pathTargetZ: pos.z,
      pathCooldown: (this.keys.length % 6) * 0.04,
    };
    this.keys.push(ent);
    return ent;
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 12): void {
    if (this.settings.effectsLevel === 0 && count > 8) count = 6;
    const slot = this.particlePool.find((b) => !b.active) ?? this.particlePool[0];
    if (!slot) return;

    const c = Math.min(PARTICLE_POINTS, count);
    for (let i = 0; i < PARTICLE_POINTS; i++) {
      if (i < c) {
        slot.positions[i * 3] = x;
        slot.positions[i * 3 + 1] = y;
        slot.positions[i * 3 + 2] = z;
        slot.velocities[i * 3] = (Math.random() - 0.5) * 4.5;
        slot.velocities[i * 3 + 1] = Math.random() * 3.2;
        slot.velocities[i * 3 + 2] = (Math.random() - 0.5) * 4.5;
      } else {
        slot.positions[i * 3] = x;
        slot.positions[i * 3 + 1] = -50;
        slot.positions[i * 3 + 2] = z;
      }
    }
    const attr = slot.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 1.0;
    slot.activeCount = c;
    slot.life = 0.4;
    slot.maxLife = 0.4;
    slot.active = true;
    slot.mesh.visible = true;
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
    p.equipAnim = 1.0;
    const held = p.slots[p.activeSlot];
    if (held?.type !== 'gun') {
      p.reloading = false;
      p.reloadTimer = 0;
      p.aiming = false;
    }
    if (held?.type === 'flashlight') {
      p.flashlightOn = p.flashlightCharge > 0;
      soundEngine.playFlashlightClick(p.flashlightOn, p.flashlightCharge <= 0);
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

  private dropActiveItem(p: PlayerEntity): void {
    if (p.downed || p.escaped) return;
    const active = p.slots[p.activeSlot];
    if (!active) {
      this.showToast(p, 'SLOT EMPTY');
      return;
    }
    if (active.type === 'gun') {
      this.showToast(p, 'CANNOT DROP PRIMARY WEAPON');
      return;
    }

    const dropX = p.x - Math.sin(p.yaw) * 0.65;
    const dropZ = p.z - Math.cos(p.yaw) * 0.65;
    const safe = resolveCircleGridCollision(
      dropX,
      dropZ,
      0.28,
      this.exitUnlocked,
      this.securityUnlocked,
      this.world.propColliders
    );

    const droppedType: SupplyType = active.type;
    this.world.spawnDroppedSupply(droppedType, safe.x, safe.z);
    if (active.count > 1) {
      active.count -= 1;
    } else {
      p.slots[p.activeSlot] = null;
      if (droppedType === 'flashlight') p.flashlightOn = false;
    }
    soundEngine.playPickup('supply');
    this.showToast(p, `DROPPED ${SUPPLY_META[droppedType].label}`);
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
    p.equipAnim = 1.0;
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
        soundEngine.playFlashlightClick(false, true);
        return;
      }
      this.selectSlot(p, flIdx);
      return;
    }
    if (!p.flashlightOn && p.flashlightCharge <= 0) {
      this.showToast(p, 'BATTERY DEPLETED');
      soundEngine.playFlashlightClick(false, true);
      return;
    }
    p.flashlightOn = !p.flashlightOn;
    soundEngine.playFlashlightClick(p.flashlightOn, false);
  }

  private showToast(p: PlayerEntity, message: string): void {
    p.toast = message;
    p.toastTimer = 2.4;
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
    soundEngine.playReload(p.weapon);
  }

  private fireWeapon(p: PlayerEntity, forcedYaw?: number, forcedPitch?: number): void {
    if (p.slots[p.activeSlot]?.type !== 'gun' && forcedYaw === undefined) return;
    const spec = WEAPON_SPECS[p.weapon];
    if (forcedYaw === undefined && (p.reloading || p.fireCooldown > 0)) return;
    if (forcedYaw === undefined && p.magAmmo[p.weapon] <= 0) {
      p.fireCooldown = 0.25;
      soundEngine.playDryFire();
      if (p.reserveAmmo > 0) this.startReload(p);
      else this.showToast(p, 'EMPTY — FIND AMMO');
      return;
    }

    if (forcedYaw === undefined) {
      p.magAmmo[p.weapon] -= 1;
      p.fireCooldown = spec.fireInterval;
      p.recoilOffset = Math.min(0.18, p.recoilOffset + (p.aiming ? spec.recoil * 0.65 : spec.recoil));
      p.slideKick = 1.0;
      p.muzzleFlashTimer = 0.045;
      soundEngine.playGunshot(p.weapon);
    }

    const useYaw = forcedYaw ?? p.yaw;
    const usePitch = forcedPitch ?? p.pitch;

    if (this.lanMode === 'client' && forcedYaw === undefined) {
      this.lanCallbacks.onClientAction?.({
        type: 'fire',
        slotIndex: p.id,
        yaw: useYaw,
        pitch: usePitch,
        weapon: p.weapon,
      });
    }

    const activeSpread = p.aiming ? spec.aimSpread : spec.spread;
    _origin.set(p.x, p.y + 1.62, p.z);
    _euler.set(
      usePitch + (Math.random() - 0.5) * activeSpread,
      useYaw + (Math.random() - 0.5) * activeSpread,
      0,
      'YXZ'
    );
    _dir.set(0, 0, -1).applyEuler(_euler).normalize();

    // Fast O(1)-per-cell DDA wall + prop collider distance check
    const closestWallDist = raycastGridDistance(
      _origin.x,
      _origin.y,
      _origin.z,
      _dir.x,
      _dir.y,
      _dir.z,
      spec.range,
      this.exitUnlocked,
      this.securityUnlocked,
      this.world.propColliders
    );

    _raycaster.set(_origin, _dir);
    _raycaster.near = 0.1;
    _raycaster.far = spec.range;
    const keyProxies = this.keys.map((k) => k.rig.hitProxy);
    const keyHits = _raycaster.intersectObjects(keyProxies, false);

    if (keyHits.length > 0 && keyHits[0].distance < closestWallDist) {
      const hitProxy = keyHits[0].object;
      const hitPoint = keyHits[0].point;
      const keyEntity = this.keys.find((k) => k.rig.hitProxy === hitProxy);
      if (keyEntity) {
        if (this.lanMode !== 'client') {
          this.damageKey(keyEntity, spec.damage, p, hitPoint);
        } else {
          p.hitmarker = 0.18;
          this.spawnBurst(hitPoint.x, hitPoint.y, hitPoint.z, 0xef4444, 8);
        }
      }
    } else if (closestWallDist < spec.range - 0.05) {
      this.spawnBurst(
        _origin.x + _dir.x * closestWallDist,
        _origin.y + _dir.y * closestWallDist,
        _origin.z + _dir.z * closestWallDist,
        0xfbbf24,
        6
      );
    }

    if (this.lanMode !== 'client') {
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
  }

  private damageKey(
    key: KeyEnemyEntity,
    damage: number,
    shooter: PlayerEntity,
    hitPoint: THREE.Vector3
  ): void {
    key.hp -= damage;
    key.hitFlashTimer = 0.14;
    key.freezeTimer = 0.28;
    key.slowTimer = 1.65;
    key.state = 'chase';
    key.targetPlayerId = shooter.id;
    key.memoryTimer = 7.5;

    shooter.hitmarker = 0.22;
    const killed = key.hp <= 0;
    soundEngine.playKeyHit(killed);
    this.spawnBurst(hitPoint.x, hitPoint.y, hitPoint.z, killed ? 0xffffff : 0xef4444, killed ? 18 : 10);

    if (killed) {
      const deadX = key.x;
      const deadZ = key.z;
      this.scene.remove(key.rig.group);
      this.keys = this.keys.filter((k) => k !== key);
      this.keysDefeated += 1;
      shooter.kills += 1;

      if (this.escapePhase && !this.escapeKeyClaimedWorld) {
        this.escapeKeyClaimedWorld = true;
        this.world.spawnDroppedSupply('escape_key', deadX, deadZ);
        soundEngine.playEscapeKeyFound();
        this.inputManager.pushNotification(
          `${shooter.label} DEFEATED A KEY — ESCAPE KEY DROPPED!`,
          'mission'
        );
        for (const pl of this.players) {
          this.showToast(pl, 'ESCAPE KEY DROPPED ON DECK!');
        }
      } else {
        this.showToast(shooter, `KEY DEFEATED (${this.keysDefeated}/${this.keysRequired})`);
      }

      this.tryUnlockAirlockIfReady();
      this.topUpActiveKeys();
    }
  }

  private getEscapeKeyStatus(): {
    status: 'unfound' | 'dropped' | 'carried';
    holderLabel: string | null;
  } {
    for (const p of this.players) {
      if (p.slots.some((s) => s?.type === 'escape_key')) {
        return { status: 'carried', holderLabel: p.label };
      }
    }
    if (this.escapeKeyClaimedWorld) {
      return { status: 'dropped', holderLabel: null };
    }
    return { status: 'unfound', holderLabel: null };
  }

  private tryUnlockAirlockIfReady(interactingPlayer?: PlayerEntity): void {
    if (this.exitUnlocked || this.lanMode === 'client') return;
    if (!this.escapePhase || this.keysDefeated < this.keysRequired) return;

    const carrier = this.players.find(
      (pl) => !pl.downed && pl.slots.some((s) => s?.type === 'escape_key')
    );
    if (!carrier) return;

    const doorPos = cellToWorld(EXIT_DOOR_CENTER_CELL.col, EXIT_DOOR_CENTER_CELL.row);
    const carrierNearDoor = Math.hypot(doorPos.x - carrier.x, doorPos.z - carrier.z) < 4.8;
    const callerHasKey = interactingPlayer
      ? interactingPlayer.slots.some((s) => s?.type === 'escape_key')
      : false;

    if (carrierNearDoor || callerHasKey) {
      this.exitUnlocked = true;
      this.world.setExitUnlocked(true);
      soundEngine.playExitUnlocked();
      this.missionBannerText = 'AIRLOCK OPEN — RUN TO EXTRACTION PAD!';
      this.missionBannerTimer = 5.0;
      this.inputManager.pushNotification('EXIT AIRLOCK UNLOCKED BY ESCAPE KEY!', 'mission');
      for (const pl of this.players) {
        this.showToast(pl, 'EXIT AIRLOCK UNLOCKED!');
      }
    }
  }

  private addItemToInventory(p: PlayerEntity, item: SupplyType): boolean {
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
      soundEngine.playPickup('shared_ammo');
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

    if (item === 'escape_key') {
      // Deduplicate: ensure only 1 escape_key can ever be held
      if (this.players.some((pl) => pl.slots.some((s) => s?.type === 'escape_key'))) {
        this.showToast(p, 'CREW ALREADY CARRIES ESCAPE KEY');
        return false;
      }
      const targetIdx =
        p.slots[p.activeSlot] === null
          ? p.activeSlot
          : p.slots.findIndex((s) => s === null);
      if (targetIdx === -1) {
        const dropHint = getControlHintsForDevice(this.getSlotDeviceType(p.id), this.settings.keybinds).dropItem;
        this.showToast(p, `SLOTS FULL — PRESS [${dropHint}] TO DROP AN ITEM`);
        return false;
      }
      p.slots[targetIdx] = { type: 'escape_key', count: 1 };
      soundEngine.playEscapeKeyFound();
      this.inputManager.pushNotification(`${p.label} PICKED UP THE ESCAPE KEY!`, 'mission');
      this.showToast(p, 'ESCAPE KEY ACQUIRED — REACH SE AIRLOCK!');
      this.tryUnlockAirlockIfReady(p);
      return true;
    }

    if (item === 'flashlight') {
      const targetIdx =
        p.slots[p.activeSlot] === null
          ? p.activeSlot
          : p.slots.findIndex((s) => s === null);
      if (targetIdx === -1) {
        this.showToast(p, `INVENTORY FULL (${INVENTORY_SLOT_COUNT}/${INVENTORY_SLOT_COUNT} SLOTS)`);
        return false;
      }
      p.slots[targetIdx] = { type: 'flashlight', count: 1 };
      soundEngine.playPickup('flashlight');
      if (targetIdx === p.activeSlot) {
        p.flashlightOn = p.flashlightCharge > 0;
        this.showToast(p, 'FLASHLIGHT EQUIPPED');
      } else {
        this.showToast(p, `FLASHLIGHT IN SLOT ${targetIdx + 1}`);
      }
      return true;
    }

    if (item === 'bandage' || item === 'medkit') {
      const existingIdx = p.slots.findIndex(
        (s) => s?.type === item && s.count < MAX_ITEM_STACK
      );
      if (existingIdx !== -1) {
        const slotItem = p.slots[existingIdx]!;
        slotItem.count += 1;
        soundEngine.playPickup(item);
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
        this.showToast(p, `INVENTORY FULL (${INVENTORY_SLOT_COUNT}/${INVENTORY_SLOT_COUNT} SLOTS)`);
        return false;
      }
      p.slots[emptyIdx] = { type: item, count: 1 };
      soundEngine.playPickup(item);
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
      return;
    }

    if (selected.type === 'escape_key') {
      this.tryUnlockAirlockIfReady(p);
      if (!this.exitUnlocked) {
        this.showToast(p, 'BRING ESCAPE KEY TO SE AIRLOCK');
      }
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

  private getSlotDeviceType(playerId: number): InputDeviceType {
    const slot = this.getSlotForPlayer(playerId);
    return slot?.deviceType ?? 'gamepad';
  }

  private computeAimAssistSensitivityScale(p: PlayerEntity, devType: InputDeviceType): number {
    const enabled = this.settings.aimAssistUserOverride
      ? this.settings.aimAssist
      : this.settings.aimAssist || devType === 'gamepad' || devType === 'touch';
    if (!enabled) return 1.0;

    if (p.slots[p.activeSlot]?.type !== 'gun' || this.keys.length === 0) {
      return 1.0;
    }

    const eyeY = p.y + 1.62;
    const cosP = Math.cos(p.pitch);
    const fwdX = -Math.sin(p.yaw) * cosP;
    const fwdY = Math.sin(p.pitch);
    const fwdZ = -Math.cos(p.yaw) * cosP;

    let strongestAssist = 0;
    for (const k of this.keys) {
      const dx = k.x - p.x;
      const dy = 1.15 - eyeY;
      const dz = k.z - p.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq > 40 * 40 || distSq < 0.25) continue;

      const dist3d = Math.sqrt(distSq);
      const dot = (fwdX * dx + fwdY * dy + fwdZ * dz) / dist3d;
      if (dot <= 0.88) continue;

      if (!hasLineOfSight(p.x, p.z, k.x, k.z, this.exitUnlocked, this.securityUnlocked)) {
        continue;
      }

      const angleRad = Math.acos(Math.min(1, Math.max(-1, dot)));
      const assistCone = Math.min(0.28, Math.max(0.13, Math.atan2(1.35, Math.max(2.0, dist3d)) * 1.9));
      if (angleRad >= assistCone) continue;

      const t = 1 - angleRad / assistCone;
      const smooth = t * t * (3 - 2 * t);
      if (smooth > strongestAssist) {
        strongestAssist = smooth;
      }
    }

    if (strongestAssist <= 0) return 1.0;
    const minScale = p.aiming ? 0.38 : 0.48;
    return 1.0 - strongestAssist * (1.0 - minScale);
  }

  private updatePlayerInteraction(p: PlayerEntity, interactPressed: boolean): void {
    p.prompt = null;
    if (p.downed || p.escaped) return;

    const devType = this.getSlotDeviceType(p.id);
    const hintKey = getControlHintsForDevice(devType, this.settings.keybinds).interact;

    // 1. Downed teammate revival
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

    // 2. Mission Stations
    for (const ms of this.world.missionStations) {
      const d = Math.hypot(ms.position.x - p.x, ms.position.z - p.z);
      if (d < 2.5) {
        const def = MISSION_SEQUENCE.find((m) => m.id === ms.missionId)!;
        if (ms.completed) {
          p.prompt = `${def.shortTitle} COMPLETE`;
        } else if (def.index === this.currentMissionIdx) {
          p.prompt = `[${hintKey}] ${def.title.toUpperCase()}`;
          if (interactPressed && this.activePuzzlePlayerId === null) {
            this.activePuzzlePlayerId = p.id;
            if (devType === 'keyboard_mouse') {
              this.releasePointerLock();
            }
            this.emitHud();
          }
        } else {
          const activeTitle = MISSION_SEQUENCE[this.currentMissionIdx]?.shortTitle ?? 'MISSION';
          p.prompt = `OFFLINE — COMPLETE ${activeTitle} FIRST`;
        }
        return;
      }
    }

    // 3. Security Override Terminal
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

    // 4. Open-world supplies & dropped pickups (including Escape Key!)
    for (const ws of this.world.worldSupplies) {
      if (ws.collected) continue;
      const d = Math.hypot(ws.position.x - p.x, ws.position.z - p.z);
      if (d < 2.3) {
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

    // 5. Searchable Drawer Cabinets (Hidden Deep-Sector Escape Key + Triangulation Clues)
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

          if (this.escapePhase && !this.escapeKeyClaimedWorld && !this.escapeKeyDrawerId) {
            this.assignEscapeKeyDrawer();
          }

          if (this.escapePhase && !this.escapeKeyClaimedWorld && dr.id === this.escapeKeyDrawerId) {
            this.escapeKeyClaimedWorld = true;
            dr.loot = 'escape_key';
            dr.lootTaken = false;
            if (dr.lootMesh) dr.rig.itemAnchor.remove(dr.lootMesh);
            dr.lootMesh = createSupplyPickupModel('escape_key');
            dr.lootMesh.visible = true;
            dr.rig.itemAnchor.add(dr.lootMesh);
            soundEngine.playEscapeKeyFound();
            this.inputManager.pushNotification(
              `${p.label} LOCATED THE ESCAPE KEY!`,
              'mission'
            );
            this.showToast(p, 'FOUND ESCAPE KEY!');
          } else {
            if (dr.loot && dr.lootMesh) {
              dr.lootMesh.visible = true;
            }
            if (this.escapePhase && !this.escapeKeyClaimedWorld && this.escapeKeyDrawerId) {
              const targetDr = this.world.drawers.find((cand) => cand.id === this.escapeKeyDrawerId);
              if (targetDr) {
                const dx = targetDr.position.x - p.x;
                const dz = targetDr.position.z - p.z;
                const dist = Math.round(Math.hypot(dx, dz));
                const targetSec = getSectorName(targetDr.position.x, targetDr.position.z);
                const curSec = getSectorName(p.x, p.z);
                const prefix = dr.loot ? `${SUPPLY_META[dr.loot].label} · ` : 'NO KEY · ';
                if (targetSec === curSec) {
                  this.showToast(p, `${prefix}STRONG SIGNAL IN THIS SECTOR!`);
                } else if (dist <= 18) {
                  this.showToast(p, `${prefix}KEYCARD PING NEARBY (< 18m)`);
                } else {
                  const ns = Math.abs(dz) > 8 ? (dz < 0 ? 'N' : 'S') : '';
                  const ew = Math.abs(dx) > 8 ? (dx > 0 ? 'E' : 'W') : '';
                  const bearing = `${ns}${ew}` || 'CENTRAL';
                  this.showToast(p, `${prefix}TRACE PING: ${bearing} WING`);
                }
              }
            } else if (dr.loot && dr.lootMesh) {
              this.showToast(p, `FOUND ${SUPPLY_META[dr.loot].label}`);
            } else {
              this.showToast(p, 'DRAWER ALREADY EMPTY');
            }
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

    const doorPos = cellToWorld(EXIT_DOOR_CENTER_CELL.col, EXIT_DOOR_CENTER_CELL.row);
    const doorDist = Math.hypot(doorPos.x - p.x, doorPos.z - p.z);
    if (!this.exitUnlocked && doorDist < 4.5) {
      if (!this.escapePhase) {
        const curMission = MISSION_SEQUENCE[this.currentMissionIdx]?.shortTitle ?? 'MISSIONS';
        p.prompt = `AIRLOCK SEALED — COMPLETE ${curMission}`;
      } else {
        const hasKey = p.slots.some((s) => s?.type === 'escape_key');
        const rem = Math.max(0, this.keysRequired - this.keysDefeated);
        if (!hasKey) {
          const crewHasKey = this.players.some((pl) => pl.slots.some((s) => s?.type === 'escape_key'));
          p.prompt = crewHasKey
            ? `WAIT FOR ESCAPE KEY CARRIER${rem > 0 ? ` (${rem} KEYS LEFT)` : ''}`
            : 'AIRLOCK LOCKED — FIND THE ESCAPE KEY';
        } else if (rem > 0) {
          p.prompt = `DEFEAT ${rem} MORE KEY${rem === 1 ? '' : 'S'} TO UNLOCK AIRLOCK`;
        } else {
          p.prompt = `[${hintKey}] USE ESCAPE KEY TO UNLOCK AIRLOCK`;
          if (interactPressed) {
            this.tryUnlockAirlockIfReady(p);
          }
        }
      }
    } else if (this.exitUnlocked && doorDist < 4.8 && !isExitZone(p.x, p.z)) {
      p.prompt = 'AIRLOCK OPEN — ENTER EXTRACTION BAY';
    }
  }

  private updatePlayers(dt: number): void {
    const emptyInput: PlayerInputFrame = {
      moveForward: 0,
      moveRight: 0,
      lookYawDelta: 0,
      lookPitchDelta: 0,
      fireHeld: false,
      fireJust: false,
      aimHeld: false,
      interactJust: false,
      reloadJust: false,
      flashlightJust: false,
      jumpJust: false,
      cycleWeaponJust: false,
      directSlotIndex: null,
      swapSlotJust: false,
      swapTargetSlot: null,
      cycleSlotJust: 0,
      useItemJust: false,
      dropItemJust: false,
    };

    for (const p of this.players) {
      if (p.toastTimer > 0) {
        p.toastTimer -= dt;
        if (p.toastTimer <= 0) p.toast = null;
      }
      if (p.damageFlash > 0) p.damageFlash = Math.max(0, p.damageFlash - dt * 2.2);
      if (p.hitmarker > 0) p.hitmarker = Math.max(0, p.hitmarker - dt);
      if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer -= dt;
      p.recoilOffset = THREE.MathUtils.damp(p.recoilOffset, 0, 14, dt);

      if (p.isRemote) {
        // Smooth interpolation for remote LAN teammates
        p.x = THREE.MathUtils.damp(p.x, p.remoteTargetX, 16, dt);
        p.y = THREE.MathUtils.damp(p.y, p.remoteTargetY, 16, dt);
        p.z = THREE.MathUtils.damp(p.z, p.remoteTargetZ, 16, dt);
        let diff = p.remoteTargetYaw - p.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.yaw += diff * Math.min(1, dt * 16);
        p.pitch = THREE.MathUtils.damp(p.pitch, p.remoteTargetPitch, 16, dt);

        p.flashlight.intensity = p.flashlightOn && !p.downed && !p.escaped ? 45.0 : 0;
        if (p.flashlight.intensity > 0) {
          p.flashlight.position.set(p.x, p.y + 1.56, p.z);
          _euler.set(p.pitch, p.yaw, 0, 'YXZ');
          _dir.set(0, 0, -1).applyEuler(_euler).normalize();
          p.flashlightTarget.position.copy(p.flashlight.position).addScaledVector(_dir, 14);
        }
        p.flashlightFill.intensity = 0;
        p.bounceLight.intensity = 0;

        p.avatar.group.position.set(p.x, p.downed ? -0.45 : p.y, p.z);
        p.avatar.group.rotation.y = p.yaw;
        p.avatar.group.rotation.z = p.downed ? Math.PI * 0.44 : 0;
        p.avatar.headGroup.rotation.x = p.pitch;
        continue;
      }

      const activeSlot = this.getSlotForPlayer(this.lanMode !== 'none' ? 0 : p.id);
      const input: PlayerInputFrame = activeSlot
        ? this.inputManager.samplePlayerInput(activeSlot.slotIndex, dt)
        : emptyInput;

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

      const puzzleFrozen = this.activePuzzlePlayerId === p.id;

      if (!p.downed && !p.escaped && !puzzleFrozen) {
        const assistScale = this.computeAimAssistSensitivityScale(
          p,
          activeSlot?.deviceType ?? this.inputManager.getActiveInputMode()
        );
        p.yaw += input.lookYawDelta * assistScale;
        p.pitch = THREE.MathUtils.clamp(
          p.pitch + input.lookPitchDelta * assistScale,
          -1.15,
          1.15
        );

        if (input.swapTargetSlot !== null) {
          if (this.lanMode === 'client') {
            this.lanCallbacks.onClientAction?.({ type: 'swap_slot', slotIndex: p.id, targetSlot: input.swapTargetSlot });
          } else {
            this.swapSlotItems(p, input.swapTargetSlot);
          }
        } else if (input.swapSlotJust) {
          if (this.lanMode === 'client') {
            this.lanCallbacks.onClientAction?.({ type: 'swap_slot', slotIndex: p.id, targetSlot: (p.activeSlot + 1) % INVENTORY_SLOT_COUNT });
          } else {
            this.swapSlotItems(p, p.activeSlot + 1);
          }
        } else if (input.directSlotIndex !== null) {
          this.selectSlot(p, input.directSlotIndex);
          if (this.lanMode === 'client') {
            this.lanCallbacks.onClientAction?.({ type: 'select_slot', slotIndex: p.id, itemSlot: input.directSlotIndex });
          }
        } else if (input.cycleSlotJust !== 0) {
          const nextIdx = ((p.activeSlot + input.cycleSlotJust) % INVENTORY_SLOT_COUNT + INVENTORY_SLOT_COUNT) % INVENTORY_SLOT_COUNT;
          this.selectSlot(p, nextIdx);
          if (this.lanMode === 'client') {
            this.lanCallbacks.onClientAction?.({ type: 'select_slot', slotIndex: p.id, itemSlot: nextIdx });
          }
        }

        if (input.dropItemJust) {
          if (this.lanMode === 'client') {
            this.lanCallbacks.onClientAction?.({ type: 'drop', slotIndex: p.id });
          } else {
            this.dropActiveItem(p);
          }
        }

        const heldItem = p.slots[p.activeSlot];
        const holdingGun = heldItem?.type === 'gun';

        p.aiming = holdingGun && input.aimHeld;
        const targetFov = p.aiming ? Math.max(48, this.settings.fov - 12) : this.settings.fov;
        if (Math.abs(p.camera.fov - targetFov) > 0.1) {
          p.camera.fov = THREE.MathUtils.damp(p.camera.fov, targetFov, 14, dt);
          p.camera.updateProjectionMatrix();
        }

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
            this.securityUnlocked,
            this.world.propColliders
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

        if (heldItem?.type === 'flashlight' && p.flashlightOn) {
          p.flashlightCharge = Math.max(0, p.flashlightCharge - FLASHLIGHT_DRAIN_PER_SEC * dt);
          if (p.flashlightCharge <= 0) {
            p.flashlightOn = false;
            soundEngine.playFlashlightClick(false, true);
            this.showToast(p, 'FLASHLIGHT DEPLETED');
          }
        }

        if (input.flashlightJust) this.toggleFlashlight(p);
        if (input.reloadJust && holdingGun) this.startReload(p);
        if (input.cycleWeaponJust) this.cycleWeapon(p, 1);
        if (input.useItemJust) {
          if (this.lanMode === 'client' && (heldItem?.type === 'bandage' || heldItem?.type === 'medkit')) {
            this.lanCallbacks.onClientAction?.({ type: 'use_item', slotIndex: p.id });
          } else {
            this.useInventorySlot(p);
          }
        }

        if (this.lanMode === 'client') {
          this.updatePlayerInteractionPromptOnly(p, input.interactJust);
        } else {
          this.updatePlayerInteraction(p, input.interactJust);
        }

        const activeNow = p.slots[p.activeSlot];
        if (activeNow?.type === 'gun') {
          const spec = WEAPON_SPECS[p.weapon];
          if (spec.automatic ? input.fireHeld : input.fireJust) {
            this.fireWeapon(p);
          }
        } else if (activeNow?.type === 'flashlight') {
          if (input.fireJust) this.toggleFlashlight(p);
        } else if (activeNow?.type === 'bandage' || activeNow?.type === 'medkit') {
          if (input.fireJust) {
            if (this.lanMode === 'client') {
              this.lanCallbacks.onClientAction?.({ type: 'use_item', slotIndex: p.id });
            } else {
              this.useSelectedConsumable(p);
            }
          }
        }

        // Auto-breach airlock if carrier brings Escape Key right up to the door after meeting requirements
        if (this.lanMode !== 'client') {
          this.tryUnlockAirlockIfReady(p);
        }

        if (this.lanMode !== 'client' && this.exitUnlocked && isExitZone(p.x, p.z)) {
          p.escaped = true;
          this.escapeOrder.push(p.id);
          p.escapeRank = this.escapeOrder.length;
          p.escapeTime = this.elapsedSeconds;
          soundEngine.playPickup('heal');
          this.showToast(p, `EXTRACTED (#${p.escapeRank})!`);
        }

        // Smooth weapon & held-tool viewmodel kinematics
        const targetSwayX = THREE.MathUtils.clamp(-input.lookYawDelta * 0.45, -0.042, 0.042);
        const targetSwayY = THREE.MathUtils.clamp(-input.lookPitchDelta * 0.36, -0.036, 0.036);
        p.swayX = THREE.MathUtils.damp(p.swayX, targetSwayX, 11, dt);
        p.swayY = THREE.MathUtils.damp(p.swayY, targetSwayY, 11, dt);
      } else if (puzzleFrozen) {
        p.aiming = false;
        p.swayX = THREE.MathUtils.damp(p.swayX, 0, 10, dt);
        p.swayY = THREE.MathUtils.damp(p.swayY, 0, 10, dt);
        p.prompt = 'INTERACTING WITH STATION TERMINAL...';
      } else if (p.downed) {
        p.aiming = false;
        p.prompt = 'DOWNED — TEAMMATE CAN REVIVE WITH BANDAGE OR MEDKIT';
      } else {
        p.aiming = false;
        p.prompt = 'EXTRACTED';
      }

      p.equipAnim = THREE.MathUtils.damp(p.equipAnim, 0, 13, dt);
      p.slideKick = THREE.MathUtils.damp(p.slideKick, 0, 24, dt);

      const slotInfo = this.getSlotForPlayer(this.lanMode !== 'none' ? 0 : p.id);
      if (!slotInfo && !p.prompt) {
        p.prompt = `NO INPUT ASSIGNED FOR ${p.label}`;
      } else if (slotInfo && !slotInfo.connected && !p.prompt) {
        p.prompt = `${p.label} CONTROLLER DISCONNECTED — RECONNECT TO RESUME`;
      }

      const bobY = p.downed ? 0.52 : 1.62 + Math.sin(p.bobPhase) * 0.032;
      p.camera.position.set(p.x, p.y + bobY, p.z);
      const shake = p.damageFlash * 0.05;
      p.camera.rotation.order = 'YXZ';
      p.camera.rotation.y = p.yaw + (shake > 0 ? (Math.random() - 0.5) * shake : 0);
      p.camera.rotation.x = p.downed ? -0.35 : p.pitch + p.recoilOffset * 0.45;
      p.camera.rotation.z = p.downed ? 0.42 : 0;

      const activeSlotItem = p.slots[p.activeSlot];
      const activeType = activeSlotItem?.type ?? null;
      const litFlashlight = this.isHoldingFlashlightLit(p);

      WEAPON_ORDER.forEach((w) => {
        p.viewmodels[w].group.visible = activeType === 'gun' && p.weapon === w;
      });
      p.flashlightViewmodel.group.visible = activeType === 'flashlight';
      p.flashlightViewmodel.beamCone.visible = litFlashlight;
      p.flashlightViewmodel.lensMat.emissiveIntensity = litFlashlight ? 1.2 : 0.08;
      p.bandageViewmodel.visible = activeType === 'bandage';
      p.medkitViewmodel.visible = activeType === 'medkit';
      p.escapeKeyViewmodel.visible = activeType === 'escape_key';

      const reloadProg = p.reloading
        ? 1 - p.reloadTimer / WEAPON_SPECS[p.weapon].reloadTime
        : 0;
      const reloadCurve = p.reloading ? Math.sin(reloadProg * Math.PI) : 0;
      const equipDip = p.equipAnim * 0.14;
      const idleBreathY = Math.sin(this.elapsedSeconds * 1.9 + p.id) * 0.0032;
      const idleBreathX = Math.cos(this.elapsedSeconds * 1.15 + p.id) * 0.002;
      const walkScale = p.aiming ? 0.35 : 1.0;
      const bobOffsetX = Math.cos(p.bobPhase * 0.5) * 0.009 * walkScale;
      const bobOffsetY = Math.sin(p.bobPhase) * 0.007 * walkScale;

      const aimX = p.aiming ? 0.04 : 0.21;
      const aimY = p.aiming ? -0.148 : -0.198;
      const aimZ = p.aiming ? -0.27 : -0.32;
      p.viewmodelRoot.position.set(
        THREE.MathUtils.damp(
          p.viewmodelRoot.position.x,
          aimX + p.swayX + idleBreathX + bobOffsetX,
          16,
          dt
        ),
        aimY + p.swayY + idleBreathY + bobOffsetY - reloadCurve * 0.12 - equipDip,
        aimZ + p.recoilOffset * 0.42
      );
      p.viewmodelRoot.rotation.set(
        p.recoilOffset * 1.25 - reloadCurve * 0.42 - p.equipAnim * 0.35,
        p.swayX * 0.85,
        reloadCurve * 0.32 - p.swayX * 0.55
      );

      const activeVm = p.viewmodels[p.weapon];
      activeVm.slideOrBolt.position.z = p.slideKick * 0.046;
      if (p.reloading) {
        const magPhase = Math.max(0, Math.sin(THREE.MathUtils.clamp((reloadProg - 0.12) / 0.76, 0, 1) * Math.PI));
        activeVm.magGroup.position.set(0, -magPhase * 0.15, magPhase * 0.025);
      } else {
        activeVm.magGroup.position.set(0, 0, 0);
      }

      const showFlash = activeType === 'gun' && p.muzzleFlashTimer > 0;
      activeVm.muzzleFlash.visible = showFlash;
      if (showFlash) {
        activeVm.muzzleFlash.rotation.z += 0.9;
        const flashScale = 0.85 + Math.random() * 0.4;
        activeVm.muzzleFlash.scale.setScalar(flashScale);
      }

      if (litFlashlight) {
        const lowFlicker =
          p.flashlightCharge < 15 && Math.sin(this.elapsedSeconds * 31 + p.id) > 0.72 ? 0.3 : 1.0;
        p.flashlight.intensity = 36.0 * lowFlicker;
        p.flashlight.position.copy(p.camera.position);

        const skipSecondaryLights = this.settings.graphicsPreset === 'low';
        p.flashlightFill.intensity = skipSecondaryLights ? 0 : 10.5 * lowFlicker;
        p.flashlightFill.position.copy(p.camera.position);

        _euler.set(p.pitch, p.yaw, 0, 'YXZ');
        _dir.set(0, 0, -1).applyEuler(_euler).normalize();
        p.flashlightTarget.position.copy(p.camera.position).addScaledVector(_dir, 14);

        if (skipSecondaryLights) {
          p.bounceLight.intensity = 0;
          p.flashlight.distance = 40;
        } else {
          // Fast O(1) DDA grid + prop collider raymarch for bounced flashlight spill
          const wallDist = raycastGridDistance(
            p.camera.position.x,
            p.camera.position.y,
            p.camera.position.z,
            _dir.x,
            _dir.y,
            _dir.z,
            40,
            this.exitUnlocked,
            this.securityUnlocked,
            this.world.propColliders
          );
          if (wallDist < 39.9) {
            const hitDist = Math.max(0.5, wallDist - 0.55);
            p.bounceLight.position.copy(p.camera.position).addScaledVector(_dir, hitDist);
            p.bounceLight.intensity = 4.8 * lowFlicker * Math.max(0.35, 1 - hitDist / 38);
            p.flashlight.distance = Math.min(42, wallDist + 2.2);
            p.flashlightFill.distance = Math.min(24, wallDist + 1.8);
          } else {
            p.bounceLight.position.copy(p.camera.position).addScaledVector(_dir, 18);
            p.bounceLight.intensity = 2.0 * lowFlicker;
            p.flashlight.distance = 42;
            p.flashlightFill.distance = 22;
          }
        }
      } else {
        p.flashlight.intensity = 0;
        p.flashlightFill.intensity = 0;
        p.bounceLight.intensity = 0;
      }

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
    const open = dirs.filter(([dc, dr]) =>
      !isWallCell(cell.col + dc, cell.row + dr, this.exitUnlocked, this.securityUnlocked)
    );
    if (open.length === 0) return cellToWorld(cell.col, cell.row);
    const pick = open[Math.floor(Math.random() * open.length)];
    return cellToWorld(cell.col + pick[0], cell.row + pick[1]);
  }

  private updateKeys(dt: number): void {
    const livingPlayers = this.players.filter((pl) => !pl.downed && !pl.escaped);
    const listeners: AudioListenerPose[] = livingPlayers
      .filter((pl) => !pl.isRemote)
      .map((pl) => ({ x: pl.x, z: pl.z, yaw: pl.yaw }));

    if (this.lanMode === 'client') {
      const spatialKeys: SpatialKeyPose[] = this.keys.map((k) => ({
        id: k.id,
        x: k.x,
        z: k.z,
        activeChasing: k.state === 'chase' || k.state === 'windup',
      }));
      soundEngine.updateKeySpatialAudio(
        listeners,
        spatialKeys,
        dt,
        this.phase === 'playing',
        this.escapePhase
      );

      // On LAN clients, smoothly animate & interpolate remote authoritative Key entities
      for (const k of this.keys) {
        const strideSpeed = k.state === 'chase' ? 6.8 : 4.2;
        k.bobPhase += dt * strideSpeed;
        k.rig.eyeMat.emissive.setHex(k.state === 'roam' ? 0xffffff : 0xff2e2e);
        k.rig.bowGroup.rotation.z = Math.sin(k.bobPhase * 0.7) * 0.08;
        k.rig.coreGroup.position.y = 0.25 + Math.sin(k.bobPhase) * 0.08;
        const swing = Math.sin(k.bobPhase * 1.45) * (k.state === 'chase' ? 0.62 : 0.22);
        k.rig.leftArm.rotation.x = swing;
        k.rig.rightArm.rotation.x = -swing;
        const deltaPos = Math.hypot(k.rig.group.position.x - k.x, k.rig.group.position.z - k.z);
        k.rig.group.position.x = THREE.MathUtils.damp(k.rig.group.position.x, k.x, 14, dt);
        k.rig.group.position.z = THREE.MathUtils.damp(k.rig.group.position.z, k.z, 14, dt);
        k.rig.group.rotation.y = k.yaw;

        const stepNow = Math.floor(k.bobPhase / Math.PI);
        if (stepNow !== k.stridePhaseStep && (deltaPos > 0.02 || k.state === 'chase')) {
          k.stridePhaseStep = stepNow;
          soundEngine.playKeyFootstep(k.x, k.z, k.state === 'chase');
        }
        if (k.state === 'chase') {
          k.chaseRoarTimer -= dt;
          if (k.chaseRoarTimer <= 0) {
            soundEngine.playKeyRoar(k.x, k.z, 'chase');
            k.chaseRoarTimer = 4.2 + Math.random() * 2.4;
          }
        }
      }
      return;
    }

    const spatialKeys: SpatialKeyPose[] = this.keys.map((k) => ({
      id: k.id,
      x: k.x,
      z: k.z,
      activeChasing: k.state === 'chase' || k.state === 'windup',
    }));
    soundEngine.updateKeySpatialAudio(
      listeners,
      spatialKeys,
      dt,
      this.phase === 'playing',
      this.escapePhase
    );

    for (const k of this.keys) {
      k.bobPhase += dt * (k.state === 'chase' ? 6.6 : 4.2);
      if (k.attackCooldown > 0) k.attackCooldown -= dt;
      if (k.alertCooldown > 0) k.alertCooldown -= dt;
      if (k.hitFlashTimer > 0) k.hitFlashTimer -= dt;
      if (k.pathCooldown > 0) k.pathCooldown -= dt;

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
          soundEngine.playKeyRoar(k.x, k.z, 'alert');
          k.alertCooldown = 4.0;
          k.chaseRoarTimer = 3.8 + Math.random() * 2.0;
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
        k.chaseRoarTimer -= dt;
        if (k.chaseRoarTimer <= 0) {
          soundEngine.playKeyRoar(k.x, k.z, 'chase');
          k.chaseRoarTimer = 4.0 + Math.random() * 2.5;
        }

        const dToTarget = Math.hypot(targetPlayer.x - k.x, targetPlayer.z - k.z);
        if (dToTarget < 1.65 && k.attackCooldown <= 0) {
          k.state = 'windup';
          k.windupTimer = 0.34;
          soundEngine.playKeyRoar(k.x, k.z, 'attack');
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
          k.pathTargetX = moveTargetX;
          k.pathTargetZ = moveTargetZ;
        } else {
          if (k.pathCooldown <= 0 || Math.hypot(k.pathTargetX - k.x, k.pathTargetZ - k.z) < 0.65) {
            const nextStep = findNextPathTarget(
              k.x,
              k.z,
              targetPlayer.x,
              targetPlayer.z,
              this.exitUnlocked,
              this.securityUnlocked
            );
            k.pathTargetX = nextStep.x;
            k.pathTargetZ = nextStep.z;
            k.pathCooldown = 0.24;
          }
          moveTargetX = k.pathTargetX;
          moveTargetZ = k.pathTargetZ;
        }
      } else {
        const patrolPos = cellToWorld(k.patrolCell.col, k.patrolCell.row);
        if (Math.hypot(patrolPos.x - k.x, patrolPos.z - k.z) < 1.45) {
          k.patrolCell = KEY_SPAWN_CELLS[Math.floor(Math.random() * KEY_SPAWN_CELLS.length)];
          k.pathCooldown = 0;
        }
        if (k.pathCooldown <= 0 || Math.hypot(k.pathTargetX - k.x, k.pathTargetZ - k.z) < 0.65) {
          const nextStep = findNextPathTarget(
            k.x,
            k.z,
            patrolPos.x,
            patrolPos.z,
            this.exitUnlocked,
            this.securityUnlocked
          );
          k.pathTargetX = nextStep.x;
          k.pathTargetZ = nextStep.z;
          k.pathCooldown = 0.32;
        }
        moveTargetX = k.pathTargetX;
        moveTargetZ = k.pathTargetZ;
      }

      if (k.stuckTimer > 0.32) {
        const unstick = this.pickWalkableNeighborCenter(k.x, k.z);
        moveTargetX = unstick.x;
        moveTargetZ = unstick.z;
        k.pathTargetX = unstick.x;
        k.pathTargetZ = unstick.z;
        if (k.stuckTimer > 0.75) {
          k.patrolCell = KEY_SPAWN_CELLS[Math.floor(Math.random() * KEY_SPAWN_CELLS.length)];
          k.stuckTimer = 0;
          k.pathCooldown = 0;
        }
      }

      const prevX = k.x;
      const prevZ = k.z;
      const dx = moveTargetX - k.x;
      const dz = moveTargetZ - k.z;
      const dist = Math.hypot(dx, dz);
      let movedDist = 0;

      if (dist > 0.05) {
        const vx = (dx / dist) * moveSpeed * dt;
        const vz = (dz / dist) * moveSpeed * dt;
        const resolved = resolveCircleGridCollision(
          k.x + vx,
          k.z + vz,
          0.4,
          this.exitUnlocked,
          this.securityUnlocked,
          this.world.propColliders
        );
        k.x = resolved.x;
        k.z = resolved.z;

        movedDist = Math.hypot(k.x - prevX, k.z - prevZ);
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

      const stepNow = Math.floor(k.bobPhase / Math.PI);
      if (stepNow !== k.stridePhaseStep && movedDist > 0.008) {
        k.stridePhaseStep = stepNow;
        soundEngine.playKeyFootstep(k.x, k.z, k.state === 'chase');
      }

      k.rig.group.position.set(k.x, 0, k.z);
      k.rig.group.rotation.y = k.yaw;
      k.rig.coreGroup.position.y = 0.25 + Math.sin(k.bobPhase) * 0.08;
      const swing = Math.sin(k.bobPhase * 1.45) * (k.state === 'chase' ? 0.62 : 0.22);
      k.rig.leftArm.rotation.x = swing;
      k.rig.rightArm.rotation.x = -swing;
    }
  }

  private damagePlayer(p: PlayerEntity, amount: number): void {
    if (p.downed || p.escaped || this.lanMode === 'client') return;
    p.hp = Math.max(0, p.hp - amount);
    p.damageFlash = 1.0;
    soundEngine.playPlayerHurt();

    if (p.hp <= 0) {
      p.downed = true;
      p.flashlightOn = false;
      if (this.activePuzzlePlayerId === p.id) {
        this.activePuzzlePlayerId = null;
      }
      const keyIdx = p.slots.findIndex((s) => s?.type === 'escape_key');
      if (keyIdx !== -1) {
        p.slots[keyIdx] = null;
        this.world.spawnDroppedSupply('escape_key', p.x + 0.45, p.z + 0.45);
        this.inputManager.pushNotification(
          `ESCAPE KEY DROPPED BY ${p.label}!`,
          'warn'
        );
      }
      this.showToast(p, 'CRITICAL — DOWNED!');
    }
  }

  private checkEndConditions(): void {
    if (this.phase !== 'playing' || this.lanMode === 'client') return;

    const standing = this.players.filter((pl) => !pl.downed && !pl.escaped);
    const escaped = this.players.filter((pl) => pl.escaped);

    if (escaped.length > 0 && standing.length === 0) {
      this.phase = 'victory';
      this.activePuzzlePlayerId = null;
      this.releasePointerLock();
      soundEngine.silenceAllKeyVoices();
      soundEngine.playOutcome(true);
      if (this.lanMode === 'host') {
        this.lanCallbacks.onHostMatchState?.(this.buildNetMatchState());
      }
      this.emitHud();
      return;
    }

    if (standing.length === 0 && escaped.length === 0) {
      this.phase = 'gameover';
      this.activePuzzlePlayerId = null;
      this.releasePointerLock();
      soundEngine.silenceAllKeyVoices();
      soundEngine.playOutcome(false);
      if (this.lanMode === 'host') {
        this.lanCallbacks.onHostMatchState?.(this.buildNetMatchState());
      }
      this.emitHud();
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particlePool.length; i++) {
      const pt = this.particlePool[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.mesh.visible = false;
        continue;
      }
      const posAttr = pt.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let j = 0; j < pt.activeCount; j++) {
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
      pt.mat.opacity = pt.life / pt.maxLife;
    }
  }

  private getViewportRects(count: PlayerCount, totalW: number, totalH: number) {
    if (count === 1 || this.lanMode !== 'none') {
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

  private updateKeyLodsAndCulling(cam: THREE.PerspectiveCamera, maxDist: number): void {
    const maxDistSq = (maxDist + 8) * (maxDist + 8);
    for (let i = 0; i < this.keys.length; i++) {
      const k = this.keys[i];
      const dx = k.x - cam.position.x;
      const dz = k.z - cam.position.z;
      const visible = dx * dx + dz * dz <= maxDistSq;
      k.rig.group.visible = visible;
      if (visible) k.rig.lod.update(cam);
    }
  }

  private renderScene(): void {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    const presetCfg = GRAPHICS_PRESETS[this.settings.graphicsPreset] ?? GRAPHICS_PRESETS.medium;
    const maxLights = presetCfg.maxLightsPerViewport;

    if (!this.isSoftwareGl && this.settings.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    if (this.phase === 'menu' || this.players.length === 0) {
      this.updateKeyLodsAndCulling(this.menuCamera, this.settings.renderDistance);
      this.world.assignLightsForCamera(
        this.menuCamera.position.x,
        this.menuCamera.position.z,
        false,
        maxLights,
        this.elapsedSeconds
      );
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      if (this.bloomComposer) {
        this.renderPass!.camera = this.menuCamera;
        this.bloomComposer.render();
      } else {
        this.renderer.render(this.scene, this.menuCamera);
      }
      return;
    }

    if (this.lanMode !== 'none') {
      const localP = this.findPlayerBySlot(this.lanLocalSlotIndex) ?? this.players[0];
      if (!localP) return;
      localP.camera.aspect = w / Math.max(1, h);
      localP.camera.updateProjectionMatrix();
      for (let j = 0; j < this.players.length; j++) {
        const pl = this.players[j];
        pl.viewmodelRoot.visible = pl.id === localP.id && !localP.downed && !localP.escaped;
        pl.avatar.group.visible = pl.id !== localP.id;
      }
      this.updateKeyLodsAndCulling(localP.camera, this.settings.renderDistance);
      this.world.assignLightsForCamera(
        localP.x,
        localP.z,
        this.escapePhase,
        maxLights,
        this.elapsedSeconds
      );
      this.renderer.setScissorTest(false);
      this.renderer.setViewport(0, 0, w, h);
      if (this.bloomComposer) {
        this.renderPass!.camera = localP.camera;
        this.bloomComposer.render();
      } else {
        this.renderer.render(this.scene, localP.camera);
      }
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

      this.updateKeyLodsAndCulling(p.camera, this.settings.renderDistance);
      this.world.assignLightsForCamera(
        p.x,
        p.z,
        this.escapePhase,
        maxLights,
        this.elapsedSeconds
      );

      this.renderer.setViewport(vp.x, vp.y, vp.w, vp.h);
      this.renderer.setScissor(vp.x, vp.y, vp.w, vp.h);
      if (this.bloomComposer && this.players.length === 1) {
        this.renderer.setScissorTest(false);
        this.renderPass!.camera = p.camera;
        this.bloomComposer.render();
      } else {
        this.renderer.render(this.scene, p.camera);
      }
    }
    this.renderer.setScissorTest(false);
  }

  private getCurrentMissionProgress(): { done: number; max: number } {
    if (this.currentMissionIdx === 0) {
      return { done: this.wireMatched.filter(Boolean).length, max: 5 };
    }
    if (this.currentMissionIdx === 1) {
      return {
        done: this.commsLocked.filter(Boolean).length,
        max: 4,
      };
    }
    if (this.currentMissionIdx === 2) {
      return { done: this.exitValves.filter(Boolean).length, max: 6 };
    }
    return { done: 3, max: 3 };
  }

  // =========================================================================
  // REAL LAN MULTIPLAYER STATE SERIALIZATION & CLIENT RECONCILIATION
  // =========================================================================

  private updatePlayerInteractionPromptOnly(p: PlayerEntity, interactPressed: boolean): void {
    p.prompt = null;
    if (p.downed || p.escaped) return;
    const devType = this.getSlotDeviceType(0);
    const hintKey = getControlHintsForDevice(devType, this.settings.keybinds).interact;

    for (const ms of this.world.missionStations) {
      if (Math.hypot(ms.position.x - p.x, ms.position.z - p.z) < 2.5) {
        const def = MISSION_SEQUENCE.find((m) => m.id === ms.missionId)!;
        if (ms.completed) p.prompt = `${def.shortTitle} COMPLETE`;
        else if (def.index === this.currentMissionIdx) {
          p.prompt = `[${hintKey}] ${def.title.toUpperCase()}`;
          if (interactPressed && this.activePuzzlePlayerId === null) {
            this.activePuzzlePlayerId = p.id;
            if (devType === 'keyboard_mouse') this.releasePointerLock();
            this.emitHud();
          }
        } else {
          p.prompt = `OFFLINE — COMPLETE ${MISSION_SEQUENCE[this.currentMissionIdx]?.shortTitle ?? 'MISSION'} FIRST`;
        }
        return;
      }
    }

    if (interactPressed) {
      this.lanCallbacks.onClientAction?.({ type: 'interact', slotIndex: p.id });
    }

    if (!this.securityUnlocked && Math.hypot(this.world.securityTerminalPos.x - p.x, this.world.securityTerminalPos.z - p.z) < 2.35) {
      p.prompt = `[${hintKey}] OVERRIDE SECURITY ARMORY LOCK`;
      return;
    }
    for (const ws of this.world.worldSupplies) {
      if (!ws.collected && Math.hypot(ws.position.x - p.x, ws.position.z - p.z) < 2.3) {
        p.prompt = `[${hintKey}] PICK UP ${SUPPLY_META[ws.type].label}`;
        return;
      }
    }
    for (const dr of this.world.drawers) {
      if (Math.hypot(dr.position.x - p.x, dr.position.z - p.z) <= 2.35) {
        if (!dr.opened) p.prompt = `[${hintKey}] SEARCH DRAWER`;
        else if (dr.loot && !dr.lootTaken) p.prompt = `[${hintKey}] TAKE ${SUPPLY_META[dr.loot].label}`;
        else p.prompt = 'DRAWER ALREADY SEARCHED (EMPTY)';
        return;
      }
    }
  }

  public applyRemotePlayerPose(pose: NetPlayerPose): void {
    const target = this.findPlayerBySlot(pose.slotIndex);
    if (!target || !target.isRemote) return;
    target.remoteTargetX = pose.x;
    target.remoteTargetY = pose.y;
    target.remoteTargetZ = pose.z;
    target.remoteTargetYaw = pose.yaw;
    target.remoteTargetPitch = pose.pitch;
    target.flashlightOn = pose.flashlightOn;
    target.weapon = pose.weapon;
  }

  public applyRemoteClientAction(action: LanGameAction): void {
    if (this.lanMode !== 'host') return;
    const p = this.findPlayerBySlot(action.slotIndex);
    if (!p) return;

    if (action.type === 'fire') {
      p.weapon = action.weapon;
      this.fireWeapon(p, action.yaw, action.pitch);
    } else if (action.type === 'interact') {
      this.updatePlayerInteraction(p, true);
    } else if (action.type === 'drop') {
      this.dropActiveItem(p);
    } else if (action.type === 'use_item') {
      this.useInventorySlot(p);
    } else if (action.type === 'select_slot') {
      this.selectSlot(p, action.itemSlot);
    } else if (action.type === 'swap_slot') {
      this.swapSlotItems(p, action.targetSlot);
    } else if (action.type === 'puzzle_wire') {
      this.executeWirePuzzle(action.leftIdx, action.rightIdx);
    } else if (action.type === 'puzzle_comms') {
      this.executeCommsBandPuzzle(action.bandIdx, action.val);
    } else if (action.type === 'puzzle_comms_lock') {
      this.executeCommsLockPuzzle(action.bandIdx);
    } else if (action.type === 'puzzle_valve') {
      this.executeExitValvePuzzle(action.valveIdx);
    }
  }

  public buildNetMatchState(): NetMatchState {
    const keys: NetKeyPose[] = this.keys.map((k) => ({
      id: k.id,
      x: +k.x.toFixed(2),
      z: +k.z.toFixed(2),
      yaw: +k.yaw.toFixed(2),
      hp: k.hp,
      state: k.state,
    }));

    const players: NetPlayerPose[] = this.players.map((p) => ({
      slotIndex: p.id,
      username: p.label,
      x: +p.x.toFixed(2),
      y: +p.y.toFixed(2),
      z: +p.z.toFixed(2),
      yaw: +p.yaw.toFixed(3),
      pitch: +p.pitch.toFixed(3),
      hp: Math.ceil(p.hp),
      downed: p.downed,
      escaped: p.escaped,
      escapeRank: p.escapeRank,
      escapeTime: p.escapeTime,
      flashlightOn: p.flashlightOn,
      flashlightCharge: Math.round(p.flashlightCharge),
      weapon: p.weapon,
      magAmmo: { ...p.magAmmo },
      activeItemType: p.slots[p.activeSlot]?.type ?? null,
      activeSlot: p.activeSlot,
      slots: p.slots.map((s) => (s ? { ...s } : null)),
      reserveAmmo: p.reserveAmmo,
      kills: p.kills,
    }));

    const activeIds = new Set(players.map((p) => p.slotIndex));
    const preservedPlayers = this.dormantOnlineSlots
      .filter((dp) => !activeIds.has(dp.slotIndex))
      .map((dp) => ({
        ...dp,
        magAmmo: dp.magAmmo ? { ...dp.magAmmo } : undefined,
        slots: dp.slots ? dp.slots.map((s) => (s ? { ...s } : null)) : undefined,
      }));

    return {
      roomId: this.lanRoomId ?? '',
      phase: this.phase,
      elapsedSeconds: +this.elapsedSeconds.toFixed(1),
      keysDefeated: this.keysDefeated,
      keysRequired: this.keysRequired,
      securityUnlocked: this.securityUnlocked,
      exitUnlocked: this.exitUnlocked,
      currentMissionIdx: this.currentMissionIdx,
      escapePhase: this.escapePhase,
      escapeKeyClaimedWorld: this.escapeKeyClaimedWorld,
      escapeKeyDrawerId: this.escapeKeyDrawerId,
      escapeOrder: [...this.escapeOrder],
      wireMatched: [...this.wireMatched],
      wireRightOrder: [...this.wireRightOrder],
      wireStrippedMask: [...this.wireStrippedMask],
      commsBands: [...this.commsBands],
      commsTargets: [...this.commsTargets],
      commsLocked: [...this.commsLocked],
      exitValves: [...this.exitValves],
      exitValvePressures: [...this.exitValvePressures],
      openedDrawerIds: this.world.drawers.filter((d) => d.opened).map((d) => d.id),
      openedDrawerLoots: this.world.drawers
        .filter((d) => d.opened)
        .map((d) => ({ id: d.id, loot: d.loot, lootTaken: d.lootTaken })),
      takenDrawerIds: this.world.drawers.filter((d) => d.lootTaken).map((d) => d.id),
      collectedSupplyIds: this.world.worldSupplies
        .filter((ws) => !ws.isDrop && ws.collected)
        .map((ws) => ws.id),
      droppedSupplies: this.world.worldSupplies
        .filter((ws) => ws.isDrop && !ws.collected)
        .map((ws) => ({
          id: ws.id,
          type: ws.type,
          x: +ws.position.x.toFixed(2),
          z: +ws.position.z.toFixed(2),
        })),
      players,
      preservedPlayers,
      keys,
    };
  }

  private applyRestoredOnlineState(state: NetMatchState, restoreKeys: boolean): void {
    this.keysDefeated = state.keysDefeated;
    this.keysRequired = state.keysRequired;
    this.securityUnlocked = state.securityUnlocked;
    this.exitUnlocked = state.exitUnlocked;
    this.elapsedSeconds = state.elapsedSeconds ?? 0;
    this.currentMissionIdx = state.currentMissionIdx;
    this.escapePhase = state.escapePhase;
    this.escapeKeyClaimedWorld = state.escapeKeyClaimedWorld;
    this.escapeKeyDrawerId = state.escapeKeyDrawerId ?? null;
    this.escapeOrder = [...(state.escapeOrder ?? [])];
    this.normalizeLoadedPuzzleArrays(
      state.wireMatched,
      state.wireRightOrder,
      state.wireStrippedMask,
      state.commsBands,
      state.commsTargets,
      state.commsLocked,
      state.exitValves,
      state.exitValvePressures
    );

    this.world.setSecurityUnlocked(this.securityUnlocked);
    this.world.setExitUnlocked(this.exitUnlocked);
    this.world.setMissionProgressVisual(
      'electrical',
      this.wireMatched.filter(Boolean).length,
      this.currentMissionIdx > 0
    );
    this.world.setMissionProgressVisual(
      'comms',
      this.commsLocked.filter(Boolean).length,
      this.currentMissionIdx > 1
    );
    this.world.setMissionProgressVisual(
      'exit_repair',
      this.exitValves.filter(Boolean).length,
      this.currentMissionIdx > 2
    );

    const openedDrawers = Array.isArray(state.openedDrawerLoots)
      ? state.openedDrawerLoots
      : state.openedDrawerIds.map((id) => {
          const takenSet = new Set(state.takenDrawerIds);
          const localDr = this.world.drawers.find((d) => d.id === id);
          return {
            id,
            loot: localDr?.loot ?? null,
            lootTaken: takenSet.has(id),
          };
        });

    this.world.restoreWorldState({
      openedDrawers,
      collectedSupplyIds: state.collectedSupplyIds ?? [],
      droppedSupplies: (state.droppedSupplies ?? []).map((ds) => ({
        type: ds.type,
        x: ds.x,
        z: ds.z,
      })),
    });

    const allSavedPoses = [...(state.players ?? []), ...(state.preservedPlayers ?? [])];
    const activeSlotIds = new Set(this.players.map((p) => p.id));

    for (const np of allSavedPoses) {
      const pl = this.findPlayerBySlot(np.slotIndex);
      if (!pl) continue;
      pl.x = np.x;
      pl.y = np.y;
      pl.z = np.z;
      pl.yaw = np.yaw;
      pl.pitch = np.pitch;
      pl.remoteTargetX = np.x;
      pl.remoteTargetY = np.y;
      pl.remoteTargetZ = np.z;
      pl.remoteTargetYaw = np.yaw;
      pl.remoteTargetPitch = np.pitch;
      pl.hp = np.hp;
      pl.downed = np.downed;
      pl.escaped = np.escaped;
      pl.escapeRank = np.escapeRank;
      pl.escapeTime = np.escapeTime;
      pl.flashlightOn = np.flashlightOn;
      pl.flashlightCharge = np.flashlightCharge;
      pl.weapon = np.weapon;
      if (np.magAmmo) pl.magAmmo = { ...np.magAmmo };
      if (typeof np.activeSlot === 'number') pl.activeSlot = np.activeSlot;
      if (Array.isArray(np.slots)) {
        pl.slots = np.slots.map((s) => (s ? { ...s } : null));
      }
      if (typeof np.reserveAmmo === 'number') pl.reserveAmmo = np.reserveAmmo;
      pl.kills = np.kills ?? 0;
    }

    this.dormantOnlineSlots = allSavedPoses
      .filter((np) => !activeSlotIds.has(np.slotIndex))
      .map((np) => ({
        ...np,
        magAmmo: np.magAmmo ? { ...np.magAmmo } : undefined,
        slots: np.slots ? np.slots.map((s) => (s ? { ...s } : null)) : undefined,
      }));

    if (restoreKeys && Array.isArray(state.keys)) {
      let maxKeyId = 0;
      for (const nk of state.keys) {
        if (nk.id > maxKeyId) maxKeyId = nk.id;
        const ent = this.spawnKeyAt(
          { x: nk.x, z: nk.z },
          nk.state === 'roam' ? 'roam' : 'chase',
          null,
          nk.id
        );
        ent.yaw = nk.yaw;
        ent.hp = nk.hp;
        if (nk.state === 'windup') ent.state = 'windup';
      }
      this.nextKeyId = Math.max(this.nextKeyId, maxKeyId + 1);
    }

    if (this.escapePhase) {
      this.fog.color.setHex(0x100305);
      (this.scene.background as THREE.Color).setHex(0x0b0204);
    }
  }

  public applyNetMatchState(state: NetMatchState): void {
    if (this.lanMode !== 'client') return;

    this.keysDefeated = state.keysDefeated;
    this.keysRequired = state.keysRequired;
    if (this.securityUnlocked !== state.securityUnlocked) {
      this.securityUnlocked = state.securityUnlocked;
      this.world.setSecurityUnlocked(state.securityUnlocked);
    }
    if (this.exitUnlocked !== state.exitUnlocked) {
      this.exitUnlocked = state.exitUnlocked;
      this.world.setExitUnlocked(state.exitUnlocked);
      if (state.exitUnlocked) soundEngine.playExitUnlocked();
    }

    if (state.currentMissionIdx > this.currentMissionIdx) {
      this.activePuzzlePlayerId = null;
      soundEngine.playMissionComplete();
    }
    this.currentMissionIdx = state.currentMissionIdx;
    if (state.escapePhase && !this.escapePhase) {
      this.triggerEscapePhase();
    }
    this.escapePhase = state.escapePhase;
    this.escapeKeyClaimedWorld = state.escapeKeyClaimedWorld;
    this.escapeKeyDrawerId = state.escapeKeyDrawerId ?? null;
    this.escapeOrder = [...state.escapeOrder];
    this.normalizeLoadedPuzzleArrays(
      state.wireMatched,
      state.wireRightOrder,
      state.wireStrippedMask,
      state.commsBands,
      state.commsTargets,
      state.commsLocked,
      state.exitValves,
      state.exitValvePressures
    );

    this.world.setMissionProgressVisual('electrical', this.wireMatched.filter(Boolean).length, this.currentMissionIdx > 0);
    this.world.setMissionProgressVisual('comms', this.commsLocked.filter(Boolean).length, this.currentMissionIdx > 1);
    this.world.setMissionProgressVisual('exit_repair', this.exitValves.filter(Boolean).length, this.currentMissionIdx > 2);

    const openedSet = new Set(state.openedDrawerIds);
    const takenSet = new Set(state.takenDrawerIds);
    for (const dr of this.world.drawers) {
      if (openedSet.has(dr.id) && !dr.opened) {
        dr.opened = true;
        dr.rig.ledMat.color.setHex(0x1f2937);
        dr.rig.ledMat.emissive.setHex(0x000000);
        if (dr.lootMesh) dr.lootMesh.visible = !takenSet.has(dr.id);
      }
      if (takenSet.has(dr.id) && !dr.lootTaken) {
        dr.lootTaken = true;
        if (dr.lootMesh) dr.lootMesh.visible = false;
      }
    }

    const colSet = new Set(state.collectedSupplyIds);
    for (const ws of this.world.worldSupplies) {
      if (!ws.isDrop && colSet.has(ws.id)) {
        ws.collected = true;
        ws.mesh.visible = false;
      }
    }

    // Reconcile dropped supplies (e.g. Escape Key or dropped torches/heals)
    const activeDropIds = new Set(state.droppedSupplies.map((d) => d.id));
    for (const ws of this.world.worldSupplies) {
      if (ws.isDrop && !activeDropIds.has(ws.id)) {
        ws.collected = true;
        ws.mesh.visible = false;
      }
    }
    for (const ds of state.droppedSupplies) {
      const exists = this.world.worldSupplies.some(
        (ws) => ws.isDrop && !ws.collected && Math.hypot(ws.position.x - ds.x, ws.position.z - ds.z) < 0.25
      );
      if (!exists) {
        this.world.spawnDroppedSupply(ds.type, ds.x, ds.z);
      }
    }

    // Reconcile players (lookup by slotIndex for sparse saved parties)
    for (const np of state.players) {
      const pl = this.findPlayerBySlot(np.slotIndex);
      if (!pl) continue;
      pl.hp = np.hp;
      pl.downed = np.downed;
      pl.escaped = np.escaped;
      pl.escapeRank = np.escapeRank;
      pl.escapeTime = np.escapeTime;
      pl.kills = np.kills;
      if (Array.isArray(np.slots)) {
        pl.slots = np.slots.map((s) => (s ? { ...s } : null));
      }
      if (typeof np.reserveAmmo === 'number') {
        pl.reserveAmmo = np.reserveAmmo;
      }
      if (typeof np.flashlightCharge === 'number' && Math.abs(pl.flashlightCharge - np.flashlightCharge) > 2) {
        pl.flashlightCharge = np.flashlightCharge;
      }
      if (pl.isRemote) {
        pl.remoteTargetX = np.x;
        pl.remoteTargetY = np.y;
        pl.remoteTargetZ = np.z;
        pl.remoteTargetYaw = np.yaw;
        pl.remoteTargetPitch = np.pitch;
        pl.flashlightOn = np.flashlightOn;
        pl.weapon = np.weapon;
      }
    }

    // Reconcile Key enemies cleanly by ID
    const incomingMap = new Map(state.keys.map((k) => [k.id, k]));
    for (let i = this.keys.length - 1; i >= 0; i--) {
      const k = this.keys[i];
      if (!incomingMap.has(k.id)) {
        this.scene.remove(k.rig.group);
        this.keys.splice(i, 1);
      }
    }
    for (const nk of state.keys) {
      const existing = this.keys.find((k) => k.id === nk.id);
      if (existing) {
        existing.x = nk.x;
        existing.z = nk.z;
        existing.yaw = nk.yaw;
        existing.hp = nk.hp;
        existing.state = nk.state;
      } else {
        this.spawnKeyAt({ x: nk.x, z: nk.z }, nk.state === 'roam' ? 'roam' : 'chase', null, nk.id);
      }
    }

    if (state.phase === 'victory' || state.phase === 'gameover') {
      if (this.phase !== state.phase) {
        this.phase = state.phase;
        this.activePuzzlePlayerId = null;
        this.releasePointerLock();
        soundEngine.silenceAllKeyVoices();
        soundEngine.playOutcome(state.phase === 'victory');
      }
    }

    this.emitHud();
  }

  private emitHud(): void {
    const w = this.renderer.domElement.clientWidth || window.innerWidth;
    const h = this.renderer.domElement.clientHeight || window.innerHeight;
    const viewports = this.getViewportRects(this.playerCount, w, h);
    const joinedSlots = this.inputManager.getJoinedSlots();

    const exitTarget = this.exitUnlocked
      ? cellToWorld(EXIT_PAD_CENTER_CELL.col, EXIT_PAD_CENTER_CELL.row)
      : cellToWorld(EXIT_DOOR_CENTER_CELL.col, EXIT_DOOR_CENTER_CELL.row);

    const playerSnapshots: PlayerHudSnapshot[] = this.players.map((p, idx) => {
      const slot = this.getSlotForPlayer(this.lanMode !== 'none' ? 0 : p.id);
      const dx = exitTarget.x - p.x;
      const dz = exitTarget.z - p.z;
      const distMeters = Math.round(Math.hypot(dx, dz));
      const fwd = -dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw);
      const right = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
      const arrowAngleRad = Math.atan2(right, fwd);
      const vp = this.lanMode !== 'none' ? viewports[0] : (viewports[idx] ?? viewports[0]);

      return {
        id: p.id,
        label: p.label,
        color: p.color,
        deviceType: p.isRemote ? 'keyboard_mouse' : (slot?.deviceType ?? this.inputManager.getActiveInputMode()),
        deviceName: p.isRemote ? 'LAN Teammate' : (slot?.deviceName ?? 'Unassigned'),
        connected: p.isRemote ? true : (slot ? slot.connected : false),
        isRemote: p.isRemote,
        hp: Math.ceil(p.hp),
        maxHp: MAX_PLAYER_HP,
        downed: p.downed,
        escaped: p.escaped,
        escapeRank: p.escapeRank,
        escapeTime: p.escapeTime,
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
        hasEscapeKey: p.slots.some((s) => s?.type === 'escape_key'),
        prompt: p.prompt,
        toast: p.toast,
        damageFlash: p.damageFlash,
        hitmarker: p.hitmarker,
        sectorName: getSectorName(p.x, p.z),
        kills: p.kills,
        exitArrowAngleRad: arrowAngleRad,
        exitDistanceMeters: distMeters,
        viewport: {
          leftPct: vp.leftPct,
          topPct: vp.topPct,
          widthPct: vp.widthPct,
          heightPct: vp.heightPct,
        },
      };
    });

    const escKeyInfo = this.getEscapeKeyStatus();
    const curDef = MISSION_SEQUENCE[this.currentMissionIdx] ?? null;
    const prog = this.getCurrentMissionProgress();
    const activePuzzle: ActivePuzzleSession | null =
      this.activePuzzlePlayerId !== null && curDef
        ? {
            missionId: curDef.id,
            playerId: this.activePuzzlePlayerId,
            deviceType: this.getSlotDeviceType(this.lanMode !== 'none' ? 0 : this.activePuzzlePlayerId),
            wireMatched: this.wireMatched
              .map((ok, idx) => (ok ? idx : -1))
              .filter((v) => v !== -1),
            wireRightOrder: [...this.wireRightOrder],
            wireStrippedMask: [...this.wireStrippedMask],
            commsBands: [...this.commsBands],
            commsTargets: [...this.commsTargets],
            commsLocked: [...this.commsLocked],
            exitValves: [...this.exitValves],
            exitValvePressures: [...this.exitValvePressures],
            puzzleAlert: this.puzzleAlert,
            puzzleAlertSeq: this.puzzleAlertSeq,
          }
        : null;

    const perfMem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const memoryMb = perfMem ? Math.round(perfMem.usedJSHeapSize / 1048576) : null;

    const radarEscapeKeyPos = (() => {
      if (!this.escapePhase) return null;
      const carrier = this.players.find((pl) => pl.slots.some((s) => s?.type === 'escape_key'));
      if (carrier) return { x: carrier.x, z: carrier.z };
      const droppedKey = this.world.worldSupplies.find((ws) => !ws.collected && ws.type === 'escape_key');
      if (droppedKey) return { x: droppedKey.position.x, z: droppedKey.position.z };
      const drawerKey = this.world.drawers.find((dr) => dr.opened && !dr.lootTaken && dr.loot === 'escape_key');
      if (drawerKey) return { x: drawerKey.position.x, z: drawerKey.position.z };
      return null;
    })();

    const radarInfo: MinimapSnapshot | undefined =
      this.phase === 'playing' || this.phase === 'paused'
        ? {
            playerPositions: this.players.map((pl) => ({
              id: pl.id,
              label: pl.label,
              x: pl.x,
              z: pl.z,
              yaw: pl.yaw,
              downed: pl.downed,
              escaped: pl.escaped,
              color: pl.color,
            })),
            missionStations: this.world.missionStations.map((ms) => ({
              missionId: ms.missionId,
              x: ms.position.x,
              z: ms.position.z,
              completed: ms.completed,
            })),
            escapePhase: this.escapePhase,
            escapeKeyPos: radarEscapeKeyPos,
            exitPos: this.escapePhase
              ? cellToWorld(EXIT_PAD_CENTER_CELL.col, EXIT_PAD_CENTER_CELL.row)
              : null,
            securityDoorOpen: this.securityUnlocked,
            exitDoorOpen: this.exitUnlocked,
          }
        : undefined;

    this.onHudUpdate({
      phase: this.phase,
      playerCount: this.lanMode !== 'none' ? 1 : this.playerCount,
      activeInputMode: this.inputManager.getActiveInputMode(),
      isPortrait: window.innerHeight > window.innerWidth,
      isLanMatch: this.lanMode !== 'none',
      lanHostUsername: this.lanHostUsername,
      keysDefeated: this.keysDefeated,
      keysRequired: this.keysRequired,
      activeKeysCount: this.keys.length,
      exitUnlocked: this.exitUnlocked,
      securityUnlocked: this.securityUnlocked,
      elapsedSeconds: this.elapsedSeconds,
      pointerLocked: this.inputManager.isPointerLocked(),
      fps: this.measuredFps,
      frameMs: this.measuredFrameMs,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      memoryMb,
      mission: {
        currentIndex: this.currentMissionIdx,
        totalMissions: MISSION_SEQUENCE.length,
        completedCount: Math.min(MISSION_SEQUENCE.length, this.currentMissionIdx),
        activeMissionId: curDef ? curDef.id : null,
        title: curDef
          ? curDef.title
          : this.exitUnlocked
            ? 'Reach the Airlock Extraction Pad'
            : 'Find the Escape Key & Reach Exit',
        location: curDef ? curDef.location : 'EMERGENCY ESCAPE',
        progress: prog.done,
        progressMax: prog.max,
        escapePhase: this.escapePhase,
        escapeKeyStatus: escKeyInfo.status,
        escapeKeyHolderLabel: escKeyInfo.holderLabel,
        bannerText: this.missionBannerText,
      },
      activePuzzle,
      joinedSlots,
      notifications: this.inputManager.getNotifications(),
      players: playerSnapshots,
      escapeOrder: [...this.escapeOrder],
      radarInfo,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.fpsAccumTime += rawDt;
    this.fpsAccumFrames += 1;
    if (this.fpsAccumTime >= 0.35) {
      this.measuredFps = Math.round(this.fpsAccumFrames / this.fpsAccumTime);
      this.measuredFrameMs = +((this.fpsAccumTime * 1000) / this.fpsAccumFrames).toFixed(1);
      this.fpsAccumTime = 0;
      this.fpsAccumFrames = 0;
    }

    this.inputManager.pollGlobalDevices(
      dt,
      this.phase !== 'playing',
      this.getPuzzleDeviceSlotIndex()
    );

    if (this.phase === 'menu') {
      this.elapsedSeconds += dt;
      const bridgeCenter = cellToWorld(21.5, 4.0);
      this.menuCamera.position.x = bridgeCenter.x + Math.sin(this.elapsedSeconds * 0.22) * 2.2;
      this.menuCamera.position.z = bridgeCenter.z + Math.cos(this.elapsedSeconds * 0.16) * 1.4;
      this.menuCamera.lookAt(bridgeCenter.x + 1, 1.5, bridgeCenter.z - 22);
      this.world.update(
        dt,
        this.elapsedSeconds,
        false,
        false,
        false,
        this.settings.effectsLevel
      );
      for (const k of this.keys) {
        k.bobPhase += dt * 3;
        k.rig.coreGroup.position.y = 0.25 + Math.sin(k.bobPhase) * 0.08;
        k.rig.group.rotation.y = Math.sin(this.elapsedSeconds * 0.4 + k.id) * 0.5;
      }
    } else if (this.phase === 'playing') {
      this.elapsedSeconds += dt;
      if (this.missionBannerTimer > 0) {
        this.missionBannerTimer -= dt;
        if (this.missionBannerTimer <= 0) {
          this.missionBannerText = null;
        }
      }
      this.world.update(
        dt,
        this.elapsedSeconds,
        this.exitUnlocked,
        this.securityUnlocked,
        this.escapePhase,
        this.settings.effectsLevel
      );
      this.updatePlayers(dt);
      this.updateKeys(dt);
      this.updateParticles(dt);
      this.checkEndConditions();

      if (this.lanMode === 'none') {
        this.autosaveTimer += dt;
        if (this.autosaveTimer >= 6.0) {
          this.autosaveTimer = 0;
          this.saveOfflineProgressNow();
        }
      } else {
        this.netSyncTimer += dt;
        if (this.netSyncTimer >= 0.05) {
          this.netSyncTimer = 0;
          if (this.lanMode === 'host') {
            this.lanCallbacks.onHostMatchState?.(this.buildNetMatchState());
          } else {
            const localP = this.findPlayerBySlot(this.lanLocalSlotIndex);
            if (localP) {
              this.lanCallbacks.onClientPose?.({
                slotIndex: localP.id,
                username: localP.label,
                x: +localP.x.toFixed(2),
                y: +localP.y.toFixed(2),
                z: +localP.z.toFixed(2),
                yaw: +localP.yaw.toFixed(3),
                pitch: +localP.pitch.toFixed(3),
                hp: Math.ceil(localP.hp),
                downed: localP.downed,
                escaped: localP.escaped,
                escapeRank: localP.escapeRank,
                escapeTime: localP.escapeTime,
                flashlightOn: localP.flashlightOn,
                flashlightCharge: Math.round(localP.flashlightCharge),
                weapon: localP.weapon,
                activeItemType: localP.slots[localP.activeSlot]?.type ?? null,
                kills: localP.kills,
              });
            }
          }
        }
      }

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
    this.world.dispose();
    this.textures.dispose();
    for (const pt of this.particlePool) {
      pt.mesh.geometry.dispose();
      pt.mat.dispose();
    }
    this.renderer.dispose();
    if (this.bloomComposer) this.disposeBloomComposer();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
