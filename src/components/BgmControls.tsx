import React, { useEffect, useRef, useState } from 'react';
import { Music, RotateCcw, SkipForward, Upload, Volume2, VolumeX } from 'lucide-react';
import { audioEngine, BgmStatus } from '../lib/audioEngine';

interface BgmControlsProps {
  /** Optional callback to persist music volume changes into the active player's save. */
  onMusicVolumeChange?: (volume: number) => void;
  /** Optional callback to persist BGM enabled state into the active player's save. */
  onBgmEnabledChange?: (enabled: boolean) => void;
  /** Optional toast callback for parent screens. */
  onNotify?: (message: string) => void;
  /** Slightly roomier card styling when used inside Owner Admin Panel. */
  variant?: 'settings' | 'admin';
}

const SOURCE_LABELS: Record<BgmStatus['source'], string> = {
  custom: 'Custom',
  bundled: 'Default',
  procedural: 'Built-in',
};

const AUDIO_EXT_REGEX = /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i;

export function BgmControls({
  onMusicVolumeChange,
  onBgmEnabledChange,
  onNotify,
  variant = 'settings',
}: BgmControlsProps) {
  const [status, setStatus] = useState<BgmStatus>(() => audioEngine.getBgmStatus());
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return audioEngine.subscribeBgmStatus(setStatus);
  }, []);

  const showFeedback = (text: string, isError = false) => {
    setFeedback({ text, isError });
    if (!isError && onNotify) {
      onNotify(text);
    }
    window.setTimeout(() => {
      setFeedback((curr) => (curr && curr.text === text ? null : curr));
    }, 3200);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const looksLikeAudio = file.type.startsWith('audio/') || AUDIO_EXT_REGEX.test(file.name);
    if (!looksLikeAudio) {
      showFeedback('Please choose a valid audio file (MP3, WAV, or OGG).', true);
      return;
    }

    setBusy(true);
    try {
      audioEngine.unlock();
      if (status.muted) {
        audioEngine.setMuted(false);
      }
      const trackName = await audioEngine.setCustomBgmFile(file);
      onBgmEnabledChange?.(true);
      showFeedback(`Saved & playing: ${trackName}`);
    } catch {
      showFeedback('Could not load that audio file. Please try another song.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      audioEngine.unlock();
      const restored = await audioEngine.resetToDefaultBgm();
      showFeedback(
        restored === 'bundled'
          ? 'Restored default 3-track playlist.'
          : 'Restored built-in sanctuary music.',
      );
    } catch {
      showFeedback('Unable to reset music right now.', true);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMute = () => {
    audioEngine.unlock();
    const nextMuted = !status.muted;
    audioEngine.setMuted(nextMuted);
    if (!nextMuted && !status.bgmEnabled) {
      audioEngine.setBgmEnabled(true);
      onBgmEnabledChange?.(true);
    }
  };

  const handleVolumeChange = (nextVolume: number) => {
    audioEngine.unlock();
    const clamped = Math.max(0, Math.min(1, nextVolume));
    audioEngine.setMusicVolume(clamped);
    onMusicVolumeChange?.(clamped);
    if (clamped > 0 && !status.bgmEnabled) {
      audioEngine.setBgmEnabled(true);
      onBgmEnabledChange?.(true);
    }
  };

  const isMutedOrOff = status.muted || !status.bgmEnabled;
  const volumePercent = Math.round(status.musicVolume * 100);

  return (
    <div
      className={
        variant === 'admin'
          ? 'rounded-xl border border-[#e5be70]/25 bg-black/45 p-4 text-xs text-[#c8bfb0]'
          : 'rounded-xl border border-white/10 bg-black/35 p-3 text-xs text-[#c8bfb0]'
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept="audio/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Header + Quick Mute / Unmute Toggle */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={
            variant === 'admin'
              ? 'flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#e8c57c] uppercase'
              : 'flex items-center gap-1.5 font-medium text-[#ede5d8]'
          }
        >
          <Music className="h-3.5 w-3.5 text-[#d4a259]" aria-hidden="true" />
          Background Music
        </span>

        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMutedOrOff ? 'Unmute background music' : 'Mute background music'}
          className={`flex h-7 cursor-pointer items-center gap-1 rounded-md border px-2 text-[10px] font-semibold transition-colors ${
            isMutedOrOff
              ? 'border-white/15 bg-black/50 text-[#8f8779] hover:text-[#ece6db]'
              : 'border-[#d4a259]/55 bg-[#d4a259]/20 text-[#fae0a2] hover:bg-[#d4a259]/30'
          }`}
        >
          {isMutedOrOff ? (
            <>
              <VolumeX className="h-3 w-3" aria-hidden="true" />
              <span>Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="h-3 w-3" aria-hidden="true" />
              <span>On</span>
            </>
          )}
        </button>
      </div>

      {/* Now Playing Readout + Playlist Skip */}
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2">
        <p className="min-w-0 flex-1 truncate text-[11px] text-[#e7dece]" title={status.trackName}>
          <span className="text-[#9e9484]">
            {status.source === 'bundled' && status.trackCount > 1
              ? `Track ${status.trackIndex + 1}/${status.trackCount}: `
              : 'Now Playing: '}
          </span>
          <span className="font-medium text-[#f6e4bc]">{status.trackName}</span>
        </p>
        {status.source === 'bundled' && status.trackCount > 1 && (
          <button
            type="button"
            onClick={() => audioEngine.nextTrack()}
            aria-label="Play next background song"
            title="Next track"
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#d4a259]/35 bg-[#d4a259]/12 text-[#f0d08a] transition-colors hover:bg-[#d4a259]/25"
          >
            <SkipForward className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
        <span className="shrink-0 rounded border border-[#d4a259]/35 bg-[#d4a259]/12 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-[#f0d08a] uppercase">
          {SOURCE_LABELS[status.source]}
        </span>
      </div>

      {/* BGM Volume Slider (0% - 100%) */}
      <label className="mt-2.5 block">
        <span className="flex justify-between text-[10px] text-[#a89e8c]">
          <span>BGM Volume</span>
          <span className="tabular-nums">{volumePercent}%</span>
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={status.musicVolume}
          onChange={(e) => handleVolumeChange(Number(e.target.value))}
          className="mt-1 w-full accent-[#d4a259]"
        />
      </label>

      {/* Upload & Reset Controls */}
      <div className="mt-2.5 flex flex-col gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#d4a259]/45 bg-[#d4a259]/14 px-2.5 text-[11px] font-medium text-[#f6d99a] transition-colors hover:bg-[#d4a259]/24 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {busy ? 'Loading audio...' : 'Upload Custom Song (MP3 / WAV / OGG)'}
          </span>
        </button>

        {status.source === 'custom' && (
          <button
            type="button"
            disabled={busy}
            onClick={handleReset}
            className="flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 text-[10px] font-medium text-[#d8cfc0] transition-colors hover:border-[#d4a259]/45 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Reset to Default Music</span>
          </button>
        )}
      </div>

      {feedback && (
        <p
          className={`mt-2 rounded-md border px-2 py-1 text-[10px] leading-snug ${
            feedback.isError
              ? 'border-red-400/35 bg-red-950/35 text-red-200'
              : 'border-emerald-400/30 bg-emerald-950/30 text-emerald-200'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
