import React, { useEffect, useRef, useState } from 'react';
import { Crown, Eye, EyeOff, Lock, ShieldAlert, Unlock, X } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  formatLockoutCountdown,
  getAdminLockoutState,
  LOCKOUT_STORAGE_KEY,
  MAX_FAILED_ATTEMPTS,
  verifyAdminCredentials,
} from '../lib/ownerAccess';

interface OwnerVaultModalProps {
  onVerified: () => void;
  onClose: () => void;
}

export function OwnerVaultModal({ onVerified, onClose }: OwnerVaultModalProps) {
  // Always start completely empty — never pre-fill or retain credentials
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showEmail, setShowEmail] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const verifyingRef = useRef(false);
  const [shake, setShake] = useState(false);

  // Persistent 24-hour lockout hydrated directly from localStorage
  const [lockoutState, setLockoutState] = useState(() => getAdminLockoutState());

  const wipeFields = () => {
    setAdminEmail('');
    setAdminPassword('');
    setShowEmail(false);
    setShowPassword(false);
  };

  // Wipe credentials on unmount
  useEffect(() => {
    return () => {
      verifyingRef.current = false;
      setAdminEmail('');
      setAdminPassword('');
      setUnlocked(false);
    };
  }, []);

  // Live 1-second countdown timer & automatic expiry reset
  useEffect(() => {
    if (!lockoutState.isLocked) return;

    const tick = () => {
      const next = getAdminLockoutState();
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

  // Sync lockout state across browser tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCKOUT_STORAGE_KEY) {
        setLockoutState(getAdminLockoutState());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => {
      setShake(true);
      window.setTimeout(() => setShake(false), 380);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyingRef.current || verifying || unlocked) return;

    const liveState = getAdminLockoutState();
    setLockoutState(liveState);
    if (liveState.isLocked) {
      wipeFields();
      return;
    }

    audioEngine.unlock();
    verifyingRef.current = true;
    setVerifying(true);
    setError('');

    let result;
    try {
      result = await verifyAdminCredentials(adminEmail, adminPassword);
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }

    setLockoutState(result.state);

    if (result.ok) {
      wipeFields();
      audioEngine.play('achievement');
      setUnlocked(true);
      window.setTimeout(() => {
        onVerified();
      }, 500);
      return;
    }

    audioEngine.play('wrongBuzzer');
    triggerShake();

    if (result.reason === 'EMPTY') {
      setError('Please enter both Admin Email and Admin Password.');
      return;
    }

    if (result.state.isLocked) {
      wipeFields();
      setError('');
      return;
    }

    // Clear password after failed attempt; never disclose which field was wrong
    setAdminPassword('');
    setShowPassword(false);
    const left = result.state.remainingAttempts;
    setError(
      `Invalid Admin Email or Password. ${left} ${left === 1 ? 'attempt' : 'attempts'} remaining before 24-hour lockout.`,
    );
  };

  const handleClose = () => {
    if (verifyingRef.current) return;
    wipeFields();
    setError('');
    onClose();
  };

  const isLocked = lockoutState.isLocked;
  const countdownText = formatLockoutCountdown(lockoutState.remainingMs);
  const attemptsUsed = lockoutState.failedAttempts;
  const totalAllowed = MAX_FAILED_ATTEMPTS + 1;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/88 p-5 backdrop-blur-md">
      <div
        className={`relative w-full max-w-[356px] overflow-hidden rounded-2xl border border-[#e5be70]/50 bg-[#100c08] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.95)] ${
          shake ? 'animate-shake' : 'animate-card-3d'
        }`}
      >
        <div className="pointer-events-none absolute -top-12 left-1/2 h-32 w-56 -translate-x-1/2 rounded-full bg-[#e5be70]/18 blur-2xl" />

        {unlocked && (
          <div className="animate-seal-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#f6d587]/20">
            <span
              className="rounded-lg border border-[#f8df9c]/70 bg-black/88 px-4 py-2 text-xs font-semibold tracking-[0.2em] text-[#fae09e] uppercase"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Admin Access Granted
            </span>
          </div>
        )}

        <div className="relative z-10">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5be70]/45 bg-[#e5be70]/12 text-[#f0ca7b]">
                <Crown className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2
                  className="text-base font-semibold tracking-wide text-[#f7eedc]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  OWNER VERIFICATION
                </h2>
                <p className="text-[11px] text-[#b4a487]">Salted SHA-256 verification</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              disabled={verifying}
              aria-label="Close Owner Verification"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#9e917a] hover:text-white disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Persistent 24-Hour Lockout Alert */}
          {isLocked && (
            <div
              role="alert"
              className="mt-4 flex flex-col items-center gap-2 rounded-xl border border-red-400/60 bg-red-950/65 px-3.5 py-3 text-center"
            >
              <ShieldAlert className="h-5 w-5 text-red-300" aria-hidden="true" />
              <p className="text-xs leading-relaxed font-semibold text-red-100">
                Admin Panel locked for 24 hours due to too many failed attempts. Try again in{' '}
                <span className="font-mono text-red-200 tabular-nums">{countdownText}</span>.
              </p>
            </div>
          )}

          {/* Dual Credential Verification Form */}
          <form onSubmit={handleSubmit} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/35 p-4">
            {/* Attempt Counter Status */}
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5 text-[10px]">
              <span className="font-semibold tracking-wider text-[#cbb68c] uppercase">
                Security Status
              </span>
              {isLocked ? (
                <span className="flex items-center gap-1 rounded border border-red-400/50 bg-red-500/20 px-1.5 py-0.5 font-bold text-red-200 uppercase">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  Locked 24h
                </span>
              ) : unlocked ? (
                <span className="flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-0.5 font-bold text-emerald-300 uppercase">
                  <Unlock className="h-2.5 w-2.5" aria-hidden="true" />
                  Verified
                </span>
              ) : (
                <span className="rounded border border-white/15 bg-black/50 px-1.5 py-0.5 font-mono text-[#b4a487] tabular-nums">
                  {attemptsUsed}/{totalAllowed} Failed
                </span>
              )}
            </div>

            {/* Field 1: Admin Email */}
            <div>
              <label htmlFor="admin-vault-email" className="block text-[11px] font-semibold tracking-wide text-[#cbb68c]">
                Admin Email
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-vault-email"
                  type={showEmail ? 'text' : 'password'}
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="Enter admin email"
                  autoComplete="new-password"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={isLocked || verifying || unlocked}
                  className="h-10 w-full rounded-lg border border-white/15 bg-black/60 pr-10 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] focus:border-[#e5be70] focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
                  required
                />
                <button
                  type="button"
                  disabled={isLocked || verifying || unlocked}
                  onClick={() => setShowEmail((s) => !s)}
                  aria-label={showEmail ? 'Hide admin email' : 'Show admin email'}
                  className="absolute inset-y-0 right-0.5 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {showEmail ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Field 2: Admin Password (Secret Key) */}
            <div>
              <label htmlFor="admin-vault-password" className="block text-[11px] font-semibold tracking-wide text-[#cbb68c]">
                Admin Password (Secret Key)
              </label>
              <div className="relative mt-1.5">
                <input
                  id="admin-vault-password"
                  type={showPassword ? 'text' : 'password'}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter admin password"
                  autoComplete="new-password"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  disabled={isLocked || verifying || unlocked}
                  className="h-10 w-full rounded-lg border border-white/15 bg-black/60 pr-10 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] focus:border-[#e5be70] focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
                  required
                />
                <button
                  type="button"
                  disabled={isLocked || verifying || unlocked}
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide admin password' : 'Show admin password'}
                  className="absolute inset-y-0 right-0.5 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Submit / Unlock Button */}
            <button
              type="submit"
              disabled={isLocked || verifying || unlocked}
              aria-busy={verifying}
              className="gold-ripple-btn mt-1 flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold tracking-wider text-[#171109] uppercase disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isLocked ? `LOCKED (${countdownText})` : verifying ? 'VERIFYING...' : 'UNLOCK ADMIN PANEL'}</span>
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
            More than {MAX_FAILED_ATTEMPTS} failed attempts locks this panel for 24 hours across app restarts and accounts.
          </p>
        </div>
      </div>
    </div>
  );
}
