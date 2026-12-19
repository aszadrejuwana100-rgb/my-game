import React, { useState } from 'react';
import { Crown, Eye, EyeOff, Lock, X } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { verifyOwnerCredentials } from '../lib/storage';

interface OwnerVaultModalProps {
  prefillEmail?: string;
  onVerified: () => void;
  onClose: () => void;
}

export function OwnerVaultModal({ prefillEmail = '', onVerified, onClose }: OwnerVaultModalProps) {
  const [email, setEmail] = useState(prefillEmail);
  const [secretKey, setSecretKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => {
      setShake(true);
      window.setTimeout(() => setShake(false), 380);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    audioEngine.unlock();
    setBusy(true);
    setError('');

    const result = await verifyOwnerCredentials(email, secretKey);
    setBusy(false);

    if (!result.ok) {
      audioEngine.play('wrongBuzzer');
      setError(result.error);
      triggerShake();
      return;
    }

    audioEngine.play('achievement');
    setUnlocked(true);
    window.setTimeout(() => {
      onVerified();
    }, 620);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-5 backdrop-blur-sm">
      <div
        className={`relative w-full max-w-[340px] overflow-hidden rounded-2xl border border-[#e5be70]/50 bg-[#100c08] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.92)] ${
          shake ? 'animate-shake' : 'animate-card-3d'
        }`}
      >
        {/* Subtle glowing crown seal */}
        <div className="pointer-events-none absolute -top-12 left-1/2 h-32 w-56 -translate-x-1/2 rounded-full bg-[#e5be70]/18 blur-2xl" />

        {unlocked && (
          <div className="animate-seal-flash pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#f6d587]/20">
            <span
              className="rounded-lg border border-[#f8df9c]/70 bg-black/85 px-4 py-2 text-xs font-semibold tracking-[0.2em] text-[#fae09e] uppercase"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Vault Seal Unlocked
            </span>
          </div>
        )}

        <div className="relative z-10">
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
                  Owner Vault Access
                </h2>
                <p className="text-[11px] text-[#b4a487]">Two-layer verification required</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Owner Vault"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#9e917a] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="owner-email" className="mb-1 block text-[11px] font-medium text-[#cbb68c]">
                Authorized Email
              </label>
              <input
                id="owner-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter authorized owner email"
                autoComplete="off"
                className="h-11 w-full rounded-xl border border-white/15 bg-black/55 px-3 text-sm text-[#f7eedc] placeholder-[#726756] transition-shadow focus:border-[#e5be70] focus:shadow-[0_0_0_3px_rgba(229,190,112,0.16)] focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="owner-secret" className="mb-1 block text-[11px] font-medium text-[#cbb68c]">
                Secret Owner Key
              </label>
              <div className="relative">
                <input
                  id="owner-secret"
                  type={showKey ? 'text' : 'password'}
                  value={secretKey}
                  onChange={(e) => setSecretKey(e.target.value)}
                  placeholder="Enter secret key"
                  autoComplete="off"
                  className="h-11 w-full rounded-xl border border-white/15 bg-black/55 pr-11 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] transition-shadow focus:border-[#e5be70] focus:shadow-[0_0_0_3px_rgba(229,190,112,0.16)] focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Hide secret key' : 'Show secret key'}
                  className="absolute inset-y-0 right-1 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b]"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-400/40 bg-red-950/45 px-3 py-2 text-center text-xs font-medium text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="gold-ripple-btn flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-bold tracking-wider text-[#171109] uppercase disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? 'Verifying Seal...' : 'Verify & Unlock'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
