/**
 * Procedural Web Audio engine mirroring res://autoload/audio_manager.gd.
 * Synthesizes ambient rain, sparse mystery piano, SFX, piano puzzle notes,
 * hydraulic/stone sounds, keypad beeps, and achievement chimes — 100% offline.
 */

export type SfxType =
  | 'click'
  | 'pickup'
  | 'craft'
  | 'vaseCrack'
  | 'vaseShatter'
  | 'fireIgnite'
  | 'bladeCut'
  | 'leverInsert'
  | 'dialClick'
  | 'stoneGrind'
  | 'keypadBeep'
  | 'switchFlip'
  | 'wrongBuzzer'
  | 'doorUnlock'
  | 'achievement';

const PIANO_FREQS: Record<string, number> = {
  C: 261.63,
  D: 293.66,
  E: 329.63,
  F: 349.23,
  G: 392.0,
  A: 440.0,
  B: 493.88,
};

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private pianoTimer: number | null = null;
  private musicVolume = 0.7;
  private sfxVolume = 0.9;
  private muted = false;
  private startedAmbience = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.startedAmbience) {
      this.startAmbienceAndMusic();
    }
  }

  public setVolumes(music: number, sfx: number): void {
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.applyVolumes();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.42, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.65, now, 0.04);
  }

  private startAmbienceAndMusic(): void {
    if (!this.ctx || !this.musicGain) return;
    this.startedAmbience = true;

    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 560;

    const rainGain = this.ctx.createGain();
    rainGain.gain.value = 0.065;

    noise.connect(filter);
    filter.connect(rainGain);
    rainGain.connect(this.musicGain);
    noise.start();
    this.rainNode = noise;

    const notes = [293.66, 349.23, 440.0, 329.63, 261.63, 392.0, 349.23, 220.0];
    let step = 0;
    this.pianoTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      const freq = notes[step % notes.length];
      step += 1;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.value = freq;
      osc2.frequency.value = freq * 2;
      const now = this.ctx.currentTime;
      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.075, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      const harmGain = this.ctx.createGain();
      harmGain.gain.value = 0.14;

      osc.connect(env);
      osc2.connect(harmGain);
      harmGain.connect(env);
      env.connect(this.musicGain);

      osc.start(now);
      osc2.start(now);
      osc.stop(now + 2.5);
      osc2.stop(now + 2.5);
    }, 2800);
  }

  public playPianoNote(note: string): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const freq = PIANO_FREQS[note] ?? 329.63;
    const now = this.ctx.currentTime;
    this.tone(freq, freq, 0.85, 'triangle', 0.24, now);
    this.tone(freq * 2, freq * 2, 0.55, 'sine', 0.08, now);
  }

  public play(type: SfxType): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    switch (type) {
      case 'click':
        this.tone(520, 260, 0.06, 'triangle', 0.15, now);
        break;
      case 'dialClick':
        this.tone(760, 420, 0.045, 'square', 0.12, now);
        break;
      case 'switchFlip':
        this.tone(440, 620, 0.06, 'square', 0.12, now);
        this.noiseBurst(0.04, 1600, 0.18, now);
        break;
      case 'keypadBeep':
        this.tone(1120, 1080, 0.065, 'sine', 0.14, now);
        break;
      case 'pickup':
        this.tone(523.25, 659.25, 0.14, 'sine', 0.2, now);
        this.tone(659.25, 783.99, 0.18, 'sine', 0.16, now + 0.07);
        break;
      case 'craft':
        this.tone(440, 660, 0.22, 'triangle', 0.2, now);
        this.tone(554.37, 880, 0.28, 'sine', 0.18, now + 0.09);
        break;
      case 'vaseCrack':
        this.noiseBurst(0.09, 1800, 0.32, now);
        this.tone(920, 380, 0.07, 'sawtooth', 0.12, now);
        break;
      case 'vaseShatter':
        this.noiseBurst(0.28, 2200, 0.42, now);
        this.tone(1250, 310, 0.18, 'triangle', 0.18, now);
        break;
      case 'fireIgnite':
        this.noiseBurst(0.55, 420, 0.44, now);
        this.tone(130, 68, 0.45, 'sine', 0.2, now);
        break;
      case 'bladeCut':
        this.noiseBurst(0.16, 3200, 0.28, now);
        this.tone(1400, 620, 0.14, 'sawtooth', 0.08, now);
        break;
      case 'leverInsert':
        this.tone(160, 82, 0.22, 'square', 0.22, now);
        this.noiseBurst(0.12, 700, 0.3, now);
        break;
      case 'stoneGrind':
        this.noiseBurst(0.32, 260, 0.38, now);
        this.tone(110, 72, 0.3, 'sawtooth', 0.1, now);
        break;
      case 'wrongBuzzer':
        this.tone(175, 145, 0.22, 'sawtooth', 0.2, now);
        this.tone(145, 125, 0.22, 'sawtooth', 0.18, now + 0.12);
        break;
      case 'doorUnlock':
        this.noiseBurst(0.28, 360, 0.35, now);
        this.tone(293.66, 293.66, 0.75, 'triangle', 0.2, now + 0.08);
        this.tone(440.0, 440.0, 0.85, 'sine', 0.18, now + 0.2);
        this.tone(587.33, 587.33, 1.05, 'sine', 0.2, now + 0.34);
        break;
      case 'achievement':
        this.tone(523.25, 523.25, 0.25, 'sine', 0.18, now);
        this.tone(659.25, 659.25, 0.25, 'sine', 0.18, now + 0.09);
        this.tone(783.99, 783.99, 0.4, 'triangle', 0.2, now + 0.18);
        break;
    }
  }

  private tone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.exponentialRampToValueAtTime(volume, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(duration: number, cutoffHz: number, volume: number, startTime: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoffHz;
    filter.Q.value = 1.1;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(volume, startTime);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    source.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    source.start(startTime);
    source.stop(startTime + duration + 0.02);
  }

  public dispose(): void {
    if (this.pianoTimer !== null) {
      clearInterval(this.pianoTimer);
      this.pianoTimer = null;
    }
    if (this.rainNode) {
      try {
        this.rainNode.stop();
      } catch {
        // ignore
      }
      this.rainNode = null;
    }
  }
}

export const audioEngine = new GameAudioEngine();
