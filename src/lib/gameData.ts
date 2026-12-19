export type Difficulty = 'Normal' | 'Mystery Master';

export interface PlayableDoorMeta {
  doorId: number;
  chapterId: number;
  title: string;
  chapterName: string;
  subtitle: string;
  image: string;
  puzzleType: string;
  parSeconds: number;
}

export interface ChapterMeta {
  id: number;
  name: string;
  range: [number, number];
  summary: string;
  playableDoorId: number;
  accent: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export interface SaveState {
  unlocked_level: number;
  hints_remaining: number;
  level_stars: Record<string, number>;
  best_times: Record<string, number>;
  achievements: string[];
  music_volume: number;
  sfx_volume: number;
  difficulty: Difficulty;
  show_clue_glints: boolean;
}

export const SAVE_STORAGE_KEY = 'mystery_100_save_v2';

export const DEFAULT_SAVE: SaveState = {
  unlocked_level: 1,
  hints_remaining: 5,
  level_stars: {},
  best_times: {},
  achievements: [],
  music_volume: 0.72,
  sfx_volume: 0.92,
  difficulty: 'Normal',
  show_clue_glints: true,
};

export const MENU_ART = '/src/assets/images/auth_key_art_1797675462439.jpg';
export const CRYPTEX_ART = '/src/assets/images/item_cryptex_brass_1797675460766.jpg';

export const CHAPTERS: ChapterMeta[] = [
  {
    id: 1,
    name: 'Mystery House',
    range: [1, 20],
    summary: 'Locked studies, hidden fireplaces, stitched portraits, and brass cryptex mechanisms.',
    playableDoorId: 1,
    accent: '#d4a259',
  },
  {
    id: 2,
    name: 'Ancient Temple',
    range: [21, 40],
    summary: 'Sun prisms, stone braziers, carved hieroglyphs, and rotating bronze glyph portals.',
    playableDoorId: 2,
    accent: '#e0a958',
  },
  {
    id: 3,
    name: 'Haunted Mansion',
    range: [41, 60],
    summary: 'Midnight grandfather clocks, mirrored ciphers, and playable piano melody locks.',
    playableDoorId: 3,
    accent: '#9db3cf',
  },
  {
    id: 4,
    name: 'Secret Laboratory',
    range: [61, 80],
    summary: 'Circuit breakers, glowing reagent formulas, fuses, and pressurized blast doors.',
    playableDoorId: 4,
    accent: '#6cc4a8',
  },
  {
    id: 5,
    name: 'The Final Mystery',
    range: [81, 100],
    summary: 'Celestial telescopes, spinning brass orreries, star maps, and the grand sanctuary.',
    playableDoorId: 5,
    accent: '#d8b775',
  },
];

export const PLAYABLE_DOORS: PlayableDoorMeta[] = [
  {
    doorId: 1,
    chapterId: 1,
    title: 'Silent Study',
    chapterName: 'Mystery House',
    subtitle: 'Craft flame, reveal soot brick numbers, slice the portrait, and unlock the brass cryptex.',
    image: '/src/assets/images/level01_study_room_1797675461374.jpg',
    puzzleType: 'Crafting + Cryptex Code',
    parSeconds: 120,
  },
  {
    doorId: 2,
    chapterId: 2,
    title: 'Sun Sanctum',
    chapterName: 'Ancient Temple',
    subtitle: 'Gather the sun prism and bronze flint to align all three temple glyph rings.',
    image: '/src/assets/images/door02_ancient_temple_1797675931880.jpg',
    puzzleType: 'Prism Light + Glyph Rings',
    parSeconds: 110,
  },
  {
    doorId: 3,
    chapterId: 3,
    title: 'Midnight Foyer',
    chapterName: 'Haunted Mansion',
    subtitle: 'Unlock the upright piano and play the four-note reflection melody to free the silver key.',
    image: '/src/assets/images/door03_haunted_foyer_1797675933902.jpg',
    puzzleType: 'Mirror Clue + Piano Melody',
    parSeconds: 115,
  },
  {
    doorId: 4,
    chapterId: 4,
    title: 'Vault Sector B',
    chapterName: 'Secret Laboratory',
    subtitle: 'Restore the breaker fuse, balance 12V across switches, and decode the glowing reagents.',
    image: '/src/assets/images/door04_secret_lab_1797675934736.jpg',
    puzzleType: 'Circuit Math + Keypad',
    parSeconds: 125,
  },
  {
    doorId: 5,
    chapterId: 5,
    title: 'Star Observatory',
    chapterName: 'The Final Mystery',
    subtitle: 'Turn the brass orrery, inspect the telescope star chart, and align the gilded dial.',
    image: '/src/assets/images/door05_final_observatory_1797675936117.jpg',
    puzzleType: 'Compass + Celestial Dial',
    parSeconds: 130,
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_escape', title: 'First Escape', description: 'Unlock your very first mystery door.' },
  { id: 'master_crafter', title: 'Master Crafter', description: 'Combine Dry Match and Flint Stone into a Lit Flame.' },
  { id: 'sharp_eye', title: 'Sharp Eye', description: 'Solve any playable door without using a single hint.' },
  { id: 'speed_solver', title: 'Speed Solver', description: 'Escape a door in under 75 seconds.' },
  { id: 'temple_seeker', title: 'Temple Seeker', description: 'Open the Sun Sanctum stone portal.' },
  { id: 'virtuoso', title: 'Midnight Virtuoso', description: 'Play the haunted foyer melody correctly.' },
  { id: 'circuit_pro', title: 'High Voltage', description: 'Balance the secret lab breaker to exactly 12V.' },
  { id: 'all_chapters', title: 'Five Realms Cleared', description: 'Complete all 5 handcrafted chapter showcase doors.' },
];

export function loadSaveState(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    return { ...DEFAULT_SAVE, ...parsed };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
