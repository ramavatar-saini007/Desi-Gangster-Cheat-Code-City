/**
 * Procedural Web Audio API sound engine — 100% offline, zero external files.
 * Handles gunshots, rockets, laser, tank cannon, explosions, engine hum,
 * police siren, phone DTMF dial beeps, cheat activation chimes, and pickups.
 */

export type FootstepSurface = 'asphalt' | 'grass' | 'water' | 'concrete';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenFilter: BiquadFilterNode | null = null;
  private sirenGain: GainNode | null = null;
  private trafficGain: GainNode | null = null;
  private trafficFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private rainActive = false;
  private heliGain: GainNode | null = null;
  private heliPhase = 0;
  private muted = false;
  private sirenPhase = 0;
  private radioOn = true;
  private radioStep = 0;
  private radioTimer = 0;
  private radioGain: GainNode | null = null;

  public isRadioOn(): boolean {
    return this.radioOn;
  }

  public toggleRadio(): boolean {
    this.radioOn = !this.radioOn;
    return this.radioOn;
  }

  public setRainActive(active: boolean): void {
    this.rainActive = active;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);
      this.createNoiseBuffer();
      this.initContinuousLoops();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public suspendForBackground(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, now, 0.01);
    this.sirenGain?.gain.setTargetAtTime(0, now, 0.01);
    this.trafficGain?.gain.setTargetAtTime(0, now, 0.01);
    this.rainGain?.gain.setTargetAtTime(0, now, 0.02);
    this.heliGain?.gain.setTargetAtTime(0, now, 0.01);
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, now, 0.01);
    }
    if (this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  public resumeFromBackground(): void {
    if (!this.ctx) return;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
    if (!this.muted && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private initContinuousLoops(): void {
    if (!this.ctx || !this.masterGain) return;

    // Engine hum loop
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 220;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();

    // Police siren loop with distance-based lowpass air absorption
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 620;
    this.sirenFilter = this.ctx.createBiquadFilter();
    this.sirenFilter.type = 'lowpass';
    this.sirenFilter.frequency.value = 1800;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0;
    this.sirenOsc.connect(this.sirenFilter);
    this.sirenFilter.connect(this.sirenGain);
    this.sirenGain.connect(this.masterGain);
    this.sirenOsc.start();

    // Soft distant ambient traffic hum loop (spatial attenuation by nearest NPC vehicle)
    if (this.noiseBuffer) {
      const trafficSrc = this.ctx.createBufferSource();
      trafficSrc.buffer = this.noiseBuffer;
      trafficSrc.loop = true;
      this.trafficFilter = this.ctx.createBiquadFilter();
      this.trafficFilter.type = 'bandpass';
      this.trafficFilter.frequency.value = 175;
      this.trafficFilter.Q.value = 0.7;
      this.trafficGain = this.ctx.createGain();
      this.trafficGain.gain.value = 0;
      trafficSrc.connect(this.trafficFilter);
      this.trafficFilter.connect(this.trafficGain);
      this.trafficGain.connect(this.masterGain);
      trafficSrc.start();
    }

    // Soft rainfall ambient hiss loop (high-shelf / bandpass pink-like noise)
    if (this.noiseBuffer) {
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1850;
      rainFilter.Q.value = 0.45;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();
    }

    // Soft helicopter rotor thump loop (low-pass filtered noise pulse)
    if (this.noiseBuffer) {
      const heliSrc = this.ctx.createBufferSource();
      heliSrc.buffer = this.noiseBuffer;
      heliSrc.loop = true;
      const heliFilter = this.ctx.createBiquadFilter();
      heliFilter.type = 'lowpass';
      heliFilter.frequency.value = 140;
      this.heliGain = this.ctx.createGain();
      this.heliGain.gain.value = 0;
      heliSrc.connect(heliFilter);
      heliFilter.connect(this.heliGain);
      this.heliGain.connect(this.masterGain);
      heliSrc.start();
    }

    // Dedicated subtle gain bus for procedural FM 98.3 Desi Beats car radio
    this.radioGain = this.ctx.createGain();
    this.radioGain.gain.value = 0.24;
    this.radioGain.connect(this.masterGain);
  }

  public updateLoops(
    dt: number,
    inVehicle: boolean,
    speedRatio: number,
    policeDistance: number,
    wantedStars: number,
    paused: boolean,
    isHelicopter = false,
    trafficDistance = 9999,
    maxSirenDistance = 950
  ): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.sirenGain || !this.sirenOsc) return;
    const now = this.ctx.currentTime;

    if (paused || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      this.trafficGain?.gain.setTargetAtTime(0, now, 0.08);
      this.rainGain?.gain.setTargetAtTime(0, now, 0.12);
      this.heliGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    this.rainGain?.gain.setTargetAtTime(this.rainActive ? (inVehicle ? 0.045 : 0.085) : 0, now, 0.35);

    // Engine hum or helicopter rotor thump
    if (inVehicle && isHelicopter) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.1);
      if (this.heliGain) {
        const clamped = Math.max(0, Math.min(1.3, speedRatio));
        this.heliPhase += dt * (42 + clamped * 16);
        const pulse = 0.55 + Math.max(0, Math.sin(this.heliPhase)) * 0.45;
        this.heliGain.gain.setTargetAtTime((0.1 + clamped * 0.04) * pulse, now, 0.02);
      }
    } else if (inVehicle) {
      this.heliGain?.gain.setTargetAtTime(0, now, 0.1);
      const clamped = Math.max(0, Math.min(1.4, speedRatio));
      this.engineOsc.frequency.setTargetAtTime(48 + clamped * 115, now, 0.06);
      this.engineGain.gain.setTargetAtTime(0.05 + clamped * 0.075, now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0, now, 0.1);
      this.heliGain?.gain.setTargetAtTime(0, now, 0.1);
    }

    // Police siren spatial attenuation + air absorption lowpass
    if (wantedStars > 0 && policeDistance < maxSirenDistance) {
      this.sirenPhase += dt * (3.2 + wantedStars * 0.35);
      const norm = Math.max(0, Math.min(1, 1 - policeDistance / maxSirenDistance));
      const prox = norm * norm; // natural quadratic distance rolloff
      const freq = 580 + Math.sin(this.sirenPhase) * 240;
      this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.03);
      this.sirenGain.gain.setTargetAtTime(prox * 0.075, now, 0.08);
      this.sirenFilter?.frequency.setTargetAtTime(420 + norm * 2400, now, 0.08);
    } else {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
    }

    // Nearby NPC moving traffic hum (subtle distance attenuation)
    if (this.trafficGain && this.trafficFilter) {
      if (trafficDistance < 80) {
        const norm = Math.max(0, 1 - trafficDistance / 80);
        const prox = norm * norm;
        this.trafficGain.gain.setTargetAtTime(prox * (inVehicle ? 0.025 : 0.058), now, 0.1);
        this.trafficFilter.frequency.setTargetAtTime(120 + norm * 320, now, 0.1);
      } else {
        this.trafficGain.gain.setTargetAtTime(0, now, 0.15);
      }
    }

    // Procedural FM 98.3 Desi Phonk / Hip-Hop Beat Synthesizer while driving
    if (inVehicle && this.radioOn && this.radioGain) {
      this.radioTimer -= dt;
      if (this.radioTimer <= 0) {
        // ~118 BPM 16th-note step duration
        this.radioTimer = 0.127;
        this.triggerRadioStep(this.radioStep, now);
        this.radioStep = (this.radioStep + 1) % 32;
      }
    }
  }

  private triggerRadioStep(step: number, now: number): void {
    if (!this.ctx || !this.radioGain) return;
    const s = step % 16;

    // Punchy 808 kick (phonk / hip-hop syncopated bounce)
    if (s === 0 || s === 3 || s === 6 || s === 8 || s === 14) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(132, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(this.radioGain);
      osc.start(now);
      osc.stop(now + 0.21);
    }

    // Crisp snare / clap on 4 and 12
    if (s === 4 || s === 12) {
      this.playRadioNoise(now, 0.095, 1900, 0.26, 'bandpass');
    }

    // Driving hi-hat groove with subtle 16th-note phonk rolls
    if (s % 2 === 0 || s === 7 || s === 15) {
      const vol = s % 4 === 2 ? 0.13 : 0.075;
      this.playRadioNoise(now, 0.032, 6500, vol, 'highpass');
    }

    // Deep D Phrygian Desi bassline (changes second bar slightly for groove)
    const bassFreqsBar1: Record<number, number> = {
      0: 73.42, // D2
      6: 77.78, // Eb2
      8: 73.42, // D2
      11: 98.0, // G2
      14: 87.31, // F2
    };
    const bassFreqsBar2: Record<number, number> = {
      0: 73.42, // D2
      6: 110.0, // A2
      8: 98.0, // G2
      11: 77.78, // Eb2
      14: 65.41, // C2
    };
    const bassNote = step < 16 ? bassFreqsBar1[s] : bassFreqsBar2[s];
    if (bassNote) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassNote, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.radioGain);
      osc.start(now);
      osc.stop(now + 0.25);
    }

    // Subtle phonk cowbell / desi hook melody
    const hookBar1: Record<number, number> = {
      0: 587.33, // D5
      3: 622.25, // Eb5
      6: 587.33, // D5
      10: 466.16, // Bb4
      13: 523.25, // C5
    };
    const hookBar2: Record<number, number> = {
      0: 587.33, // D5
      4: 698.46, // F5
      7: 622.25, // Eb5
      10: 587.33, // D5
      14: 440.0, // A4
    };
    const hookNote = step < 16 ? hookBar1[s] : hookBar2[s];
    if (hookNote) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(hookNote, now);
      filter.type = 'bandpass';
      filter.frequency.value = hookNote * 1.4;
      filter.Q.value = 3;
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.radioGain);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  private playRadioNoise(
    now: number,
    duration: number,
    filterFreq: number,
    volume: number,
    filterType: BiquadFilterType
  ): void {
    if (!this.ctx || !this.radioGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.radioGain);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  public playFootstep(surface: FootstepSurface = 'asphalt', sprint = false): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const pitchJitter = 0.88 + Math.random() * 0.24;
    const volScale = sprint ? 1.28 : 0.92;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(580 * pitchJitter, now);
      filter.frequency.exponentialRampToValueAtTime(1450 * pitchJitter, now + 0.12);
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11 * volScale, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.16);
      return;
    }

    if (surface === 'grass') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920 * pitchJitter, now);
      filter.Q.value = 0.85;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.068 * volScale, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.11);
      return;
    }

    // Asphalt (warmer thud) vs Concrete (crisper brighter click)
    const isConcrete = surface === 'concrete';
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((isConcrete ? 1420 : 880) * pitchJitter, now);
    filter.Q.value = isConcrete ? 1.5 : 1.05;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime((isConcrete ? 0.075 : 0.088) * volScale, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.075);

    // Subtle heel impact thud for hard surfaces
    const osc = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((isConcrete ? 135 : 98) * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.048);
    tGain.gain.setValueAtTime(0.055 * volScale, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(tGain);
    tGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playGunshot(
    kind: 'pistol' | 'shotgun' | 'hmg' | 'laser' | 'cannon' | 'cop',
    distance = 0,
    maxDistance = 120
  ): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const atten = distance <= 0 ? 1 : Math.pow(Math.max(0, 1 - distance / maxDistance), 1.6);
    if (atten < 0.03) return;
    const now = this.ctx.currentTime;

    if (kind === 'shotgun') {
      this.playNoiseBurst(0.24, 620, 0.56 * atten);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);
      gain.gain.setValueAtTime(0.52 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.25);
      return;
    }

    if (kind === 'laser') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.16);
      gain.gain.setValueAtTime(0.24 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
      return;
    }

    if (kind === 'cannon') {
      this.playNoiseBurst(0.32, Math.max(220, 480 * (0.45 + 0.55 * atten)), 0.52 * atten);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.36);
      gain.gain.setValueAtTime(0.6 * atten, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
      return;
    }

    const baseFreq = kind === 'hmg' ? 980 : kind === 'cop' ? 1400 : 1250;
    const freq = Math.max(360, baseFreq * (0.42 + 0.58 * atten));
    const dur = kind === 'hmg' ? 0.11 : 0.085;
    const vol = (kind === 'cop' ? 0.15 : kind === 'hmg' ? 0.32 : 0.24) * atten;
    this.playNoiseBurst(dur, freq, vol);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kind === 'hmg' ? 190 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(50, now + dur);
    gain.gain.setValueAtTime(vol * 0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  public playExplosion(scale = 1, distance = 0, maxDistance = 180): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const atten = distance <= 0 ? 1 : Math.pow(Math.max(0, 1 - distance / maxDistance), 1.4);
    if (atten < 0.04) return;
    const now = this.ctx.currentTime;
    const dur = Math.min(1.1, 0.55 * scale);
    this.playNoiseBurst(dur, Math.max(180, 380 * (0.5 + 0.5 * atten)), Math.min(0.68, 0.46 * scale) * atten);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + dur);
    gain.gain.setValueAtTime(Math.min(0.65, 0.48 * scale) * atten, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playCash(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [660, 990];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      gain.gain.setValueAtTime(0.18, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.16);
    });
  }

  public playJump(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playDialBeep(digit: string): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const dtmf: Record<string, [number, number]> = {
      '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
      '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
      '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
      '0': [941, 1336],
    };
    const freqs = dtmf[digit] ?? [770, 1336];
    const now = this.ctx.currentTime;
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.095);
    }
  }

  public playCheatSuccess(): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.06;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playErrorBuzz(): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.setValueAtTime(135, now + 0.1);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playCarDoor(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.playNoiseBurst(0.06, 520, 0.18);
  }

  public playHorn(kind: 'bike' | 'car' | 'truck' = 'car'): void {
    this.unlock();
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (kind === 'truck') {
      // Deep dual-tone Desi Highway Truck air horn
      const freqs = [185, 233];
      for (const f of freqs) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.24, now + 0.03);
        gain.gain.setValueAtTime(0.22, now + 0.36);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.54);
      }
      return;
    }

    if (kind === 'bike') {
      // Crisp double pip-pip scooter/bike horn
      [0, 0.14].forEach((offset) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        const t = now + offset;
        osc.frequency.setValueAtTime(660, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.1);
      });
      return;
    }

    // Classic Indian car dual-tone horn
    [392, 494].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
      gain.gain.setValueAtTime(0.15, now + 0.24);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  public playThunder(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(210, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.35);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.36, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.45);
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreq * 0.2), now + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playSlowMo(entering: boolean): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    if (entering) {
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.34);
    } else {
      osc.frequency.setValueAtTime(64, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.24);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playCrash(intensity = 0.6): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const clamped = Math.max(0.2, Math.min(1, intensity));
    this.playNoiseBurst(0.14, 720, 0.22 * clamped);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(128, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    gain.gain.setValueAtTime(0.2 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playWasted(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Deep dramatic low-end hit + descending chord
    this.playNoiseBurst(0.9, 320, 0.38);
    [110, 82.41, 55].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(90, now + 1.4);
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 1.45);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.16, now + i * 0.08 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + 1.55);
    });
  }

  public playBusted(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Classic police cuff-click / two-tone arrest sting
    [520, 390, 260].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.14;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.85, t + 0.28);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
    this.playNoiseBurst(0.22, 1100, 0.2);
  }
}
