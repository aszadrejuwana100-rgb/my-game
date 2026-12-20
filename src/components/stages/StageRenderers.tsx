import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Delete,
  Eye,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Undo2,
  Zap,
} from 'lucide-react';
import { audioEngine } from '../../lib/audioEngine';
import { PuzzleStage } from '../../engine/levelGenerator';

export interface StageRendererProps {
  stage: PuzzleStage;
  accentColor: string;
  onSolve: () => void;
  onMistake: (reason: string) => void;
  onMove: () => void;
}

const PAD_NOTES = ['C', 'D', 'E', 'F', 'G', 'A'];
const PAD_COLORS = ['#FF595E', '#1982C4', '#FFCA3A', '#8AC926', '#9B5DE5', '#FF924C'];

export function PuzzleStageView(props: StageRendererProps) {
  switch (props.stage.mechanic) {
    case 'KEYPAD_CIPHER':
      return <KeypadCipherStage {...props} />;
    case 'LIGHT_MATRIX':
      return <LightMatrixStage {...props} />;
    case 'SYMBOL_SEQUENCE':
      return <SymbolSequenceStage {...props} />;
    case 'ROTATING_DIAL':
      return <RotatingDialStage {...props} />;
    case 'WIRE_CIRCUIT':
      return <WireCircuitStage {...props} />;
    case 'PRESSURE_BALANCE':
      return <PressureBalanceStage {...props} />;
    case 'MEMORY_ECHO':
      return <MemoryEchoStage {...props} />;
    case 'CLUE_DEDUCTION':
      return <ClueDeductionStage {...props} />;
    case 'LASER_PATH':
      return <LaserPathStage {...props} />;
  }
}

/* ======================== 1. KEYPAD CIPHER ======================== */
function KeypadCipherStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const digits = (stage.data.digits as number) ?? 4;
  const clueText = (stage.data.clueText as string) ?? '';
  const solution = String(stage.solution);
  const [entry, setEntry] = useState('');

  const pushDigit = (d: string) => {
    if (entry.length >= digits) return;
    audioEngine.play('keypadBeep');
    onMove();
    setEntry((prev) => prev + d);
  };

  const handleSubmit = () => {
    if (entry.length < digits) {
      onMistake(`Enter all ${digits} digits`);
      return;
    }
    if (entry === solution) {
      onSolve();
    } else {
      setEntry('');
      onMistake('Incorrect cipher code');
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className="rounded-xl border bg-black/50 p-3 text-center"
        style={{ borderColor: `${accentColor}44` }}
      >
        <p className="text-[10px] font-semibold tracking-widest text-[#b5aa98] uppercase">Cipher Clue</p>
        <p className="mt-1 font-mono text-xs leading-relaxed text-[#f7eedc]">{clueText}</p>
      </div>

      {/* Digit Display Slots */}
      <div className="flex justify-center gap-1">
        {Array.from({ length: digits }, (_, idx) => (
          <div
            key={idx}
            className="flex h-10 min-w-[28px] flex-1 max-w-[38px] items-center justify-center rounded-lg border bg-[#0b090c] font-mono text-lg font-bold text-[#fff1d6] tabular-nums"
            style={{ borderColor: entry[idx] ? accentColor : 'rgba(255,255,255,0.16)' }}
          >
            {entry[idx] ?? '·'}
          </div>
        ))}
      </div>

      {/* Numeric Keypad */}
      <div className="grid grid-cols-3 gap-1.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => pushDigit(d)}
            className="h-11 cursor-pointer rounded-xl border border-white/12 bg-white/[0.06] font-mono text-base font-semibold text-[#f5ede0] transition-transform hover:bg-white/[0.12] active:scale-95"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            audioEngine.play('click');
            setEntry('');
          }}
          className="h-11 cursor-pointer rounded-xl border border-white/12 bg-white/[0.04] text-xs font-medium text-[#c5bcad] hover:text-white active:scale-95"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={() => pushDigit('0')}
          className="h-11 cursor-pointer rounded-xl border border-white/12 bg-white/[0.06] font-mono text-base font-semibold text-[#f5ede0] transition-transform hover:bg-white/[0.12] active:scale-95"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => {
            audioEngine.play('click');
            setEntry((prev) => prev.slice(0, -1));
          }}
          aria-label="Backspace"
          className="flex h-11 cursor-pointer items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-[#c5bcad] hover:text-white active:scale-95"
        >
          <Delete className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={handleSubmit}
        className="h-11 w-full cursor-pointer rounded-xl text-xs font-bold tracking-wide text-[#110d09] transition-transform active:scale-[0.98]"
        style={{ backgroundColor: accentColor }}
      >
        Unlock Keypad
      </button>
    </div>
  );
}

/* ======================== 2. LIGHT MATRIX ======================== */
function LightMatrixStage({ stage, accentColor, onSolve, onMove }: StageRendererProps) {
  const size = (stage.data.size as number) ?? 3;
  const initialGrid = (stage.data.initialGrid as boolean[][]) ?? [];
  const optimalMoves = (stage.data.optimalMoves as number) ?? 3;

  const cloneGrid = (g: boolean[][]) => g.map((row) => [...row]);
  const [grid, setGrid] = useState<boolean[][]>(() => cloneGrid(initialGrid));

  const litCount = grid.flat().filter(Boolean).length;
  const totalTiles = size * size;

  const handleTap = (r: number, c: number) => {
    audioEngine.play('switchFlip');
    onMove();
    const next = cloneGrid(grid);
    const dirs = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        next[nr][nc] = !next[nr][nc];
      }
    }
    setGrid(next);
    if (next.every((row) => row.every(Boolean))) {
      window.setTimeout(onSolve, 180);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-[11px] text-[#c5bcad] tabular-nums">
        <span>
          Lit: <strong style={{ color: accentColor }}>{litCount}</strong> / {totalTiles}
        </span>
        <span>Optimal: {optimalMoves} taps</span>
      </div>

      <div
        className="mx-auto grid w-full max-w-[270px] gap-1.5 rounded-2xl border border-white/12 bg-black/50 p-2.5"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {grid.map((row, r) =>
          row.map((isOn, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => handleTap(r, c)}
              aria-label={`Tile row ${r + 1} column ${c + 1} ${isOn ? 'on' : 'off'}`}
              className="aspect-square cursor-pointer rounded-lg border transition-all active:scale-90"
              style={{
                backgroundColor: isOn ? `${accentColor}DD` : 'rgba(255,255,255,0.05)',
                borderColor: isOn ? accentColor : 'rgba(255,255,255,0.14)',
                boxShadow: isOn ? `0 0 14px ${accentColor}66` : 'none',
              }}
            />
          )),
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          audioEngine.play('click');
          setGrid(cloneGrid(initialGrid));
        }}
        className="flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] text-[11px] font-medium text-[#d8cfc0] hover:bg-white/[0.09]"
      >
        <RotateCcw className="h-3.5 w-3.5" /> Reset Grid
      </button>
    </div>
  );
}

/* ======================== 3. SYMBOL SEQUENCE ======================== */
function SymbolSequenceStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const buttons = (stage.data.buttons as string[]) ?? [];
  const clueOrder = (stage.data.clueOrder as string[]) ?? [];
  const reverseRule = Boolean(stage.data.reverseRule);
  const hideClueAfterMs = (stage.data.hideClueAfterMs as number | null) ?? null;
  const solution = (stage.solution as string[]) ?? [];

  const [input, setInput] = useState<string[]>([]);
  const [clueHidden, setClueHidden] = useState(false);

  useEffect(() => {
    setClueHidden(false);
    if (!hideClueAfterMs) return;
    const id = window.setTimeout(() => setClueHidden(true), hideClueAfterMs);
    return () => clearTimeout(id);
  }, [hideClueAfterMs, stage]);

  const handlePress = (sym: string) => {
    audioEngine.play('dialClick');
    onMove();
    const next = [...input, sym];
    setInput(next);
    if (next.length === solution.length) {
      if (next.every((s, idx) => s === solution[idx])) {
        window.setTimeout(onSolve, 140);
      } else {
        window.setTimeout(() => {
          setInput([]);
          onMistake(reverseRule ? 'Wrong order (remember: REVERSE!)' : 'Wrong rune sequence');
        }, 160);
      }
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        className="rounded-xl border bg-black/55 p-3 text-center"
        style={{ borderColor: `${accentColor}44` }}
      >
        <div className="flex items-center justify-center gap-2 text-[10px] font-semibold tracking-widest uppercase">
          <span className="text-[#c5bcad]">Tablet Clue</span>
          {reverseRule && (
            <span className="rounded border border-rose-400/50 bg-rose-500/20 px-1.5 py-0.5 text-[9px] text-rose-200">
              REVERSE
            </span>
          )}
        </div>
        {clueHidden ? (
          <button
            type="button"
            onClick={() => {
              setClueHidden(false);
              if (hideClueAfterMs) {
                window.setTimeout(() => setClueHidden(true), Math.max(2000, hideClueAfterMs));
              }
            }}
            className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] text-[#f0e6d2]"
          >
            <Eye className="h-3 w-3" /> Peek Clue Briefly
          </button>
        ) : (
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-lg text-[#fff1d6]">
            {clueOrder.map((sym, i) => (
              <span
                key={`${sym}-${i}`}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-white/15 bg-white/[0.06]"
              >
                {sym}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Selected Progress Slots */}
      <div className="flex flex-wrap justify-center gap-1.5">
        {solution.map((_, idx) => (
          <div
            key={idx}
            className="flex h-9 w-9 items-center justify-center rounded-lg border bg-black/55 text-base text-[#fff1d6]"
            style={{ borderColor: input[idx] ? accentColor : 'rgba(255,255,255,0.16)' }}
          >
            {input[idx] ?? '·'}
          </div>
        ))}
      </div>

      {/* Wall Rune Buttons */}
      <div className="grid grid-cols-4 gap-2">
        {buttons.map((sym, idx) => (
          <button
            key={`${sym}-${idx}`}
            type="button"
            onClick={() => handlePress(sym)}
            className="flex h-12 cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] text-xl text-[#f7eedc] transition-transform hover:bg-white/[0.14] active:scale-90"
          >
            {sym}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setInput([])}
        className="h-8 w-full cursor-pointer rounded-lg border border-white/15 text-[11px] text-[#c5bcad] hover:text-white"
      >
        Clear Runes
      </button>
    </div>
  );
}

/* ======================== 4. ROTATING DIAL ======================== */
function RotatingDialStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const positions = (stage.data.positions as number) ?? 8;
  const startAngles = (stage.data.startAngles as number[]) ?? [];
  const targetAngles = (stage.data.targetAngles as number[]) ?? [];
  const coupledRings = Boolean(stage.data.coupledRings);

  const [angles, setAngles] = useState<number[]>(() => [...startAngles]);

  const rotate = (idx: number, delta: number) => {
    audioEngine.play('stoneGrind');
    onMove();
    setAngles((prev) => {
      const next = [...prev];
      next[idx] = (next[idx] + delta + positions) % positions;
      if (coupledRings && idx + 1 < next.length) {
        next[idx + 1] = (next[idx + 1] + delta + positions) % positions;
      }
      return next;
    });
  };

  const checkSolved = () => {
    if (angles.every((a, i) => a === targetAngles[i])) {
      onSolve();
    } else {
      onMistake('Rings misaligned with target notches');
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      {coupledRings && (
        <p className="rounded-lg border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-center text-[10px] font-medium text-amber-200">
          Linked Gears: Rotating Ring N also shifts Ring N+1! Solve outer → inner.
        </p>
      )}

      <div className="space-y-2">
        {angles.map((val, i) => {
          const aligned = val === targetAngles[i];
          return (
            <div
              key={i}
              className="flex items-center justify-between gap-2 rounded-xl border bg-black/50 px-3 py-2"
              style={{ borderColor: aligned ? '#4ade80' : 'rgba(255,255,255,0.14)' }}
            >
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#f3eadc]">Ring {i + 1}</p>
                <p className="text-[10px] text-[#a79c89] tabular-nums">
                  Target: <strong style={{ color: accentColor }}>{targetAngles[i]}</strong>
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => rotate(i, -1)}
                  className="h-9 w-9 cursor-pointer rounded-lg border border-white/15 bg-white/[0.06] text-base font-bold text-[#f5ede0] active:scale-90"
                >
                  −
                </button>
                <div
                  className="flex h-9 w-11 items-center justify-center rounded-lg border bg-[#0c0a0d] font-mono text-base font-bold tabular-nums"
                  style={{
                    borderColor: aligned ? '#4ade80' : accentColor,
                    color: aligned ? '#86efac' : '#fff1d6',
                  }}
                >
                  {val}
                </div>
                <button
                  type="button"
                  onClick={() => rotate(i, 1)}
                  className="h-9 w-9 cursor-pointer rounded-lg border border-white/15 bg-white/[0.06] text-base font-bold text-[#f5ede0] active:scale-90"
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={checkSolved}
        className="mt-1 h-11 w-full cursor-pointer rounded-xl text-xs font-bold tracking-wide text-[#110d09] active:scale-[0.98]"
        style={{ backgroundColor: accentColor }}
      >
        Engage Vault Rings
      </button>
    </div>
  );
}

/* ======================== 5. WIRE CIRCUIT ======================== */
function WireCircuitStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const leftNodes = (stage.data.leftNodes as string[]) ?? [];
  const rightNodes = (stage.data.rightNodes as string[]) ?? [];
  const useLogicGate = Boolean(stage.data.useLogicGate);
  const requiredBreakerStates = (stage.data.requiredBreakerStates as boolean[]) ?? [];

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [pairs, setPairs] = useState<Record<string, string>>({});
  const [breakers, setBreakers] = useState<boolean[]>(() =>
    requiredBreakerStates.map(() => false),
  );

  const allWiresMatched =
    leftNodes.length > 0 && leftNodes.every((c) => pairs[c] === c);
  const breakersMatch =
    !useLogicGate ||
    requiredBreakerStates.every((req, idx) => breakers[idx] === req);

  const handleRightClick = (rightColor: string) => {
    if (!selectedLeft) return;
    audioEngine.play('switchFlip');
    onMove();
    if (selectedLeft === rightColor) {
      setPairs((prev) => ({ ...prev, [selectedLeft]: rightColor }));
      setSelectedLeft(null);
    } else {
      setSelectedLeft(null);
      onMistake('Short circuit! Match identical colors');
    }
  };

  const handleEngage = () => {
    if (!allWiresMatched) {
      onMistake('Connect all matching colored wires first');
      return;
    }
    if (!breakersMatch) {
      onMistake('Breaker switches do not match schematic');
      return;
    }
    onSolve();
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Terminal Board */}
      <div className="relative flex justify-between rounded-xl border border-white/12 bg-black/55 px-3 py-3">
        {/* SVG Connecting Lines */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {Object.entries(pairs).map(([lColor, rColor]) => {
            const li = leftNodes.indexOf(lColor);
            const ri = rightNodes.indexOf(rColor);
            if (li < 0 || ri < 0) return null;
            const y1 = ((li + 0.5) / leftNodes.length) * 100;
            const y2 = ((ri + 0.5) / rightNodes.length) * 100;
            return (
              <line
                key={lColor}
                x1="14"
                y1={y1}
                x2="86"
                y2={y2}
                stroke={lColor}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            );
          })}
        </svg>

        {/* Left Column */}
        <div className="relative z-10 flex flex-col gap-2">
          {leftNodes.map((color, idx) => {
            const connected = pairs[color] === color;
            const selected = selectedLeft === color;
            return (
              <button
                key={`L-${color}`}
                type="button"
                disabled={connected}
                onClick={() => {
                  audioEngine.play('click');
                  setSelectedLeft(selected ? null : color);
                }}
                aria-label={`Left terminal ${idx + 1}`}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 transition-transform active:scale-90 ${
                  selected ? 'scale-110 ring-2 ring-white' : ''
                } ${connected ? 'opacity-90' : ''}`}
                style={{ backgroundColor: color, borderColor: selected ? '#fff' : '#0b090c' }}
              >
                {connected && <CheckCircle2 className="h-4 w-4 text-black/80" />}
              </button>
            );
          })}
        </div>

        {/* Right Column */}
        <div className="relative z-10 flex flex-col gap-2">
          {rightNodes.map((color, idx) => {
            const connected = Object.values(pairs).includes(color);
            return (
              <button
                key={`R-${color}`}
                type="button"
                disabled={connected}
                onClick={() => handleRightClick(color)}
                aria-label={`Right terminal ${idx + 1}`}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 transition-transform active:scale-90"
                style={{
                  backgroundColor: color,
                  borderColor: connected ? '#fff' : '#0b090c',
                  opacity: connected ? 0.9 : 1,
                }}
              >
                {connected && <CheckCircle2 className="h-4 w-4 text-black/80" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Logic Gate Breakers */}
      {useLogicGate && requiredBreakerStates.length > 0 && (
        <div className="rounded-xl border border-white/12 bg-black/45 p-2.5">
          <div className="flex items-center justify-between text-[10px] text-[#c5bcad]">
            <span className="font-semibold uppercase tracking-wider">Breaker Gate</span>
            <span className="font-mono">
              Target: {requiredBreakerStates.map((b) => (b ? '1' : '0')).join(' ')}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {breakers.map((isOn, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  audioEngine.play('switchFlip');
                  onMove();
                  setBreakers((prev) => {
                    const n = [...prev];
                    n[idx] = !n[idx];
                    return n;
                  });
                }}
                className={`h-9 cursor-pointer rounded-lg border font-mono text-xs font-bold ${
                  isOn
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-black/50 text-[#8f8779]'
                }`}
              >
                {isOn ? '1' : '0'}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleEngage}
        className="flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-bold tracking-wide text-[#110d09] active:scale-[0.98]"
        style={{ backgroundColor: accentColor }}
      >
        <Zap className="h-3.5 w-3.5" />
        <span>Pull Power Lever</span>
      </button>
    </div>
  );
}

/* ======================== 6. PRESSURE BALANCE ======================== */
function PressureBalanceStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const valvesCount = (stage.data.valves as number) ?? 3;
  const maxVal = (stage.data.maxVal as number) ?? 8;
  const clues = (stage.data.clues as string[]) ?? [];
  const totalTarget = (stage.data.totalTarget as number) ?? 0;
  const solution = (stage.solution as number[]) ?? [];

  const [values, setValues] = useState<number[]>(() => Array.from({ length: valvesCount }, () => 1));
  const currentTotal = values.reduce((a, b) => a + b, 0);

  const adjust = (idx: number, delta: number) => {
    audioEngine.play('dialClick');
    onMove();
    setValues((prev) => {
      const next = [...prev];
      next[idx] = Math.max(1, Math.min(maxVal, next[idx] + delta));
      return next;
    });
  };

  const handleCheck = () => {
    if (values.every((v, i) => v === solution[i])) {
      onSolve();
    } else {
      onMistake('Pressure gauges do not match clues');
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div
        className="rounded-xl border bg-black/50 p-2.5"
        style={{ borderColor: `${accentColor}44` }}
      >
        <p className="text-[10px] font-semibold tracking-widest text-[#b5aa98] uppercase">Gauge Clues</p>
        <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[10px] text-[#f5ecd9]">
          {clues.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-[11px] text-[#c5bcad] tabular-nums">
        <span>Total Pressure:</span>
        <span
          className="font-mono font-bold"
          style={{ color: currentTotal === totalTarget ? '#4ade80' : accentColor }}
        >
          {currentTotal} / {totalTarget}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {values.map((val, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between rounded-xl border border-white/14 bg-black/50 px-2 py-1.5"
          >
            <span className="text-[10px] font-semibold text-[#d6cec0]">V{idx + 1}</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => adjust(idx, -1)}
                className="h-7 w-7 cursor-pointer rounded-md border border-white/15 bg-white/[0.06] text-xs font-bold text-[#f5ede0]"
              >
                −
              </button>
              <span className="w-6 text-center font-mono text-sm font-bold text-[#fff1d6] tabular-nums">
                {val}
              </span>
              <button
                type="button"
                onClick={() => adjust(idx, 1)}
                className="h-7 w-7 cursor-pointer rounded-md border border-white/15 bg-white/[0.06] text-xs font-bold text-[#f5ede0]"
              >
                +
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleCheck}
        className="h-11 w-full cursor-pointer rounded-xl text-xs font-bold tracking-wide text-[#110d09] active:scale-[0.98]"
        style={{ backgroundColor: accentColor }}
      >
        Release Pressure Seal
      </button>
    </div>
  );
}

/* ======================== 7. MEMORY ECHO ======================== */
function MemoryEchoStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const padsCount = (stage.data.pads as number) ?? 4;
  const sequence = (stage.data.sequence as number[]) ?? [];
  const speedMs = (stage.data.speedMs as number) ?? 550;
  const reverseReplay = Boolean(stage.data.reverseReplay);
  const expected = reverseReplay ? [...sequence].reverse() : sequence;

  const [litPad, setLitPad] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [input, setInput] = useState<number[]>([]);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, [stage]);

  const playSequence = () => {
    if (playing) return;
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setInput([]);
    setPlaying(true);

    sequence.forEach((padIdx, stepIdx) => {
      const t1 = window.setTimeout(() => {
        setLitPad(padIdx);
        audioEngine.playPianoNote(PAD_NOTES[padIdx % PAD_NOTES.length]);
      }, stepIdx * speedMs);
      const t2 = window.setTimeout(() => {
        setLitPad((curr) => (curr === padIdx ? null : curr));
        if (stepIdx === sequence.length - 1) {
          setPlaying(false);
        }
      }, stepIdx * speedMs + Math.round(speedMs * 0.66));
      timersRef.current.push(t1, t2);
    });
  };

  const handlePadTap = (idx: number) => {
    if (playing) return;
    audioEngine.playPianoNote(PAD_NOTES[idx % PAD_NOTES.length]);
    setLitPad(idx);
    window.setTimeout(() => setLitPad((c) => (c === idx ? null : c)), 180);
    onMove();

    const next = [...input, idx];
    const pos = next.length - 1;
    if (expected[pos] !== idx) {
      setInput([]);
      onMistake(reverseReplay ? 'Wrong pad (repeat in REVERSE order!)' : 'Wrong pulse sequence');
      return;
    }

    setInput(next);
    if (next.length === expected.length) {
      window.setTimeout(onSolve, 180);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-[11px] text-[#c5bcad]">
        <span>
          Progress: <strong style={{ color: accentColor }}>{input.length}</strong> / {expected.length}
        </span>
        {reverseReplay && (
          <span className="rounded border border-rose-400/50 bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-200 uppercase">
            Reverse
          </span>
        )}
      </div>

      <div className={`grid gap-2.5 ${padsCount > 4 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {Array.from({ length: padsCount }, (_, idx) => {
          const isLit = litPad === idx;
          const color = PAD_COLORS[idx % PAD_COLORS.length];
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handlePadTap(idx)}
              className="flex h-16 cursor-pointer items-center justify-center rounded-xl border-2 font-mono text-base font-bold transition-all active:scale-95"
              style={{
                backgroundColor: isLit ? color : `${color}28`,
                borderColor: isLit ? '#fff' : `${color}88`,
                color: isLit ? '#0b090c' : '#f7eedc',
                boxShadow: isLit ? `0 0 24px ${color}` : 'none',
              }}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={playing}
        onClick={playSequence}
        className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-semibold text-[#f5ede0] hover:bg-white/[0.12] disabled:opacity-55"
      >
        <Play className="h-3.5 w-3.5" style={{ color: accentColor }} />
        <span>{playing ? 'Watching Pulse...' : 'Play Echo Pulse'}</span>
      </button>
    </div>
  );
}

/* ======================== 8. CLUE DEDUCTION ======================== */
function ClueDeductionStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const hotspots = (stage.data.hotspots as Array<{ name: string; clueNumber: number; orderTag: number }>) ?? [];
  const formulaText = (stage.data.formulaText as string) ?? '';
  const solution = String(stage.solution);

  const [revealed, setRevealed] = useState<string[]>([]);
  const [entry, setEntry] = useState('');

  const handleSubmit = () => {
    if (entry === solution) {
      onSolve();
    } else {
      setEntry('');
      onMistake('Incorrect deduced code');
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="grid grid-cols-2 gap-1.5">
        {hotspots.map((spot) => {
          const isOpen = revealed.includes(spot.name);
          return (
            <button
              key={spot.name}
              type="button"
              onClick={() => {
                audioEngine.play('pickup');
                setRevealed((prev) => (prev.includes(spot.name) ? prev : [...prev, spot.name]));
              }}
              className="flex h-14 cursor-pointer flex-col items-center justify-center rounded-xl border px-2 text-center transition-colors"
              style={{
                borderColor: isOpen ? accentColor : 'rgba(255,255,255,0.16)',
                backgroundColor: isOpen ? `${accentColor}1E` : 'rgba(0,0,0,0.45)',
              }}
            >
              {isOpen ? (
                <>
                  <span className="text-[9px] font-semibold text-[#c8bfb0] uppercase">
                    Tag #{spot.orderTag} · {spot.name}
                  </span>
                  <span className="font-mono text-lg font-bold" style={{ color: accentColor }}>
                    {spot.clueNumber}
                  </span>
                </>
              ) : (
                <>
                  <Search className="h-3.5 w-3.5 text-[#d4a259]" aria-hidden="true" />
                  <span className="mt-0.5 text-[10px] font-medium text-[#ede5d8]">{spot.name}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <p className="rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5 text-center text-[10px] text-[#d6cec0]">
        {formulaText}
      </p>

      <div className="flex items-center gap-1.5">
        <div
          className="flex h-10 flex-1 items-center justify-center rounded-lg border bg-[#0b090c] font-mono text-lg font-bold tracking-widest text-[#fff1d6] tabular-nums"
          style={{ borderColor: entry ? accentColor : 'rgba(255,255,255,0.16)' }}
        >
          {entry || 'ENTER CODE'}
        </div>
        <button
          type="button"
          onClick={() => setEntry((p) => p.slice(0, -1))}
          aria-label="Backspace"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.05] text-[#d6cec0]"
        >
          <Delete className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-5 gap-1">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => {
              if (entry.length >= Math.max(solution.length, 6)) return;
              audioEngine.play('keypadBeep');
              onMove();
              setEntry((p) => p + d);
            }}
            className="h-9 cursor-pointer rounded-lg border border-white/12 bg-white/[0.06] font-mono text-sm font-semibold text-[#f5ede0] active:scale-95"
          >
            {d}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={handleSubmit}
        className="h-10 w-full cursor-pointer rounded-xl text-xs font-bold tracking-wide text-[#110d09] active:scale-[0.98]"
        style={{ backgroundColor: accentColor }}
      >
        Submit Room Code
      </button>
    </div>
  );
}

/* ======================== 9. LASER PATH ======================== */
function LaserPathStage({ stage, accentColor, onSolve, onMistake, onMove }: StageRendererProps) {
  const gridSize = (stage.data.gridSize as number) ?? 4;
  const start = (stage.data.start as [number, number]) ?? [0, 0];
  const end = (stage.data.end as [number, number]) ?? [0, gridSize - 1];

  const [path, setPath] = useState<[number, number][]>([[start[0], start[1]]]);

  const inPath = (r: number, c: number) => path.some(([pr, pc]) => pr === r && pc === c);

  const handleTile = (r: number, c: number) => {
    const existingIdx = path.findIndex(([pr, pc]) => pr === r && pc === c);
    if (existingIdx >= 0) {
      // Allow tapping an earlier tile to trim back to it smoothly
      audioEngine.play('click');
      setPath(path.slice(0, existingIdx + 1));
      return;
    }

    const [lr, lc] = path[path.length - 1];
    const dist = Math.abs(r - lr) + Math.abs(c - lc);
    if (dist !== 1) {
      onMistake('Beam can only move to an adjacent tile');
      return;
    }

    audioEngine.play('keypadBeep');
    onMove();
    const nextPath: [number, number][] = [...path, [r, c]];
    setPath(nextPath);

    if (r === end[0] && c === end[1]) {
      window.setTimeout(onSolve, 200);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between text-[10px] text-[#c5bcad]">
        <span>
          <Sparkles className="mr-1 inline h-3 w-3" style={{ color: accentColor }} />
          Start (S) → Receiver (E)
        </span>
        <span className="tabular-nums">Beam: {path.length} tiles</span>
      </div>

      <div className="relative mx-auto w-full max-w-[272px] rounded-2xl border border-white/12 bg-black/55 p-2">
        <div
          className="relative grid gap-1"
          style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: gridSize }, (_, r) =>
            Array.from({ length: gridSize }, (_, c) => {
              const isStart = r === start[0] && c === start[1];
              const isEnd = r === end[0] && c === end[1];
              const active = inPath(r, c);
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleTile(r, c)}
                  aria-label={`Laser tile row ${r + 1} col ${c + 1}`}
                  className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border font-mono text-xs font-bold transition-all active:scale-90"
                  style={{
                    backgroundColor: isStart || isEnd
                      ? accentColor
                      : active
                        ? `${accentColor}66`
                        : 'rgba(255,255,255,0.05)',
                    borderColor: isStart || isEnd || active ? accentColor : 'rgba(255,255,255,0.14)',
                    color: isStart || isEnd ? '#0b090c' : '#fff1d6',
                    boxShadow: active || isStart || isEnd ? `0 0 12px ${accentColor}55` : 'none',
                  }}
                >
                  {isStart ? 'S' : isEnd ? 'E' : active ? '•' : ''}
                </button>
              );
            }),
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            audioEngine.play('click');
            setPath((p) => (p.length > 1 ? p.slice(0, -1) : p));
          }}
          className="flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] text-[11px] font-medium text-[#d8cfc0]"
        >
          <Undo2 className="h-3.5 w-3.5" /> Undo
        </button>
        <button
          type="button"
          onClick={() => {
            audioEngine.play('click');
            setPath([[start[0], start[1]]]);
          }}
          className="flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] text-[11px] font-medium text-[#d8cfc0]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Clear Beam
        </button>
      </div>
    </div>
  );
}
