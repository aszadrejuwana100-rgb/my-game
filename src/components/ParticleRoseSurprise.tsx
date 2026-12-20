import React, { useCallback, useEffect, useRef, useState } from 'react';
import { audioEngine } from '../lib/audioEngine';

export interface ParticleRoseSurpriseProps {
  playerName?: string;
  autoContinueMs?: number; // 0 = wait for video end or tap
  onFinish: () => void;
}

const ROSE_VIDEO_SRC = './assets/aistudio/lv_0_20261220190046_cc2e96e2.mp4';
const VOICE_HINDI = 'असज़द ने आप लोगों को स्वागत किया अपना गेम में।';
const VOICE_HINGLISH = 'Aszad ne aap logon ko swagat kiya apna game mein.';
const POST_VOICE_BGM_DELAY_MS = 1000; // Wait exactly 1 second after voice-over finishes

export const ParticleRoseSurprise: React.FC<ParticleRoseSurpriseProps> = ({
  playerName = 'Player',
  autoContinueMs = 0,
  onFinish,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [voiceActive, setVoiceActive] = useState(false);
  const exitingRef = useRef(false);
  const voiceDoneRef = useRef(false);
  const bgmScheduledRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const scheduleMusicAfterVoice = useCallback((delayMs: number = POST_VOICE_BGM_DELAY_MS) => {
    if (bgmScheduledRef.current) return;
    bgmScheduledRef.current = true;
    voiceDoneRef.current = true;
    setVoiceActive(false);
    audioEngine.scheduleBgmStart(delayMs);
  }, []);

  const handleContinue = useCallback(
    (userTapped = false) => {
      if (exitingRef.current) return;
      exitingRef.current = true;

      if (userTapped) {
        try {
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
          }
        } catch {
          // ignore speech cancellation errors
        }
        // Start BGM 1 second after stopping the voice-over
        scheduleMusicAfterVoice(POST_VOICE_BGM_DELAY_MS);
      } else if (!bgmScheduledRef.current) {
        // Video ended before voice-over finished: let voice-over finish and wait 1s
        // (unless no speech is supported — safetyTimer handles that)
      }

      setExiting(true);
      finishTimerRef.current = window.setTimeout(() => {
        onFinishRef.current();
      }, 550);
    },
    [scheduleMusicAfterVoice],
  );

  useEffect(() => {
    return () => {
      if (finishTimerRef.current !== null) {
        clearTimeout(finishTimerRef.current);
      }
      // Do NOT cancel scheduled BGM timer here so the 1-second wait completes seamlessly
    };
  }, []);

  // Keep background music strictly OFF until 1 second AFTER the welcome voice-over finishes
  useEffect(() => {
    audioEngine.setBgmPlaybackAllowed(false);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      const fallbackTimer = globalThis.setTimeout(
        () => scheduleMusicAfterVoice(POST_VOICE_BGM_DELAY_MS),
        2000,
      );
      return () => globalThis.clearTimeout(fallbackTimer);
    }

    const synth = window.speechSynthesis;
    let spoke = false;
    let activeUtterance: SpeechSynthesisUtterance | null = null;
    let cancelled = false;

    // Generous safety fallback only if a WebView never fires utterance.onend
    const safetyTimer = window.setTimeout(() => {
      if (!cancelled && !voiceDoneRef.current) {
        scheduleMusicAfterVoice(POST_VOICE_BGM_DELAY_MS);
      }
    }, 10500);

    const speakGreeting = () => {
      if (spoke || cancelled || exitingRef.current) return;
      spoke = true;
      try {
        // Cancel any stale prior speech BEFORE creating our new utterance listeners
        synth.cancel();

        const voices = synth.getVoices();
        const hindiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('hi'));
        const indianEnglishVoice = voices.find((v) => v.lang.toLowerCase() === 'en-in');

        const utterance = new SpeechSynthesisUtterance(
          hindiVoice ? VOICE_HINDI : VOICE_HINGLISH,
        );
        activeUtterance = utterance;

        if (hindiVoice) {
          utterance.voice = hindiVoice;
          utterance.lang = hindiVoice.lang;
          utterance.rate = 0.94;
        } else if (indianEnglishVoice) {
          utterance.voice = indianEnglishVoice;
          utterance.lang = indianEnglishVoice.lang;
          utterance.rate = 0.92;
        } else {
          utterance.lang = 'hi-IN';
          utterance.rate = 0.92;
        }
        utterance.pitch = 1.0;
        utterance.volume = 1.0;

        utterance.onstart = () => {
          if (activeUtterance !== utterance || cancelled) return;
          setVoiceActive(true);
        };
        utterance.onend = () => {
          if (activeUtterance !== utterance || cancelled) return;
          clearTimeout(safetyTimer);
          // Wait exactly 1 full second after voice-over finishes before starting BGM
          scheduleMusicAfterVoice(POST_VOICE_BGM_DELAY_MS);
        };
        utterance.onerror = (evt) => {
          if (activeUtterance !== utterance || cancelled) return;
          // Ignore 'canceled' / 'interrupted' events unless the user tapped away
          if (evt.error === 'canceled' || evt.error === 'interrupted') {
            return;
          }
          clearTimeout(safetyTimer);
          scheduleMusicAfterVoice(POST_VOICE_BGM_DELAY_MS);
        };

        setVoiceActive(true);
        // Tiny 60ms delay after synth.cancel() avoids WebView dropping the new utterance
        window.setTimeout(() => {
          if (!cancelled && activeUtterance === utterance) {
            try {
              synth.speak(utterance);
            } catch {
              clearTimeout(safetyTimer);
              scheduleMusicAfterVoice(POST_VOICE_BGM_DELAY_MS);
            }
          }
        }, 60);
      } catch {
        clearTimeout(safetyTimer);
        scheduleMusicAfterVoice(POST_VOICE_BGM_DELAY_MS);
      }
    };

    const existingVoices = synth.getVoices();
    if (existingVoices.length > 0) {
      speakGreeting();
    } else {
      const onVoicesChanged = () => {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
        speakGreeting();
      };
      synth.addEventListener('voiceschanged', onVoicesChanged);
      const waitTimer = window.setTimeout(() => {
        synth.removeEventListener('voiceschanged', onVoicesChanged);
        speakGreeting();
      }, 350);

      return () => {
        cancelled = true;
        clearTimeout(waitTimer);
        clearTimeout(safetyTimer);
        synth.removeEventListener('voiceschanged', onVoicesChanged);
      };
    }

    return () => {
      cancelled = true;
      clearTimeout(safetyTimer);
    };
  }, [scheduleMusicAfterVoice]);

  // Optional auto-continue timer (plus safety fallback if video stalls on WebView)
  useEffect(() => {
    const ms = autoContinueMs > 0 ? autoContinueMs : 11000;
    const timer = window.setTimeout(() => handleContinue(false), ms);
    return () => clearTimeout(timer);
  }, [autoContinueMs, handleContinue]);

  // Ensure smooth muted autoplay across Android WebView, iOS, and desktop
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = true;
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback safety timer handles transition if autoplay is blocked
      });
    }
  }, []);

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !vid.duration || !Number.isFinite(vid.duration)) return;
    setProgress(Math.min(100, (vid.currentTime / vid.duration) * 100));
  };

  return (
    <div
      onClick={() => handleContinue(true)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') handleContinue(true);
      }}
      className={`fixed inset-0 z-[9999] flex cursor-pointer select-none flex-col items-center justify-center overflow-hidden bg-black transition-opacity duration-[550ms] ease-out ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle ambient crimson & emerald aura behind the rose */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(225,29,72,0.18)_0%,rgba(16,185,129,0.08)_34%,rgba(0,0,0,0.95)_70%)]"
      />

      {/* Video container cleanly cropped to hide side letterbox bars & feathered into pure black */}
      <div className="pointer-events-none relative flex h-full w-full items-center justify-center">
        <video
          ref={videoRef}
          src={ROSE_VIDEO_SRC}
          autoPlay
          muted
          playsInline
          preload="auto"
          onTimeUpdate={handleTimeUpdate}
          onEnded={() => handleContinue(false)}
          onError={() => handleContinue(false)}
          className="h-full max-h-[94dvh] w-full max-w-[540px] scale-[1.52] object-contain mix-blend-screen [clip-path:inset(30.6%_11%_30.6%_11%)] [mask-image:radial-gradient(ellipse_38%_19%_at_50%_50%,#000_76%,transparent_100%)] sm:scale-[1.38]"
        />
      </div>

      {/* Bottom Welcome Overlay + Subtle Playback Progress */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex flex-col items-center bg-gradient-to-t from-black via-black/80 to-transparent px-6 pt-16 pb-10 text-center">
        <div className="mb-1.5 text-[11px] font-bold tracking-[0.28em] text-[#e5bf73] uppercase [text-shadow:0_0_14px_rgba(229,191,115,0.55)]">
          Welcome
        </div>
        <div className="mb-2 text-xl font-bold text-[#ffe8ec] [text-shadow:0_0_18px_rgba(244,63,94,0.65)]">
          {playerName}
        </div>
        <div
          className={`mb-3 max-w-[300px] text-xs leading-relaxed text-[#f5d88f]/90 transition-opacity duration-300 ${
            voiceActive ? 'opacity-100' : 'opacity-75'
          }`}
        >
          Aszad welcomes you to the game
        </div>
        <div className="mb-4 text-[11px] tracking-[0.1em] text-[#b5a78f]/80">
          Tap anywhere to enter the game
        </div>

        {/* Minimal playback progress line */}
        <div className="h-[2px] w-40 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#e5bf73] via-[#f43f5e] to-[#4ade80] transition-[width] duration-150 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};
