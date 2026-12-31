import type { BiomeId, VehicleId } from './types';

export type RacingMusicTheme = 'alpine' | 'arabian' | 'cyber' | 'volcanic';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private nitroNoiseSrc: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windNoiseSrc: AudioBufferSourceNode | null = null;
  private muted: boolean;
  private volume: number;
  private musicVolume: number;
  private musicTheme: RacingMusicTheme = 'alpine';
  private initialized = false;
  private engineRunning = false;
  private musicWanted = false;
  private musicTimerId: number | null = null;
  private musicStep = 0;
  private lastGear = 1;
  private lastThrottle = 0;
  private lastRpm = 0;
  private lastBovTime = 0;
  private lastVehicleType: VehicleId | null = null;

  constructor(initialMuted = false, initialVolume = 0.85, initialMusicVolume = 0.45) {
    this.muted = initialMuted;
    this.volume = Math.max(0, Math.min(1, initialVolume));
    this.musicVolume = Math.max(0, Math.min(1, initialMusicVolume));
  }

  private getEffectiveGain(): number {
    return this.muted ? 0 : 0.84 * this.volume;
  }

  private getEffectiveMusicGain(): number {
    return this.muted ? 0 : 0.24 * this.musicVolume;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.getEffectiveGain(), this.ctx.currentTime, 0.03);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicGain(), this.ctx.currentTime, 0.04);
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.getEffectiveGain(), this.ctx.currentTime, 0.03);
    }
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.getEffectiveMusicGain(), this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.getEffectiveGain();
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.getEffectiveMusicGain();
        this.musicGain.connect(this.ctx.destination);

        this.setupContinuousLoops();
        this.initialized = true;
        if (this.musicWanted) {
          this.startMusicLoop();
        }
      } catch {
        return;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  private setupContinuousLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // 3-layer procedural engine growl with warm WaveShaper exhaust grit
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.createSaturationCurve(14);
    shaper.oversample = '2x';

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 210;
    this.engineFilter.Q.value = 3.6;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 50;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 25;

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.45;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 37;

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.6;

    this.engineOsc1.connect(shaper);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(shaper);
    this.engineSubOsc.connect(subGain);
    subGain.connect(this.engineFilter);
    shaper.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSubOsc.start();

    // Subtle high-RPM turbocharger spool whine
    this.turboOsc = this.ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 1100;
    this.turboGain = this.ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain);
    this.turboGain.connect(this.masterGain);
    this.turboOsc.start();

    // Filtered noise nitro jet whoosh
    const bufferSize = this.ctx.sampleRate * 1.5;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;
    this.nitroNoiseSrc = noiseSrc;

    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass';
    this.nitroFilter.frequency.value = 680;
    this.nitroFilter.Q.value = 0.85;

    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0;

    noiseSrc.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.masterGain);
    noiseSrc.start();

    // High-speed aerodynamic wind rush layer (activates >55 KM/H or airborne)
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    this.windNoiseSrc = windSrc;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 0.65;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    this.engineRunning = true;
  }

  private playTurboBov(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBovTime < 0.75) return;
    this.lastBovTime = now;

    // Crisp fluttering turbo blow-off valve chirp
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2450, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.14);

    filter.type = 'highpass';
    filter.frequency.value = 950;

    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  private playExhaustShiftPop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  updateEngine(
    rpm: number,
    throttle: number,
    nitroActive: boolean,
    active: boolean,
    vehicleType: VehicleId,
    speedKmh = 0,
    airborne = false,
    slowMoIntensity = 0
  ): void {
    if (!this.initialized || !this.ctx || !this.engineRunning) return;
    if (
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineSubOsc ||
      !this.engineFilter ||
      !this.engineGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.06);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.06);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.06);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.lastThrottle = 0;
      this.lastRpm = 0;
      return;
    }

    const sm = Math.max(0, Math.min(1, slowMoIntensity));

    // Switch acoustic engine waveform & filter profile when vehicle changes
    if (this.lastVehicleType !== vehicleType) {
      this.lastVehicleType = vehicleType;
      if (vehicleType === 'peak_rocket' || vehicleType === 'cyber_gt') {
        this.engineOsc1.type = 'triangle';
        this.engineOsc2.type = 'sine';
        this.engineSubOsc.type = 'sine';
        this.engineFilter.Q.setTargetAtTime(vehicleType === 'cyber_gt' ? 3.2 : 2.2, now, 0.05);
        if (this.turboOsc) this.turboOsc.type = 'triangle';
      } else if (vehicleType === 'monster' || vehicleType === 'titan_6x6') {
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'square';
        this.engineSubOsc.type = 'triangle';
        this.engineFilter.Q.setTargetAtTime(vehicleType === 'titan_6x6' ? 5.8 : 5.2, now, 0.05);
        if (this.turboOsc) this.turboOsc.type = 'sine';
      } else if (vehicleType === 'desert_beast') {
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'sawtooth';
        this.engineSubOsc.type = 'triangle';
        this.engineFilter.Q.setTargetAtTime(4.4, now, 0.05);
        if (this.turboOsc) this.turboOsc.type = 'sine';
      } else {
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'square';
        this.engineSubOsc.type = 'triangle';
        this.engineFilter.Q.setTargetAtTime(3.6, now, 0.05);
        if (this.turboOsc) this.turboOsc.type = 'sine';
      }
    }

    // Crisp turbo blow-off valve chirp when lifting off high-RPM throttle
    if (sm < 0.25 && this.lastRpm > 0.65 && this.lastThrottle > 0.5 && throttle < 0.24) {
      this.playTurboBov();
    }
    this.lastThrottle = throttle;
    this.lastRpm = rpm;

    // Simulated 4-speed gearbox pitch progression + exhaust pop on upshift
    const gear = speedKmh > 86 ? 4 : speedKmh > 56 ? 3 : speedKmh > 28 ? 2 : 1;
    if (sm < 0.25 && gear > this.lastGear && throttle > 0.35) {
      this.playExhaustShiftPop();
    }
    this.lastGear = gear;

    const gearRatio = gear === 1 ? 1.0 : gear === 2 ? 0.86 : gear === 3 ? 0.78 : 0.72;
    const basePitch =
      vehicleType === 'titan_6x6'
        ? 27
        : vehicleType === 'desert_beast'
          ? 34
          : vehicleType === 'monster'
            ? 31
            : vehicleType === 'peak_rocket'
              ? 74
              : vehicleType === 'cyber_gt'
                ? 68
                : vehicleType === 'rally'
                  ? 60
                  : 48;
    const pitchSpan =
      vehicleType === 'titan_6x6'
        ? 64
        : vehicleType === 'desert_beast'
          ? 98
          : vehicleType === 'monster'
            ? 70
            : vehicleType === 'peak_rocket'
              ? 205
              : vehicleType === 'cyber_gt'
                ? 185
                : vehicleType === 'rally'
                  ? 156
                  : 114;
    const slowPitchScale = 1 - sm * 0.36;
    const freq = (basePitch + Math.max(0, Math.min(1, rpm)) * pitchSpan) * gearRatio * slowPitchScale;

    const osc2Ratio =
      vehicleType === 'peak_rocket' || vehicleType === 'cyber_gt'
        ? 1.5
        : vehicleType === 'desert_beast'
          ? 0.67
          : vehicleType === 'rally'
            ? 1.25
            : 0.5;
    const subRatio =
      vehicleType === 'monster' || vehicleType === 'titan_6x6'
        ? 0.42
        : vehicleType === 'peak_rocket' || vehicleType === 'cyber_gt'
          ? 2.0
          : 0.75;

    this.engineOsc1.frequency.setTargetAtTime(freq, now, 0.045);
    this.engineOsc2.frequency.setTargetAtTime(freq * osc2Ratio, now, 0.045);
    this.engineSubOsc.frequency.setTargetAtTime(freq * subRatio, now, 0.045);

    const cutoffScale =
      vehicleType === 'monster' || vehicleType === 'titan_6x6'
        ? 0.76
        : vehicleType === 'rally'
          ? 1.26
          : vehicleType === 'peak_rocket' || vehicleType === 'cyber_gt'
            ? 1.38
            : 1.0;
    const cutoff =
      (165 + rpm * 560 + Math.abs(throttle) * 280 + (nitroActive ? 340 : 0)) *
      cutoffScale *
      (1 - sm * 0.42);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.05);

    const targetGain = (0.06 + Math.abs(throttle) * 0.08 + rpm * 0.048) * (1 - sm * 0.26);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.05);

    if (this.turboOsc && this.turboGain) {
      const turboLoad = Math.max(0, (rpm - (vehicleType === 'peak_rocket' ? 0.22 : 0.52)) * 1.9) * Math.max(0, throttle);
      const turboBase = vehicleType === 'peak_rocket' ? 1420 : 980;
      const turboSpan = vehicleType === 'peak_rocket' ? 2150 : 1650;
      this.turboOsc.frequency.setTargetAtTime(
        (turboBase + rpm * turboSpan + (nitroActive ? 560 : 0)) * slowPitchScale,
        now,
        0.06
      );
      const turboBoost =
        vehicleType === 'peak_rocket'
          ? 0.052
          : vehicleType === 'rally' || vehicleType === 'desert_beast'
            ? 0.036
            : 0.018;
      this.turboGain.gain.setTargetAtTime(
        (turboBoost * turboLoad + (nitroActive ? 0.03 : 0)) * (1 - sm * 0.4),
        now,
        0.06
      );
    }

    if (this.nitroGain && this.nitroFilter) {
      this.nitroGain.gain.setTargetAtTime(nitroActive ? 0.25 * (1 - sm * 0.3) : 0, now, 0.04);
      this.nitroFilter.frequency.setTargetAtTime(
        (nitroActive ? 920 + rpm * 540 : 420) * slowPitchScale,
        now,
        0.05
      );
    }

    if (this.windGain && this.windFilter) {
      const speedFactor = Math.max(0, Math.min(1, (speedKmh - 52) / 95));
      const airBoost = airborne ? 0.042 : 0;
      const targetWind = (speedFactor * 0.085 + airBoost) * (1 - sm * 0.35);
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.09);
      this.windFilter.frequency.setTargetAtTime(
        (280 + speedFactor * 640 + (airborne ? 240 : 0)) * slowPitchScale,
        now,
        0.08
      );
    }
  }

  /** Deep cinematic bass dive when entering Slow-Motion Flip Moment */
  playSlowMoEnter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.26);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  /** Crisp anime whoosh + celebratory ascending chime when returning to 1.0x speed */
  playSlowMoSnap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.042;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.085, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.21);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.23);
    });
  }

  silenceLoops(): void {
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, now, 0.04);
    this.nitroGain?.gain.setTargetAtTime(0, now, 0.04);
    this.turboGain?.gain.setTargetAtTime(0, now, 0.04);
    this.windGain?.gain.setTargetAtTime(0, now, 0.05);
  }

  playCoin(streak = 0): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 760 * Math.pow(1.045, Math.min(streak, 12));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.48, now + 0.075);

    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playGem(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [880, 1174.66, 1567.98, 2093];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.29);
    });
  }

  playCheckpoint(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2400;
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.13, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }

  playRevive(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.32);
    });
  }

  playFuel(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.18);
    });
  }

  playThud(intensity = 0.6): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const clamped = Math.max(0.2, Math.min(1, intensity));
    osc.frequency.setValueAtTime(125 * clamped + 48, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.16);

    g.gain.setValueAtTime(0.32 * clamped, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playCelebration(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  playStageVictory(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    fanfare.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.2, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    });
  }

  playCrash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.silenceLoops();

    // Heavy low impact sub-thud
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.4);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.46);

    // Metallic crunch burst
    const len = Math.floor(this.ctx.sampleRate * 0.34);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.3));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
  }

  playUpgrade(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [480, 720].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.18, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    });
  }

  playUiClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.038);
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playUiConfirm(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [520, 780].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + i * 0.048;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.11, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  playRaceStart(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Deep ignition engine rev bark
    const revOsc = this.ctx.createOscillator();
    const revFilter = this.ctx.createBiquadFilter();
    const revGain = this.ctx.createGain();
    revOsc.type = 'sawtooth';
    revOsc.frequency.setValueAtTime(52, now);
    revOsc.frequency.exponentialRampToValueAtTime(148, now + 0.19);
    revOsc.frequency.exponentialRampToValueAtTime(76, now + 0.36);

    revFilter.type = 'lowpass';
    revFilter.frequency.setValueAtTime(420, now);
    revFilter.frequency.exponentialRampToValueAtTime(1150, now + 0.19);

    revGain.gain.setValueAtTime(0.18, now);
    revGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    revOsc.connect(revFilter);
    revFilter.connect(revGain);
    revGain.connect(this.masterGain);
    revOsc.start(now);
    revOsc.stop(now + 0.4);

    // Crisp green-flag launch chime
    [659.25, 987.77].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + 0.08 + i * 0.075;
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  playBoostPad(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);

    // Bright electric chord sparkle
    [659.25, 987.77, 1318.5].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const o = this.ctx.createOscillator();
      const eg = this.ctx.createGain();
      o.type = 'triangle';
      const t0 = now + i * 0.032;
      o.frequency.setValueAtTime(freq, t0);
      eg.gain.setValueAtTime(0.1, t0);
      eg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      o.connect(eg);
      eg.connect(this.masterGain);
      o.start(t0);
      o.stop(t0 + 0.17);
    });
  }

  playCrateSmash(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Wood/barrel crunch thump
    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(195, now);
    thump.frequency.exponentialRampToValueAtTime(54, now + 0.09);
    tg.gain.setValueAtTime(0.22, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.12);

    // Crisp splinter crack
    const crack = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    crack.type = 'square';
    crack.frequency.setValueAtTime(760, now);
    crack.frequency.exponentialRampToValueAtTime(220, now + 0.06);
    cg.gain.setValueAtTime(0.08, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    crack.connect(cg);
    cg.connect(this.masterGain);
    crack.start(now);
    crack.stop(now + 0.075);
  }

  setMusicTheme(biomeId: BiomeId): void {
    const next: RacingMusicTheme =
      biomeId === 'baghdad' || biomeId === 'desert' || biomeId === 'cairo'
        ? 'arabian'
        : biomeId === 'tokyo' || biomeId === 'dubai'
          ? 'cyber'
          : biomeId === 'volcano'
            ? 'volcanic'
            : 'alpine';
    if (next === this.musicTheme) return;
    this.musicTheme = next;
    if (this.musicTimerId !== null) {
      this.stopMusicLoop();
      this.startMusicLoop();
    }
  }

  setMusicActive(active: boolean): void {
    this.musicWanted = active;
    if (!active) {
      this.stopMusicLoop();
      return;
    }
    if (this.initialized && this.ctx) {
      this.startMusicLoop();
    }
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined') return;
    if (this.musicTimerId !== null) return;
    // Theme-tailored tempo (8th-note interval in ms)
    const stepMs =
      this.musicTheme === 'volcanic'
        ? 210
        : this.musicTheme === 'cyber'
          ? 216
          : this.musicTheme === 'arabian'
            ? 222
            : 227;
    this.triggerMusicStep();
    this.musicTimerId = window.setInterval(() => {
      this.triggerMusicStep();
    }, stepMs);
  }

  private stopMusicLoop(): void {
    if (typeof window !== 'undefined' && this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
    }
    this.musicTimerId = null;
  }

  private triggerMusicStep(): void {
    if (!this.ctx || !this.musicGain || this.muted || this.musicVolume <= 0.01) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime + 0.01;
    const step = this.musicStep % 32;
    this.musicStep += 1;

    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;

    // 1. Theme-specific bass progression & timbre
    const bassTable: Record<RacingMusicTheme, number[]> = {
      alpine: [73.42, 58.27, 65.41, 55.0], // D2, Bb1, C2, A1
      arabian: [73.42, 77.78, 73.42, 65.41], // D2, Eb2, D2, C2 (Hijaz)
      cyber: [82.41, 65.41, 73.42, 61.74], // E2, C2, D2, B1 (Synthwave)
      volcanic: [65.41, 69.3, 65.41, 58.27], // C2, Db2, C2, Bb1 (Heavy Phrygian)
    };
    const bassRoots = bassTable[this.musicTheme];
    const bassFreq = bassRoots[bar] * (beatInBar % 2 === 1 ? 2 : 1);

    const bassOsc = this.ctx.createOscillator();
    const bassFilter = this.ctx.createBiquadFilter();
    const bassEnv = this.ctx.createGain();
    bassOsc.type = this.musicTheme === 'volcanic' ? 'square' : 'sawtooth';
    bassOsc.frequency.setValueAtTime(bassFreq, now);
    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(this.musicTheme === 'cyber' ? 680 : 520, now);
    bassFilter.frequency.exponentialRampToValueAtTime(160, now + 0.17);
    bassEnv.gain.setValueAtTime(0.32, now);
    bassEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    bassOsc.connect(bassFilter);
    bassFilter.connect(bassEnv);
    bassEnv.connect(this.musicGain);
    bassOsc.start(now);
    bassOsc.stop(now + 0.2);

    // 2. Percussion groove (Arabian syncopated darbuka dum/tak, Volcanic double-kick, Cyber/Alpine four-on-the-floor)
    const kickHit =
      this.musicTheme === 'arabian'
        ? beatInBar === 0 || beatInBar === 3 || beatInBar === 6
        : this.musicTheme === 'volcanic'
          ? beatInBar === 0 || beatInBar === 2 || beatInBar === 3 || beatInBar === 4 || beatInBar === 6
          : beatInBar % 2 === 0;
    if (kickHit) {
      const kick = this.ctx.createOscillator();
      const kickEnv = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(this.musicTheme === 'arabian' ? 148 : 132, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      kickEnv.gain.setValueAtTime(0.45, now);
      kickEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      kick.connect(kickEnv);
      kickEnv.connect(this.musicGain);
      kick.start(now);
      kick.stop(now + 0.14);
    }

    // Crisp hi-hat / darbuka rim tak
    const hatHit = this.musicTheme === 'arabian' ? beatInBar === 2 || beatInBar === 5 || beatInBar === 7 : beatInBar % 2 === 1;
    if (hatHit) {
      const hat = this.ctx.createOscillator();
      const hatFilter = this.ctx.createBiquadFilter();
      const hatEnv = this.ctx.createGain();
      hat.type = 'square';
      hat.frequency.setValueAtTime(this.musicTheme === 'arabian' ? 3800 : 6200, now);
      hatFilter.type = 'highpass';
      hatFilter.frequency.setValueAtTime(this.musicTheme === 'arabian' ? 2400 : 5000, now);
      hatEnv.gain.setValueAtTime(0.065, now);
      hatEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
      hat.connect(hatFilter);
      hatFilter.connect(hatEnv);
      hatEnv.connect(this.musicGain);
      hat.start(now);
      hat.stop(now + 0.055);
    }

    // 3. Theme-specific melodic lead hook
    const leadPatterns: Record<RacingMusicTheme, (number | null)[]> = {
      alpine: [
        587.33, null, 698.46, 880.0, 783.99, null, 698.46, 659.25,
        587.33, null, 466.16, 587.33, 698.46, null, 587.33, null,
        523.25, null, 659.25, 783.99, 659.25, null, 587.33, 523.25,
        440.0, null, 554.37, 659.25, 880.0, null, 783.99, 659.25,
      ],
      arabian: [
        // Energetic D Hijaz (D, Eb, F#, G, A, Bb, C)
        587.33, 622.25, 739.99, null, 783.99, 739.99, 622.25, 587.33,
        622.25, null, 739.99, 880.0, 783.99, null, 739.99, 622.25,
        587.33, 739.99, 880.0, 932.33, 880.0, 783.99, 739.99, null,
        622.25, 587.33, 523.25, 587.33, 739.99, null, 587.33, null,
      ],
      cyber: [
        // Tokyo / Dubai Neon Synthwave Arpeggio (E minor)
        659.25, 783.99, 987.77, 1318.5, 987.77, 783.99, 659.25, 783.99,
        523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 523.25, null,
        587.33, 739.99, 880.0, 1174.66, 880.0, 739.99, 587.33, 739.99,
        493.88, 659.25, 739.99, 987.77, 739.99, null, 659.25, null,
      ],
      volcanic: [
        // Heavy Volcano Phrygian Power Riff
        523.25, null, 554.37, 523.25, 466.16, null, 523.25, null,
        554.37, 659.25, 554.37, null, 523.25, 466.16, 392.0, null,
        523.25, null, 783.99, 698.46, 554.37, null, 523.25, 466.16,
        554.37, null, 523.25, 466.16, 392.0, null, 523.25, null,
      ],
    };
    const leadFreq = leadPatterns[this.musicTheme][step];
    if (leadFreq) {
      const lead = this.ctx.createOscillator();
      const leadFilter = this.ctx.createBiquadFilter();
      const leadEnv = this.ctx.createGain();
      lead.type =
        this.musicTheme === 'cyber'
          ? 'sawtooth'
          : this.musicTheme === 'volcanic'
            ? 'square'
            : 'triangle';
      lead.frequency.setValueAtTime(leadFreq, now);
      leadFilter.type = 'lowpass';
      leadFilter.frequency.setValueAtTime(this.musicTheme === 'arabian' ? 2800 : 2100, now);
      leadEnv.gain.setValueAtTime(this.musicTheme === 'cyber' ? 0.14 : 0.18, now);
      leadEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      lead.connect(leadFilter);
      leadFilter.connect(leadEnv);
      leadEnv.connect(this.musicGain);
      lead.start(now);
      lead.stop(now + 0.19);
    }
  }

  dispose(): void {
    this.stopMusicLoop();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.engineSubOsc?.stop();
      this.turboOsc?.stop();
      this.nitroNoiseSrc?.stop();
      this.windNoiseSrc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.initialized = false;
    this.engineRunning = false;
  }
}
