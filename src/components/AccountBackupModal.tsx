import React, { useState } from 'react';
import { Check, Copy, Download, Eye, EyeOff, KeyRound, ShieldCheck, Upload, X } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  exportAccountBackupCode,
  restoreAccountFromBackupCode,
} from '../security/secureVault';

interface AccountBackupModalProps {
  initialMode: 'export' | 'restore';
  activeEmail?: string | null;
  onRestored: (email: string) => void;
  onClose: () => void;
}

export function AccountBackupModal({
  initialMode,
  activeEmail,
  onRestored,
  onClose,
}: AccountBackupModalProps) {
  const canExport = Boolean(activeEmail && activeEmail !== '__owner_qa_sandbox__');
  const [mode, setMode] = useState<'export' | 'restore'>(canExport ? initialMode : 'restore');
  const [passphrase, setPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [generatedCode, setGeneratedCode] = useState('');
  const [restoreCode, setRestoreCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmail || busy) return;
    setError('');
    setStatus('');
    if (passphrase.length < 6) {
      setError('Passphrase must be at least 6 characters long.');
      return;
    }
    setBusy(true);
    try {
      const code = await exportAccountBackupCode(activeEmail, passphrase);
      setGeneratedCode(code);
      audioEngine.play('achievement');
      setStatus('Encrypted backup code ready. Save it somewhere private.');
    } catch (err) {
      audioEngine.play('wrongBuzzer');
      setError(err instanceof Error ? err.message : 'Failed to generate backup code.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedCode) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      audioEngine.play('click');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setStatus('Select and copy the code manually.');
    }
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setStatus('');
    setBusy(true);
    try {
      const result = await restoreAccountFromBackupCode(restoreCode, passphrase);
      if (!result.ok) {
        audioEngine.play('wrongBuzzer');
        setError(result.error);
        return;
      }
      audioEngine.play('achievement');
      setStatus('Account restored and verified.');
      setPassphrase('');
      setRestoreCode('');
      window.setTimeout(() => onRestored(result.email), 450);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/86 p-4 backdrop-blur-sm">
      <div className="animate-card-enter relative w-full max-w-[348px] overflow-hidden rounded-2xl border border-[#d4a259]/45 bg-[#121015] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#d4a259]/45 bg-[#d4a259]/12 text-[#f0ca7b]">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#f4ede2]" style={{ fontFamily: 'var(--font-display)' }}>
                Account Backup & Restore
              </h2>
              <p className="text-[10px] text-[#b4ab9c]">AES-256 encrypted recovery code</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#a8a093] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        {canExport && (
          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/50 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('export');
                setError('');
                setStatus('');
              }}
              className={`flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg text-[11px] font-semibold ${
                mode === 'export'
                  ? 'bg-[#d4a259] text-[#171108]'
                  : 'text-[#afa38e] hover:text-[#f2e8d6]'
              }`}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('restore');
                setError('');
                setStatus('');
              }}
              className={`flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg text-[11px] font-semibold ${
                mode === 'restore'
                  ? 'bg-[#d4a259] text-[#171108]'
                  : 'text-[#afa38e] hover:text-[#f2e8d6]'
              }`}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore</span>
            </button>
          </div>
        )}

        {mode === 'export' && canExport ? (
          <form onSubmit={handleExport} className="mt-4 space-y-3 text-xs">
            <p className="text-[11px] leading-relaxed text-[#b5a78f]">
              Create a private passphrase to lock your backup code. You will need this exact passphrase to restore your account on another phone.
            </p>
            <div>
              <label htmlFor="backup-export-pass" className="block text-[11px] font-medium text-[#cbb68c]">
                Backup Passphrase (min 6 characters)
              </label>
              <div className="relative mt-1">
                <input
                  id="backup-export-pass"
                  type={showPassphrase ? 'text' : 'password'}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter recovery passphrase"
                  autoComplete="new-password"
                  className="h-10 w-full rounded-lg border border-white/15 bg-black/60 pr-10 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] focus:border-[#d4a259] focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassphrase((v) => !v)}
                  aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
                  className="absolute inset-y-0 right-0.5 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b]"
                >
                  {showPassphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="gold-ripple-btn flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold tracking-wider text-[#171109] uppercase disabled:opacity-45"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? 'Encrypting...' : 'Generate Backup Code'}</span>
            </button>

            {generatedCode && (
              <div className="space-y-2 rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-3">
                <textarea
                  readOnly
                  value={generatedCode}
                  rows={3}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full resize-none rounded-lg border border-white/10 bg-black/60 p-2 font-mono text-[10px] leading-relaxed text-[#f2e8d6] focus:outline-none"
                  aria-label="Encrypted backup code"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/15 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied!' : 'Copy Backup Code'}</span>
                </button>
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleRestore} className="mt-4 space-y-3 text-xs">
            <p className="text-[11px] leading-relaxed text-[#b5a78f]">
              Paste your encrypted backup code and enter its passphrase to recover your account and level progress on this device.
            </p>
            <div>
              <label htmlFor="backup-restore-code" className="block text-[11px] font-medium text-[#cbb68c]">
                Encrypted Backup Code
              </label>
              <textarea
                id="backup-restore-code"
                value={restoreCode}
                onChange={(e) => setRestoreCode(e.target.value)}
                rows={3}
                placeholder="DOORS100-BK1:..."
                className="mt-1 w-full resize-none rounded-lg border border-white/15 bg-black/60 p-2.5 font-mono text-[11px] text-[#f7eedc] placeholder-[#726756] focus:border-[#d4a259] focus:outline-none"
                required
              />
            </div>
            <div>
              <label htmlFor="backup-restore-pass" className="block text-[11px] font-medium text-[#cbb68c]">
                Backup Passphrase
              </label>
              <div className="relative mt-1">
                <input
                  id="backup-restore-pass"
                  type={showPassphrase ? 'text' : 'password'}
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter recovery passphrase"
                  autoComplete="new-password"
                  className="h-10 w-full rounded-lg border border-white/15 bg-black/60 pr-10 pl-3 text-sm text-[#f7eedc] placeholder-[#726756] focus:border-[#d4a259] focus:outline-none"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassphrase((v) => !v)}
                  aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
                  className="absolute inset-y-0 right-0.5 flex w-9 cursor-pointer items-center justify-center text-[#9e917a] hover:text-[#f0ca7b]"
                >
                  {showPassphrase ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="gold-ripple-btn flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold tracking-wider text-[#171109] uppercase disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busy ? 'Restoring...' : 'Restore Account'}</span>
            </button>
          </form>
        )}

        {status && (
          <p className="mt-3 rounded-lg border border-emerald-400/35 bg-emerald-950/35 px-3 py-2 text-center text-[11px] font-medium text-emerald-200">
            {status}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-red-400/45 bg-red-950/45 px-3 py-2 text-center text-[11px] font-medium text-red-200">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
