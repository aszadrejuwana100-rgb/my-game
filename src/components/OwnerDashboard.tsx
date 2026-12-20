import React, { useState } from 'react';
import { Crown, Eye, KeyRound, Lock, RotateCcw, Trash2, Users, X, Zap } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  AccountSummary,
  deleteLocalAccount,
  listRegisteredAccountSummaries,
  resetUserProgress,
  TOTAL_LEVELS,
} from '../lib/storage';
import { BgmControls } from './BgmControls';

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
  const [targetDoor, setTargetDoor] = useState<number>(Math.max(1, Math.min(TOTAL_LEVELS, currentUnlockedLevel)));
  const [statusMsg, setStatusMsg] = useState('');
  const [accounts, setAccounts] = useState<AccountSummary[]>(() => listRegisteredAccountSummaries());

  const refreshAccounts = () => {
    setAccounts(listRegisteredAccountSummaries());
    onRefreshActiveSave();
  };

  return (
    <div className="obsidian-backdrop flex h-full w-full flex-col overflow-hidden">
      {/* Header — Never displays authorized email */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#e5be70]/25 bg-black/55 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e5be70]/45 bg-[#e5be70]/15 text-[#f2cb7f]">
            <Crown className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-wide text-[#f7eedc]" style={{ fontFamily: 'var(--font-display)' }}>
              Admin Control Panel
            </h1>
            <p className="truncate text-[10px] text-[#cbb68c]">Email + Secret Key Verified Session</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              onLockExit();
            }}
            className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-red-400/35 bg-red-950/35 px-2.5 text-[11px] font-medium text-red-200 hover:bg-red-950/60"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lock & Exit</span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              onLockExit();
            }}
            aria-label="Close Admin Panel"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/45 text-[#cbb68c] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Scrollable internal dashboard body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {statusMsg && (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 px-3 py-2 text-xs font-medium text-emerald-200">
            {statusMsg}
          </div>
        )}

        {/* Door Jumper (1 - 1,000) */}
        <section className="rounded-xl border border-[#e5be70]/25 bg-black/45 p-4">
          <h2 className="text-xs font-semibold tracking-wider text-[#e8c57c] uppercase">
            Door Jumper (1 – {TOTAL_LEVELS.toLocaleString()})
          </h2>
          <p className="mt-1 text-[11px] text-[#a79c89]">
            Doors 001–005 open handcrafted rooms. Doors 006–1000 open unique procedural chambers across 10 chapters, 9 mechanics & hybrid multi-stage locks.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={TOTAL_LEVELS}
              value={targetDoor}
              onChange={(e) => setTargetDoor(Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(Number(e.target.value) || 1))))}
              className="h-10 w-24 rounded-lg border border-white/15 bg-black/60 px-2 text-center font-mono text-sm text-[#f7eedc] tabular-nums"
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
              Jump to Door {String(targetDoor).padStart(3, '0')}
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-5 gap-1.5">
            {[1, 6, 101, 351, 1000].map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  onJumpToDoor(num);
                }}
                className="h-9 cursor-pointer rounded-md border border-[#e5be70]/30 bg-white/[0.03] font-mono text-[11px] text-[#f2d699] hover:bg-[#e5be70]/15 tabular-nums"
              >
                {num}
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
            <span>Preview Fresh Player View (Door 001 · 0 Stars)</span>
          </button>
        </section>

        {/* Background Music Manager */}
        <BgmControls variant="admin" onNotify={(msg) => setStatusMsg(msg)} />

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
                        setStatusMsg(`Reset progress for ${acc.email}.`);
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
                        setStatusMsg(`Deleted local account ${acc.email}.`);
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
