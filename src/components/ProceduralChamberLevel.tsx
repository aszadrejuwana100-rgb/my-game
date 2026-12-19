import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  HelpCircle,
  KeyRound,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Shield,
  Star,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { Difficulty, formatSeconds } from '../lib/gameData';
import {
  generateProceduralLevel,
  getTierBadgeStyle,
  ProceduralLevelSpec,
} from '../lib/proceduralLevels';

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

function ChamberDust({ rgb }: { rgb: string }) {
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
      r: 0.7 + Math.random() * 1.7,
      vx: -4 + Math.random() * 8,
      vy: -8 - Math.random() * 12,
      a: 0.16 + Math.random() * 0.4,
    }));

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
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

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full opacity-75" aria-hidden="true" />;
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
  const spec: ProceduralLevelSpec = useMemo(() => generateProceduralLevel(doorId), [doorId]);

  const [inspectedClues, setInspectedClues] = useState<string[]>([]);
  const [activeClueModal, setActiveClueModal] = useState<{ label: string; text: string; isDecoy: boolean } | null>(null);
  const [stageAOpen, setStageAOpen] = useState(false);
  const [stageASolved, setStageASolved] = useState(false);
  const [stageBOpen, setStageBOpen] = useState(false);

  // Stage A mechanic state
  const [circuitOn, setCircuitOn] = useState<boolean[]>([]);
  const [glyphRings, setGlyphRings] = useState<number[]>([]);
  const [noteInput, setNoteInput] = useState<string[]>([]);
  const [playingPreview, setPlayingPreview] = useState(false);

  // Stage B Cryptex state
  const [digits, setDigits] = useState<number[]>([]);

  // Core room state
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [failedLockdown, setFailedLockdown] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [earnedStars, setEarnedStars] = useState(3);
  const [message, setMessage] = useState('');
  const [shake, setShake] = useState(false);
  const [modalShake, setModalShake] = useState(false);
  const [hintStepIndex, setHintStepIndex] = useState(0);
  const [activeHintBanner, setActiveHintBanner] = useState<string | null>(null);
  const [adBusy, setAdBusy] = useState(false);

  const resetRoom = () => {
    setInspectedClues([]);
    setActiveClueModal(null);
    setStageAOpen(false);
    setStageASolved(false);
    setStageBOpen(false);
    setCircuitOn(spec.stageA.kind === 'circuit' ? spec.stageA.switches.map(() => false) : []);
    const glyphStage = spec.stageA.kind === 'glyphs' ? spec.stageA : null;
    setGlyphRings(
      glyphStage
        ? glyphStage.target.map((t, i) => (t + 1 + i) % glyphStage.pool.length)
        : [],
    );
    setNoteInput([]);
    setPlayingPreview(false);
    setDigits(Array.from({ length: spec.stageB.digits }, () => 0));
    setElapsedSec(0);
    setMistakes(0);
    setFailedLockdown(false);
    setHintsUsed(0);
    setPaused(false);
    setUnlocked(false);
    setHintStepIndex(0);
    setActiveHintBanner(null);
    setMessage(
      `Door ${String(doorId).padStart(2, '0')} · ${spec.tier} Tier: Inspect clues, unseal Stage 1, then unlock the ${spec.stageB.digits}-digit Cryptex.`,
    );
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

  // Subtle heartbeat tension cue when only 1 seal remains on Hardened/Expert doors
  useEffect(() => {
    if (unlocked || paused || failedLockdown) return;
    const remaining = spec.maxMistakes - mistakes;
    if (remaining === 1) {
      const id = window.setInterval(() => audioEngine.play('heartbeat'), 3200);
      return () => clearInterval(id);
    }
  }, [mistakes, spec.maxMistakes, unlocked, paused, failedLockdown]);

  const triggerShake = (fn: React.Dispatch<React.SetStateAction<boolean>>) => {
    fn(false);
    requestAnimationFrame(() => {
      fn(true);
      window.setTimeout(() => fn(false), 380);
    });
  };

  const registerMistake = (reason: string) => {
    audioEngine.play('wrongBuzzer');
    triggerShake(setModalShake);
    triggerShake(setShake);
    const nextMistakes = mistakes + 1;
    setMistakes(nextMistakes);
    setElapsedSec((s) => s + spec.timePenaltyPerMistake);

    if (nextMistakes >= spec.maxMistakes) {
      setStageAOpen(false);
      setStageBOpen(false);
      setFailedLockdown(true);
      setMessage('Chamber seals shattered! Study the clues carefully and retry.');
      return;
    }

    const left = spec.maxMistakes - nextMistakes;
    if (left === 1) audioEngine.play('heartbeat');
    setMessage(`${reason} (+${spec.timePenaltyPerMistake}s penalty · ${left} seal${left === 1 ? '' : 's'} left)`);
  };

  const finishChamber = () => {
    audioEngine.play('doorUnlock');
    triggerShake(setShake);
    setStageAOpen(false);
    setStageBOpen(false);
    setUnlocked(true);
    const par = difficulty === 'Mystery Master' ? Math.round(spec.parSeconds * 0.78) : spec.parSeconds;
    const stars =
      hintsUsed >= 2 || mistakes >= 2 || elapsedSec > par * 1.9
        ? 1
        : hintsUsed === 1 || mistakes === 1 || elapsedSec > par
          ? 2
          : 3;
    setEarnedStars(stars);

    onUnlockAchievement('first_escape');
    if (hintsUsed === 0) onUnlockAchievement('sharp_eye');
    if (elapsedSec <= 75) onUnlockAchievement('speed_solver');
    onComplete(doorId, stars, elapsedSec);
  };

  const handleHintClick = () => {
    if (unlocked || paused || failedLockdown || adBusy) return;
    audioEngine.play('click');

    const reveal = () => {
      const idx = Math.min(hintStepIndex, spec.hintSteps.length - 1);
      const text = spec.hintSteps[idx];
      setHintStepIndex((h) => Math.min(h + 1, spec.hintSteps.length - 1));
      setActiveHintBanner(text);
      setMessage(text);
      window.setTimeout(() => setActiveHintBanner((curr) => (curr === text ? null : curr)), 6500);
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

  const playSequencePreview = () => {
    if (spec.stageA.kind !== 'sequence' || playingPreview) return;
    const seqLen = spec.stageA.target.length;
    setPlayingPreview(true);
    spec.stageA.target.forEach((note, idx) => {
      window.setTimeout(() => {
        audioEngine.playPianoNote(note);
        if (idx === seqLen - 1) {
          window.setTimeout(() => setPlayingPreview(false), 380);
        }
      }, idx * 460);
    });
  };

  const circuitSum =
    spec.stageA.kind === 'circuit'
      ? spec.stageA.switches.reduce((acc, v, i) => acc + (circuitOn[i] ? v : 0), 0)
      : 0;
  const sealsLeft = Math.max(0, spec.maxMistakes - mistakes);
  const realCluesCount = spec.clues.filter((c) => !c.isDecoy).length;
  const realCluesFound = spec.clues.filter((c) => !c.isDecoy && inspectedClues.includes(c.id)).length;

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-none border-0 bg-[#09080b] shadow-[0_28px_80px_rgba(0,0,0,0.88)] sm:rounded-[28px] sm:border sm:border-[#d4a259]/25 ${
        shake ? 'animate-shake' : ''
      }`}
    >
      {/* Dynamic Room Backdrop */}
      <div className={`absolute inset-0 transition-transform duration-1000 ease-out ${unlocked ? 'scale-110' : 'scale-100'}`}>
        <img
          src={spec.theme.baseImage}
          alt={`Door ${doorId}: ${spec.title}`}
          className="h-full w-full object-cover select-none"
          style={{ filter: spec.theme.tintCss }}
          draggable={false}
        />
        <div
          className="animate-godray pointer-events-none absolute inset-0 mix-blend-screen"
          style={{
            background: `radial-gradient(ellipse at 50% 18%, ${spec.theme.accentHex}33 0%, transparent 62%)`,
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,transparent_44%,rgba(0,0,0,0.68)_100%)]" />
        <ChamberDust rgb={spec.theme.dustRgb} />

        {/* Interactive Clue Hotspots */}
        {spec.clues.map((clue) => {
          const found = inspectedClues.includes(clue.id);
          return (
            <button
              key={clue.id}
              type="button"
              onClick={() => {
                audioEngine.play(clue.isDecoy ? 'click' : 'pickup');
                setInspectedClues((prev) => (prev.includes(clue.id) ? prev : [...prev, clue.id]));
                setActiveClueModal({ label: clue.label, text: clue.revealText, isDecoy: clue.isDecoy });
                setMessage(clue.revealText);
              }}
              style={{ left: `${clue.x}%`, top: `${clue.y}%` }}
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center gap-1 rounded-xl border px-2.5 py-2 backdrop-blur-xs transition-all active:scale-95 ${
                found
                  ? clue.isDecoy
                    ? 'border-red-400/50 bg-red-950/60 text-red-200'
                    : 'border-emerald-400/55 bg-emerald-950/55 text-emerald-100'
                  : showClueGlints
                    ? `${spec.theme.overlayBorder} bg-black/58 text-[#f7eedc] shadow-[0_0_20px_rgba(242,200,121,0.28)]`
                    : 'border-white/20 bg-black/48 text-[#e4dccf]'
              }`}
            >
              <ScrollText className="h-4 w-4" aria-hidden="true" />
              <span className="max-w-[78px] truncate text-[9px] font-semibold tracking-wide uppercase">
                {found ? (clue.isDecoy ? 'Decoy' : 'Read') : clue.label.split(' ')[0]}
              </span>
            </button>
          );
        })}

        {/* Central Double-Seal Chamber Door */}
        <button
          type="button"
          onClick={() => {
            if (unlocked || failedLockdown) return;
            audioEngine.play('click');
            if (!stageASolved) {
              setStageAOpen(true);
            } else {
              setStageBOpen(true);
            }
          }}
          className="absolute top-[46%] left-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center justify-center rounded-full border-2 bg-black/68 shadow-[0_0_38px_rgba(0,0,0,0.9)] backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
          style={{ borderColor: stageASolved ? '#6ee7b7' : spec.theme.accentHex }}
          aria-label={stageASolved ? 'Open Final Cryptex Lock' : 'Open Stage 1 Mechanism'}
        >
          {stageASolved ? (
            <KeyRound className="h-8 w-8 text-emerald-300" aria-hidden="true" />
          ) : (
            <Lock className="h-8 w-8" style={{ color: spec.theme.accentHex }} aria-hidden="true" />
          )}
          <span className="mt-1 text-[9px] font-bold tracking-widest text-[#f7eedc] uppercase">
            {stageASolved ? 'Stage 2' : 'Stage 1'}
          </span>
        </button>
      </div>

      {/* TOP HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 bg-gradient-to-b from-black/88 via-black/58 to-transparent p-3 pb-5">
        <div className="pointer-events-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              setPaused(true);
            }}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/60 text-[#ece6db] hover:border-[#d4a259]/60"
            aria-label="Pause game"
          >
            <Pause className="h-4 w-4" />
          </button>

          <div className="min-w-0 text-center">
            <p className="truncate text-[12px] font-semibold tracking-wider text-[#f5ecd9]" style={{ fontFamily: 'var(--font-display)' }}>
              Door {String(doorId).padStart(2, '0')}: {spec.title}
            </p>
            <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[10px] text-[#c5bcad] tabular-nums">
              <span className={`rounded border px-1.5 py-0.2 text-[9px] font-semibold ${getTierBadgeStyle(spec.tier)}`}>
                {spec.tier}
              </span>
              <span>{formatSeconds(elapsedSec)}</span>
              <span>·</span>
              <span className={`flex items-center gap-0.5 ${sealsLeft === 1 ? 'font-semibold text-rose-300' : 'text-[#e8c57c]'}`}>
                <Shield className="h-2.5 w-2.5" aria-hidden="true" />
                {sealsLeft}/{spec.maxMistakes}
              </span>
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
                  : 'border-white/15 bg-black/60 text-[#ece6db]'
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
              <span>{adBusy ? 'Ad...' : unlimitedHints ? '∞' : hintsRemaining > 0 ? `${hintsRemaining}` : '+1'}</span>
            </button>
          </div>
        </div>

        <div className="pointer-events-auto rounded-lg border border-white/10 bg-black/72 px-3 py-1.5 text-center text-[11px] leading-snug text-[#efe8dc]">
          {message}
        </div>
      </div>

      {/* BOTTOM PROGRESSION ACTION BAR */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/94 via-black/72 to-transparent px-3 pt-6 pb-3.5">
        {activeHintBanner && (
          <div className="mb-2 rounded-xl border border-[#e5be70]/55 bg-[#16110a]/95 px-3 py-2 text-center text-[11px] font-medium text-[#fae0a2] shadow-lg">
            {activeHintBanner}
          </div>
        )}
        <div className="pointer-events-auto grid grid-cols-2 gap-2 rounded-xl border border-white/12 bg-[#0e0c10]/92 p-2">
          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              setStageAOpen(true);
            }}
            disabled={stageASolved}
            className={`flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
              stageASolved
                ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                : 'border-[#d4a259]/50 bg-[#d4a259]/18 text-[#f8e1ae] hover:bg-[#d4a259]/28'
            }`}
          >
            {stageASolved ? <CheckCircle2 className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            <span>
              {stageASolved
                ? 'Stage 1 Cleared'
                : spec.stageA.kind === 'circuit'
                  ? 'Circuit Bus'
                  : spec.stageA.kind === 'glyphs'
                    ? 'Glyph Rings'
                    : 'Tone Lock'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              if (!stageASolved) {
                setMessage('Unseal Stage 1 first before unlocking the Final Cryptex.');
                triggerShake(setShake);
                audioEngine.play('wrongBuzzer');
                return;
              }
              setStageBOpen(true);
            }}
            className={`flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
              stageASolved
                ? 'gold-ripple-btn text-[#171108]'
                : 'border border-white/12 bg-white/[0.04] text-[#8f8779]'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            <span>Cryptex ({spec.stageB.digits}-Digit)</span>
          </button>
        </div>
        <p className="mt-1.5 text-center text-[10px] text-[#9b9282] tabular-nums">
          Clues decoded: {realCluesFound}/{realCluesCount} · Penalty per wrong try: +{spec.timePenaltyPerMistake}s
        </p>
      </div>

      {/* CLUE INSPECTION MODAL */}
      {activeClueModal && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-5">
          <div
            className={`animate-card-enter w-full max-w-[300px] rounded-2xl border p-5 text-center ${
              activeClueModal.isDecoy
                ? 'border-red-400/50 bg-[#1a0f0f]'
                : 'border-[#e5be70]/50 bg-[#120f0c]'
            }`}
          >
            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#e8c57c]">
              {activeClueModal.isDecoy ? (
                <AlertTriangle className="h-4 w-4 text-red-300" />
              ) : (
                <ScrollText className="h-4 w-4" />
              )}
              <span>{activeClueModal.label}</span>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#f5ecd9]">{activeClueModal.text}</p>
            <button
              type="button"
              onClick={() => setActiveClueModal(null)}
              className="gold-ripple-btn mt-5 h-10 w-full cursor-pointer rounded-lg text-xs font-bold text-[#171108]"
            >
              Close Clue
            </button>
          </div>
        </div>
      )}

      {/* ==================== STAGE 1 MECHANISM MODAL ==================== */}
      {stageAOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/82 p-4">
          <div className={`w-full max-w-[325px] rounded-2xl border border-[#e5be70]/45 bg-[#120f0d] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#f3cb85]" style={{ fontFamily: 'var(--font-display)' }}>
                {spec.stageA.kind === 'circuit'
                  ? 'Resonance Circuit Bus'
                  : spec.stageA.kind === 'glyphs'
                    ? 'Harmonic Glyph Rings'
                    : 'Acoustic Chime Lock'}
              </span>
              <button
                type="button"
                onClick={() => setStageAOpen(false)}
                aria-label="Close Stage 1"
                className="cursor-pointer text-[#b8afa0] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {spec.stageA.kind === 'circuit' && (
              <>
                <p className="mt-1 text-center text-xs text-[#b5aa98]">
                  Target: <span className="font-mono font-bold text-[#6ee7b7]">{spec.stageA.targetVolts}V</span> · Current:{' '}
                  <span className={`font-mono font-bold tabular-nums ${circuitSum === spec.stageA.targetVolts ? 'text-emerald-300' : 'text-amber-300'}`}>
                    {circuitSum}V
                  </span>
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {spec.stageA.switches.map((v, i) => (
                    <button
                      key={`${v}-${i}`}
                      type="button"
                      onClick={() => {
                        audioEngine.play('switchFlip');
                        setCircuitOn((prev) => {
                          const n = [...prev];
                          n[i] = !n[i];
                          return n;
                        });
                      }}
                      className={`flex h-12 cursor-pointer items-center justify-between rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        circuitOn[i]
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          : 'border-white/15 bg-black/50 text-[#a8b2ae]'
                      }`}
                    >
                      <span className="font-mono">{v}V</span>
                      <span className="text-[10px]">{circuitOn[i] ? 'ON' : 'OFF'}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (spec.stageA.kind === 'circuit' && circuitSum === spec.stageA.targetVolts) {
                      audioEngine.play('mechanismRelease');
                      setStageASolved(true);
                      setStageAOpen(false);
                      setStageBOpen(true);
                      setMessage('Stage 1 cleared! Now enter the decoded code into the Cryptex.');
                    } else {
                      registerMistake('Voltage mismatch');
                    }
                  }}
                  className="gold-ripple-btn mt-4 h-11 w-full cursor-pointer rounded-lg text-xs font-bold text-[#171108]"
                >
                  Engage Bus Lock
                </button>
              </>
            )}

            {spec.stageA.kind === 'glyphs' && (() => {
              const glyphStage = spec.stageA;
              return (
              <>
                <p className="mt-1 text-center text-[11px] text-[#b8ab95]">
                  Align all {glyphStage.target.length} concentric rings with the Mechanism Seal plaque.
                </p>
                <div className="mt-4 space-y-2">
                  {glyphStage.ringLabels.map((label, i) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        audioEngine.play('stoneGrind');
                        const len = glyphStage.pool.length;
                        setGlyphRings((prev) => {
                          const next = [...prev];
                          next[i] = (next[i] + 1) % len;
                          return next;
                        });
                      }}
                      className="flex h-11 w-full cursor-pointer items-center justify-between rounded-xl border border-[#e5be70]/40 bg-black/50 px-3.5 text-sm text-[#f7eedc]"
                    >
                      <span className="text-xs text-[#c2b294]">{label}</span>
                      <span className="font-semibold text-[#ffd78a]">
                        {glyphStage.pool[glyphRings[i] ?? 0]}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      spec.stageA.kind === 'glyphs' &&
                      spec.stageA.target.every((t, i) => glyphRings[i] === t)
                    ) {
                      audioEngine.play('mechanismRelease');
                      setStageASolved(true);
                      setStageAOpen(false);
                      setStageBOpen(true);
                      setMessage('Glyph rings unsealed! Now crack the Final Cryptex.');
                    } else {
                      registerMistake('Wrong glyph alignment');
                    }
                  }}
                  className="gold-ripple-btn mt-4 h-11 w-full cursor-pointer rounded-lg text-xs font-bold text-[#171108]"
                >
                  Unseal Rings
                </button>
              </>
              );
            })()}

            {spec.stageA.kind === 'sequence' && (
              <>
                <p className="mt-1 text-center text-[11px] text-[#b8ab95]">
                  Replay the {spec.stageA.target.length}-note harmonic melody shown on the Mechanism Seal.
                </p>
                <div className="mt-3 flex justify-center gap-1.5 font-mono text-xs text-[#f5ecd9]">
                  {spec.stageA.target.map((_, idx) => (
                    <div
                      key={idx}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e5be70]/40 bg-black/60"
                    >
                      {noteInput[idx] ?? '·'}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={playSequencePreview}
                  disabled={playingPreview}
                  className="mt-3 flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#e5be70]/35 bg-[#e5be70]/10 text-[11px] font-medium text-[#f3d696] disabled:opacity-60"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{playingPreview ? 'Playing Melody...' : 'Listen to Chime Pattern'}</span>
                </button>
                <div className="mt-3 grid grid-cols-7 gap-1">
                  {spec.stageA.availableNotes.map((note) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() => {
                        if (spec.stageA.kind !== 'sequence') return;
                        audioEngine.playPianoNote(note);
                        const next = [...noteInput, note].slice(-spec.stageA.target.length);
                        setNoteInput(next);
                        if (next.length === spec.stageA.target.length) {
                          if (next.join('') === spec.stageA.target.join('')) {
                            audioEngine.play('mechanismRelease');
                            setStageASolved(true);
                            setStageAOpen(false);
                            setStageBOpen(true);
                            setMessage('Harmonic lock released! Unlock the Final Cryptex.');
                          } else {
                            window.setTimeout(() => {
                              setNoteInput([]);
                              registerMistake('Wrong chime sequence');
                            }, 160);
                          }
                        }
                      }}
                      className="flex h-20 cursor-pointer flex-col items-center justify-end rounded-b-lg border border-black/30 bg-[#f2ede4] pb-2 text-xs font-bold text-[#1c1f26] active:scale-y-95"
                    >
                      {note}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setNoteInput([])}
                  className="mt-2.5 h-8 w-full cursor-pointer rounded-lg border border-white/15 text-[11px] text-[#c5bcad]"
                >
                  Clear Notes
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ==================== STAGE 2: FINAL CRYPTEX MODAL ==================== */}
      {stageBOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/82 p-4">
          <div className={`w-full max-w-[332px] rounded-2xl border border-[#e5be70]/50 bg-[#120f0d] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-[#f3cb85]" style={{ fontFamily: 'var(--font-display)' }}>
                <KeyRound className="h-4 w-4" />
                Door {String(doorId).padStart(2, '0')} Cryptex
              </span>
              <button
                type="button"
                onClick={() => setStageBOpen(false)}
                aria-label="Close Cryptex"
                className="cursor-pointer text-[#b8afa0] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-center text-[11px] font-medium text-[#e7cf9d]">
              {spec.stageB.orderGlyphs.join(' → ')}
            </p>
            <p className="mt-0.5 text-center text-[10px] text-[#a89e8c]">{spec.stageB.equationNote}</p>

            <div
              className={`mt-4 grid gap-1.5 ${
                spec.stageB.digits >= 6
                  ? 'grid-cols-6'
                  : spec.stageB.digits === 5
                    ? 'grid-cols-5'
                    : 'grid-cols-4'
              }`}
            >
              {digits.map((d, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.play('dialClick');
                      setDigits((p) => {
                        const n = [...p];
                        n[i] = (n[i] + 1) % 10;
                        return n;
                      });
                    }}
                    className="h-9 w-full cursor-pointer rounded-lg border border-[#d4a259]/35 bg-black/60 text-base text-[#f3d497]"
                  >
                    +
                  </button>
                  <div className="flex h-12 w-full items-center justify-center rounded-lg border border-[#d4a259]/55 bg-[#0c0a08] font-mono text-2xl font-semibold text-[#fff1d6] tabular-nums">
                    {d}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.play('dialClick');
                      setDigits((p) => {
                        const n = [...p];
                        n[i] = (n[i] + 9) % 10;
                        return n;
                      });
                    }}
                    className="h-9 w-full cursor-pointer rounded-lg border border-[#d4a259]/35 bg-black/60 text-base text-[#f3d497]"
                  >
                    -
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                if (digits.join('') === spec.stageB.answer) {
                  finishChamber();
                } else {
                  registerMistake('Incorrect Cryptex code');
                }
              }}
              className="gold-ripple-btn mt-5 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-bold text-[#171108]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>Unlock Door {String(doorId).padStart(2, '0')}</span>
            </button>
          </div>
        </div>
      )}

      {/* LOCKDOWN FAILURE MODAL */}
      {failedLockdown && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/84 p-5">
          <div className="animate-card-enter w-full max-w-[296px] rounded-2xl border border-rose-400/50 bg-[#160e0f] p-6 text-center shadow-2xl">
            <AlertTriangle className="mx-auto h-9 w-9 text-rose-300" aria-hidden="true" />
            <h3 className="mt-3 text-lg font-semibold text-[#ffe8e3]" style={{ fontFamily: 'var(--font-display)' }}>
              Seals Shattered
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#cbb6b2]">
              Too many failed attempts triggered the chamber lockdown. Study the clue plaques carefully and try again.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={resetRoom}
                className="gold-ripple-btn flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-bold text-[#171108]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retry Door {String(doorId).padStart(2, '0')}
              </button>
              <button
                type="button"
                onClick={onOpenLevelSelect}
                className="h-10 w-full cursor-pointer rounded-lg border border-white/15 text-xs text-[#e4dccf]"
              >
                All Unlocked Doors
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {paused && !unlocked && !failedLockdown && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-5">
          <div className="w-full max-w-[280px] rounded-2xl border border-[#d4a259]/35 bg-[#120f0d] p-5 text-center">
            <h3 className="text-lg font-semibold text-[#f5ede0]" style={{ fontFamily: 'var(--font-display)' }}>
              Paused
            </h3>
            <p className="mt-1 text-xs text-[#a8a093] tabular-nums">
              Door {String(doorId).padStart(2, '0')} · {spec.tier} · {formatSeconds(elapsedSec)}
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

      {/* VICTORY MODAL (Seamless Unlimited Progression -> Door N + 1) */}
      {unlocked && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/72 p-5">
          <div className="animate-card-enter w-full max-w-[300px] rounded-2xl border border-[#e5be70]/55 bg-[#120f0b]/96 p-6 text-center shadow-2xl">
            <div className="flex justify-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`h-7 w-7 ${n <= earnedStars ? 'fill-[#e6b45c] text-[#e6b45c]' : 'text-[#4a4338]'}`}
                  aria-hidden="true"
                />
              ))}
            </div>
            <h3 className="mt-3 text-xl font-semibold text-[#f7f0e2]" style={{ fontFamily: 'var(--font-display)' }}>
              Door {String(doorId).padStart(2, '0')} Escaped
            </h3>
            <p className="mt-1 text-xs text-[#b8afa0] tabular-nums">
              {spec.title} · {formatSeconds(elapsedSec)} · Mistakes: {mistakes}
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
                  Enter Next Door ({String(doorId + 1).padStart(3, '0')})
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
