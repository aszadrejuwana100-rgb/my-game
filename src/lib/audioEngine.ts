/**
 * Studio-quality offline Web Audio API sound engine for 100-DOORS-ESCAPE.
 * Features:
 * - Warm, soulful multi-layered procedural soundtrack (lush chord pads,
 *   velvety sub-bass, harp/piano arpeggios, algorithmic hall reverb & delay,
 *   soft gentle breeze texture, master compressor).
 * - Rich tactile SFX for every interaction, including tension heartbeat cue
 *   and triumphant multi-chord level-clear fanfare.
 * - 3-Tier smart offline BGM system:
 *   1. User-uploaded custom song persisted permanently in IndexedDB
 *   2. Bundled project track (./bgm.mp3) included in web & APK builds
 *   3. Built-in procedural Web Audio sanctuary soundtrack fallback
 * - Smooth fade-in on first tap / track switch, proper Object URL cleanup,
 *   and visibilitychange auto-pause/resume for mobile & Android WebView.
 */

import { clearCustomBgmStore, loadCustomBgm, saveCustomBgm } from './bgmStore';

export type BgmSource = 'custom' | 'bundled' | 'procedural';

export interface BgmStatus {
  source: BgmSource;
  trackName: string;
  trackIndex: number;
  trackCount: number;
  bgmEnabled: boolean;
  musicVolume: number;
  muted: boolean;
}

type BgmStatusListener = (status: BgmStatus) => void;

interface BundledTrack {
  url: string;
  label: string;
}

const BUNDLED_BGM_PLAYLIST: BundledTrack[] = [
  { url: './assets/aistudio/Indila_-_Love_Story__Lyrics__128k__5d3fb19e.m4a', label: 'Indila - Love Story' },
  { url: './assets/aistudio/LUZ_48k__59054cd3.mp3', label: 'LUZ' },
  { url: './bgm.mp3', label: 'STRUCT (Slowed)' },
];

const PROCEDURAL_BGM_LABEL = 'Sanctuary Theme (Built-in)';
const FADE_DURATION_MS = 900;

export type SfxType =
  | 'click'
  | 'hover'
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
  | 'mechanismRelease'
  | 'heartbeat'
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
  C5: 523.25,
};

interface ChordSpec {
  root: number;
  pad: number[];
  arp: number[];
}

// Emotionally warm, uplifting progression: Fmaj7 -> G6 -> Em7 -> Am9 -> Dm9 -> G13 -> Cmaj9 -> Am7
const CHORD_PROGRESSION: ChordSpec[] = [
  { root: 87.31, pad: [174.61, 220.0, 261.63, 329.63], arp: [349.23, 440.0, 523.25, 659.25, 523.25, 440.0] },
  { root: 98.0, pad: [196.0, 246.94, 293.66, 329.63], arp: [392.0, 493.88, 587.33, 659.25, 587.33, 493.88] },
  { root: 82.41, pad: [164.81, 196.0, 246.94, 293.66], arp: [329.63, 392.0, 493.88, 587.33, 493.88, 392.0] },
  { root: 110.0, pad: [220.0, 261.63, 329.63, 392.0, 493.88], arp: [440.0, 523.25, 659.25, 493.88, 392.0, 523.25] },
  { root: 73.42, pad: [146.83, 174.61, 220.0, 261.63, 329.63], arp: [293.66, 349.23, 440.0, 523.25, 659.25, 523.25] },
  { root: 98.0, pad: [196.0, 246.94, 349.23, 329.63], arp: [392.0, 493.88, 659.25, 587.33, 493.88, 392.0] },
  { root: 65.41, pad: [130.81, 196.0, 246.94, 293.66, 329.63], arp: [392.0, 493.88, 523.25, 659.25, 587.33, 493.88] },
  { root: 110.0, pad: [220.0, 261.63, 329.63, 392.0], arp: [440.0, 392.0, 329.63, 261.63, 329.63, 440.0] },
];

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private proceduralBus: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delaySend: GainNode | null = null;

  private breezeNode: AudioBufferSourceNode | null = null;
  private chordTimer: number | null = null;
  private arpTimer: number | null = null;
  private chordIndex = 0;
  private arpIndex = 0;

  private bgmAudioEl: HTMLAudioElement | null = null;
  private customObjectUrl: string | null = null;
  private bgmSource: BgmSource = 'procedural';
  private trackName: string = PROCEDURAL_BGM_LABEL;
  private bundledIndex = 0;
  private availableBundledTracks: BundledTrack[] = [];
  private bgmInitPromise: Promise<void> | null = null;
  private bgmGeneration = 0;
  private fadeRafId: number | null = null;
  private listeners = new Set<BgmStatusListener>();
  private visibilityBound = false;
  private userUnlocked = false;
  private bgmPlaybackAllowed = false;
  private bgmDelayTimerId: number | null = null;
  private isHidden = false;

  private musicVolume = 0.5;
  private sfxVolume = 0.92;
  private bgmEnabled = true;
  private sfxEnabled = true;
  private muted = false;
  private startedAmbience = false;

  public getBgmStatus(): BgmStatus {
    const isBundled = this.bgmSource === 'bundled';
    return {
      source: this.bgmSource,
      trackName: this.trackName,
      trackIndex: isBundled ? this.bundledIndex : 0,
      trackCount: isBundled ? Math.max(1, this.availableBundledTracks.length) : 1,
      bgmEnabled: this.bgmEnabled,
      musicVolume: this.musicVolume,
      muted: this.muted,
    };
  }

  public subscribeBgmStatus(listener: BgmStatusListener): () => void {
    this.listeners.add(listener);
    listener(this.getBgmStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitStatus(): void {
    const snapshot = this.getBgmStatus();
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Ignore listener errors to protect audio engine stability
      }
    });
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    this.isHidden = document.visibilityState === 'hidden';
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = (): void => {
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    this.isHidden = hidden;

    if (hidden) {
      this.cancelFade();
      if (this.bgmAudioEl && !this.bgmAudioEl.paused) {
        this.bgmAudioEl.pause();
      }
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
      return;
    }

    // Returning to foreground: resume smoothly if user previously interacted & audio is enabled
    if (this.userUnlocked) {
      if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
        this.ctx.resume().catch(() => {});
      }
      this.syncBgmElementPlayback(true);
    }
  };

  public initBgmFromStorage(): Promise<void> {
    this.bindVisibilityListener();
    if (this.bgmInitPromise) return this.bgmInitPromise;

    const gen = ++this.bgmGeneration;
    this.bgmInitPromise = (async () => {
      // Tier 1: Permanent custom song saved in IndexedDB
      const saved = await loadCustomBgm();
      if (gen !== this.bgmGeneration) return;
      if (saved) {
        const url = URL.createObjectURL(saved.blob);
        this.mountAudioElement(url, 'custom', saved.name, true);
        return;
      }

      // Tier 2: Bundled 3-track sequential playlist
      const tracks = await this.discoverBundledPlaylist();
      if (gen !== this.bgmGeneration) return;
      if (tracks.length > 0) {
        this.availableBundledTracks = tracks;
        this.bundledIndex = 0;
        const first = tracks[0];
        this.mountAudioElement(first.url, 'bundled', first.label, false);
        return;
      }

      // Tier 3: Built-in Web Audio procedural soundtrack fallback
      this.activateProceduralFallback();
    })();

    return this.bgmInitPromise;
  }

  private async discoverBundledPlaylist(): Promise<BundledTrack[]> {
    const checks = await Promise.all(
      BUNDLED_BGM_PLAYLIST.map(async (track) => {
        const ok = await this.checkAudioUrlAvailable(track.url);
        return ok ? track : null;
      }),
    );
    return checks.filter((t): t is BundledTrack => t !== null);
  }

  private async checkAudioUrlAvailable(url: string): Promise<boolean> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return false;
    try {
      const response = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
      if (!response.ok) return false;
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      // Guard against SPA fallback returning index.html with HTTP 200
      if (contentType.includes('text/html')) return false;
      return true;
    } catch {
      // On file:// Android WebView, HEAD may throw even when the asset exists; let <audio> try cleanly
      return true;
    }
  }

  private mountAudioElement(
    url: string,
    source: 'custom' | 'bundled',
    label: string,
    isObjectUrl: boolean,
  ): void {
    this.destroyAudioElement();
    if (isObjectUrl) {
      this.customObjectUrl = url;
    }

    const el = new Audio(url);
    // Custom single track loops continuously; bundled playlist advances sequentially
    el.loop = source === 'custom';
    el.preload = 'auto';
    el.volume = 0;

    el.onended = () => {
      if (this.bgmAudioEl !== el) return;
      if (source === 'bundled') {
        this.advanceBundledTrack(1, false);
      }
    };

    el.onerror = () => {
      // Ignore stale elements after replacement/disposal
      if (this.bgmAudioEl !== el) return;
      if (source === 'custom') {
        // Corrupted custom track -> fall back to bundled playlist or procedural
        void this.fallbackAfterCustomError();
      } else if (this.availableBundledTracks.length > 1) {
        // Remove broken track from current rotation and move to the next one
        this.availableBundledTracks = this.availableBundledTracks.filter((t) => t.url !== url);
        if (this.availableBundledTracks.length > 0) {
          this.bundledIndex = this.bundledIndex % this.availableBundledTracks.length;
          const next = this.availableBundledTracks[this.bundledIndex];
          this.mountAudioElement(next.url, 'bundled', next.label, false);
        } else {
          this.activateProceduralFallback();
        }
      } else {
        this.activateProceduralFallback();
      }
    };

    this.bgmAudioEl = el;
    this.bgmSource = source;
    this.trackName = label;
    this.applyVolumes(false);
    this.emitStatus();
    this.syncBgmElementPlayback(true);
  }

  private advanceBundledTrack(delta: number, resetErrorList: boolean): void {
    if (this.bgmSource !== 'bundled') return;
    if (resetErrorList && this.availableBundledTracks.length === 0) return;
    const total = this.availableBundledTracks.length;
    if (total === 0) {
      this.activateProceduralFallback();
      return;
    }
    this.bundledIndex = (this.bundledIndex + delta + total) % total;
    const next = this.availableBundledTracks[this.bundledIndex];
    this.mountAudioElement(next.url, 'bundled', next.label, false);
  }

  public nextTrack(): void {
    if (this.bgmSource !== 'bundled' || this.availableBundledTracks.length <= 1) return;
    this.unlock();
    this.advanceBundledTrack(1, false);
  }

  public prevTrack(): void {
    if (this.bgmSource !== 'bundled' || this.availableBundledTracks.length <= 1) return;
    this.unlock();
    this.advanceBundledTrack(-1, false);
  }

  public cancelScheduledBgmStart(): void {
    if (this.bgmDelayTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.bgmDelayTimerId);
      this.bgmDelayTimerId = null;
    }
  }

  public scheduleBgmStart(delayMs: number): void {
    this.cancelScheduledBgmStart();
    if (typeof window === 'undefined' || delayMs <= 0) {
      this.setBgmPlaybackAllowed(true);
      return;
    }
    this.bgmDelayTimerId = window.setTimeout(() => {
      this.bgmDelayTimerId = null;
      this.setBgmPlaybackAllowed(true);
    }, delayMs);
  }

  public setBgmPlaybackAllowed(allowed: boolean): void {
    this.cancelScheduledBgmStart();
    this.bgmPlaybackAllowed = allowed;
    if (allowed) {
      this.unlock();
    }
    this.applyVolumes(false);
    this.syncBgmElementPlayback(true);
  }

  public isBgmPlaybackAllowed(): boolean {
    return this.bgmPlaybackAllowed;
  }

  private async fallbackAfterCustomError(): Promise<void> {
    const gen = ++this.bgmGeneration;
    this.destroyAudioElement();
    const tracks = await this.discoverBundledPlaylist();
    if (gen !== this.bgmGeneration) return;
    if (tracks.length > 0) {
      this.availableBundledTracks = tracks;
      this.bundledIndex = 0;
      this.mountAudioElement(tracks[0].url, 'bundled', tracks[0].label, false);
    } else {
      this.activateProceduralFallback();
    }
  }

  private activateProceduralFallback(): void {
    this.destroyAudioElement();
    this.bgmSource = 'procedural';
    this.trackName = PROCEDURAL_BGM_LABEL;
    this.applyVolumes(false);
    this.emitStatus();
  }

  private destroyAudioElement(): void {
    this.cancelFade();
    if (this.bgmAudioEl) {
      const old = this.bgmAudioEl;
      this.bgmAudioEl = null;
      old.onended = null;
      old.onerror = null;
      old.pause();
      try {
        old.removeAttribute('src');
        old.load();
      } catch {
        // Ignore cleanup quirks on older mobile WebViews
      }
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
      this.customObjectUrl = null;
    }
  }

  private cancelFade(): void {
    if (this.fadeRafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.fadeRafId);
      this.fadeRafId = null;
    }
  }

  private getTargetElementVolume(): number {
    if (this.muted || !this.bgmEnabled || !this.bgmPlaybackAllowed || this.bgmSource === 'procedural') return 0;
    return Math.max(0, Math.min(1, this.musicVolume));
  }

  private fadeElementTo(el: HTMLAudioElement, targetVol: number, durationMs = FADE_DURATION_MS): void {
    this.cancelFade();
    const clampedTarget = Math.max(0, Math.min(1, targetVol));
    if (durationMs <= 0 || typeof window === 'undefined' || typeof performance === 'undefined') {
      el.volume = clampedTarget;
      return;
    }

    const startVol = Math.max(0, Math.min(1, el.volume));
    const startTime = performance.now();

    const step = (now: number) => {
      if (this.bgmAudioEl !== el) {
        this.fadeRafId = null;
        return;
      }
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Gentle ease-out curve for smooth musical fade-in
      const eased = 1 - Math.pow(1 - progress, 2);
      el.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * eased));
      if (progress < 1) {
        this.fadeRafId = window.requestAnimationFrame(step);
      } else {
        this.fadeRafId = null;
      }
    };

    this.fadeRafId = window.requestAnimationFrame(step);
  }

  private syncBgmElementPlayback(shouldFadeIn: boolean): void {
    const el = this.bgmAudioEl;
    if (!el || this.bgmSource === 'procedural') return;

    const targetVol = this.getTargetElementVolume();
    if (!this.userUnlocked || !this.bgmPlaybackAllowed || this.isHidden || targetVol <= 0) {
      this.cancelFade();
      if (!el.paused) {
        el.pause();
      }
      el.volume = targetVol === 0 ? 0 : el.volume;
      return;
    }

    const wasPaused = el.paused;
    if (wasPaused && shouldFadeIn) {
      el.volume = 0;
    }
    el.play()
      .then(() => {
        if (this.bgmAudioEl !== el || this.isHidden || this.getTargetElementVolume() <= 0) return;
        const freshTarget = this.getTargetElementVolume();
        if (shouldFadeIn && wasPaused) {
          this.fadeElementTo(el, freshTarget, FADE_DURATION_MS);
        } else {
          this.cancelFade();
          el.volume = freshTarget;
        }
      })
      .catch(() => {
        // Autoplay blocked until next user tap — safe to ignore silently
      });
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    this.bindVisibilityListener();
    this.userUnlocked = true;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001; // smooth fade-in on first unlock

      this.musicGain = this.ctx.createGain();
      this.proceduralBus = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      // Create lush algorithmic hall reverb impulse response
      this.reverbNode = this.createHallReverb(this.ctx, 2.8, 2.6);
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.42;

      // Subtle warm stereo-like echo delay for harp/piano notes
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.42;
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.value = 0.28;
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = 0.26;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2100;

      // Routing: proceduralBus -> musicGain, plus reverb & delay sends
      this.proceduralBus.connect(this.musicGain);
      this.proceduralBus.connect(this.reverbSend);
      this.reverbSend.connect(this.reverbNode);
      this.reverbNode.connect(this.musicGain);

      this.proceduralBus.connect(this.delaySend);
      this.delaySend.connect(this.delayNode);
      this.delayNode.connect(delayFilter);
      delayFilter.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.musicGain);

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.applyVolumes(false);
    }

    if (this.ctx.state === 'suspended' && !this.isHidden) {
      this.ctx.resume().catch(() => {});
    }
    if (!this.startedAmbience) {
      this.startAmbienceAndMusic();
    }
    if (!this.bgmInitPromise) {
      void this.initBgmFromStorage();
    } else {
      this.syncBgmElementPlayback(true);
    }
  }

  private createHallReverb(ctx: AudioContext, durationSec: number, decay: number): ConvolverNode {
    const convolver = ctx.createConvolver();
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * durationSec));
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const envelope = Math.pow(1 - t, decay) * (1 - Math.exp(-i / (rate * 0.02)));
        data[i] = (Math.random() * 2 - 1) * envelope * 0.55;
      }
    }
    convolver.buffer = impulse;
    return convolver;
  }

  public setVolumes(music: number, sfx: number): void {
    const nextMusic = Math.max(0, Math.min(1, music));
    const nextSfx = Math.max(0, Math.min(1, sfx));
    const musicChanged = nextMusic !== this.musicVolume;
    this.musicVolume = nextMusic;
    this.sfxVolume = nextSfx;
    this.applyVolumes(true);
    if (musicChanged) {
      this.emitStatus();
    }
  }

  public setMusicVolume(music: number): void {
    this.setVolumes(music, this.sfxVolume);
  }

  public setEnabled(bgmEnabled: boolean, sfxEnabled: boolean): void {
    const bgmChanged = bgmEnabled !== this.bgmEnabled;
    this.bgmEnabled = bgmEnabled;
    this.sfxEnabled = sfxEnabled;
    this.applyVolumes(false);
    this.syncBgmElementPlayback(true);
    if (bgmChanged) {
      this.emitStatus();
    }
  }

  public setBgmEnabled(bgmEnabled: boolean): void {
    this.setEnabled(bgmEnabled, this.sfxEnabled);
  }

  public setMuted(muted: boolean): void {
    const changed = muted !== this.muted;
    this.muted = muted;
    this.applyVolumes(false);
    this.syncBgmElementPlayback(true);
    if (changed) {
      this.emitStatus();
    }
  }

  public getCustomBgmName(): string | null {
    return this.bgmSource === 'custom' ? this.trackName : null;
  }

  /**
   * Immediately switches playback to the uploaded song with smooth fade-in
   * and continuous looping, while persisting the raw File in IndexedDB.
   */
  public async setCustomBgmFile(file: File): Promise<string> {
    this.unlock();
    this.bgmGeneration += 1;
    // Mark init done so startup loader won't overwrite the user's new pick
    this.bgmInitPromise = Promise.resolve();

    this.bgmEnabled = true;
    const url = URL.createObjectURL(file);
    this.mountAudioElement(url, 'custom', file.name || 'custom_song', true);

    // Persist permanently offline in IndexedDB (non-blocking for instant playback)
    await saveCustomBgm(file);
    return file.name;
  }

  /**
   * Removes the saved custom song from IndexedDB, revokes its Object URL,
   * and restores ./bgm.mp3 (if bundled) or the built-in procedural soundtrack.
   */
  public async resetToDefaultBgm(): Promise<BgmSource> {
    const gen = ++this.bgmGeneration;
    this.bgmInitPromise = Promise.resolve();
    this.destroyAudioElement();
    await clearCustomBgmStore();
    if (gen !== this.bgmGeneration) return this.bgmSource;

    const tracks = await this.discoverBundledPlaylist();
    if (gen !== this.bgmGeneration) return this.bgmSource;

    if (tracks.length > 0) {
      this.availableBundledTracks = tracks;
      this.bundledIndex = 0;
      this.mountAudioElement(tracks[0].url, 'bundled', tracks[0].label, false);
      return 'bundled';
    }
    this.activateProceduralFallback();
    return 'procedural';
  }

  public clearCustomBgm(restoreDefault = true): void {
    if (restoreDefault) {
      void this.resetToDefaultBgm();
      return;
    }
    this.bgmGeneration += 1;
    this.destroyAudioElement();
    this.bgmSource = 'procedural';
    this.trackName = PROCEDURAL_BGM_LABEL;
  }

  private isUsingProceduralBgm(): boolean {
    return this.bgmSource === 'procedural';
  }

  private applyVolumes(immediateElementUpdate: boolean): void {
    if (this.bgmAudioEl && this.bgmSource !== 'procedural') {
      const target = this.getTargetElementVolume();
      if (target === 0) {
        this.cancelFade();
        this.bgmAudioEl.volume = 0;
      } else if (immediateElementUpdate && !this.bgmAudioEl.paused) {
        this.cancelFade();
        this.bgmAudioEl.volume = target;
      }
    }
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.proceduralBus) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.08);
    this.musicGain.gain.setTargetAtTime(this.bgmEnabled && this.bgmPlaybackAllowed ? this.musicVolume * 0.56 : 0, now, 0.14);
    this.proceduralBus.gain.setTargetAtTime(this.isUsingProceduralBgm() && this.bgmPlaybackAllowed ? 1 : 0, now, 0.25);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume * 0.74 : 0, now, 0.04);
  }

  private startAmbienceAndMusic(): void {
    if (!this.ctx || !this.proceduralBus) return;
    this.startedAmbience = true;

    // Gentle warm ambient breeze (velvety lowpassed pink-ish noise)
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.4;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 390;

    const breezeGain = this.ctx.createGain();
    breezeGain.gain.value = 0.055;

    noise.connect(filter);
    filter.connect(breezeGain);
    breezeGain.connect(this.proceduralBus);
    noise.start();
    this.breezeNode = noise;

    // Immediately trigger opening warm chord only when procedural fallback is active
    if (this.isUsingProceduralBgm()) {
      this.playWarmChord(CHORD_PROGRESSION[0]);
    }

    // Chord pad & sub-bass scheduler (every 5.6 seconds — soothing, unhurried)
    this.chordTimer = window.setInterval(() => {
      if (!this.ctx || this.muted || !this.bgmEnabled || !this.isUsingProceduralBgm() || this.ctx.state !== 'running') {
        return;
      }
      this.chordIndex = (this.chordIndex + 1) % CHORD_PROGRESSION.length;
      this.arpIndex = 0;
      this.playWarmChord(CHORD_PROGRESSION[this.chordIndex]);
    }, 5600);

    // Gentle harp / felted-piano melodic arpeggio
    this.arpTimer = window.setInterval(() => {
      if (!this.ctx || this.muted || !this.bgmEnabled || !this.isUsingProceduralBgm() || this.ctx.state !== 'running') {
        return;
      }
      const chord = CHORD_PROGRESSION[this.chordIndex];
      const freq = chord.arp[this.arpIndex % chord.arp.length];
      this.arpIndex += 1;
      // Add tasteful rhythmic breathing pause on some beats
      if (this.arpIndex % 5 === 0) return;
      this.playHarpNote(freq, 0.075 + (this.arpIndex % 2 === 0 ? 0.015 : 0));
    }, 930);
  }

  private playWarmChord(chord: ChordSpec): void {
    if (!this.ctx || !this.proceduralBus) return;
    const now = this.ctx.currentTime;
    const dur = 6.2;

    // Velvety sub-bass root note
    const bass = this.ctx.createOscillator();
    const bassGain = this.ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(chord.root, now);
    bassGain.gain.setValueAtTime(0.0001, now);
    bassGain.gain.linearRampToValueAtTime(0.11, now + 1.1);
    bassGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    bass.connect(bassGain);
    bassGain.connect(this.proceduralBus);
    bass.start(now);
    bass.stop(now + dur + 0.1);

    // Lush breathing pad voices with gentle detune
    const padFilter = this.ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(620, now);
    padFilter.frequency.linearRampToValueAtTime(1080, now + dur * 0.45);
    padFilter.frequency.linearRampToValueAtTime(560, now + dur);

    const chordGain = this.ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(0.042, now + 1.6);
    chordGain.gain.linearRampToValueAtTime(0.032, now + dur * 0.72);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    padFilter.connect(chordGain);
    chordGain.connect(this.proceduralBus);

    chord.pad.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(idx % 2 === 0 ? -4 : 4, now);
      osc.connect(padFilter);
      osc.start(now);
      osc.stop(now + dur + 0.1);
    });
  }

  private playHarpNote(freq: number, peak: number): void {
    if (!this.ctx || !this.proceduralBus) return;
    const now = this.ctx.currentTime;
    const dur = 2.6;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const overtoneGain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);
    overtoneGain.gain.value = 0.12;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(680, now + dur * 0.8);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.028);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc1.connect(filter);
    osc2.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    env.connect(this.proceduralBus);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  }

  public playPianoNote(note: string): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted || !this.sfxEnabled) return;
    const freq = PIANO_FREQS[note] ?? 329.63;
    const now = this.ctx.currentTime;
    this.tone(freq, freq, 0.95, 'triangle', 0.22, now);
    this.tone(freq * 2, freq * 2, 0.62, 'sine', 0.08, now);
    this.tone(freq * 0.5, freq * 0.5, 0.72, 'sine', 0.06, now);
  }

  public play(type: SfxType): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    switch (type) {
      case 'hover':
        this.tone(680, 740, 0.032, 'sine', 0.055, now);
        break;
      case 'click':
        this.tone(540, 290, 0.058, 'triangle', 0.14, now);
        this.noiseBurst(0.018, 2800, 0.07, now);
        break;
      case 'dialClick':
        this.tone(820, 460, 0.045, 'triangle', 0.13, now);
        this.noiseBurst(0.02, 2400, 0.12, now);
        break;
      case 'switchFlip':
        this.tone(360, 680, 0.065, 'triangle', 0.14, now);
        this.noiseBurst(0.045, 1900, 0.18, now);
        break;
      case 'mechanismRelease':
        this.tone(180, 92, 0.14, 'square', 0.14, now);
        this.noiseBurst(0.09, 1300, 0.24, now);
        this.tone(523.25, 659.25, 0.22, 'sine', 0.15, now + 0.07);
        break;
      case 'keypadBeep':
        this.tone(1040, 1010, 0.06, 'sine', 0.13, now);
        break;
      case 'pickup':
        this.tone(523.25, 659.25, 0.16, 'sine', 0.19, now);
        this.tone(659.25, 783.99, 0.22, 'sine', 0.16, now + 0.065);
        this.tone(1046.5, 1046.5, 0.34, 'sine', 0.09, now + 0.12);
        break;
      case 'craft':
        this.tone(440, 659.25, 0.24, 'triangle', 0.18, now);
        this.tone(554.37, 880, 0.32, 'sine', 0.16, now + 0.08);
        this.tone(1108.73, 1318.5, 0.42, 'sine', 0.09, now + 0.16);
        break;
      case 'vaseCrack':
        this.noiseBurst(0.09, 1900, 0.3, now);
        this.tone(940, 390, 0.07, 'sawtooth', 0.11, now);
        break;
      case 'vaseShatter':
        this.noiseBurst(0.28, 2300, 0.38, now);
        this.tone(1280, 320, 0.19, 'triangle', 0.16, now);
        break;
      case 'fireIgnite':
        this.noiseBurst(0.55, 420, 0.4, now);
        this.tone(128, 64, 0.48, 'sine', 0.2, now);
        break;
      case 'bladeCut':
        this.noiseBurst(0.16, 3200, 0.26, now);
        this.tone(1420, 640, 0.13, 'sawtooth', 0.07, now);
        break;
      case 'leverInsert':
        this.tone(155, 78, 0.24, 'square', 0.18, now);
        this.noiseBurst(0.13, 760, 0.26, now);
        break;
      case 'stoneGrind':
        this.noiseBurst(0.34, 280, 0.36, now);
        this.tone(105, 68, 0.32, 'sawtooth', 0.09, now);
        break;
      case 'heartbeat':
        this.tone(72, 46, 0.16, 'sine', 0.22, now);
        this.tone(66, 42, 0.18, 'sine', 0.16, now + 0.2);
        break;
      case 'wrongBuzzer':
        this.tone(185, 138, 0.19, 'sawtooth', 0.16, now);
        this.tone(140, 108, 0.24, 'sawtooth', 0.15, now + 0.11);
        this.noiseBurst(0.08, 520, 0.12, now);
        break;
      case 'doorUnlock':
        // Rich, emotional, triumphant golden fanfare + mechanical unseal
        this.noiseBurst(0.3, 340, 0.28, now);
        this.tone(196.0, 196.0, 1.35, 'triangle', 0.16, now + 0.04);
        this.tone(261.63, 261.63, 1.35, 'sine', 0.16, now + 0.12);
        this.tone(329.63, 329.63, 1.35, 'triangle', 0.15, now + 0.2);
        this.tone(392.0, 392.0, 1.45, 'sine', 0.17, now + 0.29);
        this.tone(523.25, 523.25, 1.65, 'sine', 0.2, now + 0.38);
        this.tone(659.25, 659.25, 1.75, 'sine', 0.14, now + 0.48);
        this.tone(783.99, 783.99, 1.85, 'sine', 0.11, now + 0.58);
        break;
      case 'achievement':
        this.tone(523.25, 523.25, 0.28, 'sine', 0.17, now);
        this.tone(659.25, 659.25, 0.3, 'sine', 0.17, now + 0.09);
        this.tone(783.99, 783.99, 0.48, 'triangle', 0.19, now + 0.18);
        this.tone(1046.5, 1046.5, 0.58, 'sine', 0.11, now + 0.27);
        break;
    }
  }

  /**
   * Plays cinematic level-complete cues through the shared SFX bus
   * so volume, mute, and Android WebView AudioContext limits are always respected.
   */
  public playCinematicCue(type: 'chime' | 'unlock' | 'whoosh'): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.muted || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    if (type === 'chime') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        this.tone(freq, freq, 0.65, 'triangle', 0.14, now + i * 0.08);
      });
    } else if (type === 'unlock') {
      this.tone(140, 42, 0.95, 'sawtooth', 0.16, now);
      this.noiseBurst(0.16, 620, 0.2, now + 0.06);
    } else if (type === 'whoosh') {
      const length = Math.max(1, Math.floor(this.ctx.sampleRate * 1.4));
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(1800, now + 0.85);
      filter.frequency.exponentialRampToValueAtTime(300, now + 1.35);
      filter.Q.value = 0.95;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.008, now);
      env.gain.linearRampToValueAtTime(0.22, now + 0.55);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.38);

      noise.connect(filter);
      filter.connect(env);
      env.connect(this.sfxGain);
      noise.start(now);
      noise.stop(now + 1.4);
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
    env.gain.exponentialRampToValueAtTime(volume, startTime + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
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
    filter.Q.value = 1.05;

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
    if (this.chordTimer !== null) {
      clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.arpTimer !== null) {
      clearInterval(this.arpTimer);
      this.arpTimer = null;
    }
    if (this.breezeNode) {
      try {
        this.breezeNode.stop();
      } catch {
        // ignore
      }
      this.breezeNode = null;
    }
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = false;
    }
    this.clearCustomBgm(false);
  }
}

export const audioEngine = new GameAudioEngine();
