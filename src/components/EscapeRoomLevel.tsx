import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  HelpCircle,
  KeyRound,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { CRYPTEX_ART, Difficulty, formatSeconds, PLAYABLE_DOORS, PlayableDoorMeta } from '../lib/gameData';
import { GameItemId, ITEM_META, ItemIcon, PointerHandSvg } from './ItemIcons';

interface HintStep {
  x: number;
  y: number;
  text: string;
}

interface EscapeRoomLevelProps {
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

const TEMPLE_GLYPHS = ['☀ Sun', '◈ Scarab', '☾ Crescent', '△ Eye'] as const;
const PIANO_NOTES = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const LAB_SWITCH_VOLTS = [2, 4, 6, 8] as const;

function DustCanvas({ color = '244, 224, 184' }: { color?: string }) {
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

    const pts = Array.from({ length: 26 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.7 + Math.random() * 1.6,
      vx: 3 + Math.random() * 9,
      vy: -6 + Math.random() * 12,
      a: 0.14 + Math.random() * 0.34,
    }));

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x > w + 6) p.x = -6;
        if (p.y > h + 6) p.y = -6;
        if (p.y < -6) p.y = h + 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${color}, ${p.a})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [color]);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full opacity-75" aria-hidden="true" />;
}

export function EscapeRoomLevel({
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
}: EscapeRoomLevelProps) {
  const meta: PlayableDoorMeta = PLAYABLE_DOORS.find((d) => d.doorId === doorId) ?? PLAYABLE_DOORS[0];

  // Shared core level state
  const [inventory, setInventory] = useState<GameItemId[]>([]);
  const [selectedItem, setSelectedItem] = useState<GameItemId | null>(null);
  const [inspectedItem, setInspectedItem] = useState<GameItemId | null>(null);
  const [message, setMessage] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [earnedStars, setEarnedStars] = useState(3);
  const [shake, setShake] = useState(false);
  const [modalShake, setModalShake] = useState(false);
  const [imgError, setImgError] = useState(false);

  // Hint guide state
  const [activeHint, setActiveHint] = useState<HintStep | null>(null);
  const [adBusy, setAdBusy] = useState(false);
  const hintTimer = useRef<number | null>(null);

  // Door 1 state (Silent Study)
  const [d1Match, setD1Match] = useState(false);
  const [d1Blade, setD1Blade] = useState(false);
  const [d1VaseTaps, setD1VaseTaps] = useState(0);
  const [d1FireLit, setD1FireLit] = useState(false);
  const [d1PaintingCut, setD1PaintingCut] = useState(false);
  const [d1LeverIn, setD1LeverIn] = useState(false);
  const [d1LockOpen, setD1LockOpen] = useState(false);
  const [d1Digits, setD1Digits] = useState<[number, number, number, number]>([0, 0, 0, 0]);

  // Door 2 state (Ancient Temple)
  const [d2TileLifted, setD2TileLifted] = useState(false);
  const [d2UrnTaps, setD2UrnTaps] = useState(0);
  const [d2PrismPlaced, setD2PrismPlaced] = useState(false);
  const [d2BrazierLit, setD2BrazierLit] = useState(false);
  const [d2GlyphOpen, setD2GlyphOpen] = useState(false);
  const [d2Rings, setD2Rings] = useState<[number, number, number]>([2, 3, 0]); // Target: [0, 1, 2]

  // Door 3 state (Haunted Foyer)
  const [d3BoardLifted, setD3BoardLifted] = useState(false);
  const [d3ClockChecked, setD3ClockChecked] = useState(false);
  const [d3MirrorWiped, setD3MirrorWiped] = useState(false);
  const [d3PianoUnlocked, setD3PianoUnlocked] = useState(false);
  const [d3PianoOpen, setD3PianoOpen] = useState(false);
  const [d3Notes, setD3Notes] = useState<string[]>([]);
  const [d3PianoSolved, setD3PianoSolved] = useState(false);

  // Door 4 state (Secret Lab)
  const [d4HatchOpen, setD4HatchOpen] = useState(false);
  const [d4FuseIn, setD4FuseIn] = useState(false);
  const [d4BreakerOpen, setD4BreakerOpen] = useState(false);
  const [d4Switches, setD4Switches] = useState<[boolean, boolean, boolean, boolean]>([false, false, false, false]);
  const [d4PowerOn, setD4PowerOn] = useState(false);
  const [d4BeakersRead, setD4BeakersRead] = useState(false);
  const [d4KeypadOpen, setD4KeypadOpen] = useState(false);
  const [d4Pin, setD4Pin] = useState('');

  // Door 5 state (Star Observatory)
  const [d5CompassOpened, setD5CompassOpened] = useState(false);
  const [d5TelescopeOpen, setD5TelescopeOpen] = useState(false);
  const [d5StarChartRead, setD5StarChartRead] = useState(false);
  const [d5OrreryTurned, setD5OrreryTurned] = useState(false);
  const [d5CabinetOpened, setD5CabinetOpened] = useState(false);
  const [d5DialOpen, setD5DialOpen] = useState(false);
  const [d5Digits, setD5Digits] = useState<[number, number, number, number]>([0, 0, 0, 0]);

  const resetAllForDoor = () => {
    setInventory([]);
    setSelectedItem(null);
    setInspectedItem(null);
    setElapsedSec(0);
    setHintsUsed(0);
    setPaused(false);
    setUnlocked(false);
    setActiveHint(null);
    setImgError(false);

    setD1Match(false);
    setD1Blade(false);
    setD1VaseTaps(0);
    setD1FireLit(false);
    setD1PaintingCut(false);
    setD1LeverIn(false);
    setD1LockOpen(false);
    setD1Digits([0, 0, 0, 0]);

    setD2TileLifted(false);
    setD2UrnTaps(0);
    setD2PrismPlaced(false);
    setD2BrazierLit(false);
    setD2GlyphOpen(false);
    setD2Rings([2, 3, 0]);

    setD3BoardLifted(false);
    setD3ClockChecked(false);
    setD3MirrorWiped(false);
    setD3PianoUnlocked(false);
    setD3PianoOpen(false);
    setD3Notes([]);
    setD3PianoSolved(false);

    setD4HatchOpen(false);
    setD4FuseIn(false);
    setD4BreakerOpen(false);
    setD4Switches([false, false, false, false]);
    setD4PowerOn(false);
    setD4BeakersRead(false);
    setD4KeypadOpen(false);
    setD4Pin('');

    setD5CompassOpened(false);
    setD5TelescopeOpen(false);
    setD5StarChartRead(false);
    setD5OrreryTurned(false);
    setD5CabinetOpened(false);
    setD5DialOpen(false);
    setD5Digits([0, 0, 0, 0]);

    setMessage(`Door ${String(doorId).padStart(2, '0')} · ${meta.title}: ${meta.subtitle}`);
  };

  useEffect(() => {
    resetAllForDoor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doorId]);

  useEffect(() => {
    if (paused || unlocked) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [paused, unlocked]);

  useEffect(() => {
    return () => {
      if (hintTimer.current !== null) clearTimeout(hintTimer.current);
    };
  }, []);

  const triggerShake = (fn: React.Dispatch<React.SetStateAction<boolean>>) => {
    fn(false);
    requestAnimationFrame(() => {
      fn(true);
      window.setTimeout(() => fn(false), 360);
    });
  };

  const addItem = (item: GameItemId, msg: string) => {
    setInventory((prev) => (prev.includes(item) ? prev : [...prev, item]));
    setMessage(msg);
  };

  const removeItem = (item: GameItemId) => {
    setInventory((prev) => prev.filter((i) => i !== item));
    setSelectedItem((prev) => (prev === item ? null : prev));
  };

  const finishDoor = (achievementId?: string) => {
    audioEngine.play('doorUnlock');
    triggerShake(setShake);
    setUnlocked(true);
    const par = difficulty === 'Mystery Master' ? Math.round(meta.parSeconds * 0.72) : meta.parSeconds;
    const stars = hintsUsed >= 2 || elapsedSec > par * 2 ? 1 : hintsUsed === 1 || elapsedSec > par ? 2 : 3;
    setEarnedStars(stars);

    onUnlockAchievement('first_escape');
    if (hintsUsed === 0) onUnlockAchievement('sharp_eye');
    if (elapsedSec <= 75) onUnlockAchievement('speed_solver');
    if (achievementId) onUnlockAchievement(achievementId);
    onComplete(doorId, stars, elapsedSec);
  };

  const handleInventoryClick = (clicked: GameItemId) => {
    audioEngine.play('click');
    if (!selectedItem) {
      setSelectedItem(clicked);
      setMessage(`Selected ${ITEM_META[clicked].label}. Tap a matching spot or combine with another item.`);
      return;
    }
    if (selectedItem === clicked) {
      setSelectedItem(null);
      return;
    }
    const combo = `${selectedItem}+${clicked}`;
    if (combo === 'dry_match+flint_stone' || combo === 'flint_stone+dry_match') {
      removeItem('dry_match');
      removeItem('flint_stone');
      setInventory((prev) => (prev.includes('lit_flame') ? prev : [...prev, 'lit_flame']));
      setSelectedItem('lit_flame');
      audioEngine.play('craft');
      setMessage('Crafted Lit Flame! Tap the cold fireplace to ignite it.');
      onUnlockAchievement('master_crafter');
    } else {
      setSelectedItem(clicked);
      setMessage(`Selected ${ITEM_META[clicked].label}.`);
    }
  };

  const canCraftFlame = inventory.includes('dry_match') && inventory.includes('flint_stone');

  const getNextHint = (): HintStep => {
    if (doorId === 1) {
      if (!d1Match) return { x: 28, y: 55, text: 'Tap the wooden writing desk on the left to collect the Dry Match.' };
      if (d1VaseTaps < 3) return { x: 89, y: 59, text: `Tap the cracked porcelain vase ${3 - d1VaseTaps} more time(s) to get Flint Stone.` };
      if (!d1FireLit && !inventory.includes('lit_flame')) return { x: 50, y: 92, text: 'In the inventory bar, tap Dry Match then Flint Stone to craft Lit Flame.' };
      if (!d1FireLit) return { x: 11, y: 66, text: 'Select Lit Flame and tap the Cold Fireplace to reveal the carved brick numbers.' };
      if (!d1Blade && !d1PaintingCut) return { x: 26, y: 88, text: 'Lift the curled corner of the crimson rug to find the Rusty Blade.' };
      if (!d1PaintingCut) return { x: 91, y: 29, text: 'Select Rusty Blade and slice the stitched painting on the right wall.' };
      if (!d1LeverIn) return { x: 54, y: 45, text: 'Select Iron Lever and insert it into Door 01.' };
      return { x: 54, y: 45, text: 'Open the Cryptex lock and enter 9472 (◆=9, ▲=4, ★=7, ●=2).' };
    }
    if (doorId === 2) {
      if (!d2TileLifted) return { x: 33, y: 85, text: 'Tap the loose carved flagstone on the temple floor for the Bronze Flint.' };
      if (d2UrnTaps < 2) return { x: 80, y: 74, text: `Tap the mossy stone urn ${2 - d2UrnTaps} more time(s) to recover the Sun Prism.` };
      if (!d2PrismPlaced) return { x: 90, y: 51, text: 'Select the Sun Prism and place it on the sunlit right pillar ledge.' };
      if (!d2BrazierLit) return { x: 16, y: 60, text: 'Select the Bronze Flint and ignite the bronze oil brazier on the left pedestal.' };
      return { x: 49, y: 56, text: 'Open the stone portal and align the rings to: ☀ Sun · ◈ Scarab · ☾ Crescent.' };
    }
    if (doorId === 3) {
      if (!d3BoardLifted) return { x: 49, y: 71, text: 'Inspect the loose creaking floorboard in the center for the melody hint.' };
      if (!d3ClockChecked) return { x: 11, y: 48, text: 'Tap the tall grandfather clock on the left to retrieve the Winding Key.' };
      if (!d3MirrorWiped) return { x: 84, y: 40, text: 'Wipe the tarnished oval mirror to reveal the 4-note melody sequence.' };
      if (!d3PianoUnlocked) return { x: 87, y: 66, text: 'Select the Winding Key and tap the upright mahogany piano to open it.' };
      if (!d3PianoSolved) return { x: 87, y: 66, text: 'Open the piano and play the notes in order: C → G → E → B.' };
      return { x: 50, y: 45, text: 'Select the Silver Key and unlock the wrought-iron double foyer door.' };
    }
    if (doorId === 4) {
      if (!d4HatchOpen) return { x: 50, y: 87, text: 'Open the rusted floor grate to find the Copper Fuse.' };
      if (!d4FuseIn) return { x: 11, y: 45, text: 'Select the Copper Fuse and insert it into the left circuit breaker box.' };
      if (!d4PowerOn) return { x: 11, y: 45, text: 'Toggle breaker switches until voltage equals exactly 12V (e.g. 4V + 8V).' };
      if (!d4BeakersRead) return { x: 86, y: 62, text: 'Inspect the glowing laboratory beakers on the right workbench for the code.' };
      return { x: 37, y: 51, text: 'Tap the amber blast-door keypad and enter 5383.' };
    }
    // Door 5
    if (!d5CompassOpened) return { x: 50, y: 88, text: 'Tap the golden compass rose in the floor to lift the Bronze Crank.' };
    if (!d5StarChartRead) return { x: 20, y: 54, text: 'Peer through the brass telescope to read the four star directions.' };
    if (!d5OrreryTurned) return { x: 75, y: 57, text: 'Select the Bronze Crank and turn the miniature brass orrery on the pedestal.' };
    if (!d5CabinetOpened) return { x: 90, y: 66, text: 'Select the Astral Key and unlock the mahogany cabinet drawer on the right.' };
    return { x: 50, y: 52, text: 'Open the celestial sanctuary door and dial 7194 (East · North · West · South).' };
  };

  const handleHintClick = () => {
    if (unlocked || paused || adBusy) return;
    audioEngine.play('click');

    if (unlimitedHints || (hintsRemaining > 0 && onConsumeHint())) {
      const step = getNextHint();
      if (!unlimitedHints) setHintsUsed((h) => h + 1);
      setActiveHint(step);
      setMessage(step.text);
      if (hintTimer.current !== null) clearTimeout(hintTimer.current);
      hintTimer.current = window.setTimeout(() => setActiveHint(null), 5500);
      return;
    }

    setAdBusy(true);
    setMessage('No hints left. Simulating Rewarded Ad for +1 free hint...');
    window.setTimeout(() => {
      setAdBusy(false);
      onGrantAdHint();
      const step = getNextHint();
      setHintsUsed((h) => h + 1);
      setActiveHint(step);
      setMessage(step.text);
      if (hintTimer.current !== null) clearTimeout(hintTimer.current);
      hintTimer.current = window.setTimeout(() => setActiveHint(null), 5500);
    }, 950);
  };

  const breakerSum = d4Switches.reduce((acc, on, i) => acc + (on ? LAB_SWITCH_VOLTS[i] : 0), 0);

  const glintClass = showClueGlints
    ? 'border border-[#f2c879]/75 bg-[#d4a259]/10 shadow-[inset_0_0_16px_rgba(242,200,121,0.2)]'
    : 'hover:bg-[#d4a259]/10';

  const dustColor =
    doorId === 2 ? '255, 224, 150' : doorId === 3 ? '186, 208, 240' : doorId === 4 ? '155, 232, 205' : doorId === 5 ? '210, 222, 255' : '244, 224, 184';

  const nextDoorExists = doorId < PLAYABLE_DOORS.length;

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-none border-0 bg-[#09080b] shadow-[0_28px_80px_rgba(0,0,0,0.88)] sm:rounded-[28px] sm:border sm:border-[#d4a259]/25 ${
        shake ? 'animate-shake' : ''
      }`}
    >
      {/* Room Backdrop + Zoom on unlock */}
      <div className={`absolute inset-0 transition-transform duration-1000 ease-out ${unlocked ? 'scale-110' : 'scale-100'}`}>
        {!imgError ? (
          <img
            src={meta.image}
            alt={`Door ${doorId}: ${meta.title}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover select-none"
            draggable={false}
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-b from-[#1a1513] via-[#100d0e] to-[#080708]" />
        )}

        {/* Dynamic Atmospheric FX per Chapter */}
        <div className="animate-godray pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_24%_16%,rgba(240,224,185,0.18)_0%,transparent_65%)] mix-blend-screen" />
        <div className="animate-mist pointer-events-none absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-[#1f2633]/25 via-transparent to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,transparent_48%,rgba(0,0,0,0.58)_100%)]" />
        <DustCanvas color={dustColor} />

        {/* Dynamic Door Unlock Light Burst */}
        {unlocked && (
          <div className="pointer-events-none absolute top-[26%] left-[38%] h-[38%] w-[26%] rounded-t-full bg-gradient-to-t from-[#f7d89c]/75 via-[#fff0c7]/50 to-transparent blur-sm" />
        )}

        {/* ==================== DOOR 01: SILENT STUDY ==================== */}
        {doorId === 1 && (
          <>
            {d1FireLit && (
              <div className="animate-fire pointer-events-none absolute top-[52%] left-[-12%] h-[42%] w-[52%] rounded-full bg-[radial-gradient(circle,rgba(255,152,54,0.72)_0%,rgba(255,105,30,0.28)_38%,transparent_72%)] mix-blend-screen" />
            )}
            {d1FireLit && (
              <div className="animate-cipher-glow pointer-events-none absolute top-[45%] left-[2%] rounded border border-[#ffbb66]/50 bg-black/80 px-2 py-1 text-[10px] font-semibold text-[#ffd690]">
                ▲=4 · ◆=9 · ●=2 · ★=7
              </div>
            )}
            {d1PaintingCut && (
              <div className="pointer-events-none absolute top-[17%] right-[2%] rounded border border-[#e6be7d]/55 bg-black/82 px-2 py-1 text-[10px] font-semibold text-[#f5d9a4]">
                ◆ - ▲ - ★ - ●
              </div>
            )}
            <button
              type="button"
              aria-label="Door 01"
              onClick={() => {
                if (unlocked) return;
                if (!d1LeverIn) {
                  if (selectedItem === 'iron_lever') {
                    setD1LeverIn(true);
                    removeItem('iron_lever');
                    audioEngine.play('leverInsert');
                    triggerShake(setShake);
                    setMessage('A 4-digit brass Cryptex lock slides out of Door 01!');
                    setD1LockOpen(true);
                  } else {
                    audioEngine.play('click');
                    setMessage('An empty mechanical slot sits on the oak door. Insert the Iron Lever.');
                  }
                } else {
                  audioEngine.play('click');
                  setD1LockOpen(true);
                }
              }}
              className={`absolute top-[25%] left-[40%] h-[39%] w-[28%] cursor-pointer rounded-t-[48%] transition-colors ${!unlocked ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Cold Fireplace"
              onClick={() => {
                if (d1FireLit) {
                  audioEngine.play('click');
                  setMessage('Brick cipher revealed: ▲=4, ◆=9, ●=2, ★=7.');
                  return;
                }
                if (selectedItem === 'lit_flame') {
                  setD1FireLit(true);
                  removeItem('lit_flame');
                  audioEngine.play('fireIgnite');
                  setMessage('The fire roars to life! Hidden numbers glow on the soot-covered bricks.');
                } else {
                  audioEngine.play('click');
                  setMessage('The hearth is cold. Combine Dry Match + Flint Stone to craft Lit Flame.');
                }
              }}
              className={`absolute top-[53%] left-[0%] h-[29%] w-[21%] cursor-pointer rounded-lg transition-colors ${!d1FireLit ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Writing Desk"
              onClick={() => {
                if (d1Match) {
                  audioEngine.play('click');
                  setMessage('Only old parchment remains on the desk.');
                  return;
                }
                setD1Match(true);
                audioEngine.play('pickup');
                addItem('dry_match', 'Picked up Dry Match from the desk!');
              }}
              className={`absolute top-[48%] left-[16%] h-[15%] w-[24%] cursor-pointer rounded-lg transition-colors ${!d1Match ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Stitched Painting"
              onClick={() => {
                if (d1PaintingCut) {
                  audioEngine.play('click');
                  setMessage('Order behind frame: ◆ - ▲ - ★ - ● (Diamond, Triangle, Star, Circle).');
                  return;
                }
                if (selectedItem === 'rusty_blade') {
                  setD1PaintingCut(true);
                  removeItem('rusty_blade');
                  audioEngine.play('bladeCut');
                  addItem('iron_lever', 'Sliced canvas! Found Iron Lever and sequence: ◆ - ▲ - ★ - ●.');
                } else {
                  audioEngine.play('click');
                  setMessage('The painting canvas is tightly stitched. Use the Rusty Blade from the rug.');
                }
              }}
              className={`absolute top-[15%] left-[83%] h-[29%] w-[17%] cursor-pointer rounded-lg transition-colors ${!d1PaintingCut ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Cracked Vase"
              onClick={() => {
                if (d1VaseTaps >= 3) {
                  audioEngine.play('click');
                  setMessage('Only broken porcelain shards remain.');
                  return;
                }
                const next = d1VaseTaps + 1;
                setD1VaseTaps(next);
                triggerShake(setShake);
                if (next < 3) {
                  audioEngine.play('vaseCrack');
                  setMessage(`Crack ${next}/3 — something glints inside the porcelain vase!`);
                } else {
                  audioEngine.play('vaseShatter');
                  addItem('flint_stone', 'Collected Flint Stone! Combine it with Dry Match to ignite.');
                }
              }}
              className={`absolute top-[47%] left-[79%] h-[24%] w-[20%] cursor-pointer rounded-full transition-colors ${d1VaseTaps < 3 ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Curled Rug Corner"
              onClick={() => {
                if (d1Blade || d1PaintingCut) {
                  audioEngine.play('click');
                  setMessage('Nothing else is hidden beneath the crimson rug.');
                  return;
                }
                setD1Blade(true);
                audioEngine.play('pickup');
                addItem('rusty_blade', 'Found a Rusty Blade tucked under the loose rug corner!');
              }}
              className={`absolute top-[82%] left-[14%] h-[12%] w-[26%] cursor-pointer rounded-lg transition-colors ${!d1Blade && !d1PaintingCut ? glintClass : ''}`}
            />
          </>
        )}

        {/* ==================== DOOR 02: ANCIENT TEMPLE ==================== */}
        {doorId === 2 && (
          <>
            {d2PrismPlaced && (
              <div className="pointer-events-none absolute top-[43%] left-[18%] h-[18%] w-[74%] rotate-[-11deg] bg-gradient-to-l from-[#ffdf85]/65 via-[#ffcf5a]/25 to-transparent blur-md" />
            )}
            {d2BrazierLit && (
              <div className="animate-fire pointer-events-none absolute top-[50%] left-[4%] h-[22%] w-[24%] rounded-full bg-[radial-gradient(circle,rgba(255,180,60,0.75)_0%,transparent_72%)] mix-blend-screen" />
            )}
            {d2BrazierLit && (
              <div className="animate-cipher-glow pointer-events-none absolute top-[43%] left-[3%] rounded border border-[#ffce73]/55 bg-black/82 px-2 py-1 text-[10px] font-semibold text-[#ffe0a3]">
                ☀ Top · ◈ Mid · ☾ Bot
              </div>
            )}
            <button
              type="button"
              aria-label="Loose Temple Tile"
              onClick={() => {
                if (d2TileLifted) {
                  audioEngine.play('click');
                  setMessage('The hollow beneath the tile is empty.');
                  return;
                }
                setD2TileLifted(true);
                audioEngine.play('stoneGrind');
                addItem('bronze_flint', 'Lifted the loose tile and found an ancient Bronze Flint!');
              }}
              className={`absolute top-[79%] left-[18%] h-[14%] w-[31%] cursor-pointer rounded-lg transition-colors ${!d2TileLifted ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Mossy Stone Urn"
              onClick={() => {
                if (d2UrnTaps >= 2) {
                  audioEngine.play('click');
                  setMessage('Only mossy rubble remains.');
                  return;
                }
                const next = d2UrnTaps + 1;
                setD2UrnTaps(next);
                triggerShake(setShake);
                if (next < 2) {
                  audioEngine.play('vaseCrack');
                  setMessage('The mossy urn cracks open halfway...');
                } else {
                  audioEngine.play('vaseShatter');
                  addItem('sun_prism', 'Recovered the golden Sun Prism! Place it on the sunlit right ledge.');
                }
              }}
              className={`absolute top-[64%] left-[69%] h-[20%] w-[22%] cursor-pointer rounded-full transition-colors ${d2UrnTaps < 2 ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Sun Prism Ledge"
              onClick={() => {
                if (d2PrismPlaced) {
                  audioEngine.play('click');
                  setMessage('The Sun Prism directs the golden shaft straight at the altar.');
                  return;
                }
                if (selectedItem === 'sun_prism') {
                  setD2PrismPlaced(true);
                  removeItem('sun_prism');
                  audioEngine.play('craft');
                  setMessage('Golden light floods the pedestal! Ignite the brazier with Bronze Flint.');
                } else {
                  audioEngine.play('click');
                  setMessage('A triangular groove catches the ceiling sunbeam. Place a Sun Prism here.');
                }
              }}
              className={`absolute top-[43%] left-[84%] h-[17%] w-[14%] cursor-pointer rounded-lg transition-colors ${!d2PrismPlaced ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Oil Brazier and Tablet"
              onClick={() => {
                if (d2BrazierLit) {
                  audioEngine.play('click');
                  setMessage('Lit hieroglyphs read: Top = Sun, Middle = Scarab, Bottom = Crescent.');
                  return;
                }
                if (!d2PrismPlaced) {
                  audioEngine.play('click');
                  setMessage('The tablet is unreadable in shadow. Place the Sun Prism first.');
                  return;
                }
                if (selectedItem === 'bronze_flint') {
                  setD2BrazierLit(true);
                  removeItem('bronze_flint');
                  audioEngine.play('fireIgnite');
                  setMessage('Brazier lit! Carved order illuminated: ☀ Sun · ◈ Scarab · ☾ Crescent.');
                } else {
                  audioEngine.play('click');
                  setMessage('Dry oil fills the bronze bowl. Select the Bronze Flint to spark it.');
                }
              }}
              className={`absolute top-[47%] left-[0%] h-[22%] w-[31%] cursor-pointer rounded-lg transition-colors ${!d2BrazierLit ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Temple Glyph Portal"
              onClick={() => {
                if (unlocked) return;
                audioEngine.play('click');
                setD2GlyphOpen(true);
              }}
              className={`absolute top-[38%] left-[31%] h-[38%] w-[36%] cursor-pointer rounded-lg transition-colors ${!unlocked ? glintClass : ''}`}
            />
          </>
        )}

        {/* ==================== DOOR 03: HAUNTED FOYER ==================== */}
        {doorId === 3 && (
          <>
            {d3MirrorWiped && (
              <div className="animate-cipher-glow pointer-events-none absolute top-[32%] right-[3%] rounded border border-[#9db3cf]/60 bg-black/82 px-2 py-1 text-[10px] font-semibold text-[#cfe0f5]">
                Melody: C · G · E · B
              </div>
            )}
            <button
              type="button"
              aria-label="Loose Floorboard"
              onClick={() => {
                setD3BoardLifted(true);
                audioEngine.play('stoneGrind');
                setMessage('A faded note under the floorboard says: "Mirror sings the chord at midnight."');
              }}
              className={`absolute top-[67%] left-[31%] h-[9%] w-[36%] cursor-pointer rounded-lg transition-colors ${!d3BoardLifted ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Grandfather Clock"
              onClick={() => {
                if (d3ClockChecked) {
                  audioEngine.play('click');
                  setMessage('The brass hands rest silently at midnight.');
                  return;
                }
                setD3ClockChecked(true);
                audioEngine.play('pickup');
                addItem('brass_winder', 'Retrieved Brass Winding Key from inside the grandfather clock!');
              }}
              className={`absolute top-[22%] left-[0%] h-[55%] w-[22%] cursor-pointer rounded-lg transition-colors ${!d3ClockChecked ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Cracked Oval Mirror"
              onClick={() => {
                if (d3MirrorWiped) {
                  audioEngine.play('click');
                  setMessage('Silver mist etched on the glass reads: C → G → E → B.');
                  return;
                }
                setD3MirrorWiped(true);
                audioEngine.play('bladeCut');
                setMessage('You wiped away the dust! Glowing letters appear: C → G → E → B.');
              }}
              className={`absolute top-[28%] left-[76%] h-[23%] w-[16%] cursor-pointer rounded-full transition-colors ${!d3MirrorWiped ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Upright Mahogany Piano"
              onClick={() => {
                if (d3PianoSolved) {
                  audioEngine.play('click');
                  setMessage('The hidden piano compartment is open and empty.');
                  return;
                }
                if (!d3PianoUnlocked) {
                  if (selectedItem === 'brass_winder') {
                    setD3PianoUnlocked(true);
                    removeItem('brass_winder');
                    audioEngine.play('leverInsert');
                    setD3PianoOpen(true);
                    setMessage('Piano lid unlocked! Play the 4-note mirror melody: C → G → E → B.');
                  } else {
                    audioEngine.play('click');
                    setMessage('The upright piano lid is locked. Check the grandfather clock for a key.');
                  }
                } else {
                  audioEngine.play('click');
                  setD3PianoOpen(true);
                }
              }}
              className={`absolute top-[53%] left-[74%] h-[27%] w-[26%] cursor-pointer rounded-lg transition-colors ${!d3PianoSolved ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Haunted Double Door"
              onClick={() => {
                if (unlocked) return;
                if (selectedItem === 'silver_key') {
                  removeItem('silver_key');
                  finishDoor();
                } else {
                  audioEngine.play('click');
                  setMessage('The iron bolt requires a gothic Silver Key. Solve the piano melody to find it.');
                }
              }}
              className={`absolute top-[24%] left-[30%] h-[41%] w-[39%] cursor-pointer rounded-t-[45%] transition-colors ${!unlocked ? glintClass : ''}`}
            />
          </>
        )}

        {/* ==================== DOOR 04: SECRET LAB ==================== */}
        {doorId === 4 && (
          <>
            {d4PowerOn && (
              <div className="pointer-events-none absolute top-[45%] right-[2%] h-[32%] w-[28%] rounded-full bg-[radial-gradient(circle,rgba(108,196,168,0.42)_0%,transparent_72%)] mix-blend-screen" />
            )}
            {d4BeakersRead && (
              <div className="animate-cipher-glow pointer-events-none absolute top-[42%] right-[2%] rounded border border-emerald-400/50 bg-black/85 px-2 py-1 text-[10px] font-semibold text-emerald-200">
                Pin: 5 · 3 · 8 · 3
              </div>
            )}
            <button
              type="button"
              aria-label="Floor Grate Hatch"
              onClick={() => {
                if (d4HatchOpen) {
                  audioEngine.play('click');
                  setMessage('Only coolant pipes run beneath the hatch.');
                  return;
                }
                setD4HatchOpen(true);
                audioEngine.play('leverInsert');
                addItem('copper_fuse', 'Recovered a Copper Fuse from beneath the floor grate!');
              }}
              className={`absolute top-[80%] left-[19%] h-[15%] w-[64%] cursor-pointer rounded-lg transition-colors ${!d4HatchOpen ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Circuit Breaker Box"
              onClick={() => {
                if (!d4FuseIn) {
                  if (selectedItem === 'copper_fuse') {
                    setD4FuseIn(true);
                    removeItem('copper_fuse');
                    audioEngine.play('switchFlip');
                    setD4BreakerOpen(true);
                    setMessage('Fuse seated! Flip switches until bus power equals exactly 12V.');
                  } else {
                    audioEngine.play('click');
                    setMessage('A blown copper fuse slot sits empty. Check the floor grate.');
                  }
                } else {
                  audioEngine.play('click');
                  setD4BreakerOpen(true);
                }
              }}
              className={`absolute top-[30%] left-[0%] h-[30%] w-[22%] cursor-pointer rounded-lg transition-colors ${!d4PowerOn ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Glowing Beakers Workbench"
              onClick={() => {
                if (!d4PowerOn) {
                  audioEngine.play('click');
                  setMessage('Lab console unpowered. Balance the circuit breaker to 12V first.');
                  return;
                }
                setD4BeakersRead(true);
                audioEngine.play('pickup');
                setMessage('Beakers glow: Crimson=5, Amber=3, Teal=8, Bus(12/4)=3 → Keypad PIN: 5383.');
              }}
              className={`absolute top-[50%] left-[72%] h-[28%] w-[28%] cursor-pointer rounded-lg transition-colors ${!d4BeakersRead ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Bulkhead Blast Door Keypad"
              onClick={() => {
                if (unlocked) return;
                if (!d4PowerOn) {
                  audioEngine.play('wrongBuzzer');
                  setMessage('The blast door keypad is dead. Restore 12V power in the breaker box.');
                  return;
                }
                audioEngine.play('click');
                setD4KeypadOpen(true);
              }}
              className={`absolute top-[23%] left-[22%] h-[48%] w-[52%] cursor-pointer rounded-lg transition-colors ${!unlocked ? glintClass : ''}`}
            />
          </>
        )}

        {/* ==================== DOOR 05: STAR OBSERVATORY ==================== */}
        {doorId === 5 && (
          <>
            {d5StarChartRead && (
              <div className="animate-cipher-glow pointer-events-none absolute top-[34%] left-[2%] rounded border border-[#d8b775]/55 bg-black/82 px-2 py-1 text-[10px] font-semibold text-[#f3dca8]">
                N=1 · E=7 · S=4 · W=9
              </div>
            )}
            {d5CabinetOpened && (
              <div className="pointer-events-none absolute top-[43%] right-[2%] rounded border border-[#d8b775]/55 bg-black/82 px-2 py-1 text-[10px] font-semibold text-[#f3dca8]">
                E → N → W → S
              </div>
            )}
            <button
              type="button"
              aria-label="Floor Compass Rose"
              onClick={() => {
                if (d5CompassOpened) {
                  audioEngine.play('click');
                  setMessage('The center brass medallion sits empty.');
                  return;
                }
                setD5CompassOpened(true);
                audioEngine.play('pickup');
                addItem('bronze_crank', 'Lifted the star compass and retrieved a Bronze Crank!');
              }}
              className={`absolute top-[78%] left-[18%] h-[20%] w-[66%] cursor-pointer rounded-full transition-colors ${!d5CompassOpened ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Brass Telescope"
              onClick={() => {
                setD5StarChartRead(true);
                audioEngine.play('click');
                setD5TelescopeOpen(true);
                setMessage('Star coordinates recorded: North=1, East=7, South=4, West=9.');
              }}
              className={`absolute top-[35%] left-[3%] h-[45%] w-[34%] cursor-pointer rounded-lg transition-colors ${!d5StarChartRead ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Miniature Brass Orrery"
              onClick={() => {
                if (d5OrreryTurned) {
                  audioEngine.play('click');
                  setMessage('The brass planets continue their slow silent orbit.');
                  return;
                }
                if (selectedItem === 'bronze_crank') {
                  setD5OrreryTurned(true);
                  removeItem('bronze_crank');
                  audioEngine.play('craft');
                  addItem('astral_key', 'The orrery aligns and ejects a shimmering Astral Key!');
                } else {
                  audioEngine.play('click');
                  setMessage('A geared axle awaits a crank. Inspect the compass rose on the floor.');
                }
              }}
              className={`absolute top-[47%] left-[69%] h-[20%] w-[14%] cursor-pointer rounded-lg transition-colors ${!d5OrreryTurned ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Astronomic Cabinet Drawer"
              onClick={() => {
                if (d5CabinetOpened) {
                  audioEngine.play('click');
                  setMessage('The scroll reads: East → North → West → South.');
                  return;
                }
                if (selectedItem === 'astral_key') {
                  setD5CabinetOpened(true);
                  removeItem('astral_key');
                  audioEngine.play('leverInsert');
                  setMessage('Scroll found! Order: East → North → West → South (7-1-9-4).');
                } else {
                  audioEngine.play('click');
                  setMessage('The brass cabinet drawer is locked by a star-shaped keyhole.');
                }
              }}
              className={`absolute top-[44%] left-[79%] h-[38%] w-[21%] cursor-pointer rounded-lg transition-colors ${!d5CabinetOpened ? glintClass : ''}`}
            />
            <button
              type="button"
              aria-label="Celestial Sanctuary Door"
              onClick={() => {
                if (unlocked) return;
                audioEngine.play('click');
                setD5DialOpen(true);
              }}
              className={`absolute top-[32%] left-[35%] h-[42%] w-[31%] cursor-pointer rounded-t-[48%] transition-colors ${!unlocked ? glintClass : ''}`}
            />
          </>
        )}
      </div>

      {/* TOP HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 bg-gradient-to-b from-black/82 via-black/48 to-transparent p-3 pb-6">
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
            <p className="truncate text-[12px] font-semibold tracking-wider text-[#f3eadc]" style={{ fontFamily: 'var(--font-display)' }}>
              Door {String(doorId).padStart(2, '0')}: {meta.title}
            </p>
            <p className="text-[10px] text-[#c5bcad] tabular-nums">
              {meta.chapterName} · {formatSeconds(elapsedSec)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {instantSolveEnabled && !unlocked && (
              <button
                type="button"
                onClick={() => finishDoor()}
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
              title="Toggle clue highlights"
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

        <div className="pointer-events-auto rounded-lg border border-white/10 bg-black/65 px-3 py-1.5 text-center text-[11px] leading-snug text-[#efe8dc]">
          {message}
        </div>
      </div>

      {/* BOTTOM INVENTORY TRAY */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/92 via-black/70 to-transparent px-3 pt-6 pb-3">
        {canCraftFlame && (
          <p className="mb-1.5 flex items-center justify-center gap-1 text-[10px] font-medium text-[#f6cf7f]">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Tap Dry Match then Flint Stone to craft Lit Flame</span>
          </p>
        )}
        <div className="pointer-events-auto flex min-h-[58px] items-center justify-center gap-2 overflow-x-auto rounded-xl border border-[#d4a259]/25 bg-[#0e0c10]/90 px-2.5 py-2">
          {inventory.length === 0 ? (
            <p className="text-[11px] text-[#9b9385]">Tap glowing clues to collect items</p>
          ) : (
            inventory.map((id) => {
              const isSel = selectedItem === id;
              return (
                <div key={id} className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleInventoryClick(id)}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-transform active:scale-95 ${
                      isSel
                        ? 'border-[#d4a259] bg-[#d4a259]/22 text-[#ffe3a8]'
                        : 'border-white/15 bg-black/55 text-[#e4dccf] hover:border-white/35'
                    }`}
                  >
                    <ItemIcon id={id} className="h-5 w-5" />
                    <span className="whitespace-nowrap">{ITEM_META[id].label}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.play('click');
                      setInspectedItem(id);
                    }}
                    aria-label={`Inspect ${ITEM_META[id].label}`}
                    className="flex h-8 w-7 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-black/45 text-[#b8afa0] hover:border-[#d4a259]/45 hover:text-[#f5d9a4]"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ANIMATED HINT SPOTLIGHT OVERLAY */}
      {activeHint && (
        <div
          onClick={() => setActiveHint(null)}
          className="absolute inset-0 z-20 cursor-pointer bg-black/50"
          role="status"
          aria-live="polite"
        >
          <div
            className="animate-hint-ring pointer-events-none absolute h-24 w-24 rounded-full border-2 border-[#f7d89c] bg-[#f7d89c]/10 shadow-[0_0_28px_rgba(247,216,156,0.65)]"
            style={{ left: `${activeHint.x}%`, top: `${activeHint.y}%` }}
          />
          <div
            className="animate-pointer-tap pointer-events-none absolute"
            style={{ left: `${Math.min(activeHint.x, 82)}%`, top: `${Math.min(activeHint.y + 4, 80)}%` }}
          >
            <PointerHandSvg className="h-11 w-11 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]" />
          </div>
          <div className="pointer-events-none absolute inset-x-4 bottom-24 rounded-xl border border-[#d4a259]/50 bg-[#120f0b]/95 px-4 py-3 text-center text-xs font-medium text-[#f9ebd0] shadow-xl">
            {activeHint.text}
          </div>
        </div>
      )}

      {/* ITEM INSPECT MODAL */}
      {inspectedItem && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-5">
          <div className="w-full max-w-[280px] rounded-2xl border border-[#d4a259]/40 bg-[#120f0d] p-5 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl border border-[#d4a259]/30 bg-black/50">
              <ItemIcon id={inspectedItem} className="h-10 w-10" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-[#f5ede0]" style={{ fontFamily: 'var(--font-display)' }}>
              {ITEM_META[inspectedItem].label}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#bdb4a5]">{ITEM_META[inspectedItem].description}</p>
            <button
              type="button"
              onClick={() => setInspectedItem(null)}
              className="mt-4 h-10 w-full cursor-pointer rounded-lg bg-[#d4a259] text-xs font-semibold text-[#130f0a]"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ==================== PUZZLE MODAL 1: CRYPTEX (DOOR 01) ==================== */}
      {d1LockOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
          <div className={`relative w-full max-w-[310px] overflow-hidden rounded-2xl border border-[#d4a259]/45 bg-[#120f0d] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <img src={CRYPTEX_ART} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-18" aria-hidden="true" />
            <div className="relative z-10">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[#f2cb85]" style={{ fontFamily: 'var(--font-display)' }}>
                  <Lock className="h-4 w-4" /> Cryptex Lock
                </span>
                <button type="button" onClick={() => setD1LockOpen(false)} aria-label="Close" className="cursor-pointer text-[#b8afa0] hover:text-white"><X className="h-4 w-4" /></button>
              </div>
              <p className="mt-1 text-center text-[11px] text-[#c7beae]">Order: ◆ - ▲ - ★ - ●</p>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {d1Digits.map((d, i) => (
                  <div key={i} className="flex flex-col items-center gap-1">
                    <button type="button" onClick={() => { audioEngine.play('dialClick'); setD1Digits((p) => { const n: [number, number, number, number] = [...p]; n[i] = (n[i] + 1) % 10; return n; }); }} className="h-9 w-full cursor-pointer rounded-lg border border-[#d4a259]/30 bg-black/60 text-base text-[#f3d497]">+</button>
                    <div className="flex h-12 w-full items-center justify-center rounded-lg border border-[#d4a259]/50 bg-[#0c0a08] font-mono text-2xl font-semibold text-[#fff1d6] tabular-nums">{d}</div>
                    <button type="button" onClick={() => { audioEngine.play('dialClick'); setD1Digits((p) => { const n: [number, number, number, number] = [...p]; n[i] = (n[i] + 9) % 10; return n; }); }} className="h-9 w-full cursor-pointer rounded-lg border border-[#d4a259]/30 bg-black/60 text-base text-[#f3d497]">-</button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (d1Digits.join('') === '9472') {
                    setD1LockOpen(false);
                    finishDoor();
                  } else {
                    audioEngine.play('wrongBuzzer');
                    triggerShake(setModalShake);
                    setMessage('Wrong code. Match ◆ - ▲ - ★ - ● with the brick numbers.');
                  }
                }}
                className="mt-5 flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#d4a259] text-xs font-semibold text-[#130f0a] hover:bg-[#e1b46f]"
              >
                <KeyRound className="h-3.5 w-3.5" /> Unlock Door 01
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PUZZLE MODAL 2: GLYPH RINGS (DOOR 02) ==================== */}
      {d2GlyphOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
          <div className={`w-full max-w-[310px] rounded-2xl border border-[#e0a958]/45 bg-[#16110c] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#f3cb85]" style={{ fontFamily: 'var(--font-display)' }}>Temple Glyph Portal</span>
              <button type="button" onClick={() => setD2GlyphOpen(false)} aria-label="Close" className="cursor-pointer text-[#b8afa0] hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-1 text-center text-[11px] text-[#c7b99e]">Rotate all 3 bronze stone rings to match the altar tablet.</p>
            <div className="mt-4 space-y-2.5">
              {(['Top Ring', 'Middle Ring', 'Bottom Ring'] as const).map((label, i) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    audioEngine.play('stoneGrind');
                    setD2Rings((prev) => {
                      const next: [number, number, number] = [...prev];
                      next[i] = (next[i] + 1) % TEMPLE_GLYPHS.length;
                      return next;
                    });
                  }}
                  className="flex h-12 w-full cursor-pointer items-center justify-between rounded-xl border border-[#e0a958]/40 bg-black/45 px-4 text-sm text-[#f7e7c8] hover:border-[#e0a958]"
                >
                  <span className="text-xs text-[#bcae93]">{label}</span>
                  <span className="font-semibold text-[#ffd78a]">{TEMPLE_GLYPHS[d2Rings[i]]}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (d2Rings[0] === 0 && d2Rings[1] === 1 && d2Rings[2] === 2) {
                  setD2GlyphOpen(false);
                  finishDoor('temple_seeker');
                } else {
                  audioEngine.play('wrongBuzzer');
                  triggerShake(setModalShake);
                  setMessage('The sandstone portal resists. Align Sun · Scarab · Crescent.');
                }
              }}
              className="mt-5 h-11 w-full cursor-pointer rounded-lg bg-[#e0a958] text-xs font-semibold text-[#161008]"
            >
              Unseal Stone Portal
            </button>
          </div>
        </div>
      )}

      {/* ==================== PUZZLE MODAL 3: PIANO (DOOR 03) ==================== */}
      {d3PianoOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
          <div className={`w-full max-w-[325px] rounded-2xl border border-[#9db3cf]/45 bg-[#0f131a] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#d3e2f5]" style={{ fontFamily: 'var(--font-display)' }}>Midnight Piano Lock</span>
              <button type="button" onClick={() => setD3PianoOpen(false)} aria-label="Close" className="cursor-pointer text-[#a8b6c9] hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-1 text-center text-[11px] text-[#9fb2cb]">Mirror clue: play C · G · E · B</p>
            <div className="mt-3 flex justify-center gap-2 font-mono text-xs text-[#e0eaf7]">
              {[0, 1, 2, 3].map((slot) => (
                <div key={slot} className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#9db3cf]/35 bg-black/50">
                  {d3Notes[slot] ?? '·'}
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1">
              {PIANO_NOTES.map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => {
                    audioEngine.playPianoNote(note);
                    const next = [...d3Notes, note].slice(-4);
                    setD3Notes(next);
                    if (next.length === 4) {
                      if (next.join('') === 'CGEB') {
                        setD3PianoSolved(true);
                        setD3PianoOpen(false);
                        audioEngine.play('craft');
                        onUnlockAchievement('virtuoso');
                        addItem('silver_key', 'The melody unlocks a hidden latch! Collected Silver Key.');
                      } else {
                        window.setTimeout(() => {
                          audioEngine.play('wrongBuzzer');
                          triggerShake(setModalShake);
                          setD3Notes([]);
                        }, 180);
                      }
                    }
                  }}
                  className="flex h-24 cursor-pointer flex-col items-center justify-end rounded-b-lg border border-black/30 bg-[#f2ede4] pb-2 text-xs font-bold text-[#1c1f26] transition-transform hover:bg-white active:scale-y-95"
                >
                  {note}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setD3Notes([])}
              className="mt-3 h-9 w-full cursor-pointer rounded-lg border border-white/15 text-xs text-[#b8c7dc]"
            >
              Clear Notes
            </button>
          </div>
        </div>
      )}

      {/* ==================== PUZZLE MODAL 4: BREAKER & KEYPAD (DOOR 04) ==================== */}
      {d4BreakerOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
          <div className={`w-full max-w-[310px] rounded-2xl border border-[#6cc4a8]/45 bg-[#0e1513] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#a5ebd3]" style={{ fontFamily: 'var(--font-display)' }}>Breaker Box</span>
              <button type="button" onClick={() => setD4BreakerOpen(false)} aria-label="Close" className="cursor-pointer text-[#9ab5ab] hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-1 text-center text-xs text-[#9ab5ab]">
              Target voltage: <span className="font-mono font-semibold text-[#6cc4a8]">12V</span> · Current:{' '}
              <span className={`font-mono font-semibold tabular-nums ${breakerSum === 12 ? 'text-emerald-300' : 'text-[#f3c778]'}`}>
                {breakerSum}V
              </span>
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {LAB_SWITCH_VOLTS.map((volts, i) => (
                <button
                  key={volts}
                  type="button"
                  onClick={() => {
                    audioEngine.play('switchFlip');
                    setD4Switches((p) => {
                      const n: [boolean, boolean, boolean, boolean] = [...p];
                      n[i] = !n[i];
                      return n;
                    });
                  }}
                  className={`flex h-14 cursor-pointer items-center justify-between rounded-xl border px-3.5 text-sm font-semibold transition-colors ${
                    d4Switches[i]
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                      : 'border-white/15 bg-black/45 text-[#9eb0a9]'
                  }`}
                >
                  <span className="font-mono">{volts}V</span>
                  <span className="text-[11px]">{d4Switches[i] ? 'ON' : 'OFF'}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (breakerSum === 12) {
                  setD4PowerOn(true);
                  setD4BreakerOpen(false);
                  audioEngine.play('craft');
                  onUnlockAchievement('circuit_pro');
                  setMessage('12V Bus Online! Inspect the glowing beakers on the right workbench.');
                } else {
                  audioEngine.play('wrongBuzzer');
                  triggerShake(setModalShake);
                }
              }}
              className="mt-5 h-11 w-full cursor-pointer rounded-lg bg-[#6cc4a8] text-xs font-semibold text-[#0b1612]"
            >
              Engage Main Bus
            </button>
          </div>
        </div>
      )}

      {d4KeypadOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
          <div className={`w-full max-w-[285px] rounded-2xl border border-[#e0a958]/45 bg-[#121210] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#f3cb85]" style={{ fontFamily: 'var(--font-display)' }}>Blast Door Keypad</span>
              <button type="button" onClick={() => setD4KeypadOpen(false)} aria-label="Close" className="cursor-pointer text-[#b8afa0] hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3 flex h-12 items-center justify-center rounded-lg border border-[#e0a958]/45 bg-black/70 font-mono text-2xl tracking-[0.35em] text-[#ffd78a] tabular-nums">
              {d4Pin.padEnd(4, '·')}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '✓'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    audioEngine.play('keypadBeep');
                    if (k === 'C') setD4Pin('');
                    else if (k === '✓') {
                      if (d4Pin === '5383') {
                        setD4KeypadOpen(false);
                        finishDoor();
                      } else {
                        audioEngine.play('wrongBuzzer');
                        triggerShake(setModalShake);
                        setD4Pin('');
                        setMessage('Access denied. Beakers show Crimson(5) · Amber(3) · Teal(8) · 12/4(3).');
                      }
                    } else if (d4Pin.length < 4) {
                      setD4Pin((p) => p + k);
                    }
                  }}
                  className={`h-11 cursor-pointer rounded-lg border text-sm font-semibold ${
                    k === '✓' ? 'border-[#6cc4a8] bg-[#6cc4a8]/25 text-emerald-200' : 'border-white/15 bg-black/50 text-[#ede5d8] hover:border-[#e0a958]/50'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== PUZZLE MODAL 5: TELESCOPE & CELESTIAL DIAL (DOOR 05) ==================== */}
      {d5TelescopeOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/82 p-5">
          <div className="w-full max-w-[290px] rounded-full border-2 border-[#d8b775]/60 bg-[radial-gradient(circle,#182442_0%,#060913_82%)] p-8 text-center shadow-[0_0_50px_rgba(140,170,255,0.22)]">
            <p className="text-[10px] tracking-[0.22em] text-[#d8b775] uppercase">Star Lens Reading</p>
            <div className="mt-4 grid grid-cols-3 gap-2 font-mono text-sm font-semibold text-[#f3e3be] tabular-nums">
              <div />
              <div>N = 1</div>
              <div />
              <div>W = 9</div>
              <div className="text-[#d8b775]">✦</div>
              <div>E = 7</div>
              <div />
              <div>S = 4</div>
              <div />
            </div>
            <button
              type="button"
              onClick={() => setD5TelescopeOpen(false)}
              className="mt-6 h-9 cursor-pointer rounded-lg bg-[#d8b775] px-5 text-xs font-semibold text-[#13100a]"
            >
              Step Back
            </button>
          </div>
        </div>
      )}

      {d5DialOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
          <div className={`w-full max-w-[310px] rounded-2xl border border-[#d8b775]/50 bg-[#0d1220] p-5 ${modalShake ? 'animate-shake' : ''}`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-[#f0d8a1]" style={{ fontFamily: 'var(--font-display)' }}>Celestial Sanctuary Dial</span>
              <button type="button" onClick={() => setD5DialOpen(false)} aria-label="Close" className="cursor-pointer text-[#a8b3cc] hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-1 text-center text-[11px] text-[#b5c2db]">Order: East → North → West → South</p>
            <div className="mt-4 grid grid-cols-4 gap-2">
              {d5Digits.map((d, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <button type="button" onClick={() => { audioEngine.play('dialClick'); setD5Digits((p) => { const n: [number, number, number, number] = [...p]; n[i] = (n[i] + 1) % 10; return n; }); }} className="h-9 w-full cursor-pointer rounded-lg border border-[#d8b775]/35 bg-black/55 text-[#f0d8a1]">+</button>
                  <div className="flex h-12 w-full items-center justify-center rounded-lg border border-[#d8b775]/55 bg-[#080b14] font-mono text-2xl font-semibold text-[#fff3d6] tabular-nums">{d}</div>
                  <button type="button" onClick={() => { audioEngine.play('dialClick'); setD5Digits((p) => { const n: [number, number, number, number] = [...p]; n[i] = (n[i] + 9) % 10; return n; }); }} className="h-9 w-full cursor-pointer rounded-lg border border-[#d8b775]/35 bg-black/55 text-[#f0d8a1]">-</button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                if (d5Digits.join('') === '7194') {
                  setD5DialOpen(false);
                  finishDoor('all_chapters');
                } else {
                  audioEngine.play('wrongBuzzer');
                  triggerShake(setModalShake);
                  setMessage('The gilded star ring locks. Match E=7 · N=1 · W=9 · S=4.');
                }
              }}
              className="mt-5 h-11 w-full cursor-pointer rounded-lg bg-[#d8b775] text-xs font-semibold text-[#13100a]"
            >
              Open Final Sanctuary
            </button>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {paused && !unlocked && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/76 p-5">
          <div className="w-full max-w-[280px] rounded-2xl border border-[#d4a259]/35 bg-[#120f0d] p-5 text-center">
            <h3 className="text-lg font-semibold text-[#f5ede0]" style={{ fontFamily: 'var(--font-display)' }}>
              Paused
            </h3>
            <p className="mt-1 text-xs text-[#a8a093] tabular-nums">
              Door {String(doorId).padStart(2, '0')} · {formatSeconds(elapsedSec)} · {difficulty}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  setPaused(false);
                }}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#d4a259] text-xs font-semibold text-[#130f0a]"
              >
                <Play className="h-3.5 w-3.5" /> Resume
              </button>
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  resetAllForDoor();
                }}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 text-xs text-[#ece6db] hover:bg-white/5"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restart Door
              </button>
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  onOpenLevelSelect();
                }}
                className="h-10 w-full cursor-pointer rounded-lg border border-white/15 text-xs text-[#ece6db] hover:bg-white/5"
              >
                Chapters & Doors
              </button>
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  onOpenMainMenu();
                }}
                className="h-10 w-full cursor-pointer rounded-lg text-xs text-[#a8a093] hover:text-white"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY MODAL */}
      {unlocked && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/68 p-5">
          <div className="animate-card-enter w-full max-w-[300px] rounded-2xl border border-[#d4a259]/50 bg-[#120f0b]/96 p-6 text-center shadow-2xl">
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
              {meta.title} · {formatSeconds(elapsedSec)} · Hints: {hintsUsed}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {nextDoorExists ? (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('click');
                    onSelectDoor(doorId + 1);
                  }}
                  className="h-11 w-full cursor-pointer rounded-lg bg-[#d4a259] text-xs font-semibold text-[#130f0a] hover:bg-[#e1b46f]"
                >
                  Enter Next Door ({String(doorId + 1).padStart(2, '0')})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.play('click');
                    onOpenLevelSelect();
                  }}
                  className="h-11 w-full cursor-pointer rounded-lg bg-[#d4a259] text-xs font-semibold text-[#130f0a]"
                >
                  View All 5 Chapters
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  resetAllForDoor();
                }}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 text-xs text-[#e4dccf] hover:bg-white/5"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Replay Door
              </button>
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  onOpenMainMenu();
                }}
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
