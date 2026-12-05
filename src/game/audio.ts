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

interface KeySpatialVoice {
  osc: OscillatorNode;
  vibrato: OscillatorNode;
  vibratoGain: GainNode;
  formant1: BiquadFilterNode;
  formant2: BiquadFilterNode;
  formant3: BiquadFilterNode;
  vocalBus: GainNode;
  staticSrc: AudioBufferSourceNode;
  staticFilter: BiquadFilterNode;
  staticGain: GainNode;
  shaper: WaveShaperNode;
  muffleFilter: BiquadFilterNode;
  panner: StereoPannerNode;
  masterKeyGain: GainNode;
  chantTimer: number;
  syllableStep: number;
  burstResetAt: number;
}

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const k = amount;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private droneStarted = false;
  private masterVolume = 0.72;
  private ambienceVolume = 0.68;
  private noiseBuffer: AudioBuffer | null = null;
  private groanTimer: number | null = null;
  private keyVoices = new Map<number, KeySpatialVoice>();
  private distortionCurve = makeDistortionCurve(45);

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.ambienceVolume * 0.4;
      this.ambienceGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(2.5);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.droneStarted && this.ctx && this.ambienceGain) {
      this.startAmbience();
      this.droneStarted = true;
    }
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
    for (let i = 0; i < len; i++) {
      // Sparse crackle mixed with white noise for authentic analog TV static texture
      const r = Math.random() * 2 - 1;
      data[i] = Math.random() < 0.04 ? r * 1.45 : r * 0.72;
    }
    return buffer;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;

    // Deep ominous spaceship sub-hum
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
    droneMix.gain.value = 0.28;

    osc1.connect(subFilter);
    osc2.connect(subFilter);
    subFilter.connect(droneMix);
    droneMix.connect(this.ambienceGain);

    osc1.start();
    osc2.start();
    lfo.start();

    // Cold vent air hiss
    const vent = this.ctx.createBufferSource();
    vent.buffer = this.noiseBuffer;
    vent.loop = true;

    const ventFilter = this.ctx.createBiquadFilter();
    ventFilter.type = 'bandpass';
    ventFilter.frequency.value = 310;
    ventFilter.Q.value = 1.9;

    const ventGain = this.ctx.createGain();
    ventGain.gain.value = 0.11;

    vent.connect(ventFilter);
    ventFilter.connect(ventGain);
    ventGain.connect(this.ambienceGain);
    vent.start();

    // Random distant hull groans and eerie metallic bulkhead bangs
    this.groanTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.ambienceGain) return;
      const roll = Math.random();
      if (roll < 0.35) {
        this.playDistantCreak();
      } else if (roll < 0.56) {
        this.playDistantMetallicBang();
      }
    }, 5200);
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
    g.gain.linearRampToValueAtTime(0.085, now + 0.4);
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
    g.gain.linearRampToValueAtTime(0.16, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);

    src.connect(bp);
    bp.connect(g);
    g.connect(pan);
    pan.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 0.7);
  }

  private createKeyVoice(keyId: number): KeySpatialVoice | null {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return null;
    const now = this.ctx.currentTime;

    // Raspy vocal glottal source with eerie pitch vibrato
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 148 + (keyId % 3) * 11;

    const vibrato = this.ctx.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.value = 5.4;
    const vibratoGain = this.ctx.createGain();
    vibratoGain.gain.value = 9.5;
    vibrato.connect(vibratoGain);
    vibratoGain.connect(osc.frequency);

    // Parallel formant filters tuned for creepy whispered/raspy "EEE" ("KEYS") vowel
    const formant1 = this.ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.value = 310;
    formant1.Q.value = 5.5;

    const formant2 = this.ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.value = 2280;
    formant2.Q.value = 7.5;

    const formant3 = this.ctx.createBiquadFilter();
    formant3.type = 'bandpass';
    formant3.frequency.value = 2960;
    formant3.Q.value = 8.0;

    const vocalBus = this.ctx.createGain();
    vocalBus.gain.value = 0.0;

    osc.connect(formant1);
    osc.connect(formant2);
    osc.connect(formant3);
    formant1.connect(vocalBus);
    formant2.connect(vocalBus);
    formant3.connect(vocalBus);

    // Continuous TV static carrier layered underneath
    const staticSrc = this.ctx.createBufferSource();
    staticSrc.buffer = this.noiseBuffer;
    staticSrc.loop = true;

    const staticFilter = this.ctx.createBiquadFilter();
    staticFilter.type = 'bandpass';
    staticFilter.frequency.value = 2600;
    staticFilter.Q.value = 0.65;

    const staticGain = this.ctx.createGain();
    staticGain.gain.value = 0.0;

    staticSrc.connect(staticFilter);
    staticFilter.connect(staticGain);

    // Distortion + distance muffling + 3D stereo panning
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.distortionCurve;
    shaper.oversample = '2x';

    const muffleFilter = this.ctx.createBiquadFilter();
    muffleFilter.type = 'lowpass';
    muffleFilter.frequency.value = 800;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = 0;

    const masterKeyGain = this.ctx.createGain();
    masterKeyGain.gain.value = 0;

    vocalBus.connect(shaper);
    staticGain.connect(shaper);
    shaper.connect(muffleFilter);
    muffleFilter.connect(panner);
    panner.connect(masterKeyGain);
    masterKeyGain.connect(this.masterGain);

    osc.start(now);
    vibrato.start(now);
    staticSrc.start(now);

    return {
      osc,
      vibrato,
      vibratoGain,
      formant1,
      formant2,
      formant3,
      vocalBus,
      staticSrc,
      staticFilter,
      staticGain,
      shaper,
      muffleFilter,
      panner,
      masterKeyGain,
      chantTimer: (keyId % 4) * 0.14,
      syllableStep: 0,
      burstResetAt: 0,
    };
  }

  private triggerKeySyllable(voice: KeySpatialVoice, intensity: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. "K" plosive click burst
    const kBurst = this.ctx.createBufferSource();
    kBurst.buffer = this.noiseBuffer;
    const kFilter = this.ctx.createBiquadFilter();
    kFilter.type = 'bandpass';
    kFilter.frequency.setValueAtTime(1950, now);
    kFilter.Q.value = 2.6;
    const kGain = this.ctx.createGain();
    kGain.gain.setValueAtTime(0.001, now);
    kGain.gain.linearRampToValueAtTime(0.45 * intensity, now + 0.008);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    kBurst.connect(kFilter);
    kFilter.connect(kGain);
    kGain.connect(voice.shaper);
    kBurst.start(now);
    kBurst.stop(now + 0.055);

    // 2. Vowel "EE" envelope ("KEY-")
    const stepPitch = [142, 156, 134][voice.syllableStep % 3];
    voice.osc.frequency.setTargetAtTime(stepPitch, now, 0.02);
    voice.vocalBus.gain.cancelScheduledValues(now);
    voice.vocalBus.gain.setValueAtTime(0.02, now + 0.015);
    voice.vocalBus.gain.linearRampToValueAtTime(0.85, now + 0.055);
    voice.vocalBus.gain.exponentialRampToValueAtTime(0.03, now + 0.25);

    // 3. Sibilant "-S / -Z" tail ("-YS")
    const sBurst = this.ctx.createBufferSource();
    sBurst.buffer = this.noiseBuffer;
    const sFilter = this.ctx.createBiquadFilter();
    sFilter.type = 'highpass';
    sFilter.frequency.setValueAtTime(4200, now + 0.15);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now + 0.14);
    sGain.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.18);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
    sBurst.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(voice.shaper);
    sBurst.start(now + 0.14);
    sBurst.stop(now + 0.33);
  }

  /**
   * Updates spatial 3D "KEYS KEYS KEYS" + TV-static audio for all pursuing Keys.
   * Faint & muffled far away, loud & static-heavy up close, fades out when aggro ends.
   */
  public updateKeySpatialAudio(
    listeners: AudioListenerPose[],
    keys: SpatialKeyPose[],
    dt: number,
    activeGameplay: boolean
  ): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running' || !activeGameplay || listeners.length === 0) {
      this.silenceAllKeyVoices();
      return;
    }

    const activeIds = new Set(keys.map((k) => k.id));

    // Remove dead/despawned key emitters
    for (const [id, voice] of this.keyVoices.entries()) {
      if (!activeIds.has(id)) {
        this.disposeKeyVoice(voice);
        this.keyVoices.delete(id);
      }
    }

    const now = this.ctx.currentTime;

    for (const key of keys) {
      if (!key.activeChasing) {
        const existing = this.keyVoices.get(key.id);
        if (existing) {
          existing.masterKeyGain.gain.setTargetAtTime(0, now, 0.14);
          existing.staticGain.gain.setTargetAtTime(0, now, 0.14);
        }
        continue;
      }

      let voice = this.keyVoices.get(key.id);
      if (!voice) {
        const created = this.createKeyVoice(key.id);
        if (!created) continue;
        voice = created;
        this.keyVoices.set(key.id, voice);
      }

      // Find nearest living player for spatial distance & stereo pan
      let bestDist = Infinity;
      let bestListener = listeners[0];
      for (const l of listeners) {
        const d = Math.hypot(key.x - l.x, key.z - l.z);
        if (d < bestDist) {
          bestDist = d;
          bestListener = l;
        }
      }

      const maxRange = 26;
      const prox = Math.max(0, Math.min(1, 1 - bestDist / maxRange));
      const curvedProx = prox * prox;

      // Stereo pan from player's yaw: forward=(-sin(y), -cos(y)), right=(cos(y), -sin(y))
      const dx = key.x - bestListener.x;
      const dz = key.z - bestListener.z;
      const len = Math.max(0.01, Math.hypot(dx, dz));
      const pan = Math.max(-1, Math.min(1, (dx * Math.cos(bestListener.yaw) - dz * Math.sin(bestListener.yaw)) / len));

      // Muffled when far (340 Hz), harsh & piercing up close (4600 Hz)
      const cutoff = 340 + Math.pow(prox, 1.35) * 4300;
      const masterLevel = 0.04 + curvedProx * 0.56;
      const staticLevel = 0.04 + Math.pow(prox, 1.8) * 0.42;

      voice.panner.pan.setTargetAtTime(pan, now, 0.06);
      voice.muffleFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
      voice.masterKeyGain.gain.setTargetAtTime(prox > 0.02 ? masterLevel : 0, now, 0.09);
      voice.staticGain.gain.setTargetAtTime(prox > 0.02 ? staticLevel : 0, now, 0.09);

      // Repeating 3-beat cadence: "KEYS ... KEYS ... KEYS ... [brief pause]"
      voice.chantTimer -= dt;
      if (voice.chantTimer <= 0) {
        this.triggerKeySyllable(voice, 0.5 + prox * 0.75);
        voice.syllableStep = (voice.syllableStep + 1) % 3;
        voice.chantTimer = voice.syllableStep === 0 ? 0.68 : 0.34;
      }
    }
  }

  private disposeKeyVoice(voice: KeySpatialVoice): void {
    try {
      voice.osc.stop();
      voice.vibrato.stop();
      voice.staticSrc.stop();
      voice.masterKeyGain.disconnect();
    } catch {
      // ignore already stopped
    }
  }

  public silenceAllKeyVoices(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const voice of this.keyVoices.values()) {
      voice.masterKeyGain.gain.setTargetAtTime(0, now, 0.06);
      voice.staticGain.gain.setTargetAtTime(0, now, 0.06);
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
