import { WeaponId } from './types';

class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private droneStarted = false;
  private masterVolume = 0.7;
  private ambienceVolume = 0.65;
  private noiseBuffer: AudioBuffer | null = null;
  private groanTimer: number | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.ambienceVolume * 0.35;
      this.ambienceGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(2.0);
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
      this.ambienceGain.gain.setTargetAtTime(this.ambienceVolume * 0.35, this.ctx.currentTime, 0.08);
    }
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;

    // Deep spaceship reactor sub-hum
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 41.2;

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 55.0;

    const subFilter = this.ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 115;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 32;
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

    // Cold ventilation hiss
    const vent = this.ctx.createBufferSource();
    vent.buffer = this.noiseBuffer;
    vent.loop = true;

    const ventFilter = this.ctx.createBiquadFilter();
    ventFilter.type = 'bandpass';
    ventFilter.frequency.value = 340;
    ventFilter.Q.value = 1.8;

    const ventGain = this.ctx.createGain();
    ventGain.gain.value = 0.12;

    vent.connect(ventFilter);
    ventFilter.connect(ventGain);
    ventGain.connect(this.ambienceGain);
    vent.start();

    // Occasional distant hull creaks
    this.groanTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.ambienceGain) return;
      if (Math.random() > 0.45) return;
      const now = this.ctx.currentTime;
      const creak = this.ctx.createOscillator();
      creak.type = 'triangle';
      const base = 68 + Math.random() * 55;
      creak.frequency.setValueAtTime(base, now);
      creak.frequency.exponentialRampToValueAtTime(base * (0.65 + Math.random() * 0.2), now + 1.8);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 2.1);

      creak.connect(g);
      g.connect(this.ambienceGain);
      creak.start(now);
      creak.stop(now + 2.2);
    }, 6500);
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
      // SMG snappy rapid bark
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

    // Metallic dissonant clang + freeze chime
    const freqs = killed ? [310, 465, 195] : [680, 910];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(killed ? f * 0.35 : f * 0.72, now + (killed ? 0.38 : 0.11));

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
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.42);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 920;
    filter.Q.value = 3.5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.04);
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
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.2);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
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
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.droneStarted = false;
  }
}

export const soundEngine = new HorrorAudioEngine();
