import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Star,
  Zap,
} from 'lucide-react';
import {
  GeneratedLevel,
  generateLevel,
  getDifficultyBadgeStyle,
  getMechanicLabel,
} from '../engine/levelGenerator';
import { audioEngine } from '../lib/audioEngine';
import { Difficulty, formatSeconds } from '../lib/gameData';
import { LevelCompleteJourney } from './LevelCompleteJourney';
import { PuzzleStageView } from './stages/StageRenderers';

interface ProceduralChamberLevelProps {
  doorId: number;
  hintsRemaining: number;
  unlimitedHints?: boolean;
  instantSolveEnabled?: boolean;
  difficulty: Difficulty;
  showClueGlints: boolean;
  onToggleGlints: () => void;
  onConsumeHint: () => boolean;
  onGrantAdHint: () => void;
  onUnlockAchievement: (id: string) => void;
  onComplete: (doorId: number, stars: number, elapsedSec: number) => void;
  onSelectDoor: (doorId: number) => void;
  onOpenLevelSelect: () => void;
  onOpenMainMenu: () => void;
}

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return '212, 175, 55';
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `${r}, ${g}, ${b}`;
}

function AmbientParticles({ rgb }: { rgb: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    const w = 360;
    const h = 640;
    canvas.width = w;
    canvas.height = h;

    const pts = Array.from({ length: 28 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.7 + Math.random() * 1.8,
      vx: -4 + Math.random() * 8,
      vy: -7 - Math.random() * 12,
      a: 0.14 + Math.random() * 0.42,
    }));

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -6) {
          p.y = h + 6;
          p.x = Math.random() * w;
        }
        if (p.x < -6) p.x = w + 6;
        if (p.x > w + 6) p.x = -6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${p.a})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rgb]);

  return (
    <canvas
      ref={ref}
      className="pointer-events-none absolute inset-0 h-full w-full opacity-75"
      aria-hidden="true"
    />
  );
}

export function ProceduralChamberLevel({
  doorId,
  hintsRemaining,
  unlimitedHints = false,
  instantSolveEnabled = false,
  difficulty,
  showClueGlints,
  onToggleGlints,
  onConsumeHint,
  onGrantAdHint,
  onUnlockAchievement,
  onComplete,
  onSelectDoor,
  onOpenLevelSelect,
  onOpenMainMenu,
}: ProceduralChamberLevelProps) {
  const levelData: GeneratedLevel = useMemo(() => generateLevel(doorId), [doorId]);
  const accentRgb = useMemo(
    () => hexToRgb(levelData.chapter.accentColor),
    [levelData.chapter.accentColor],
  );

  const [stageIndex, setStageIndex] = useState(0);
  const [stageAttemptKey, setStageAttemptKey] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [movesUsed, setMovesUsed] = useState(0);
  const [failedLockdown, setFailedLockdown] = useState<null | 'seals' | 'moves'>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintStepIndex, setHintStepIndex] = useState(0);
  const [activeHintBanner, setActiveHintBanner] = useState<{ step: number; total: number; text: string } | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [earnedStars, setEarnedStars] = useState(3);
  const [message, setMessage] = useState('');
  const [shake, setShake] = useState(false);

  const activeStage = levelData.stages[Math.min(stageIndex, levelData.stages.length - 1)];
  const maxMistakes = levelData.level >= 701 ? 3 : levelData.level >= 301 ? 4 : 5;
  // Fair effective move budget scales with multi-stage locks & avoids soft-locking high levels
  const effectiveMoveLimit =
    levelData.moveLimit !== null
      ? Math.max(levelData.moveLimit, levelData.stages.length * 16)
      : null;

  const resetRoom = () => {
    setStageIndex(0);
    setStageAttemptKey((k) => k + 1);
    setElapsedSec(0);
    setMistakes(0);
    setMovesUsed(0);
    setFailedLockdown(null);
    setHintsUsed(0);
    setHintStepIndex(0);
    setActiveHintBanner(null);
    setAdBusy(false);
    setPaused(false);
    setUnlocked(false);
    setMessage(levelData.stages[0]?.instruction ?? 'Solve the lock to escape.');
  };

  useEffect(() => {
    resetRoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doorId]);

  useEffect(() => {
    if (paused || unlocked || failedLockdown) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [paused, unlocked, failedLockdown]);

  // Subtle tension heartbeat cue on final seal
  useEffect(() => {
    if (unlocked || paused || failedLockdown) return;
    if (maxMistakes - mistakes === 1) {
      const id = window.setInterval(() => audioEngine.play('heartbeat'), 3200);
      return () => clearInterval(id);
    }
  }, [mistakes, maxMistakes, unlocked, paused, failedLockdown]);

  const triggerShake = () => {
    setShake(false);
    requestAnimationFrame(() => {
      setShake(true);
      window.setTimeout(() => setShake(false), 380);
    });
  };

  const finishChamber = () => {
    audioEngine.play('doorUnlock');
    triggerShake();
    setUnlocked(true);
    const par =
      difficulty === 'Mystery Master'
        ? Math.round(levelData.timeBonusSeconds * 0.85)
        : Math.round(levelData.timeBonusSeconds * 1.35);
    const stars =
      hintsUsed >= 2 || mistakes >= 2 || elapsedSec > par * 2
        ? 1
        : hintsUsed === 1 || mistakes === 1 || elapsedSec > par
          ? 2
          : 3;
    setEarnedStars(stars);

    onUnlockAchievement('first_escape');
    if (hintsUsed === 0) onUnlockAchievement('sharp_eye');
    if (elapsedSec <= levelData.timeBonusSeconds) onUnlockAchievement('speed_solver');
    onComplete(doorId, stars, elapsedSec);
  };

  const handleStageSolved = () => {
    if (stageIndex + 1 < levelData.stages.length) {
      audioEngine.play('mechanismRelease');
      const nextIdx = stageIndex + 1;
      setStageIndex(nextIdx);
      setStageAttemptKey((k) => k + 1);
      setHintStepIndex(0);
      setActiveHintBanner(null);
      setMessage(
        `Stage ${stageIndex + 1} cleared! Stage ${nextIdx + 1}: ${levelData.stages[nextIdx].instruction}`,
      );
      return;
    }
    finishChamber();
  };

  const handleMistake = (reason: string) => {
    audioEngine.play('wrongBuzzer');
    triggerShake();
    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    setElapsedSec((s) => s + 10);

    if (nextMistakes >= maxMistakes) {
      setFailedLockdown('seals');
      setMessage('Chamber seals shattered! Retry to crack the lock.');
      return;
    }

    const left = maxMistakes - nextMistakes;
    if (left === 1) audioEngine.play('heartbeat');
    setMessage(`${reason} (${left} seal${left === 1 ? '' : 's'} left)`);
  };

  const handleMove = () => {
    if (unlocked || failedLockdown) return;
    setMovesUsed((prev) => {
      const next = prev + 1;
      if (effectiveMoveLimit !== null && next > effectiveMoveLimit) {
        setFailedLockdown('moves');
        audioEngine.play('wrongBuzzer');
        setMessage('Move limit reached! Reset to try a cleaner route.');
      }
      return next;
    });
  };

  const handleHintClick = () => {
    if (unlocked || paused || failedLockdown || adBusy) return;
    audioEngine.play('click');

    const reveal = () => {
      const steps = activeStage.hintSteps;
      const idx = Math.min(hintStepIndex, steps.length - 1);
      const text = steps[idx];
      setHintStepIndex((h) => Math.min(h + 1, steps.length - 1));
      setActiveHintBanner({ step: idx + 1, total: steps.length, text });
      setMessage(text);
      window.setTimeout(
        () => setActiveHintBanner((curr) => (curr && curr.text === text ? null : curr)),
        7500,
      );
    };

    if (unlimitedHints || (hintsRemaining > 0 && onConsumeHint())) {
      if (!unlimitedHints) setHintsUsed((h) => h + 1);
      reveal();
      return;
    }

    setAdBusy(true);
    setMessage('No hints left. Simulating Rewarded Ad for +1 free hint...');
    window.setTimeout(() => {
      setAdBusy(false);
      onGrantAdHint();
      setHintsUsed((h) => h + 1);
      reveal();
    }, 900);
  };

  const sealsLeft = Math.max(0, maxMistakes - mistakes);
  const accent = levelData.chapter.accentColor;

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden rounded-none border-0 shadow-[0_28px_80px_rgba(0,0,0,0.88)] sm:rounded-[28px] sm:border sm:border-white/15 ${
        shake ? 'animate-shake' : ''
      }`}
      style={{
        background: `linear-gradient(175deg, ${levelData.chapter.bgGradient[0]} 0%, ${levelData.chapter.bgGradient[1]} 55%, #070609 100%)`,
      }}
    >
      {/* Atmospheric Radial Glow + Floating Dust */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse at 50% 14%, ${accent}2A 0%, transparent 60%)`,
        }}
        aria-hidden="true"
      />
      <AmbientParticles rgb={accentRgb} />

      {/* TOP HUD */}
      <div className="relative z-10 shrink-0 border-b border-white/10 bg-black/45 px-3 pt-3 pb-2.5 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              setPaused(true);
            }}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/55 text-[#ece6db] hover:border-[#d4a259]/60"
            aria-label="Pause game"
          >
            <Pause className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <p
              className="truncate text-[12px] font-semibold tracking-wider text-[#f5ecd9]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              DOOR {String(doorId).padStart(4, '0')} · {levelData.chapter.name}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1.5 text-[10px] text-[#c5bcad] tabular-nums">
              <span
                className={`rounded border px-1.5 py-0.2 text-[9px] font-semibold ${getDifficultyBadgeStyle(
                  levelData.difficultyLabel,
                )}`}
              >
                {levelData.difficultyLabel} ({levelData.difficultyScore})
              </span>
              <span>{formatSeconds(elapsedSec)}</span>
              <span>·</span>
              <span
                className={`flex items-center gap-0.5 ${
                  sealsLeft === 1 ? 'font-semibold text-rose-300' : 'text-[#e8c57c]'
                }`}
              >
                <Shield className="h-2.5 w-2.5" aria-hidden="true" />
                {sealsLeft}/{maxMistakes}
              </span>
              {effectiveMoveLimit !== null && (
                <>
                  <span>·</span>
                  <span
                    className={
                      effectiveMoveLimit - movesUsed <= 4 ? 'font-semibold text-rose-300' : ''
                    }
                  >
                    {movesUsed}/{effectiveMoveLimit} mv
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {instantSolveEnabled && !unlocked && (
              <button
                type="button"
                onClick={finishChamber}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#e5be70]/70 bg-[#e5be70]/20 text-[#fae0a2] hover:bg-[#e5be70]/35"
                aria-label="Instant solve door"
                title="Instant solve (Owner QA)"
              >
                <Zap className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audioEngine.play('click');
                onToggleGlints();
              }}
              className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                showClueGlints
                  ? 'border-[#d4a259] bg-[#d4a259]/25 text-[#f7d89c]'
                  : 'border-white/15 bg-black/55 text-[#ece6db]'
              }`}
              aria-label="Toggle clue highlights"
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleHintClick}
              disabled={adBusy}
              className="flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[#d4a259] px-2.5 text-xs font-semibold text-[#130f0a] hover:bg-[#e1b46f] disabled:opacity-60 tabular-nums"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {adBusy ? 'Ad...' : unlimitedHints ? '∞' : hintsRemaining > 0 ? `${hintsRemaining}` : '+1'}
              </span>
            </button>
          </div>
        </div>

        {/* Multi-Stage Hybrid Lock Progress Pills */}
        {levelData.stages.length > 1 && (
          <div className="mt-2 flex items-center justify-center gap-1.5">
            {levelData.stages.map((st, idx) => {
              const cleared = idx < stageIndex || unlocked;
              const current = idx === stageIndex && !unlocked;
              return (
                <div
                  key={`${st.mechanic}-${idx}`}
                  className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold tracking-wide uppercase"
                  style={{
                    borderColor: cleared
                      ? '#4ade80'
                      : current
                        ? accent
                        : 'rgba(255,255,255,0.16)',
                    backgroundColor: cleared
                      ? 'rgba(34,197,94,0.18)'
                      : current
                        ? `${accent}24`
                        : 'rgba(0,0,0,0.35)',
                    color: cleared ? '#bbf7d0' : current ? '#fff1d6' : '#8f8779',
                  }}
                >
                  {cleared && <CheckCircle2 className="h-2.5 w-2.5" />}
                  <span>
                    S{idx + 1}: {getMechanicLabel(st.mechanic)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SCROLLABLE MAIN PUZZLE STAGE */}
      <div className="relative z-10 flex flex-1 flex-col overflow-y-auto px-3.5 py-3">
        {/* Stage Header Card */}
        <div
          className="mb-3 rounded-xl border bg-black/45 px-3 py-2 text-center backdrop-blur-xs"
          style={{ borderColor: `${accent}3D` }}
        >
          <p
            className="text-[10px] font-semibold tracking-[0.18em] uppercase"
            style={{ color: accent }}
          >
            {levelData.stages.length > 1
              ? `Hybrid Lock · Stage ${stageIndex + 1} of ${levelData.stages.length} · ${getMechanicLabel(activeStage.mechanic)}`
              : getMechanicLabel(activeStage.mechanic)}
          </p>
          <p className="mt-1 text-xs leading-snug text-[#f3eadc]">{activeStage.instruction}</p>
        </div>

        {/* Active Interactive Puzzle Renderer */}
        <div
          className="my-auto rounded-2xl border bg-[#0c0a0f]/82 p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-sm"
          style={{ borderColor: `${accent}42` }}
        >
          <PuzzleStageView
            key={`${doorId}-${stageIndex}-${stageAttemptKey}`}
            stage={activeStage}
            accentColor={accent}
            onSolve={handleStageSolved}
            onMistake={handleMistake}
            onMove={handleMove}
          />
        </div>

        {/* Hint & Status Banner */}
        <div className="mt-3 space-y-1.5">
          {activeHintBanner && (
            <div
              key={`${activeHintBanner.step}-${activeHintBanner.text}`}
              className="animate-card-enter rounded-xl border border-[#e5be70]/55 bg-[#16110a]/95 px-3 py-2 text-center text-[11px] font-medium text-[#fae0a2] shadow-lg"
            >
              <span className="mr-1.5 inline-block rounded border border-[#e5be70]/45 bg-[#e5be70]/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase">
                Hint {activeHintBanner.step}/{activeHintBanner.total}
              </span>
              {activeHintBanner.text}
            </div>
          )}
          <div className="rounded-lg border border-white/10 bg-black/60 px-3 py-1.5 text-center text-[11px] leading-snug text-[#e9e0d0]">
            {message}
          </div>
        </div>
      </div>

      {/* LOCKDOWN / OUT-OF-MOVES MODAL */}
      {failedLockdown && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/84 p-5 backdrop-blur-xs">
          <div className="animate-card-enter w-full max-w-[296px] rounded-2xl border border-rose-400/50 bg-[#160e0f] p-6 text-center shadow-2xl">
            <AlertTriangle className="mx-auto h-9 w-9 text-rose-300" aria-hidden="true" />
            <h3
              className="mt-3 text-lg font-semibold text-[#ffe8e3]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {failedLockdown === 'moves' ? 'Out of Moves' : 'Seals Shattered'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#cbb6b2]">
              {failedLockdown === 'moves'
                ? 'You exceeded the move limit for this chamber. Reset and try a shorter sequence.'
                : 'Too many incorrect attempts triggered the chamber lockdown. Study the clue and retry.'}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={resetRoom}
                className="gold-ripple-btn flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-bold text-[#171108]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retry Door {String(doorId).padStart(4, '0')}
              </button>
              <button
                type="button"
                onClick={onOpenLevelSelect}
                className="h-10 w-full cursor-pointer rounded-lg border border-white/15 text-xs text-[#e4dccf]"
              >
                All Doors
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {paused && !unlocked && !failedLockdown && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-5 backdrop-blur-xs">
          <div className="w-full max-w-[285px] rounded-2xl border border-[#d4a259]/35 bg-[#120f0d] p-5 text-center">
            <h3
              className="text-lg font-semibold text-[#f5ede0]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Paused
            </h3>
            <p className="mt-1 text-xs text-[#a8a093] tabular-nums">
              Door {String(doorId).padStart(4, '0')} · {levelData.difficultyLabel} ·{' '}
              {formatSeconds(elapsedSec)}
            </p>
            <p className="mt-1 truncate font-mono text-[9px] text-[#7a7164]">
              ID: {levelData.uniqueSignature}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  setPaused(false);
                }}
                className="gold-ripple-btn flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-bold text-[#171108]"
              >
                <Play className="h-3.5 w-3.5" /> Resume
              </button>
              <button
                type="button"
                onClick={resetRoom}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 text-xs text-[#ece6db] hover:bg-white/5"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restart Door
              </button>
              <button
                type="button"
                onClick={onOpenLevelSelect}
                className="h-10 w-full cursor-pointer rounded-lg border border-white/15 text-xs text-[#ece6db] hover:bg-white/5"
              >
                Select Level
              </button>
              <button
                type="button"
                onClick={onOpenMainMenu}
                className="h-9 w-full cursor-pointer text-xs text-[#a8a093] hover:text-white"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CINEMATIC 3-PHASE JOURNEY (DOORS 006 - 999) */}
      {unlocked && doorId < 1000 && (
        <LevelCompleteJourney
          completedLevel={doorId}
          nextLevel={doorId + 1}
          completionTimeSec={elapsedSec}
          timeBonusTargetSec={levelData.timeBonusSeconds}
          chapterName={levelData.chapter.name}
          nextChapterName={generateLevel(doorId + 1).chapter.name}
          accentColor={accent}
          onJourneyComplete={() => onSelectDoor(doorId + 1)}
        />
      )}

      {/* VICTORY MODAL (DOOR 1000 GRAND CHAMPION) */}
      {unlocked && doorId >= 1000 && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/74 p-5 backdrop-blur-xs">
          <div className="animate-card-enter w-full max-w-[300px] rounded-2xl border border-[#e5be70]/55 bg-[#120f0b]/96 p-6 text-center shadow-2xl">
            <div className="flex justify-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`h-7 w-7 ${
                    n <= earnedStars ? 'fill-[#e6b45c] text-[#e6b45c]' : 'text-[#4a4338]'
                  }`}
                  aria-hidden="true"
                />
              ))}
            </div>
            <h3
              className="mt-3 text-xl font-semibold text-[#f7f0e2]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Door {String(doorId).padStart(4, '0')} Escaped
            </h3>
            <p className="mt-1 text-xs text-[#b8afa0] tabular-nums">
              {levelData.chapter.name} · {formatSeconds(elapsedSec)} · Mistakes: {mistakes}
            </p>
            <p className="mt-1 truncate font-mono text-[9px] text-[#7a7164]">
              {levelData.uniqueSignature}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {doorId < 1000 ? (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('click');
                    onSelectDoor(doorId + 1);
                  }}
                  className="gold-ripple-btn h-11 w-full cursor-pointer rounded-lg text-xs font-bold text-[#171108]"
                >
                  Enter Next Door ({String(doorId + 1).padStart(4, '0')})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('achievement');
                    onOpenLevelSelect();
                  }}
                  className="gold-ripple-btn h-11 w-full cursor-pointer rounded-lg text-xs font-bold text-[#171108]"
                >
                  All 1,000 Doors Cleared!
                </button>
              )}
              <button
                type="button"
                onClick={resetRoom}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 text-xs text-[#e4dccf] hover:bg-white/5"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Replay Door
              </button>
              <button
                type="button"
                onClick={onOpenMainMenu}
                className="h-9 w-full cursor-pointer text-xs text-[#a8a093] hover:text-white"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
