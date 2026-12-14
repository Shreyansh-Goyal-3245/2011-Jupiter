import { WeaponId } from './types';

export interface AudioListenerPose {
  x: number;
  z: number;
  yaw: number;
}

export interface SpatialKeyPose {
  id: number;
  x: number;
  z: number;
  activeChasing: boolean;
}

export type KeyRoarVariant = 'alert' | 'chase' | 'attack';

export type PickupSoundKind =
  | 'supply'
  | 'heal'
  | 'battery'
  | 'ammo'
  | 'shared_ammo'
  | 'bandage'
  | 'medkit'
  | 'flashlight';

interface KeyClipVoice {
  source: AudioBufferSourceNode;
  muffleFilter: BiquadFilterNode;
  shaper: WaveShaperNode;
  dryGain: GainNode;
  wetGain: GainNode;
  panner: PannerNode;
  gainNode: GainNode;
}

const KEY_AUDIO_URL = `${import.meta.env.BASE_URL}assets/aistudio/keys-keys-keys-o-algo-clip_8a6195bd.mp3`;

function createDistortionCurve(amount = 18): Float32Array<ArrayBuffer> {
  const n = 256;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxBus: GainNode | null = null;
  private keyBus: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private droneStarted = false;
  private masterVolume = 0.72;
  private ambienceVolume = 0.68;
  private noiseBuffer: AudioBuffer | null = null;
  private groanTimer: number | null = null;

  private keyClipBuffer: AudioBuffer | null = null;
  private keyClipLoading = false;
  private keyVoices = new Map<number, KeyClipVoice>();
  private distortionCurve = createDistortionCurve(22);
  private lastListeners: AudioListenerPose[] = [{ x: 0, z: 0, yaw: 0 }];

  // Reactive ambience layers
  private staticSource: AudioBufferSourceNode | null = null;
  private staticGain: GainNode | null = null;
  private tensionPadGain: GainNode | null = null;
  private tensionPadFilter: BiquadFilterNode | null = null;
  private escapePulseGain: GainNode | null = null;
  private escapePulseLfo: OscillatorNode | null = null;
  private ambientOscs: OscillatorNode[] = [];
  private ambientNoiseSources: AudioBufferSourceNode[] = [];

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.95;

      this.keyBus = this.ctx.createGain();
      this.keyBus.gain.value = 1.0;

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.ambienceVolume * 0.4;

      this.sfxBus.connect(this.compressor);
      this.keyBus.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.configureCanonicalListener();
      this.noiseBuffer = this.createNoiseBuffer(3.0);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.keyClipBuffer && !this.keyClipLoading) {
      void this.loadKeyClipBuffer();
    }

    if (!this.droneStarted && this.ctx && this.ambienceGain) {
      this.startAmbience();
      this.startProximityStaticChannel();
      this.droneStarted = true;
    }
  }

  private configureCanonicalListener(): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(0, now);
      listener.positionY.setValueAtTime(0, now);
      listener.positionZ.setValueAtTime(0, now);
      listener.forwardX.setValueAtTime(0, now);
      listener.forwardY.setValueAtTime(0, now);
      listener.forwardZ.setValueAtTime(-1, now);
      listener.upX.setValueAtTime(0, now);
      listener.upY.setValueAtTime(1, now);
      listener.upZ.setValueAtTime(0, now);
    } else if ('setPosition' in listener && typeof listener.setPosition === 'function') {
      listener.setPosition(0, 0, 0);
      listener.setOrientation(0, 0, -1, 0, 1, 0);
    }
  }

  private async loadKeyClipBuffer(): Promise<void> {
    if (!this.ctx || this.keyClipLoading || this.keyClipBuffer) return;
    this.keyClipLoading = true;
    try {
      const res = await fetch(KEY_AUDIO_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arrayBuf = await res.arrayBuffer();
      if (this.ctx) {
        this.keyClipBuffer = await this.ctx.decodeAudioData(arrayBuf);
      }
    } catch {
      this.keyClipBuffer = this.createFallbackKeyBuffer();
    } finally {
      this.keyClipLoading = false;
    }
  }

  private createFallbackKeyBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 2.0);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const beat = t % 0.65;
      const env = beat < 0.22 ? Math.sin((beat / 0.22) * Math.PI) : 0.02;
      data[i] =
        (Math.sin(t * 2 * Math.PI * 165) * 0.45 +
          Math.sin(t * 2 * Math.PI * 490) * 0.25 +
          (Math.random() * 2 - 1) * 0.15) *
        env;
    }
    return buf;
  }

  public setVolumes(master: number, ambience: number): void {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.ambienceVolume = Math.max(0, Math.min(1, ambience));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume * 0.4, this.ctx.currentTime, 0.08);
    }
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      const pink = (b0 + b1 + b2 + white * 0.22) * 0.7;
      data[i] = Math.random() < 0.035 ? white * 1.25 : pink;
    }
    return buffer;
  }

  /**
   * Computes listener-space coordinates relative to the nearest active local player
   * (supports 1P directly AND 2–4P split-screen simultaneously).
   */
  private worldToNearestListenerSpace(
    worldX: number,
    worldZ: number,
    heightOffset = -0.1
  ): { localX: number; localY: number; localZ: number; distance: number } {
    const pool = this.lastListeners.length > 0 ? this.lastListeners : [{ x: 0, z: 0, yaw: 0 }];
    let best = pool[0];
    let bestDist = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const l = pool[i];
      const d = Math.hypot(worldX - l.x, worldZ - l.z);
      if (d < bestDist) {
        bestDist = d;
        best = l;
      }
    }
    const dx = worldX - best.x;
    const dz = worldZ - best.z;
    const cosY = Math.cos(best.yaw);
    const sinY = Math.sin(best.yaw);
    const right = dx * cosY - dz * sinY;
    const forward = -dx * sinY - dz * cosY;
    return {
      localX: right,
      localY: heightOffset,
      localZ: -forward,
      distance: bestDist,
    };
  }

  private createSpatialPanner(
    localX: number,
    localY: number,
    localZ: number,
    refDistance = 2.4,
    maxDistance = 42,
    rolloffFactor = 1.15
  ): PannerNode | null {
    if (!this.ctx) return null;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDistance;
    panner.maxDistance = maxDistance;
    panner.rolloffFactor = rolloffFactor;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    panner.coneOuterGain = 1;
    const now = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setValueAtTime(localX, now);
      panner.positionY.setValueAtTime(localY, now);
      panner.positionZ.setValueAtTime(localZ, now);
    } else if ('setPosition' in panner && typeof panner.setPosition === 'function') {
      panner.setPosition(localX, localY, localZ);
    }
    return panner;
  }

  private updatePannerPosition(panner: PannerNode, localX: number, localY: number, localZ: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (panner.positionX) {
      panner.positionX.setTargetAtTime(localX, now, 0.045);
      panner.positionY.setTargetAtTime(localY, now, 0.045);
      panner.positionZ.setTargetAtTime(localZ, now, 0.045);
    } else if ('setPosition' in panner && typeof panner.setPosition === 'function') {
      panner.setPosition(localX, localY, localZ);
    }
  }

  private startProximityStaticChannel(): void {
    if (!this.ctx || !this.keyBus || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2850;
    bp.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.keyBus);
    src.start();

    this.staticSource = src;
    this.staticGain = gain;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;

    // Layer 1: Deep Spaceship Hull Sub-Drone (38.5Hz + 51.4Hz + filtered overtone)
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 38.5;

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 51.4;

    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 108;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 30;
    lfo.connect(lfoGain);
    lfoGain.connect(subFilter.frequency);

    const droneMix = this.ctx.createGain();
    droneMix.gain.value = 0.26;

    osc1.connect(subFilter);
    osc2.connect(subFilter);
    subFilter.connect(droneMix);
    droneMix.connect(this.ambienceGain);

    osc1.start();
    osc2.start();
    lfo.start();
    this.ambientOscs.push(osc1, osc2, lfo);

    // Layer 2: Dissonant Horror Pad (dark minor-2nd tension cluster reactive to Keys & Escape)
    const padA = this.ctx.createOscillator();
    padA.type = 'sawtooth';
    padA.frequency.value = 73.42; // D2

    const padB = this.ctx.createOscillator();
    padB.type = 'triangle';
    padB.frequency.value = 77.78; // Eb2 eerie beating interval

    const padC = this.ctx.createOscillator();
    padC.type = 'sine';
    padC.frequency.value = 110.0; // A2

    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'bandpass';
    padFilter.frequency.value = 240;
    padFilter.Q.value = 1.4;

    const padLfo = this.ctx.createOscillator();
    padLfo.frequency.value = 0.065;
    const padLfoGain = this.ctx.createGain();
    padLfoGain.gain.value = 95;
    padLfo.connect(padLfoGain);
    padLfoGain.connect(padFilter.frequency);

    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.085;

    padA.connect(padFilter);
    padB.connect(padFilter);
    padC.connect(padFilter);
    padFilter.connect(padGain);
    padGain.connect(this.ambienceGain);

    padA.start();
    padB.start();
    padC.start();
    padLfo.start();
    this.ambientOscs.push(padA, padB, padC, padLfo);
    this.tensionPadFilter = padFilter;
    this.tensionPadGain = padGain;

    // Layer 3: Ship Ventilation Airflow with slow cyclical breathing
    const vent = this.ctx.createBufferSource();
    vent.buffer = this.noiseBuffer;
    vent.loop = true;

    const ventFilter = this.ctx.createBiquadFilter();
    ventFilter.type = 'bandpass';
    ventFilter.frequency.value = 320;
    ventFilter.Q.value = 1.75;

    const ventGain = this.ctx.createGain();
    ventGain.gain.value = 0.11;

    const ventLfo = this.ctx.createOscillator();
    ventLfo.frequency.value = 0.08;
    const ventLfoGain = this.ctx.createGain();
    ventLfoGain.gain.value = 0.035;
    ventLfo.connect(ventLfoGain);
    ventLfoGain.connect(ventGain.gain);

    vent.connect(ventFilter);
    ventFilter.connect(ventGain);
    ventGain.connect(this.ambienceGain);
    vent.start();
    ventLfo.start();
    this.ambientNoiseSources.push(vent);
    this.ambientOscs.push(ventLfo);

    // Layer 4: Escape Phase Tension Sub-Pulse (silent until escapePhase activates)
    const pulseOsc = this.ctx.createOscillator();
    pulseOsc.type = 'sine';
    pulseOsc.frequency.value = 56;
    const pulseGain = this.ctx.createGain();
    pulseGain.gain.value = 0.0;
    const pulseLfo = this.ctx.createOscillator();
    pulseLfo.frequency.value = 1.45;
    const pulseDepth = this.ctx.createGain();
    pulseDepth.gain.value = 0.09;
    pulseLfo.connect(pulseDepth);
    pulseDepth.connect(pulseGain.gain);

    pulseOsc.connect(pulseGain);
    pulseGain.connect(this.ambienceGain);
    pulseOsc.start();
    pulseLfo.start();
    this.ambientOscs.push(pulseOsc, pulseLfo);
    this.escapePulseGain = pulseGain;
    this.escapePulseLfo = pulseLfo;

    // Layer 5: Periodic stereo-panned ship structural creaks, bangs & steam hisses
    this.groanTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.ambienceGain) return;
      const roll = Math.random();
      if (roll < 0.34) {
        this.playDistantCreak();
      } else if (roll < 0.56) {
        this.playDistantMetallicBang();
      } else if (roll < 0.72) {
        this.playDistantSteamHiss();
      }
    }, 4600);
  }

  private playDistantCreak(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const creak = this.ctx.createOscillator();
    creak.type = 'triangle';
    const base = 58 + Math.random() * 64;
    creak.frequency.setValueAtTime(base, now);
    creak.frequency.exponentialRampToValueAtTime(base * (0.62 + Math.random() * 0.22), now + 2.0);

    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 2.25);

    creak.connect(g);
    g.connect(pan);
    pan.connect(this.ambienceGain);
    creak.start(now);
    creak.stop(now + 2.35);
  }

  private playDistantMetallicBang(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.7 - 0.85;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220 + Math.random() * 260, now);
    bp.Q.value = 6.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.68);

    src.connect(bp);
    bp.connect(g);
    g.connect(pan);
    pan.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.72);
  }

  private playDistantSteamHiss(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200 + Math.random() * 1200, now);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);

    src.connect(hp);
    hp.connect(g);
    g.connect(pan);
    pan.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 1.2);
  }

  private createKeyClipVoice(keyId: number): KeyClipVoice | null {
    if (!this.ctx || !this.keyBus || !this.keyClipBuffer) return null;
    const now = this.ctx.currentTime;

    const source = this.ctx.createBufferSource();
    source.buffer = this.keyClipBuffer;
    source.loop = true;
    source.playbackRate.value = 0.96 + (keyId % 5) * 0.018;

    const muffleFilter = this.ctx.createBiquadFilter();
    muffleFilter.type = 'lowpass';
    muffleFilter.frequency.value = 900;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distortionCurve;
    shaper.oversample = '2x';

    const dryGain = this.ctx.createGain();
    dryGain.gain.value = 1.0;

    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.0;

    const panner = this.createSpatialPanner(0, 0, -6, 2.8, 55, 0.92)!;

    const gainNode = this.ctx.createGain();
    gainNode.gain.value = 0.001;

    source.connect(muffleFilter);
    muffleFilter.connect(dryGain);
    muffleFilter.connect(shaper);
    shaper.connect(wetGain);
    dryGain.connect(panner);
    wetGain.connect(panner);
    panner.connect(gainNode);
    gainNode.connect(this.keyBus);

    const startOffset =
      this.keyClipBuffer.duration > 0.2
        ? ((keyId * 0.79) % this.keyClipBuffer.duration)
        : 0;
    source.start(now, startOffset);

    return { source, muffleFilter, shaper, dryGain, wetGain, panner, gainNode };
  }

  /**
   * True 3D HRTF spatial tracking for living Keys:
   * - Maintains a faint ship-wide dread baseline + full 3D HRTF directional placement
   * - Modulates horror tension ambience pad & Escape pulse smoothly
   */
  public updateKeySpatialAudio(
    listeners: AudioListenerPose[],
    keys: SpatialKeyPose[],
    _dt: number,
    activeGameplay: boolean,
    escapePhase = false
  ): void {
    if (listeners.length > 0) {
      this.lastListeners = listeners.map((l) => ({ x: l.x, z: l.z, yaw: l.yaw }));
    }

    if (
      !this.ctx ||
      !this.keyBus ||
      this.ctx.state !== 'running' ||
      !activeGameplay ||
      listeners.length === 0
    ) {
      this.silenceAllKeyVoices();
      return;
    }

    if (!this.keyClipBuffer) {
      if (!this.keyClipLoading) {
        void this.loadKeyClipBuffer();
      }
      return;
    }

    const activeIds = new Set(keys.map((k) => k.id));
    for (const [id, voice] of this.keyVoices.entries()) {
      if (!activeIds.has(id)) {
        this.disposeKeyVoice(voice);
        this.keyVoices.delete(id);
      }
    }

    const now = this.ctx.currentTime;
    const farBaseline = 0.055 / Math.sqrt(Math.max(1, keys.length / 2.5));
    let closestAnyDist = Infinity;
    let anyChasingNear = false;

    for (const key of keys) {
      let voice = this.keyVoices.get(key.id);
      if (!voice) {
        const created = this.createKeyClipVoice(key.id);
        if (!created) continue;
        voice = created;
        this.keyVoices.set(key.id, voice);
      }

      const rel = this.worldToNearestListenerSpace(key.x, key.z, -0.05);
      if (rel.distance < closestAnyDist) closestAnyDist = rel.distance;
      if (key.activeChasing && rel.distance < 22) anyChasingNear = true;

      // Clamp virtual distance in panner so far Keys retain ship-wide baseline while preserving direction
      const panScale = rel.distance > 18 ? 18 / rel.distance : 1;
      this.updatePannerPosition(
        voice.panner,
        rel.localX * panScale,
        rel.localY,
        rel.localZ * panScale
      );

      const midProx = Math.max(0, 1 - rel.distance / 46);
      const nearProx = Math.max(0, 1 - rel.distance / 13.5);
      const chaseBoost = key.activeChasing ? 1.24 : 0.9;
      const targetGain = Math.min(
        1.15,
        (farBaseline + Math.pow(midProx, 2.0) * 0.48 + Math.pow(nearProx, 1.55) * 0.62) *
          chaseBoost
      );

      const cutoff = 650 + Math.pow(midProx, 1.4) * 10500;
      const rate = (0.96 + (key.id % 5) * 0.016) * (key.activeChasing ? 1.04 : 1.0);
      const wetRatio = Math.min(0.62, Math.pow(nearProx, 1.6) * (key.activeChasing ? 0.62 : 0.35));

      voice.muffleFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
      voice.wetGain.gain.setTargetAtTime(wetRatio, now, 0.08);
      voice.dryGain.gain.setTargetAtTime(1 - wetRatio * 0.45, now, 0.08);
      voice.gainNode.gain.setTargetAtTime(targetGain, now, 0.08);
      voice.source.playbackRate.setTargetAtTime(rate, now, 0.25);
    }

    if (this.staticGain) {
      const staticProx = keys.length > 0 ? Math.max(0, 1 - closestAnyDist / 14) : 0;
      this.staticGain.gain.setTargetAtTime(Math.pow(staticProx, 1.8) * 0.14, now, 0.08);
    }

    // Reactive tension ambience layers
    if (this.tensionPadGain && this.tensionPadFilter) {
      const threatProx = keys.length > 0 ? Math.max(0, 1 - closestAnyDist / 20) : 0;
      const padTarget = 0.08 + threatProx * 0.12 + (escapePhase ? 0.06 : 0);
      const filterTarget = 230 + threatProx * 290 + (anyChasingNear ? 120 : 0);
      this.tensionPadGain.gain.setTargetAtTime(padTarget, now, 0.25);
      this.tensionPadFilter.frequency.setTargetAtTime(filterTarget, now, 0.25);
    }
    if (this.escapePulseGain && this.escapePulseLfo) {
      this.escapePulseGain.gain.setTargetAtTime(escapePhase ? 0.13 : 0.0, now, 0.35);
      this.escapePulseLfo.frequency.setTargetAtTime(anyChasingNear ? 1.95 : 1.45, now, 0.3);
    }
  }

  /**
   * Spatial 3D Key footstep (metallic mechanical stalk + sub impact)
   */
  public playKeyFootstep(worldX: number, worldZ: number, chasing: boolean): void {
    if (!this.ctx || !this.keyBus || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const rel = this.worldToNearestListenerSpace(worldX, worldZ, -1.2);
    if (rel.distance > 32) return;

    const now = this.ctx.currentTime;
    const panner = this.createSpatialPanner(
      rel.localX,
      rel.localY,
      rel.localZ,
      1.8,
      32,
      1.35
    );
    if (!panner) return;
    panner.connect(this.keyBus);

    // Heavy low thud
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    const startFreq = chasing ? 102 + Math.random() * 14 : 76 + Math.random() * 10;
    thump.frequency.setValueAtTime(startFreq, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.12);

    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(chasing ? 0.42 : 0.24, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thump.connect(thumpGain);
    thumpGain.connect(panner);
    thump.start(now);
    thump.stop(now + 0.16);

    // Metallic deck grate scrape/clank
    const clank = this.ctx.createBufferSource();
    clank.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(chasing ? 1280 + Math.random() * 280 : 880 + Math.random() * 200, now);
    bp.Q.value = 3.6;

    const clankGain = this.ctx.createGain();
    clankGain.gain.setValueAtTime(chasing ? 0.22 : 0.11, now);
    clankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    clank.connect(bp);
    bp.connect(clankGain);
    clankGain.connect(panner);
    clank.start(now);
    clank.stop(now + 0.1);
  }

  /**
   * Spatial 3D Key roar (synthesized formant growl + distorted shriek + metallic harmonic)
   */
  public playKeyRoar(worldX: number, worldZ: number, variant: KeyRoarVariant = 'alert'): void {
    if (!this.ctx || !this.keyBus || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const rel = this.worldToNearestListenerSpace(worldX, worldZ, 0.2);
    if (rel.distance > 44) return;

    const now = this.ctx.currentTime;
    const dur = variant === 'attack' ? 0.48 : variant === 'chase' ? 0.68 : 0.85;

    const panner = this.createSpatialPanner(
      rel.localX,
      rel.localY,
      rel.localZ,
      2.2,
      44,
      1.1
    );
    if (!panner) return;
    panner.connect(this.keyBus);

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distortionCurve;
    shaper.connect(panner);

    // Core growl + screech dual oscillators
    const growl = this.ctx.createOscillator();
    growl.type = 'sawtooth';
    const screech = this.ctx.createOscillator();
    screech.type = variant === 'attack' ? 'square' : 'sawtooth';

    if (variant === 'alert') {
      growl.frequency.setValueAtTime(125, now);
      growl.frequency.exponentialRampToValueAtTime(340, now + 0.16);
      growl.frequency.exponentialRampToValueAtTime(118, now + dur);

      screech.frequency.setValueAtTime(380, now);
      screech.frequency.exponentialRampToValueAtTime(790, now + 0.18);
      screech.frequency.exponentialRampToValueAtTime(240, now + dur);
    } else if (variant === 'attack') {
      growl.frequency.setValueAtTime(195, now);
      growl.frequency.exponentialRampToValueAtTime(92, now + dur);

      screech.frequency.setValueAtTime(520, now);
      screech.frequency.exponentialRampToValueAtTime(290, now + dur);
    } else {
      const fBase = 110 + Math.random() * 25;
      growl.frequency.setValueAtTime(fBase, now);
      growl.frequency.linearRampToValueAtTime(fBase * 1.45, now + 0.22);
      growl.frequency.exponentialRampToValueAtTime(fBase * 0.78, now + dur);

      screech.frequency.setValueAtTime(290 + Math.random() * 50, now);
      screech.frequency.exponentialRampToValueAtTime(440, now + 0.24);
      screech.frequency.exponentialRampToValueAtTime(190, now + dur);
    }

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(variant === 'attack' ? 1150 : 780, now);
    formant.frequency.exponentialRampToValueAtTime(variant === 'alert' ? 1420 : 480, now + dur);
    formant.Q.value = 2.4;

    const voiceGain = this.ctx.createGain();
    const peak = variant === 'attack' ? 0.44 : variant === 'alert' ? 0.38 : 0.28;
    voiceGain.gain.setValueAtTime(0.001, now);
    voiceGain.gain.linearRampToValueAtTime(peak, now + 0.045);
    voiceGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    growl.connect(formant);
    screech.connect(formant);
    formant.connect(voiceGain);
    voiceGain.connect(shaper);

    // Raspy breath noise layer
    const breath = this.ctx.createBufferSource();
    breath.buffer = this.noiseBuffer;
    const breathBp = this.ctx.createBiquadFilter();
    breathBp.type = 'bandpass';
    breathBp.frequency.value = 1650;
    breathBp.Q.value = 1.6;
    const breathGain = this.ctx.createGain();
    breathGain.gain.setValueAtTime(0.001, now);
    breathGain.gain.linearRampToValueAtTime(peak * 0.42, now + 0.05);
    breathGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    breath.connect(breathBp);
    breathBp.connect(breathGain);
    breathGain.connect(panner);

    growl.start(now);
    screech.start(now);
    breath.start(now);
    growl.stop(now + dur + 0.04);
    screech.stop(now + dur + 0.04);
    breath.stop(now + dur + 0.04);
  }

  private disposeKeyVoice(voice: KeyClipVoice): void {
    try {
      voice.source.stop();
      voice.gainNode.disconnect();
    } catch {
      // ignore
    }
  }

  public silenceAllKeyVoices(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const voice of this.keyVoices.values()) {
      voice.gainNode.gain.setTargetAtTime(0, now, 0.06);
    }
    if (this.staticGain) {
      this.staticGain.gain.setTargetAtTime(0, now, 0.06);
    }
    if (this.escapePulseGain) {
      this.escapePulseGain.gain.setTargetAtTime(0, now, 0.15);
    }
  }

  public playFootstep(isJumpOrLand = false): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isJumpOrLand ? 92 : 76, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isJumpOrLand ? 0.15 : 0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playGunshot(weapon: WeaponId): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';

    const gain = this.ctx.createGain();
    const punchOsc = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();

    if (weapon === 'pistol') {
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.14);
      filter.Q.value = 0.9;
      gain.gain.setValueAtTime(0.42, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      punchOsc.type = 'triangle';
      punchOsc.frequency.setValueAtTime(175, now);
      punchOsc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      punchGain.gain.setValueAtTime(0.35, now);
      punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    } else if (weapon === 'rifle') {
      filter.frequency.setValueAtTime(1900, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.22);
      filter.Q.value = 0.7;
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      punchOsc.type = 'sawtooth';
      punchOsc.frequency.setValueAtTime(145, now);
      punchOsc.frequency.exponentialRampToValueAtTime(38, now + 0.13);
      punchGain.gain.setValueAtTime(0.42, now);
      punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    } else {
      filter.frequency.setValueAtTime(2100, now);
      filter.frequency.exponentialRampToValueAtTime(450, now + 0.08);
      filter.Q.value = 1.1;
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      punchOsc.type = 'triangle';
      punchOsc.frequency.setValueAtTime(220, now);
      punchOsc.frequency.exponentialRampToValueAtTime(68, now + 0.055);
      punchGain.gain.setValueAtTime(0.24, now);
      punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    }

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);

    punchOsc.connect(punchGain);
    punchGain.connect(this.sfxBus);

    noise.start(now);
    noise.stop(now + 0.26);
    punchOsc.start(now);
    punchOsc.stop(now + 0.18);
  }

  public playDryFire(): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  private scheduleMechanicalStep(
    time: number,
    freqStart: number,
    freqEnd: number,
    dur: number,
    amp: number,
    noiseFreq?: number
  ): void {
    if (!this.ctx || !this.sfxBus) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), time + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(amp, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(time);
    osc.stop(time + dur + 0.015);

    if (noiseFreq && this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(noiseFreq, time);
      bp.Q.value = 3.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(amp * 0.75, time);
      ng.gain.exponentialRampToValueAtTime(0.001, time + dur * 1.15);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxBus);
      src.start(time);
      src.stop(time + dur * 1.2 + 0.02);
    }
  }

  /**
   * Weapon-specific multi-stage reload sequence matching each weapon's reloadTime
   */
  public playReload(weapon: WeaponId = 'pistol'): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (weapon === 'pistol') {
      // Mag release click -> slide-in polymer mag -> slide rack snap (1.15s)
      this.scheduleMechanicalStep(now + 0.02, 1120, 420, 0.045, 0.16, 2400);
      this.scheduleMechanicalStep(now + 0.44, 340, 150, 0.07, 0.2, 950);
      this.scheduleMechanicalStep(now + 0.84, 780, 310, 0.05, 0.19, 2800);
      this.scheduleMechanicalStep(now + 0.91, 960, 460, 0.055, 0.22, 3200);
    } else if (weapon === 'rifle') {
      // Heavy steel latch -> curved mag seat thunk -> charging handle pull + bolt slam (1.55s)
      this.scheduleMechanicalStep(now + 0.03, 760, 260, 0.06, 0.19, 1750);
      this.scheduleMechanicalStep(now + 0.62, 260, 95, 0.095, 0.25, 720);
      this.scheduleMechanicalStep(now + 1.08, 620, 290, 0.065, 0.2, 2200);
      this.scheduleMechanicalStep(now + 1.22, 860, 220, 0.08, 0.26, 2950);
    } else {
      // Fast SMG release -> double mag seat -> crisp top-bolt slap (1.35s)
      this.scheduleMechanicalStep(now + 0.02, 1340, 520, 0.04, 0.16, 2900);
      this.scheduleMechanicalStep(now + 0.48, 410, 165, 0.06, 0.21, 1200);
      this.scheduleMechanicalStep(now + 0.62, 510, 210, 0.05, 0.17, 1600);
      this.scheduleMechanicalStep(now + 0.96, 1080, 390, 0.055, 0.22, 3300);
    }
  }

  /**
   * Tactile tactical flashlight click (power-on ballast chirp, power-off drop, or dry empty click)
   */
  public playFlashlightClick(on: boolean, empty = false): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Crisp mechanical microswitch click
    const click = this.ctx.createOscillator();
    click.type = 'square';
    click.frequency.setValueAtTime(empty ? 820 : on ? 1850 : 1220, now);
    click.frequency.exponentialRampToValueAtTime(empty ? 320 : on ? 640 : 420, now + 0.022);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(empty ? 0.14 : 0.18, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    click.connect(cg);
    cg.connect(this.sfxBus);
    click.start(now);
    click.stop(now + 0.032);

    if (empty) return;

    // Secondary switch latch + subtle ballast power chime
    const latch = this.ctx.createOscillator();
    latch.type = 'sine';
    latch.frequency.setValueAtTime(on ? 1480 : 940, now + 0.016);
    latch.frequency.exponentialRampToValueAtTime(on ? 2450 : 510, now + 0.055);
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(on ? 0.11 : 0.08, now + 0.016);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    latch.connect(lg);
    lg.connect(this.sfxBus);
    latch.start(now + 0.016);
    latch.stop(now + 0.075);
  }

  public playDrawerOpen(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.linearRampToValueAtTime(860, now + 0.18);
    filter.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.26);
  }

  /**
   * Distinct pickup signatures tailored per item category
   */
  public playPickup(kind: PickupSoundKind): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (kind === 'ammo' || kind === 'shared_ammo') {
      // Metallic cartridge brass clink + pouch thud (+ relay chirp for shared)
      this.scheduleMechanicalStep(now, 2400, 1450, 0.045, 0.13, 3400);
      this.scheduleMechanicalStep(now + 0.045, 2950, 1800, 0.05, 0.12);
      if (kind === 'shared_ammo') {
        this.scheduleMechanicalStep(now + 0.095, 780, 1120, 0.11, 0.12);
      }
      return;
    }

    if (kind === 'battery') {
      // Rising electrical cell charge hum + snap lock
      const hum = this.ctx.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.setValueAtTime(220, now);
      hum.frequency.exponentialRampToValueAtTime(880, now + 0.18);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      hum.connect(lp);
      lp.connect(g);
      g.connect(this.sfxBus);
      hum.start(now);
      hum.stop(now + 0.24);
      this.scheduleMechanicalStep(now + 0.08, 1250, 740, 0.04, 0.14);
      return;
    }

    if (kind === 'flashlight') {
      // Heavy anodized aluminum tube clack + crisp test blink
      this.scheduleMechanicalStep(now, 640, 290, 0.055, 0.18, 1800);
      this.scheduleMechanicalStep(now + 0.075, 1650, 2100, 0.045, 0.11);
      return;
    }

    if (kind === 'bandage') {
      // Crisp fabric/velcro tear + warm medical confirmation ping
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2100, now);
        bp.Q.value = 1.6;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.12, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxBus);
        src.start(now);
        src.stop(now + 0.12);
      }
      this.scheduleMechanicalStep(now + 0.07, 523.25, 659.25, 0.13, 0.12);
      return;
    }

    if (kind === 'medkit' || kind === 'heal') {
      if (kind === 'medkit') {
        this.scheduleMechanicalStep(now, 520, 240, 0.05, 0.16, 1500);
      }
      const notes = kind === 'heal' ? [523.25, 659.25, 783.99] : [440, 587.33, 739.99];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.sfxBus) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.052);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.13, now + i * 0.052);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.052 + 0.16);
        osc.connect(g);
        g.connect(this.sfxBus);
        osc.start(now + i * 0.052);
        osc.stop(now + i * 0.052 + 0.18);
      });
      return;
    }

    // Generic supply cue
    [392, 523.25].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.13, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.15);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.17);
    });
  }

  public playMissionProgress(): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playMissionComplete(): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.34);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.36);
    });
  }

  public playEscapePhaseAlarm(): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [0, 0.52].forEach((offset) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now + offset);
      osc.frequency.linearRampToValueAtTime(220, now + offset + 0.4);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.24, now + offset + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.44);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + offset);
      osc.stop(now + offset + 0.46);
    });
  }

  public playEscapeKeyFound(): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.42);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.45);
    });
  }

  public playKeyHit(killed: boolean): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const freqs = killed ? [310, 465, 195] : [680, 910];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(
        killed ? f * 0.35 : f * 0.72,
        now + (killed ? 0.38 : 0.11)
      );

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(killed ? 0.19 : 0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (killed ? 0.42 : 0.13));

      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + (killed ? 0.44 : 0.14));
    });
  }

  public playKeyAlert(): void {
    const fallback = this.lastListeners[0] ?? { x: 0, z: 0, yaw: 0 };
    this.playKeyRoar(fallback.x, fallback.z - 4, 'alert');
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playSecurityUnlocked(): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [520, 780, 1040].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.26);
    });
  }

  public playExitUnlocked(): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [330, 440, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.45);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.48);
    });
  }

  public playOutcome(victory: boolean): void {
    if (!this.ctx || !this.sfxBus || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const chord = victory ? [261.63, 329.63, 392.0, 523.25] : [146.83, 155.56, 110.0];
    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxBus) return;
      const osc = this.ctx.createOscillator();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(now + idx * 0.08);
      osc.stop(now + 1.4);
    });
  }

  public dispose(): void {
    if (this.groanTimer !== null) {
      clearInterval(this.groanTimer);
      this.groanTimer = null;
    }
    if (this.staticSource) {
      try {
        this.staticSource.stop();
      } catch {
        // ignore
      }
      this.staticSource = null;
    }
    for (const src of this.ambientNoiseSources) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.ambientNoiseSources = [];
    for (const osc of this.ambientOscs) {
      try {
        osc.stop();
      } catch {
        // ignore
      }
    }
    this.ambientOscs = [];
    for (const v of this.keyVoices.values()) {
      this.disposeKeyVoice(v);
    }
    this.keyVoices.clear();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.droneStarted = false;
  }
}

export const soundEngine = new HorrorAudioEngine();
