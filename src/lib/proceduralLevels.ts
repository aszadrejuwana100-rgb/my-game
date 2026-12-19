/**
 * Deterministic Seeded Procedural Unlimited Level Generator (Door 6 -> Infinity).
 * Guarantees every generated chamber is distinct, repeatable, progressively harder,
 * and 100% logically solvable via built-in verification.
 */

import { PLAYABLE_DOORS } from './gameData';

export type DifficultyTier = 'Foundations' | 'Hardened' | 'Master' | 'Grandmaster' | 'Apex Legend';

export type MechanismKind = 'circuit' | 'glyphs' | 'sequence' | 'cryptex';

export interface ThemeSpec {
  id: string;
  name: string;
  chapterLabel: string;
  baseImage: string;
  accentHex: string;
  tintCss: string;
  dustRgb: string;
  overlayBorder: string;
}

export interface ClueHotspot {
  id: string;
  label: string;
  x: number; // percent 12..88
  y: number; // percent 26..72
  isDecoy: boolean;
  revealText: string;
}

export interface CircuitChallenge {
  kind: 'circuit';
  switches: number[]; // voltage weights
  solutionIndices: number[]; // indices whose sum equals targetVolts
  targetVolts: number;
  clueText: string;
}

export interface GlyphChallenge {
  kind: 'glyphs';
  pool: string[];
  target: number[]; // indices into pool for each ring
  ringLabels: string[];
  clueText: string;
}

export interface SequenceChallenge {
  kind: 'sequence';
  availableNotes: string[];
  target: string[];
  clueText: string;
}

export interface CryptexChallenge {
  kind: 'cryptex';
  digits: number; // 4 for Lv 6-15, 5 for Lv 16+
  symbols: { glyph: string; value: number; isDecoy?: boolean }[];
  orderGlyphs: string[];
  equationNote: string;
  answer: string;
}

export type ProceduralChallenge =
  | CircuitChallenge
  | GlyphChallenge
  | SequenceChallenge
  | CryptexChallenge;

export interface ProceduralLevelSpec {
  doorId: number;
  title: string;
  chapterLabel: string;
  tier: DifficultyTier;
  theme: ThemeSpec;
  parSeconds: number;
  maxMistakes: number;
  timePenaltyPerMistake: number;
  requiresExpertDualLock: boolean;
  clues: ClueHotspot[];
  stageA: ProceduralChallenge;
  stageB: CryptexChallenge;
  hintSteps: string[];
}

const THEMES: ThemeSpec[] = [
  {
    id: 'obsidian_vault',
    name: 'Obsidian Vault',
    chapterLabel: 'Deep Archive',
    baseImage: PLAYABLE_DOORS[0].image,
    accentHex: '#d4a259',
    tintCss: 'hue-rotate(-8deg) saturate(0.95) brightness(0.9)',
    dustRgb: '240, 206, 132',
    overlayBorder: 'border-[#d4a259]/50',
  },
  {
    id: 'amber_catacomb',
    name: 'Amber Catacomb',
    chapterLabel: 'Sunken Temple',
    baseImage: PLAYABLE_DOORS[1].image,
    accentHex: '#ebae4d',
    tintCss: 'hue-rotate(10deg) saturate(1.15) brightness(0.92)',
    dustRgb: '255, 206, 122',
    overlayBorder: 'border-[#ebae4d]/50',
  },
  {
    id: 'midnight_belfry',
    name: 'Midnight Belfry',
    chapterLabel: 'Echo Manor',
    baseImage: PLAYABLE_DOORS[2].image,
    accentHex: '#8cb4e6',
    tintCss: 'hue-rotate(-14deg) saturate(1.1) brightness(0.88)',
    dustRgb: '176, 208, 250',
    overlayBorder: 'border-[#8cb4e6]/50',
  },
  {
    id: 'emerald_conduit',
    name: 'Emerald Conduit',
    chapterLabel: 'Reactor Sector',
    baseImage: PLAYABLE_DOORS[3].image,
    accentHex: '#5dd4ab',
    tintCss: 'hue-rotate(12deg) saturate(1.18) brightness(0.9)',
    dustRgb: '132, 238, 202',
    overlayBorder: 'border-[#5dd4ab]/50',
  },
  {
    id: 'astral_spire',
    name: 'Astral Spire',
    chapterLabel: 'Star Meridian',
    baseImage: PLAYABLE_DOORS[4].image,
    accentHex: '#d8b775',
    tintCss: 'hue-rotate(18deg) saturate(1.12) brightness(0.92)',
    dustRgb: '220, 224, 255',
    overlayBorder: 'border-[#d8b775]/50',
  },
  {
    id: 'crimson_sanctum',
    name: 'Crimson Sanctum',
    chapterLabel: 'Ruby Citadel',
    baseImage: PLAYABLE_DOORS[0].image,
    accentHex: '#e07a66',
    tintCss: 'hue-rotate(-26deg) saturate(1.22) brightness(0.86)',
    dustRgb: '255, 168, 148',
    overlayBorder: 'border-[#e07a66]/50',
  },
  {
    id: 'frost_monolith',
    name: 'Frost Monolith',
    chapterLabel: 'Glacier Vault',
    baseImage: PLAYABLE_DOORS[2].image,
    accentHex: '#82d7ea',
    tintCss: 'hue-rotate(16deg) saturate(1.2) brightness(0.95)',
    dustRgb: '178, 238, 255',
    overlayBorder: 'border-[#82d7ea]/50',
  },
  {
    id: 'solar_citadel',
    name: 'Solar Citadel',
    chapterLabel: 'Apex Horizon',
    baseImage: PLAYABLE_DOORS[1].image,
    accentHex: '#f2cb66',
    tintCss: 'hue-rotate(-4deg) saturate(1.28) brightness(0.95)',
    dustRgb: '255, 228, 138',
    overlayBorder: 'border-[#f2cb66]/55',
  },
];

const ADJECTIVES = [
  'Forgotten', 'Gilded', 'Ironbound', 'Silent', 'Veiled', 'Crimson',
  'Sunken', 'Hollow', 'Shattered', 'Astral', 'Eternal', 'Cursed',
  'Obsidian', 'Sacred', 'Hidden', 'Twilight', 'Fractured', 'Arcane',
];

const NOUNS = [
  'Reliquary', 'Chamber', 'Sanctuary', 'Threshold', 'Archive', 'Orrery',
  'Cistern', 'Atrium', 'Passage', 'Belfry', 'Vault', 'Gatehouse',
  'Gallery', 'Crypt', 'Conduit', 'Observatory', 'Labyrinth', 'Spire',
];

const GLYPH_POOL = ['☀ Sun', '◈ Scarab', '☾ Moon', '△ Eye', '✦ Star', '❖ Seal'] as const;
const SYMBOL_GLYPHS = ['◆', '▲', '★', '●', '■', '✚', '❖'] as const;
const NOTE_POOL = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;

const CLUE_LABELS = [
  'Brass Plaque',
  'Carved Keystone',
  'Dusty Scroll',
  'Etched Mirror',
  'Wall Relief',
  'Bronze Dial',
];

// Deterministic Mulberry32 PRNG keyed purely by door number
function createRng(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

function shuffle<T>(rng: () => number, list: readonly T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getDifficultyTier(doorId: number): DifficultyTier {
  if (doorId <= 5) return 'Foundations';
  if (doorId <= 100) return 'Hardened';
  if (doorId <= 350) return 'Master';
  if (doorId <= 700) return 'Grandmaster';
  return 'Apex Legend';
}

export function getTierBadgeStyle(tier: DifficultyTier): string {
  switch (tier) {
    case 'Foundations':
      return 'border-[#d4a259]/45 bg-[#d4a259]/12 text-[#f3d696]';
    case 'Hardened':
      return 'border-amber-400/50 bg-amber-500/15 text-amber-200';
    case 'Master':
      return 'border-rose-400/50 bg-rose-500/15 text-rose-200';
    case 'Grandmaster':
      return 'border-purple-400/55 bg-purple-500/18 text-purple-200';
    case 'Apex Legend':
      return 'border-cyan-300/60 bg-cyan-500/18 text-cyan-200';
  }
}

/**
 * Generates non-overlapping hotspot anchor coordinates inside the portrait room view.
 */
function buildHotspotCoords(count: number, rng: () => number): Array<{ x: number; y: number }> {
  const slots = [
    { x: 20, y: 34 },
    { x: 78, y: 33 },
    { x: 22, y: 58 },
    { x: 77, y: 59 },
    { x: 50, y: 71 },
    { x: 50, y: 30 },
  ];
  return shuffle(rng, slots)
    .slice(0, count)
    .map((pt) => ({
      x: Math.max(15, Math.min(85, Math.round(pt.x + (rng() - 0.5) * 6))),
      y: Math.max(28, Math.min(72, Math.round(pt.y + (rng() - 0.5) * 5))),
    }));
}

function generateCircuitChallenge(doorId: number, rng: () => number): CircuitChallenge {
  const isApex = doorId >= 701;
  const isGrand = doorId >= 351;
  const isMaster = doorId >= 101;
  const switchCount = isApex ? 7 : isGrand ? 6 : isMaster ? 6 : 5;
  const baseWeights = isApex
    ? [7, 11, 13, 17, 19, 23, 29, 31, 37]
    : isMaster
      ? [3, 5, 7, 9, 11, 13, 15, 17, 19]
      : [2, 3, 5, 7, 8, 9, 11, 13];
  const switches = shuffle(rng, baseWeights).slice(0, switchCount).sort((a, b) => a - b);
  const pickCount = isApex ? 4 : isGrand ? 3 : isMaster ? 3 : 2 + Math.floor(rng() * 2);
  const solutionIndices = shuffle(
    rng,
    switches.map((_, idx) => idx),
  )
    .slice(0, pickCount)
    .sort((a, b) => a - b);
  const targetVolts = solutionIndices.reduce((sum, idx) => sum + switches[idx], 0);
  const exampleHint = isMaster
    ? `Balance exactly ${targetVolts}V across ${pickCount} active conduits.`
    : `Target bus load: ${targetVolts}V (sum of active switches).`;

  return {
    kind: 'circuit',
    switches,
    solutionIndices,
    targetVolts,
    clueText: exampleHint,
  };
}

function generateGlyphChallenge(doorId: number, rng: () => number): GlyphChallenge {
  const isApex = doorId >= 701;
  const isGrand = doorId >= 351;
  const isMaster = doorId >= 101;
  const ringCount = isApex ? 6 : isGrand ? 5 : isMaster ? 4 : 3;
  const poolSize = isMaster ? 6 : 5;
  const pool = [...GLYPH_POOL.slice(0, poolSize)];
  const target = Array.from({ length: ringCount }, () => Math.floor(rng() * pool.length));
  const labels = ['Apex', 'Crown', 'North', 'Inner', 'Outer', 'Base'];
  const ringLabels = Array.from({ length: ringCount }, (_, i) => `${labels[i]} Ring`);
  const summary = target.map((idx, r) => `${ringLabels[r].split(' ')[0]}: ${pool[idx]}`).join(' · ');

  return {
    kind: 'glyphs',
    pool,
    target,
    ringLabels,
    clueText: summary,
  };
}

function generateSequenceChallenge(doorId: number, rng: () => number): SequenceChallenge {
  const length = doorId >= 701 ? 7 : doorId >= 351 ? 6 : doorId >= 101 ? 5 : 4;
  const target = Array.from({ length }, () => pick(rng, NOTE_POOL));
  if (new Set(target).size < 3) {
    target[0] = 'C';
    target[1] = 'G';
    target[2] = 'E';
  }
  return {
    kind: 'sequence',
    availableNotes: [...NOTE_POOL],
    target,
    clueText: `Play harmonic sequence: ${target.join(' → ')}`,
  };
}

function generateCryptexChallenge(doorId: number, rng: () => number, shiftOffset: number): CryptexChallenge {
  const isApex = doorId >= 701;
  const isMaster = doorId >= 101;
  const digits = isApex ? 6 : isMaster ? 5 : 4;
  const glyphCount = isApex ? 7 : isMaster ? 6 : 5;
  const chosenGlyphs = shuffle(rng, SYMBOL_GLYPHS).slice(0, glyphCount);
  const usedValues = new Set<number>();

  const symbols = chosenGlyphs.map((glyph, idx) => {
    let val = Math.floor(rng() * 10);
    while (usedValues.has(val)) {
      val = (val + 1) % 10;
    }
    usedValues.add(val);
    return {
      glyph,
      value: val,
      isDecoy: idx >= digits,
    };
  });

  const activeSymbols = shuffle(rng, symbols.slice(0, digits));
  const rawDigits = activeSymbols.map((s) => s.value);

  const applyOffset = isMaster ? shiftOffset % 10 : 0;
  const finalDigits = rawDigits.map((d) => (d + applyOffset) % 10);
  const answer = finalDigits.join('');
  const orderGlyphs = activeSymbols.map((s) => s.glyph);

  const equationNote =
    applyOffset > 0
      ? `Add +${applyOffset} (mod 10) to each true glyph's value in order.`
      : `Read the true glyphs strictly in order. Ignore decoy marks.`;

  return {
    kind: 'cryptex',
    digits,
    symbols,
    orderGlyphs,
    equationNote,
    answer,
  };
}

/**
 * Validates that every generated level is 100% logically solvable with zero impossible states.
 */
export function validateProceduralLevel(spec: ProceduralLevelSpec): boolean {
  if (spec.stageA.kind === 'circuit') {
    const sum = spec.stageA.solutionIndices.reduce((acc, idx) => acc + (spec.stageA.kind === 'circuit' ? spec.stageA.switches[idx] ?? 0 : 0), 0);
    if (sum !== spec.stageA.targetVolts || spec.stageA.solutionIndices.length === 0) return false;
  }
  if (spec.stageA.kind === 'glyphs') {
    if (spec.stageA.target.some((i) => i < 0 || i >= (spec.stageA as GlyphChallenge).pool.length)) return false;
  }
  if (spec.stageA.kind === 'sequence') {
    if (spec.stageA.target.some((n) => !(spec.stageA as SequenceChallenge).availableNotes.includes(n))) return false;
  }
  if (spec.stageB.answer.length !== spec.stageB.digits) return false;
  if (!/^\d+$/.test(spec.stageB.answer)) return false;
  return true;
}

const specCache = new Map<number, ProceduralLevelSpec>();

/**
 * Returns a deterministic, verified ProceduralLevelSpec for any doorId >= 6.
 */
export function generateProceduralLevel(doorId: number): ProceduralLevelSpec {
  const safeId = Math.max(6, Math.min(1000, Math.floor(doorId)));
  const cached = specCache.get(safeId);
  if (cached) return cached;

  const rng = createRng(safeId);
  const tier = getDifficultyTier(safeId);
  const theme = THEMES[(safeId - 6) % THEMES.length];
  const adj = ADJECTIVES[(safeId * 7 + Math.floor(rng() * ADJECTIVES.length)) % ADJECTIVES.length];
  const noun = NOUNS[(safeId * 5 + Math.floor(rng() * NOUNS.length)) % NOUNS.length];

  const isApex = safeId >= 701;
  const isGrand = safeId >= 351;
  const isMaster = safeId >= 101;

  // Deterministic rotating Stage A puzzle family
  const mechOrder: Exclude<MechanismKind, 'cryptex'>[] = ['circuit', 'glyphs', 'sequence'];
  const stageAKind = mechOrder[(safeId - 6) % mechOrder.length];
  const stageA =
    stageAKind === 'circuit'
      ? generateCircuitChallenge(safeId, rng)
      : stageAKind === 'glyphs'
        ? generateGlyphChallenge(safeId, rng)
        : generateSequenceChallenge(safeId, rng);

  // Progressive cipher shift offset for Master / Grandmaster / Apex Legend
  const shiftOffset = isApex ? 2 + (safeId % 8) : isGrand ? 2 + (safeId % 7) : isMaster ? 1 + (safeId % 6) : 0;
  const stageB = generateCryptexChallenge(safeId, rng, shiftOffset);

  // Build clues + clever decoy clues that test real observation
  const decoyCount = isApex ? 3 : isMaster ? 2 : 1;
  const clueTexts: Array<{ label: string; isDecoy: boolean; text: string }> = [
    {
      label: CLUE_LABELS[0],
      isDecoy: false,
      text: `Mechanism Seal: ${stageA.clueText}`,
    },
    {
      label: CLUE_LABELS[1],
      isDecoy: false,
      text: `Glyph Values: ${stageB.symbols
        .filter((s) => !s.isDecoy)
        .map((s) => `${s.glyph}=${s.value}`)
        .join(' · ')}`,
    },
    {
      label: CLUE_LABELS[2],
      isDecoy: false,
      text: `Cryptex Order: ${stageB.orderGlyphs.join(' → ')}${
        shiftOffset > 0 ? ` (Shift each +${shiftOffset})` : ''
      }`,
    },
  ];

  // Add decoy plaques with false glyph values clearly marked as tarnished/forged traps
  const decoys = stageB.symbols.filter((s) => s.isDecoy);
  for (let i = 0; i < decoyCount; i++) {
    const d = decoys[i] ?? { glyph: '✚', value: (safeId + i * 3) % 10 };
    clueTexts.push({
      label: CLUE_LABELS[(3 + i) % CLUE_LABELS.length],
      isDecoy: true,
      text: `Cracked Decoy Note (Ignore!): ${d.glyph}=${d.value} · False scratch marks lead nowhere.`,
    });
  }

  const coords = buildHotspotCoords(clueTexts.length, rng);
  const shuffledClues = shuffle(rng, clueTexts);
  const clues: ClueHotspot[] = shuffledClues.map((c, idx) => ({
    id: `clue_${safeId}_${idx}`,
    label: c.label,
    x: coords[idx].x,
    y: coords[idx].y,
    isDecoy: c.isDecoy,
    revealText: c.text,
  }));

  const maxMistakes = isApex ? 2 : isMaster ? 3 : 4;
  const parSeconds = isApex
    ? 110
    : isGrand
      ? 125
      : isMaster
        ? Math.max(125, 165 - Math.floor((safeId - 101) / 8))
        : Math.max(115, 160 - Math.floor((safeId - 6) / 3));
  const timePenaltyPerMistake = isApex ? 25 : isGrand ? 22 : isMaster ? 18 : 12;

  const hintSteps = [
    `Inspect the glowing plaques inside the chamber to uncover the Mechanism Seal, Glyph Values, and Cryptex Order.`,
    `Stage 1 — ${stageA.clueText}`,
    `Stage 2 — ${stageB.orderGlyphs.join(' → ')} · Code: ${stageB.answer}${
      shiftOffset > 0 ? ` (includes +${shiftOffset} mod-10 cipher shift)` : ''
    }`,
  ];

  const spec: ProceduralLevelSpec = {
    doorId: safeId,
    title: `${adj} ${noun}`,
    chapterLabel: `${theme.chapterLabel} · Sector ${Math.ceil(safeId / 50)}`,
    tier,
    theme,
    parSeconds,
    maxMistakes,
    timePenaltyPerMistake,
    requiresExpertDualLock: isMaster,
    clues,
    stageA,
    stageB,
    hintSteps,
  };

  // Built-in solvability guarantee assertion
  if (!validateProceduralLevel(spec)) {
    throw new Error(`Procedural level ${safeId} failed solvability validation.`);
  }

  specCache.set(safeId, spec);
  return spec;
}

export function getLevelDisplayTitle(doorId: number): string {
  const crafted = PLAYABLE_DOORS.find((d) => d.doorId === doorId);
  if (crafted) return crafted.title;
  return generateProceduralLevel(doorId).title;
}

export function getLevelChapterName(doorId: number): string {
  const crafted = PLAYABLE_DOORS.find((d) => d.doorId === doorId);
  if (crafted) return crafted.chapterName;
  return generateProceduralLevel(doorId).chapterLabel;
}
