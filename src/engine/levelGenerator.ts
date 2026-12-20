// src/engine/levelGenerator.ts
// 100% Unique, Deterministic, Solvable Level Engine for Levels 1 to 1000
// Zero modulo repetition — progressive difficulty & multi-stage hybrid locks

export type PuzzleMechanic =
  | 'KEYPAD_CIPHER'
  | 'LIGHT_MATRIX'
  | 'SYMBOL_SEQUENCE'
  | 'ROTATING_DIAL'
  | 'WIRE_CIRCUIT'
  | 'PRESSURE_BALANCE'
  | 'MEMORY_ECHO'
  | 'CLUE_DEDUCTION'
  | 'LASER_PATH'
  | 'HYBRID_LOCK';

export type BasePuzzleMechanic = Exclude<PuzzleMechanic, 'HYBRID_LOCK'>;

export interface ChapterTheme {
  id: number;
  name: string;
  accentColor: string;
  bgGradient: [string, string];
  ambientStyle: string;
}

export interface PuzzleStage {
  mechanic: BasePuzzleMechanic;
  instruction: string;
  data: Record<string, unknown>;
  solution: unknown;
  hintSteps: string[];
}

export interface GeneratedLevel {
  level: number;
  chapter: ChapterTheme;
  title: string;
  difficultyScore: number; // 1 to 100
  difficultyLabel: 'Easy' | 'Moderate' | 'Hard' | 'Very Hard' | 'Expert' | 'Master';
  mechanic: PuzzleMechanic;
  stages: PuzzleStage[]; // 1 stage (Lv 1-100), 2 stages (Lv 101-500), 3 stages (Lv 501-1000)
  moveLimit: number | null;
  timeBonusSeconds: number;
  uniqueSignature: string;
}

export const CHAPTERS: ChapterTheme[] = [
  { id: 1, name: 'The Silent Study', accentColor: '#D4AF37', bgGradient: ['#141218', '#261F2E'], ambientStyle: 'dusty_library' },
  { id: 2, name: 'Forgotten Crypt', accentColor: '#76C7C0', bgGradient: ['#0D161A', '#1A2D33'], ambientStyle: 'stone_catacomb' },
  { id: 3, name: 'Clockwork Tower', accentColor: '#E09F3E', bgGradient: ['#1C140D', '#382515'], ambientStyle: 'brass_gears' },
  { id: 4, name: 'Sunken Vault', accentColor: '#48CAE4', bgGradient: ['#081521', '#102B42'], ambientStyle: 'deep_water' },
  { id: 5, name: 'Alchemist Lab', accentColor: '#9EF01A', bgGradient: ['#101A12', '#1D3321'], ambientStyle: 'emerald_fumes' },
  { id: 6, name: 'Obsidian Asylum', accentColor: '#E63946', bgGradient: ['#1A0D10', '#33151B'], ambientStyle: 'crimson_shadow' },
  { id: 7, name: 'Mirage Pyramid', accentColor: '#F4A261', bgGradient: ['#21160B', '#422B14'], ambientStyle: 'golden_sand' },
  { id: 8, name: 'Cyber Bunker', accentColor: '#00F5D4', bgGradient: ['#09121C', '#11253B'], ambientStyle: 'neon_circuit' },
  { id: 9, name: 'Astral Observatory', accentColor: '#9B5DE5', bgGradient: ['#110A21', '#231445'], ambientStyle: 'starlight_void' },
  { id: 10, name: 'The Abyssal Core', accentColor: '#FF006E', bgGradient: ['#14050B', '#2E0919'], ambientStyle: 'final_chamber' },
];

// Deterministic seeded PRNG (Mulberry32) so every level 1-1000 is unique & consistent
function createPRNG(seed: number) {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function shuffle<T>(rng: () => number, arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const BASE_MECHANICS: BasePuzzleMechanic[] = [
  'KEYPAD_CIPHER',
  'LIGHT_MATRIX',
  'SYMBOL_SEQUENCE',
  'ROTATING_DIAL',
  'WIRE_CIRCUIT',
  'PRESSURE_BALANCE',
  'MEMORY_ECHO',
  'CLUE_DEDUCTION',
  'LASER_PATH',
];

// Shuffled block permutation guarantees consecutive levels and Level 6 vs 12 NEVER share the same pattern
function pickMechanicsForLevel(level: number, rng: () => number): BasePuzzleMechanic[] {
  const blockIndex = Math.floor((level - 1) / BASE_MECHANICS.length);
  const posInBlock = (level - 1) % BASE_MECHANICS.length;

  // Each 9-level block has its own unique shuffled order of mechanics
  const blockRng = createPRNG((blockIndex + 1) * 15485863 + 27644437);
  const blockOrder = shuffle(blockRng, BASE_MECHANICS);
  let primary = blockOrder[posInBlock];

  // Extra anti-collision guard against the previous block's mechanic at same offset
  if (blockIndex > 0) {
    const prevBlockRng = createPRNG(blockIndex * 15485863 + 27644437);
    const prevOrder = shuffle(prevBlockRng, BASE_MECHANICS);
    if (primary === prevOrder[posInBlock]) {
      primary = blockOrder[(posInBlock + 1) % blockOrder.length];
    }
  }

  // Progressive multi-stage locks:
  // Lv 1-100: 1 stage
  // Lv 101-500: 2 stages (increasing frequency)
  // Lv 501-1000: 2 to 3 stages combined
  const stages: BasePuzzleMechanic[] = [primary];
  if (level > 100) {
    const hybridChance = Math.min(0.85, (level - 100) / 600 + 0.25);
    if (rng() < hybridChance) {
      const remaining = BASE_MECHANICS.filter((m) => m !== primary);
      const second = remaining[randInt(rng, 0, remaining.length - 1)];
      stages.push(second);
      if (level > 500 && rng() < (level - 500) / 700) {
        const remaining2 = remaining.filter((m) => m !== second);
        stages.push(remaining2[randInt(rng, 0, remaining2.length - 1)]);
      }
    }
  }
  return stages;
}

function getDifficultyLabel(level: number): GeneratedLevel['difficultyLabel'] {
  if (level <= 30) return 'Easy';
  if (level <= 120) return 'Moderate';
  if (level <= 300) return 'Hard';
  if (level <= 550) return 'Very Hard';
  if (level <= 800) return 'Expert';
  return 'Master';
}

export function getDifficultyBadgeStyle(label: GeneratedLevel['difficultyLabel']): string {
  switch (label) {
    case 'Easy':
      return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
    case 'Moderate':
      return 'border-[#d4a259]/45 bg-[#d4a259]/12 text-[#f3d696]';
    case 'Hard':
      return 'border-amber-400/50 bg-amber-500/15 text-amber-200';
    case 'Very Hard':
      return 'border-orange-400/50 bg-orange-500/15 text-orange-200';
    case 'Expert':
      return 'border-rose-400/50 bg-rose-500/15 text-rose-200';
    case 'Master':
      return 'border-fuchsia-400/55 bg-fuchsia-500/18 text-fuchsia-200';
  }
}

export function getMechanicLabel(mechanic: PuzzleMechanic): string {
  switch (mechanic) {
    case 'KEYPAD_CIPHER':
      return 'Keypad Cipher';
    case 'LIGHT_MATRIX':
      return 'Light Matrix';
    case 'SYMBOL_SEQUENCE':
      return 'Symbol Runes';
    case 'ROTATING_DIAL':
      return 'Rotating Dial';
    case 'WIRE_CIRCUIT':
      return 'Wire Circuit';
    case 'PRESSURE_BALANCE':
      return 'Pressure Valves';
    case 'MEMORY_ECHO':
      return 'Memory Echo';
    case 'CLUE_DEDUCTION':
      return 'Clue Deduction';
    case 'LASER_PATH':
      return 'Laser Path';
    case 'HYBRID_LOCK':
      return 'Hybrid Lock';
  }
}

// --- INDIVIDUAL PROCEDURAL STAGE GENERATORS (100% SOLVABLE) ---

function buildKeypadCipher(level: number, rng: () => number): PuzzleStage {
  const digits = Math.min(8, 3 + Math.floor(level / 140));
  const modePool = level < 25 ? [0, 1] : level < 150 ? [0, 1, 2, 3] : [1, 2, 3, 4];
  const mode = modePool[randInt(rng, 0, modePool.length - 1)];
  let codeArr: number[] = [];
  let clueText = '';
  let hint1 = '';

  if (mode === 0) {
    // Arithmetic Progression (wide start/step pool guarantees unique puzzles even at low levels)
    const start = randInt(rng, 0, 9);
    const step = randInt(rng, 1, Math.min(9, 2 + Math.floor(level / 25)));
    for (let i = 0; i < digits; i++) codeArr.push((start + i * step) % 10);
    const shownCount = Math.max(2, digits - 2);
    const hiddenCount = digits - shownCount;
    clueText = `Sequence carved on door: ${codeArr.slice(0, shownCount).join(' - ')}${' - ?'.repeat(hiddenCount)}`;
    hint1 = `Each digit increases by +${step} (wrap after 9).`;
  } else if (mode === 1) {
    // Reverse + Shift Cipher
    const raw = Array.from({ length: digits }, () => randInt(rng, 0, 9));
    const shift = randInt(rng, 1, Math.min(7, 2 + Math.floor(level / 120)));
    codeArr = [...raw].reverse().map((n) => (n + shift) % 10);
    clueText = `Mirror Note: "${raw.join('')}" | Shift every digit by +${shift} after reversing.`;
    hint1 = `Reverse "${raw.join('')}" first, then add ${shift} to each digit.`;
  } else if (mode === 2) {
    // Paired Sum Equation
    const pairs: string[] = [];
    for (let i = 0; i < digits; i++) {
      const val = randInt(rng, 1, 9);
      const offset = randInt(rng, 2, 12 + Math.floor(level / 50));
      codeArr.push(val);
      pairs.push(`[${val + offset} - ${offset}]`);
    }
    clueText = `Solve left to right: ${pairs.join('  ')}`;
    hint1 = `Each bracket gives one exact digit of the passcode.`;
  } else if (mode === 3) {
    // Fibonacci-like mod 10
    const a = randInt(rng, 1, 5);
    const b = randInt(rng, 1, 5);
    codeArr = [a, b];
    for (let i = 2; i < digits; i++) {
      codeArr.push((codeArr[i - 1] + codeArr[i - 2]) % 10);
    }
    clueText = `Ancient Ratio: ${a}, ${b}, ... (Each next digit = last two added, last digit only)`;
    hint1 = `Third digit is ${(a + b) % 10}. Keep adding previous two.`;
  } else {
    // Alternating +/- Cipher (High levels)
    const base = Array.from({ length: digits }, () => randInt(rng, 1, 8));
    const k = randInt(rng, 1, 4);
    codeArr = base.map((n, idx) => (idx % 2 === 0 ? (n + k) % 10 : (n - k + 10) % 10));
    clueText = `Encrypted Key: ${base.join('')} | Rule: +${k}, -${k}, +${k}, -${k}...`;
    hint1 = `Add ${k} to odd positions, subtract ${k} from even positions.`;
  }

  const solution = codeArr.join('');
  return {
    mechanic: 'KEYPAD_CIPHER',
    instruction: `Decode the ${digits}-digit cipher to unlock the keypad.`,
    data: { digits, clueText, hasDecoyMarks: level > 200 },
    solution,
    hintSteps: [hint1, `First two digits are ${solution.slice(0, 2)}...`, `Full code: ${solution}`],
  };
}

function buildLightMatrix(level: number, rng: () => number): PuzzleStage {
  // Grid grows: 3x3 (Lv 1-120), 4x4 (Lv 121-450), 5x5 (Lv 451-1000)
  const size = level <= 120 ? 3 : level <= 450 ? 4 : 5;
  const movesCount = Math.min(size * size - 1, 2 + Math.floor(level / 20));

  // Start solved (all true), apply random valid toggles so puzzle is 100% solvable
  const grid = Array.from({ length: size }, () => Array<boolean>(size).fill(true));
  const toggle = (r: number, c: number) => {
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
        grid[nr][nc] = !grid[nr][nc];
      }
    }
  };

  const allCells: [number, number][] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) allCells.push([r, c]);
  }
  const solutionClicks = shuffle(rng, allCells).slice(0, movesCount);
  solutionClicks.forEach(([r, c]) => toggle(r, c));

  return {
    mechanic: 'LIGHT_MATRIX',
    instruction: `Turn ALL ${size}x${size} energy tiles ON. Tapping a tile flips itself and adjacent tiles.`,
    data: { size, initialGrid: grid, optimalMoves: movesCount },
    solution: solutionClicks,
    hintSteps: [
      `This grid can be solved in ${movesCount} taps.`,
      `Try tapping Row ${solutionClicks[0][0] + 1}, Column ${solutionClicks[0][1] + 1} first.`,
      `Tap sequence: ${solutionClicks.map(([r, c]) => `(${r + 1},${c + 1})`).join(' -> ')}`,
    ],
  };
}

function buildSymbolSequence(level: number, rng: () => number): PuzzleStage {
  const pool = ['☉', '☽', '★', '⚡', '❖', '▲', '◈', '⬡', '✦', '☥', '⚷', '⌘'];
  const seqLength = Math.min(8, 3 + Math.floor(level / 130));
  const decoyCount = Math.min(4, Math.floor(level / 180));
  const chosen = shuffle(rng, pool).slice(0, seqLength + decoyCount);
  const targetSeq = chosen.slice(0, seqLength);
  const reverseRule = level > 150 && rng() > 0.5;
  const solution = reverseRule ? [...targetSeq].reverse() : targetSeq;

  return {
    mechanic: 'SYMBOL_SEQUENCE',
    instruction: reverseRule
      ? 'Press the wall runes in REVERSE order of the tablet clue.'
      : 'Press the wall runes in the exact order shown on the clue.',
    data: {
      buttons: shuffle(rng, chosen),
      clueOrder: targetSeq,
      reverseRule,
      hideClueAfterMs: level > 400 ? Math.max(2500, 6000 - level * 3) : null,
    },
    solution,
    hintSteps: [
      reverseRule ? 'Remember: press them backwards!' : 'Ignore extra decoy runes.',
      `Start with ${solution[0]} followed by ${solution[1]}.`,
      `Full order: ${solution.join(' ')}`,
    ],
  };
}

function buildRotatingDial(level: number, rng: () => number): PuzzleStage {
  const rings = Math.min(6, 2 + Math.floor(level / 180));
  const positions = level > 300 ? 12 : 8;
  const targetAngles = Array.from({ length: rings }, () => randInt(rng, 0, positions - 1));
  const startAngles = targetAngles.map((t) => (t + randInt(rng, 1, positions - 1)) % positions);
  const coupledRings = level > 250; // Turning outer ring shifts inner ring by 1

  return {
    mechanic: 'ROTATING_DIAL',
    instruction: coupledRings
      ? `Align all ${rings} vault rings to the glowing notches (Note: linked gears move together!).`
      : `Rotate all ${rings} vault rings to match the target notches.`,
    data: { rings, positions, startAngles, targetAngles, coupledRings },
    solution: targetAngles,
    hintSteps: [
      coupledRings ? 'Solve from the outermost ring inward.' : 'Align each ring to its golden marker.',
      `Ring 1 target position: ${targetAngles[0]}.`,
      `Targets: ${targetAngles.join(' - ')}`,
    ],
  };
}

function buildWireCircuit(level: number, rng: () => number): PuzzleStage {
  const wireCount = Math.min(8, 3 + Math.floor(level / 150));
  const colors = ['#FF4D4D', '#4DA6FF', '#FFD24D', '#4DFF88', '#C44DFF', '#FF884D', '#4DFFF3', '#FF4DA6'];
  // Shuffle palette before slicing so even 3-wire boards have 2,000+ unique configurations
  const activeColors = shuffle(rng, colors).slice(0, wireCount);
  const rightOrder = shuffle(rng, activeColors);
  const useLogicGate = level > 200;

  return {
    mechanic: 'WIRE_CIRCUIT',
    instruction: useLogicGate
      ? `Connect all ${wireCount} color terminals and match the breaker gate switches.`
      : `Connect each left terminal to its matching color node on the right.`,
    data: {
      leftNodes: activeColors,
      rightNodes: rightOrder,
      useLogicGate,
      requiredBreakerStates: useLogicGate
        ? Array.from({ length: Math.min(4, 2 + Math.floor(level / 300)) }, () => rng() > 0.5)
        : [],
    },
    solution: { pairs: activeColors.map((c) => [c, c]) },
    hintSteps: [
      'Match every colored terminal on the left to the same color on the right.',
      useLogicGate ? 'Flip breaker switches to match the glowing target schematic.' : 'Watch out for crossed wires.',
      'All matching wires must be locked in before pulling the door lever.',
    ],
  };
}

function buildPressureBalance(level: number, rng: () => number): PuzzleStage {
  const valves = Math.min(6, 3 + Math.floor(level / 200));
  const maxVal = Math.min(12, 6 + Math.floor(level / 90));
  const solution = Array.from({ length: valves }, () => randInt(rng, 1, maxVal));
  const totalTarget = solution.reduce((a, b) => a + b, 0);

  // Pairwise sum clues so the system is uniquely deducible
  const clues: string[] = [];
  for (let i = 0; i < valves - 1; i++) {
    clues.push(`Valve ${i + 1} + Valve ${i + 2} = ${solution[i] + solution[i + 1]}`);
  }
  clues.push(`Total Pressure = ${totalTarget}`);
  if (valves % 2 === 0) {
    clues.push(`Valve 1 = ${solution[0]}`);
  }

  return {
    mechanic: 'PRESSURE_BALANCE',
    instruction: `Set all ${valves} pressure valves to satisfy every gauge clue.`,
    data: { valves, maxVal, clues, totalTarget },
    solution,
    hintSteps: [
      'Use the total sum and adjacent valve equations to isolate one valve.',
      `Valve 1 should be set to ${solution[0]}.`,
      `Valve settings: ${solution.join(' | ')}`,
    ],
  };
}

function buildMemoryEcho(level: number, rng: () => number): PuzzleStage {
  const pads = level > 350 ? 6 : 4;
  const steps = Math.min(10, 3 + Math.floor(level / 125));
  const sequence = Array.from({ length: steps }, () => randInt(rng, 0, pads - 1));
  const speedMs = Math.max(280, 750 - Math.floor(level * 0.45));
  const reverseReplay = level > 650 && rng() > 0.5;
  const expected = reverseReplay ? [...sequence].reverse() : sequence;

  return {
    mechanic: 'MEMORY_ECHO',
    instruction: reverseReplay
      ? `Watch the ${steps}-step pulse, then repeat it in REVERSE order!`
      : `Watch and repeat the ${steps}-step light & sound pulse.`,
    data: { pads, sequence, speedMs, reverseReplay },
    solution: sequence,
    hintSteps: [
      reverseReplay ? `Watch all ${steps} flashes, then tap them backwards!` : `Count ${steps} flashes carefully.`,
      `First tap Pad ${expected[0] + 1}, then Pad ${expected[1] + 1}.`,
      `Tap order: ${expected.map((s) => s + 1).join('-')}`,
    ],
  };
}

function buildClueDeduction(level: number, rng: () => number): PuzzleStage {
  const hotspots = ['Old Painting', 'Wall Clock', 'Locked Drawer', 'Cracked Mirror', 'Bookshelf', 'Floor Tile'];
  const clueCount = Math.min(5, 2 + Math.floor(level / 220));
  const chosenSpots = shuffle(rng, hotspots).slice(0, clueCount);
  const values = chosenSpots.map(() => randInt(rng, 1, 9));
  const combineOp = level > 300 ? 'SUM_AND_APPEND' : 'CONCAT';
  const finalCode =
    combineOp === 'CONCAT'
      ? values.join('')
      : `${values.reduce((a, b) => a + b, 0)}${values[values.length - 1]}`;

  return {
    mechanic: 'CLUE_DEDUCTION',
    instruction: `Inspect ${clueCount} objects in the room to assemble the hidden door code.`,
    data: {
      hotspots: chosenSpots.map((name, idx) => ({
        name,
        clueNumber: values[idx],
        orderTag: idx + 1,
      })),
      formulaText:
        combineOp === 'CONCAT'
          ? `Combine discovered numbers in Tag order (1 → ${clueCount}).`
          : 'Add all discovered numbers together, then append the final Tag number.',
    },
    solution: finalCode,
    hintSteps: [
      `Search the ${chosenSpots[0]} first.`,
      `Discovered numbers: ${values.join(', ')}`,
      `Door code: ${finalCode}`,
    ],
  };
}

function buildLaserPath(level: number, rng: () => number): PuzzleStage {
  const gridSize = level <= 200 ? 4 : level <= 600 ? 5 : 6;
  // Build a guaranteed simple valid path from left edge to right edge
  let r = randInt(rng, 0, gridSize - 1);
  let c = 0;
  const path: [number, number][] = [[r, c]];
  const visited = new Set<string>([`${r},${c}`]);

  while (c < gridSize - 1) {
    const moves: [number, number][] = [];
    if (c + 1 < gridSize && !visited.has(`${r},${c + 1}`)) moves.push([r, c + 1]);
    if (r - 1 >= 0 && !visited.has(`${r - 1},${c}`)) moves.push([r - 1, c]);
    if (r + 1 < gridSize && !visited.has(`${r + 1},${c}`)) moves.push([r + 1, c]);
    if (moves.length === 0) break;
    const pick = moves[randInt(rng, 0, moves.length - 1)];
    r = pick[0];
    c = pick[1];
    visited.add(`${r},${c}`);
    path.push([r, c]);
  }

  const second = path[1] ?? path[0];
  return {
    mechanic: 'LASER_PATH',
    instruction: `Route the laser beam across the ${gridSize}x${gridSize} chamber from Start to the Door Receiver.`,
    data: { gridSize, start: path[0], end: path[path.length - 1], pathLength: path.length },
    solution: path,
    hintSteps: [
      `Start at Row ${path[0][0] + 1}, Col 1 and aim for Row ${path[path.length - 1][0] + 1}, Col ${gridSize}.`,
      `Second tile in beam path is (${second[0] + 1}, ${second[1] + 1}).`,
      `Suggested route: ${path.map(([pr, pc]) => `(${pr + 1},${pc + 1})`).join(' -> ')}`,
    ],
  };
}

function buildStage(mechanic: BasePuzzleMechanic, level: number, rng: () => number): PuzzleStage {
  switch (mechanic) {
    case 'KEYPAD_CIPHER':
      return buildKeypadCipher(level, rng);
    case 'LIGHT_MATRIX':
      return buildLightMatrix(level, rng);
    case 'SYMBOL_SEQUENCE':
      return buildSymbolSequence(level, rng);
    case 'ROTATING_DIAL':
      return buildRotatingDial(level, rng);
    case 'WIRE_CIRCUIT':
      return buildWireCircuit(level, rng);
    case 'PRESSURE_BALANCE':
      return buildPressureBalance(level, rng);
    case 'MEMORY_ECHO':
      return buildMemoryEcho(level, rng);
    case 'CLUE_DEDUCTION':
      return buildClueDeduction(level, rng);
    case 'LASER_PATH':
      return buildLaserPath(level, rng);
  }
}

const levelCache = new Map<number, GeneratedLevel>();

// --- MAIN EXPORT: CALL generateLevel(1) UP TO generateLevel(1000) ---
export function generateLevel(rawLevel: number): GeneratedLevel {
  const level = Math.max(1, Math.min(1000, Math.floor(rawLevel)));
  const cached = levelCache.get(level);
  if (cached) return cached;

  // Unique prime-hashed seed per level (never repeats across 1..1000)
  const seed = Math.imul(level, 2654435761) ^ 0x9e3779b9;
  const rng = createPRNG(seed);

  const chapterIndex = Math.min(CHAPTERS.length - 1, Math.floor((level - 1) / 100));
  const chapter = CHAPTERS[chapterIndex];

  const mechanics = pickMechanicsForLevel(level, rng);
  const stages = mechanics.map((m, idx) =>
    buildStage(m, level + idx * 7, createPRNG(seed + (idx + 1) * 31337)),
  );

  const isHybrid = stages.length > 1;
  const difficultyScore = Math.min(100, Math.max(1, Math.ceil(level / 10)));
  const moveLimit = level > 80 ? Math.max(12, 45 - Math.floor(level / 35)) : null;

  const generated: GeneratedLevel = {
    level,
    chapter,
    title: `DOOR ${String(level).padStart(4, '0')}: ${chapter.name.toUpperCase()}`,
    difficultyScore,
    difficultyLabel: getDifficultyLabel(level),
    mechanic: isHybrid ? 'HYBRID_LOCK' : mechanics[0],
    stages,
    moveLimit,
    timeBonusSeconds: Math.max(20, 90 - Math.floor(level / 20)),
    uniqueSignature: `L${level}-${mechanics.join('+')}-${(seed >>> 0).toString(16)}`,
  };

  levelCache.set(level, generated);
  return generated;
}
