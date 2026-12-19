import React, { useEffect, useState } from 'react';
import { CheckCircle2, Crown, Eye, EyeOff, Lock, ShieldAlert, Unlock, X } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { verifyOwnerLock1Email, verifyOwnerLock2Password } from '../lib/storage';

interface OwnerVaultModalProps {
  onVerified: () => void;
  onClose: () => void;
}

const MAX_FAILED_ATTEMPTS = 3;
const LOCKOUT_SECONDS = 30;

export function OwnerVaultModal({ onVerified, onClose }: OwnerVaultModalProps) {
  // Always start 100% empty — never pre-fill or retain credentials
  const [lock1Input, setLock1Input] = useState('');
  const [lock2Input, setLock2Input] = useState('');
  const [showLock1, setShowLock1] = useState(false);
  const [showLock2, setShowLock2] = useState(false);

  const [lock1Unlocked, setLock1Unlocked] = useState(false);
  const [lock2Unlocked, setLock2Unlocked] = useState(false);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  // Brute-force lockout state (in-memory only)
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutLeft, setLockoutLeft] = useState(0);

  const wipeAndReset = () => {
    setLock1Input('');
    setLock2Input('');
    setShowLock1(false);
    setShowLock2(false);
    setLock1Unlocked(false);
    setLock2Unlocked(false);
    setError('');
  };

  // Wipe on unmount as well
  useEffect(() => {
    return () => {
      setLock1Input('');
      setLock2Input('');
      setLock1Unlocked(false);
      setLock2Unlocked(false);
    };
  }, []);

  // Countdown timer when brute-force locked
  useEffect(() => {
    if (lockoutLeft <= 0) return;
    const id = window.setInterval(() => {
      setLockoutLeft((prev) => {
        if (prev <= 1) {
          setFailedAttempts(0);
          setError('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [lockoutLeft]);

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => {
      setShake(true);
      window.setTimeout(() => setShake(false), 380);
    });
  };

  const handleFailedAttempt = () => {
    audioEngine.play('wrongBuzzer');
    setError('Access Denied');
    triggerShake();
    const nextAttempts = failedAttempts + 1;
    setFailedAttempts(nextAttempts);
    if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
      setLockoutLeft(LOCKOUT_SECONDS);
    }
  };

  const handleVerifyLock1 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || lockoutLeft > 0 || lock1Unlocked) return;
    audioEngine.unlock();
    setBusy(true);
    setError('');

    const ok = await verifyOwnerLock1Email(lock1Input);
    // Immediately wipe input from memory regardless of outcome
    setLock1Input('');
    setShowLock1(false);
    setBusy(false);

    if (!ok) {
      handleFailedAttempt();
      return;
    }

    audioEngine.play('mechanismRelease');
    setLock1Unlocked(true);
    setFailedAttempts(0);
    setError('');
  };

  const handleVerifyLock2 = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || lockoutLeft > 0 || !lock1Unlocked || lock2Unlocked) return;
    audioEngine.unlock();
    setBusy(true);
    setError('');

    const ok = await verifyOwnerLock2Password(lock2Input);
    // Immediately wipe input from memory regardless of outcome
    setLock2Input('');
    setShowLock2(false);
    setBusy(false);

    if (!ok) {
      handleFailedAttempt();
      return;
    }

    audioEngine.play('achievement');
    setLock2Unlocked(true);
    window.setTimeout(() => {
      wipeAndReset();
      onVerified();
    }, 520);
  };

  const handleClose = () => {
    wipeAndReset();
    onClose();
  };

  const isLockedOut = lockoutLeft > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/86 p-5 backdrop-blur-sm">
      <div
        className={`relative w-full max-w-[348px] overflow-hidden rounded-2xl border border-[#e5be70]/50 bg-[#100c08] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.95)] ${
          shake ? 'animate-shake' : 'animate-card-3d'
        }`}
      >
        <div className="pointer-events-none absolute -top-12 left-1/2 h-32 w-56 -translate-x-1/2 rounded-full bg-[#e5be70]/18 blur-2xl" />

        {lock2Unlocked && (
          <div className="animate-seal-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#f6d587]/20">
            <span
              className="rounded-lg border border-[#f8df9c]/70 bg-black/88 px-4 py-2 text-xs font-semibold tracking-[0.2em] text-[#fae09e] uppercase"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Vault Seal Unlocked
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
                  OWNER VAULT ACCESS
                </h2>
                <p className="text-[11px] text-[#b4a487]">Strict 2-Lock sequential verification</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Owner Vault"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#9e917a] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Brute-force Lockout Banner */}
          {isLockedOut && (
            <div className="mt-4 flex items-center justify-center gap-2 rounded-xl border border-red-400/50 bg-red-950/55 px-3 py-2.5 text-center text-xs font-semibold text-red-200 tabular-nums">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Vault locked for {lockoutLeft}s due to failed attempts</span>
            </div>
          )}

          {/* LOCK 1: Hidden Email Verification */}
          <form onSubmit={handleVerifyLock1} className="mt-5 rounded-xl border border-white/10 bg-black/35 p-3.5">
            <div className="flex items-center justify-between">
              <label htmlFor="vault-lock-1" className="text-[11px] font-semibold tracking-wide text-[#cbb68c]">
                Lock 1: Authorized Email
              </label>
              {lock1Unlocked ? (
                <span className="flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 uppercase">
                  <Unlock className="h-2.5 w-2.5" aria-hidden="true" />
                  Unlocked
                </span>
              ) : (
                <span className="flex items-center gap-1 rounded border border-white/15 bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold text-[#9e917a] uppercase">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  Locked
                </span>
              )}
            </div>

            {lock1Unlocked ? (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-950/35 px-3 py-2 text-xs font-medium text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Lock 1 verified. Proceed to Lock 2.</span>
              </div>
            ) : (
              <>
                <div className="relative mt-2">
                  <input
                    id="vault-lock-1"
                    type={showLock1 ? 'text' : 'password'}
                    value={lock1Input}
                    onChange={(e) => setLock1Input(e.target.value)}
                    placeholder="Enter hidden owner email"
                    autoComplete="new-password"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    disabled={isLockedOut || busy}
                    className="h-10 w-full rounded-lg border border-white/15 bg-black/60 pr-10 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] focus:border-[#e5be70] focus:outline-none disabled:opacity-50"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowLock1((s) => !s)}
                    aria-label={showLock1 ? 'Hide email input' : 'Show email input'}
                    className="absolute inset-y-0 right-0.5 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b]"
                  >
                    {showLock1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={isLockedOut || busy}
                  className="gold-ripple-btn mt-2.5 h-9 w-full cursor-pointer rounded-lg text-[11px] font-bold tracking-wider text-[#171109] uppercase disabled:opacity-50"
                >
                  {busy ? 'Verifying...' : 'VERIFY LOCK 1'}
                </button>
              </>
            )}
          </form>

          {/* LOCK 2: Secret Password Verification */}
          <form
            onSubmit={handleVerifyLock2}
            className={`mt-3 rounded-xl border p-3.5 transition-opacity ${
              lock1Unlocked
                ? 'border-[#e5be70]/35 bg-black/35 opacity-100'
                : 'border-white/8 bg-black/25 opacity-55'
            }`}
          >
            <div className="flex items-center justify-between">
              <label htmlFor="vault-lock-2" className="text-[11px] font-semibold tracking-wide text-[#cbb68c]">
                Lock 2: Secret Password
              </label>
              {lock2Unlocked ? (
                <span className="flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 uppercase">
                  <Unlock className="h-2.5 w-2.5" aria-hidden="true" />
                  Unlocked
                </span>
              ) : (
                <span className="flex items-center gap-1 rounded border border-white/15 bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold text-[#9e917a] uppercase">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  Locked
                </span>
              )}
            </div>

            <div className="relative mt-2">
              <input
                id="vault-lock-2"
                type={showLock2 ? 'text' : 'password'}
                value={lock2Input}
                onChange={(e) => setLock2Input(e.target.value)}
                placeholder="Enter secret password"
                autoComplete="new-password"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={!lock1Unlocked || isLockedOut || busy || lock2Unlocked}
                className="h-10 w-full rounded-lg border border-white/15 bg-black/60 pr-10 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] focus:border-[#e5be70] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                required
              />
              <button
                type="button"
                disabled={!lock1Unlocked}
                onClick={() => setShowLock2((s) => !s)}
                aria-label={showLock2 ? 'Hide password input' : 'Show password input'}
                className="absolute inset-y-0 right-0.5 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b] disabled:opacity-40"
              >
                {showLock2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={!lock1Unlocked || isLockedOut || busy || lock2Unlocked}
              className="gold-ripple-btn mt-2.5 flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold tracking-wider text-[#171109] uppercase disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? 'Verifying...' : 'VERIFY & UNLOCK ADMIN PANEL'}</span>
            </button>
          </form>

          {error && !isLockedOut && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-red-400/45 bg-red-950/50 px-3 py-2 text-center text-xs font-semibold text-red-200"
            >
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
