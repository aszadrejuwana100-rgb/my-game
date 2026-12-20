import React, { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';

export interface AuthResultSwitchProps {
  outcome: 'success' | 'error';
  title: string;
  subtitle: string;
  onComplete: () => void;
}

/**
 * 3D floating golden glass toggle latch inspired by the user's reference video.
 * - On SUCCESS: levitates down, rotates cleanly into the recessed slot, snaps ON
 *   to the right with a golden halo ripple, then transitions forward.
 * - On ERROR: dives down, rejects/bounces back to the OFF (left) side with a
 *   crimson-amber ripple, then closes so the user can retry.
 */
export const AuthResultSwitch: React.FC<AuthResultSwitchProps> = ({
  outcome,
  title,
  subtitle,
  onComplete,
}) => {
  const isSuccess = outcome === 'success';

  useEffect(() => {
    const soundTimer = window.setTimeout(() => {
      audioEngine.play(isSuccess ? 'achievement' : 'wrongBuzzer');
    }, 520);
    const doneTimer = window.setTimeout(() => {
      onComplete();
    }, isSuccess ? 1650 : 1850);

    return () => {
      clearTimeout(soundTimer);
      clearTimeout(doneTimer);
    };
  }, [isSuccess, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={onComplete}
      className="fixed inset-0 z-[9998] flex cursor-pointer select-none flex-col items-center justify-center bg-black/88 px-6 text-center backdrop-blur-md"
    >
      {/* Ambient Radial Aura */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 ${
          isSuccess
            ? 'bg-[radial-gradient(circle_at_50%_46%,rgba(229,191,115,0.22)_0%,transparent_60%)]'
            : 'bg-[radial-gradient(circle_at_50%_46%,rgba(239,68,68,0.2)_0%,transparent_60%)]'
        }`}
      />

      {/* 3D Floating Glass Toggle Switch */}
      <div className="rs-stage relative flex items-center justify-center py-12">
        <div className="rs-slot">
          <div className={`rs-ripple ${isSuccess ? '' : 'is-error'}`} />
          <div className={isSuccess ? 'rs-pill-success' : 'rs-pill-error'}>
            <span className={isSuccess ? 'rs-bar-on' : 'rs-bar-off'} />
          </div>
        </div>
      </div>

      {/* Outcome Label */}
      <div className="relative z-10 mt-6 flex flex-col items-center">
        <div
          className={`mb-2 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold tracking-[0.2em] uppercase ${
            isSuccess
              ? 'border-[#e5bf73]/50 bg-[#e5bf73]/15 text-[#f5d88f]'
              : 'border-red-400/50 bg-red-500/15 text-red-200'
          }`}
        >
          {isSuccess ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
          <span>{isSuccess ? 'VERIFIED' : 'REJECTED'}</span>
        </div>
        <h2
          className="text-xl font-bold tracking-wide text-[#f7eedc]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {title}
        </h2>
        <p className="mt-1.5 max-w-[280px] text-xs leading-relaxed text-[#b5a78f]">
          {subtitle}
        </p>
        <span className="mt-4 text-[10px] tracking-[0.14em] text-[#786b57] uppercase">
          Tap anywhere to continue
        </span>
      </div>
    </div>
  );
};
