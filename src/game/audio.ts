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

interface KeyClipVoice {
  source: AudioBufferSourceNode;
  muffleFilter: BiquadFilterNode;
  shaper: WaveShaperNode;
  dryGain: GainNode;
  wetGain: GainNode;
  panner: StereoPannerNode;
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

  // Subtle TV-static proximity hiss loop driven by closest Key proximity
  private staticSource: AudioBufferSourceNode | null = null;
  private staticGain: GainNode | null = null;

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
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.ambienceVolume * 0.38;
      this.ambienceGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(2.5);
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
      this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume * 0.38, this.ctx.currentTime, 0.08);
    }
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      data[i] = Math.random() < 0.04 ? r * 1.45 : r * 0.72;
    }
    return buffer;
  }

  private startProximityStaticChannel(): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer) return;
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
    gain.connect(this.compressor);
    src.start();

    this.staticSource = src;
    this.staticGain = gain;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 38.5;

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 51.4;

    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 105;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 28;
    lfo.connect(lfoGain);
    lfoGain.connect(subFilter.frequency);

    const droneMix = this.ctx.createGain();
    droneMix.gain.value = 0.25;

    osc1.connect(subFilter);
    osc2.connect(subFilter);
    subFilter.connect(droneMix);
    droneMix.connect(this.ambienceGain);

    osc1.start();
    osc2.start();
    lfo.start();

    const vent = this.ctx.createBufferSource();
    vent.buffer = this.noiseBuffer;
    vent.loop = true;

    const ventFilter = this.ctx.createBiquadFilter();
    ventFilter.type = 'bandpass';
    ventFilter.frequency.value = 310;
    ventFilter.Q.value = 1.9;

    const ventGain = this.ctx.createGain();
    ventGain.gain.value = 0.1;

    vent.connect(ventFilter);
    ventFilter.connect(ventGain);
    ventGain.connect(this.ambienceGain);
    vent.start();

    this.groanTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.ambienceGain) return;
      const roll = Math.random();
      if (roll < 0.35) {
        this.playDistantCreak();
      } else if (roll < 0.58) {
        this.playDistantMetallicBang();
      }
    }, 5000);
  }

  private playDistantCreak(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const creak = this.ctx.createOscillator();
    creak.type = 'triangle';
    const base = 62 + Math.random() * 58;
    creak.frequency.setValueAtTime(base, now);
    creak.frequency.exponentialRampToValueAtTime(base * (0.62 + Math.random() * 0.22), now + 1.9);

    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.08, now + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 2.2);

    creak.connect(g);
    g.connect(pan);
    pan.connect(this.ambienceGain);
    creak.start(now);
    creak.stop(now + 2.3);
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
    bp.frequency.setValueAtTime(240 + Math.random() * 260, now);
    bp.Q.value = 6.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);

    src.connect(bp);
    bp.connect(g);
    g.connect(pan);
    pan.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.7);
  }

  private createKeyClipVoice(keyId: number): KeyClipVoice | null {
    if (!this.ctx || !this.compressor || !this.keyClipBuffer) return null;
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

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = 0;

    const gainNode = this.ctx.createGain();
    gainNode.gain.value = 0.001;

    source.connect(muffleFilter);
    muffleFilter.connect(dryGain);
    muffleFilter.connect(shaper);
    shaper.connect(wetGain);
    dryGain.connect(panner);
    wetGain.connect(panner);
    panner.connect(gainNode);
    gainNode.connect(this.compressor);

    const startOffset =
      this.keyClipBuffer.duration > 0.2
        ? ((keyId * 0.79) % this.keyClipBuffer.duration)
        : 0;
    source.start(now, startOffset);

    return { source, muffleFilter, shaper, dryGain, wetGain, panner, gainNode };
  }

  /**
   * Plays the attached Key audio clip for living Keys:
   * - Always faintly hearable across the ship
   * - Louder, clearer, spatially panned, with soft TV-static interference when Keys close in
   */
  public updateKeySpatialAudio(
    listeners: AudioListenerPose[],
    keys: SpatialKeyPose[],
    _dt: number,
    activeGameplay: boolean
  ): void {
    if (
      !this.ctx ||
      !this.compressor ||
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

    for (const key of keys) {
      let voice = this.keyVoices.get(key.id);
      if (!voice) {
        const created = this.createKeyClipVoice(key.id);
        if (!created) continue;
        voice = created;
        this.keyVoices.set(key.id, voice);
      }

      let bestDist = Infinity;
      let bestListener = listeners[0];
      for (const l of listeners) {
        const d = Math.hypot(key.x - l.x, key.z - l.z);
        if (d < bestDist) {
          bestDist = d;
          bestListener = l;
        }
      }
      if (bestDist < closestAnyDist) closestAnyDist = bestDist;

      const midProx = Math.max(0, 1 - bestDist / 46);
      const nearProx = Math.max(0, 1 - bestDist / 13.5);
      const chaseBoost = key.activeChasing ? 1.24 : 0.9;
      const targetGain = Math.min(
        1.15,
        (farBaseline + Math.pow(midProx, 2.0) * 0.48 + Math.pow(nearProx, 1.55) * 0.62) *
          chaseBoost
      );

      const dx = key.x - bestListener.x;
      const dz = key.z - bestListener.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const pan = Math.max(
        -1,
        Math.min(1, (dx * Math.cos(bestListener.yaw) - dz * Math.sin(bestListener.yaw)) / len)
      );

      const cutoff = 650 + Math.pow(midProx, 1.4) * 10500;
      const rate = (0.96 + (key.id % 5) * 0.016) * (key.activeChasing ? 1.04 : 1.0);
      // Soft TV-static grit ramps up smoothly inside 13m
      const wetRatio = Math.min(0.62, Math.pow(nearProx, 1.6) * (key.activeChasing ? 0.62 : 0.35));

      voice.panner.pan.setTargetAtTime(pan, now, 0.06);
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
  }

  public playFootstep(isJumpOrLand = false): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isJumpOrLand ? 92 : 76, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isJumpOrLand ? 0.14 : 0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playGunshot(weapon: WeaponId): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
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
    gain.connect(this.masterGain);

    punchOsc.connect(punchGain);
    punchGain.connect(this.masterGain);

    noise.start(now);
    noise.stop(now + 0.26);
    punchOsc.start(now);
    punchOsc.stop(now + 0.18);
  }

  public playDryFire(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playReload(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [0, 0.28, 0.52].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(idx === 2 ? 640 : 420 + idx * 120, now + offset);
      osc.frequency.exponentialRampToValueAtTime(190, now + offset + 0.06);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.08);
    });
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(on ? 1550 : 1050, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 2100 : 720, now + 0.035);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playDrawerOpen(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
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
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.26);
  }

  public playPickup(kind: 'supply' | 'heal' | 'battery' | 'ammo'): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes =
      kind === 'heal'
        ? [523.25, 659.25, 783.99]
        : kind === 'battery'
          ? [440, 660, 880]
          : [392, 523.25];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.18);
    });
  }

  public playMissionProgress(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playMissionComplete(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.34);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.36);
    });
  }

  public playEscapePhaseAlarm(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [0, 0.52].forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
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
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.46);
    });
  }

  public playEscapeKeyFound(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.42);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.45);
    });
  }

  public playKeyHit(killed: boolean): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const freqs = killed ? [310, 465, 195] : [680, 910];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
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
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + (killed ? 0.44 : 0.14));
    });
  }

  public playKeyAlert(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(610, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.42);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 960;
    filter.Q.value = 3.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playSecurityUnlocked(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [520, 780, 1040].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.26);
    });
  }

  public playExitUnlocked(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [330, 440, 659.25, 880].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.48);
    });
  }

  public playOutcome(victory: boolean): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const chord = victory ? [261.63, 329.63, 392.0, 523.25] : [146.83, 155.56, 110.0];
    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
      osc.connect(g);
      g.connect(this.masterGain);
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
