import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldAlert, X } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  formatGateCountdown,
  GATE_LOCKOUT_STORAGE_KEY,
  GATE_MAX_ATTEMPTS,
  getAdminGateLockoutState,
  isAdminGateUnlocked,
  lockAdminGate,
  verifyAdminGateKey,
} from '../security/adminGate';

interface AdminGateGuardProps {
  children: React.ReactNode;
  onClose: () => void;
}

/**
 * Strict Pre-Login Security Gate wrapper.
 * Does NOT mount or render `children` (the Admin Email & Password login page)
 * in the DOM until the exact case-sensitive gate password is verified.
 * Automatically re-locks after 2 minutes or immediately on closing the panel.
 */
export const AdminGateGuard: React.FC<AdminGateGuardProps> = ({ children, onClose }) => {
  const [unlocked, setUnlocked] = useState(false);
  const [gateKey, setGateKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [shake, setShake] = useState(false);
  const [lockoutState, setLockoutState] = useState(() => getAdminGateLockoutState());

  const verifyingRef = useRef(false);

  const wipeAndLock = () => {
    lockAdminGate();
    setUnlocked(false);
    setGateKey('');
    setShowKey(false);
  };

  // Always start locked and guarantee immediate re-lock on unmount/close
  useEffect(() => {
    lockAdminGate();
    return () => {
      verifyingRef.current = false;
      lockAdminGate();
    };
  }, []);

  // Live 1-second timer for 24-hour lockout countdown
  useEffect(() => {
    if (!lockoutState.isLocked) return;

    const tick = () => {
      const next = getAdminGateLockoutState();
      setLockoutState(next);
      if (!next.isLocked) {
        setError('');
      }
    };

    const id = window.setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [lockoutState.isLocked]);

  // Sync lockout across browser tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === GATE_LOCKOUT_STORAGE_KEY) {
        const next = getAdminGateLockoutState();
        setLockoutState(next);
        if (next.isLocked) {
          wipeAndLock();
        }
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Enforce strict 2-minute auto re-lock while unlocked
  useEffect(() => {
    if (!unlocked) return;

    const checkExpiry = () => {
      if (!isAdminGateUnlocked()) {
        wipeAndLock();
        setError('');
        setNotice('Security gate auto-locked after 2 minutes. Please verify again.');
      }
    };

    const id = window.setInterval(checkExpiry, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkExpiry();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [unlocked]);

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => {
      setShake(true);
      window.setTimeout(() => setShake(false), 380);
    });
  };

  const handleClose = () => {
    if (verifyingRef.current) return;
    wipeAndLock();
    setError('');
    setNotice('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyingRef.current || verifying) return;

    const liveState = getAdminGateLockoutState();
    setLockoutState(liveState);
    if (liveState.isLocked) {
      wipeAndLock();
      return;
    }

    audioEngine.unlock();
    verifyingRef.current = true;
    setVerifying(true);
    setError('');
    setNotice('');

    let result;
    try {
      result = await verifyAdminGateKey(gateKey);
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }

    setLockoutState(result.state);

    if (result.ok) {
      setGateKey('');
      setShowKey(false);
      audioEngine.play('achievement');
      setUnlocked(true);
      return;
    }

    audioEngine.play('wrongBuzzer');
    triggerShake();

    if (result.reason === 'EMPTY') {
      setError('Please enter the Security Gate Password.');
      return;
    }

    setGateKey('');
    setShowKey(false);

    if (result.state.isLocked) {
      setError('');
      return;
    }

    const left = result.state.remainingAttempts;
    setError(
      `Incorrect Security Gate Password. ${left} ${left === 1 ? 'attempt' : 'attempts'} remaining before 24-hour lockout.`,
    );
  };

  // Only mount children (Admin Email & Password login page) when gate is actively unlocked
  if (unlocked && !lockoutState.isLocked && isAdminGateUnlocked()) {
    return <>{children}</>;
  }

  const isLocked = lockoutState.isLocked;
  const countdownText = formatGateCountdown(lockoutState.remainingMs);

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/88 p-5 backdrop-blur-md">
      <div
        className={`relative w-full max-w-[352px] overflow-hidden rounded-2xl border border-[#e5be70]/50 bg-[#100c08] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.95)] ${
          shake ? 'animate-shake' : 'animate-card-3d'
        }`}
      >
        <div className="pointer-events-none absolute -top-12 left-1/2 h-32 w-56 -translate-x-1/2 rounded-full bg-[#e5be70]/18 blur-2xl" />

        <div className="relative z-10">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5be70]/45 bg-[#e5be70]/12 text-[#f0ca7b]">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  className="text-base font-semibold tracking-wide text-[#f7eedc]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  SECURITY GATE
                </h2>
                <p className="text-[11px] text-[#b4a487]">Pre-login access verification</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              disabled={verifying}
              aria-label="Close Security Gate"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#9e917a] hover:text-white disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 24-Hour Lockout Banner */}
          {isLocked && (
            <div
              role="alert"
              className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-red-400/60 bg-red-950/65 px-3.5 py-3 text-center"
            >
              <ShieldAlert className="h-5 w-5 text-red-300" aria-hidden="true" />
              <p className="text-xs leading-relaxed font-semibold text-red-100">
                Security Gate locked for 24 hours due to {GATE_MAX_ATTEMPTS} failed attempts. Try again in{' '}
                <span className="font-mono text-red-200 tabular-nums">{countdownText}</span>.
              </p>
            </div>
          )}

          {/* Auto Re-Lock Notice */}
          {notice && !isLocked && (
            <div className="mt-4 rounded-xl border border-amber-400/45 bg-amber-950/40 px-3 py-2 text-center text-[11px] font-medium text-amber-200">
              {notice}
            </div>
          )}

          {/* Gate Password Form */}
          <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/35 p-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 text-[10px]">
              <span className="font-semibold tracking-wider text-[#cbb68c] uppercase">
                Gate Status
              </span>
              {isLocked ? (
                <span className="flex items-center gap-1 rounded border border-red-400/50 bg-red-500/20 px-1.5 py-0.5 font-bold text-red-200 uppercase">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  Locked 24h
                </span>
              ) : (
                <span className="rounded border border-white/15 bg-black/50 px-1.5 py-0.5 font-mono text-[#b4a487] tabular-nums">
                  {lockoutState.failedAttempts}/{GATE_MAX_ATTEMPTS} Failed
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-gate-password"
                className="block text-[11px] font-semibold tracking-wide text-[#cbb68c]"
              >
                Gate Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-gate-password"
                  type={showKey ? 'text' : 'password'}
                  value={gateKey}
                  onChange={(e) => {
                    setGateKey(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter gate password"
                  autoComplete="new-password"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={isLocked || verifying}
                  className="h-10 w-full rounded-lg border border-white/15 bg-black/60 pr-10 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] focus:border-[#e5be70] focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
                  required
                />
                <button
                  type="button"
                  disabled={isLocked || verifying}
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Hide gate password' : 'Show gate password'}
                  className="absolute inset-y-0 right-0.5 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLocked || verifying}
              aria-busy={verifying}
              className="gold-ripple-btn mt-1 flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold tracking-wider text-[#171109] uppercase disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isLocked
                  ? `LOCKED (${countdownText})`
                  : verifying
                    ? 'VERIFYING...'
                    : 'VERIFY GATE ACCESS'}
              </span>
            </button>
          </form>

          {error && !isLocked && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-red-400/45 bg-red-950/50 px-3 py-2 text-center text-xs font-semibold text-red-200"
            >
              {error}
            </div>
          )}

          <p className="mt-3 text-center text-[10px] leading-relaxed text-[#8d8271]">
            Access auto re-locks after 2 minutes or when closed. {GATE_MAX_ATTEMPTS} failed attempts triggers a 24-hour lockout.
          </p>
        </div>
      </div>
    </div>
  );
};
