import React, { useState } from 'react';
import { Crown, Eye, KeyRound, Lock, RotateCcw, Trash2, Users, Zap } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  AccountSummary,
  deleteLocalAccount,
  listRegisteredAccountSummaries,
  OWNER_EMAIL,
  resetUserProgress,
  updateOwnerSecretKey,
} from '../lib/storage';

interface OwnerDashboardProps {
  currentUnlockedLevel: number;
  unlimitedHints: boolean;
  instantSolveEnabled: boolean;
  onToggleUnlimitedHints: () => void;
  onToggleInstantSolve: () => void;
  onJumpToDoor: (doorNumber: number) => void;
  onStartPlayerPreview: () => void;
  onRefreshActiveSave: () => void;
  onLockExit: () => void;
}

export function OwnerDashboard({
  currentUnlockedLevel,
  unlimitedHints,
  instantSolveEnabled,
  onToggleUnlimitedHints,
  onToggleInstantSolve,
  onJumpToDoor,
  onStartPlayerPreview,
  onRefreshActiveSave,
  onLockExit,
}: OwnerDashboardProps) {
  const [targetDoor, setTargetDoor] = useState<number>(Math.max(1, Math.min(100, currentUnlockedLevel)));
  const [newKey, setNewKey] = useState('');
  const [confirmKey, setConfirmKey] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [statusKind, setStatusKind] = useState<'ok' | 'err'>('ok');
  const [accounts, setAccounts] = useState<AccountSummary[]>(() => listRegisteredAccountSummaries());

  const refreshAccounts = () => {
    setAccounts(listRegisteredAccountSummaries());
    onRefreshActiveSave();
  };

  const notify = (text: string, kind: 'ok' | 'err' = 'ok') => {
    setStatusMsg(text);
    setStatusKind(kind);
  };

  const handleUpdateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newKey.trim() !== confirmKey.trim()) {
      notify('New Owner Keys do not match.', 'err');
      audioEngine.play('wrongBuzzer');
      return;
    }
    const res = await updateOwnerSecretKey(newKey);
    if (!res.ok) {
      notify(res.error, 'err');
      audioEngine.play('wrongBuzzer');
      return;
    }
    setNewKey('');
    setConfirmKey('');
    audioEngine.play('achievement');
    notify('Secret Owner Key hash updated successfully.', 'ok');
  };

  return (
    <div className="obsidian-backdrop flex h-full w-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#e5be70]/25 bg-black/55 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e5be70]/45 bg-[#e5be70]/15 text-[#f2cb7f]">
            <Crown className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-wide text-[#f7eedc]" style={{ fontFamily: 'var(--font-display)' }}>
              Owner Control Panel
            </h1>
            <p className="truncate text-[10px] text-[#cbb68c]">{OWNER_EMAIL}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            audioEngine.play('click');
            onLockExit();
          }}
          className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-950/35 px-3 text-[11px] font-medium text-red-200 hover:bg-red-950/60"
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Lock</span>
        </button>
      </div>

      {/* Scrollable internal dashboard body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {statusMsg && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              statusKind === 'ok'
                ? 'border-emerald-400/35 bg-emerald-950/40 text-emerald-200'
                : 'border-red-400/40 bg-red-950/45 text-red-200'
            }`}
          >
            {statusMsg}
          </div>
        )}

        {/* Door Jumper (01 - 100) */}
        <section className="rounded-xl border border-[#e5be70]/25 bg-black/45 p-4">
          <h2 className="text-xs font-semibold tracking-wider text-[#e8c57c] uppercase">Door Jumper (01 – 100)</h2>
          <p className="mt-1 text-[11px] text-[#a79c89]">
            Doors 01–05 open live playable rooms. Values 06–100 unlock progress slots for testing.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={100}
              value={targetDoor}
              onChange={(e) => setTargetDoor(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
              className="h-10 w-20 rounded-lg border border-white/15 bg-black/60 px-2 text-center font-mono text-sm text-[#f7eedc] tabular-nums"
              aria-label="Door number"
            />
            <button
              type="button"
              onClick={() => {
                audioEngine.play('pickup');
                onJumpToDoor(targetDoor);
              }}
              className="gold-ripple-btn h-10 flex-1 cursor-pointer rounded-lg text-xs font-bold text-[#171109]"
            >
              Jump to Door {String(targetDoor).padStart(2, '0')}
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  onJumpToDoor(num);
                }}
                className="h-9 cursor-pointer rounded-md border border-[#e5be70]/30 bg-white/[0.03] font-mono text-xs text-[#f2d699] hover:bg-[#e5be70]/15 tabular-nums"
              >
                {String(num).padStart(2, '0')}
              </button>
            ))}
          </div>
        </section>

        {/* Testing Toggles */}
        <section className="rounded-xl border border-white/10 bg-black/45 p-4 space-y-2.5">
          <h2 className="text-xs font-semibold tracking-wider text-[#e8c57c] uppercase">QA Testing Overrides</h2>

          <button
            type="button"
            onClick={() => {
              audioEngine.play('switchFlip');
              onToggleUnlimitedHints();
            }}
            className={`flex h-11 w-full cursor-pointer items-center justify-between rounded-lg border px-3 text-xs font-medium transition-colors ${
              unlimitedHints
                ? 'border-[#e5be70]/60 bg-[#e5be70]/15 text-[#f7e1aa]'
                : 'border-white/10 bg-black/40 text-[#c9c0b1]'
            }`}
          >
            <span className="flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 text-[#e5be70]" aria-hidden="true" />
              Unlimited Hints
            </span>
            <span className="font-mono text-[11px]">{unlimitedHints ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.play('switchFlip');
              onToggleInstantSolve();
            }}
            className={`flex h-11 w-full cursor-pointer items-center justify-between rounded-lg border px-3 text-xs font-medium transition-colors ${
              instantSolveEnabled
                ? 'border-[#e5be70]/60 bg-[#e5be70]/15 text-[#f7e1aa]'
                : 'border-white/10 bg-black/40 text-[#c9c0b1]'
            }`}
          >
            <span className="flex items-center gap-2">
              <KeyRound className="h-3.5 w-3.5 text-[#e5be70]" aria-hidden="true" />
              Instant Solve Button
            </span>
            <span className="font-mono text-[11px]">{instantSolveEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              onStartPlayerPreview();
            }}
            className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] text-xs font-medium text-[#f1e9da] hover:border-[#e5be70]/45"
          >
            <Eye className="h-3.5 w-3.5 text-[#e5be70]" aria-hidden="true" />
            <span>Preview Fresh Player View (Door 01 · 0 Stars)</span>
          </button>
        </section>

        {/* Update Secret Owner Key (stored as SHA-256 hash only) */}
        <section className="rounded-xl border border-white/10 bg-black/45 p-4">
          <h2 className="text-xs font-semibold tracking-wider text-[#e8c57c] uppercase">Update Secret Owner Key</h2>
          <form onSubmit={handleUpdateKey} className="mt-2.5 space-y-2">
            <input
              type="password"
              value={newKey}
              onChange={(e) => setNewKey(e.target.value)}
              placeholder="New secret key (min 6 chars)"
              className="h-10 w-full rounded-lg border border-white/15 bg-black/55 px-3 text-xs text-[#f7eedc] placeholder-[#726756] focus:border-[#e5be70] focus:outline-none"
            />
            <input
              type="password"
              value={confirmKey}
              onChange={(e) => setConfirmKey(e.target.value)}
              placeholder="Confirm new secret key"
              className="h-10 w-full rounded-lg border border-white/15 bg-black/55 px-3 text-xs text-[#f7eedc] placeholder-[#726756] focus:border-[#e5be70] focus:outline-none"
            />
            <button
              type="submit"
              className="h-9 w-full cursor-pointer rounded-lg border border-[#e5be70]/45 bg-[#e5be70]/15 text-xs font-semibold text-[#f3d696] hover:bg-[#e5be70]/25"
            >
              Save New Key Hash
            </button>
          </form>
        </section>

        {/* Local Account & Save Manager */}
        <section className="rounded-xl border border-white/10 bg-black/45 p-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#e8c57c] uppercase">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Local Accounts ({accounts.length})
            </h2>
            <button
              type="button"
              onClick={refreshAccounts}
              className="cursor-pointer text-[11px] text-[#cbb68c] hover:text-white"
            >
              Refresh
            </button>
          </div>
          {accounts.length === 0 ? (
            <p className="mt-2.5 text-xs text-[#8e8578]">No player accounts registered on this device yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {accounts.map((acc) => (
                <div
                  key={acc.email}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#f1e9da]">{acc.email}</p>
                    <p className="text-[10px] text-[#9e9485] tabular-nums">
                      Door {acc.unlockedLevel} · {acc.stars} stars · {acc.badges} badges · {acc.hints} hints
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        resetUserProgress(acc.email);
                        refreshAccounts();
                        audioEngine.play('click');
                        notify(`Reset progress for ${acc.email}.`);
                      }}
                      title="Reset save"
                      aria-label={`Reset progress for ${acc.email}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-white/10 text-[#d8c49b] hover:border-[#e5be70]/50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteLocalAccount(acc.email);
                        refreshAccounts();
                        audioEngine.play('wrongBuzzer');
                        notify(`Deleted local account ${acc.email}.`);
                      }}
                      title="Delete account"
                      aria-label={`Delete account ${acc.email}`}
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-red-400/25 text-red-300 hover:bg-red-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
