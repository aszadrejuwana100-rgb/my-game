import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Lock,
  LogOut,
  RotateCcw,
  Settings,
  ShieldCheck,
  Star,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  ACHIEVEMENTS,
  Difficulty,
  formatSeconds,
  MENU_ART,
  PLAYABLE_DOORS,
  SaveState,
} from '../lib/gameData';
import {
  generateLevel,
  getDifficultyBadgeStyle,
  getMechanicLabel,
} from '../engine/levelGenerator';
import {
  createFreshSave,
  loadUserProgress,
  resetUserProgress,
  saveUserProgress,
  TOTAL_LEVELS,
} from '../lib/storage';
import { AccountBackupModal } from './AccountBackupModal';
import { BgmControls } from './BgmControls';
import { EscapeRoomLevel } from './EscapeRoomLevel';
import { ProceduralChamberLevel } from './ProceduralChamberLevel';

type ShellScreen = 'MENU' | 'LEVEL_SELECT' | 'ACHIEVEMENTS' | 'PLAYING';

const ICON_ASSET = './assets/aistudio/100_doors_under_1mb_06fc9d6b.jpg';
const PAGE_SIZE = 20;

export interface GamePortraitProps {
  userEmail: string;
  muted: boolean;
  onToggleMute: () => void;
  isOwnerVerified: boolean;
  isPlayerPreview: boolean;
  unlimitedHints: boolean;
  instantSolveEnabled: boolean;
  forcedDoorId: number | null;
  onClearForcedDoor: () => void;
  saveRefreshToken: number;
  onLogout: () => void;
  onTriggerOwnerVault: () => void;
  onOpenOwnerDashboard: () => void;
  onExitPlayerPreview: () => void;
  onAccountRestored?: (email: string) => void;
}

export function GamePortrait({
  userEmail,
  muted,
  onToggleMute,
  isOwnerVerified,
  isPlayerPreview,
  unlimitedHints,
  instantSolveEnabled,
  forcedDoorId,
  onClearForcedDoor,
  saveRefreshToken,
  onLogout,
  onTriggerOwnerVault,
  onOpenOwnerDashboard,
  onExitPlayerPreview,
  onAccountRestored,
}: GamePortraitProps) {
  const [screen, setScreen] = useState<ShellScreen>('MENU');
  const [save, setSave] = useState<SaveState>(() =>
    isPlayerPreview ? createFreshSave() : loadUserProgress(userEmail),
  );
  const [activeDoorId, setActiveDoorId] = useState<number>(() =>
    isPlayerPreview ? 1 : loadUserProgress(userEmail).currentLevel || 1,
  );
  const [levelPage, setLevelPage] = useState<number>(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [backupModalMode, setBackupModalMode] = useState<'export' | 'restore' | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const [menuBgFailed, setMenuBgFailed] = useState(false);

  const secretTapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    const loaded = isPlayerPreview ? createFreshSave() : loadUserProgress(userEmail);
    setSave(loaded);
    setActiveDoorId(isPlayerPreview ? 1 : loaded.currentLevel || 1);
    setLevelPage(Math.floor(((isPlayerPreview ? 1 : loaded.highestUnlockedLevel) - 1) / PAGE_SIZE));
    if (isPlayerPreview) {
      setScreen('MENU');
    }
  }, [userEmail, isPlayerPreview, saveRefreshToken]);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioEngine.setVolumes(save.music_volume, save.sfx_volume);
  }, [save.music_volume, save.sfx_volume]);

  useEffect(() => {
    audioEngine.setEnabled(save.bgm_enabled, save.sfx_enabled);
  }, [save.bgm_enabled, save.sfx_enabled]);

  const showToast = (text: string) => {
    setToastText(text);
    window.setTimeout(() => setToastText((curr) => (curr === text ? null : curr)), 3200);
  };

  useEffect(() => {
    if (forcedDoorId === null || forcedDoorId < 1) return;
    const safeDoor = Math.floor(forcedDoorId);
    setSave((prev) => {
      const highest = Math.max(prev.highestUnlockedLevel, prev.unlocked_level, safeDoor);
      const next: SaveState = {
        ...prev,
        unlocked_level: highest,
        highestUnlockedLevel: highest,
        currentLevel: safeDoor,
      };
      if (!isPlayerPreview) saveUserProgress(userEmail, next);
      return next;
    });
    setActiveDoorId(safeDoor);
    setLevelPage(Math.floor((safeDoor - 1) / PAGE_SIZE));
    setScreen('PLAYING');
    onClearForcedDoor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forcedDoorId]);

  const updateSave = (next: SaveState) => {
    setSave(next);
    if (!isPlayerPreview) {
      saveUserProgress(userEmail, next);
    }
  };

  const patchSave = (partial: Partial<SaveState>) => {
    setSave((prev) => {
      const next = { ...prev, ...partial };
      if (!isPlayerPreview) {
        saveUserProgress(userEmail, next);
      }
      return next;
    });
  };

  const handleUnlockAchievement = (id: string) => {
    setSave((prev) => {
      if (prev.achievements.includes(id)) return prev;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      const next = { ...prev, achievements: [...prev.achievements, id] };
      if (!isPlayerPreview) saveUserProgress(userEmail, next);
      if (def) {
        audioEngine.play('achievement');
        showToast(`Achievement unlocked: ${def.title}`);
      }
      return next;
    });
  };

  const handleDoorComplete = (doorId: number, stars: number, elapsedSec: number) => {
    setSave((prev) => {
      const key = String(doorId);
      const prevStars = prev.level_stars[key] ?? 0;
      const prevBest = prev.best_times[key];
      const bonusHint = stars === 3 && prevStars < 3 ? 1 : 0;
      const nextUnlocked = Math.min(
        TOTAL_LEVELS,
        Math.max(prev.unlocked_level, prev.highestUnlockedLevel, doorId + 1),
      );
      const nextCurrent = Math.min(TOTAL_LEVELS, doorId + 1);
      const next: SaveState = {
        ...prev,
        unlocked_level: nextUnlocked,
        highestUnlockedLevel: nextUnlocked,
        currentLevel: nextCurrent,
        hints_remaining: prev.hints_remaining + bonusHint,
        level_stars: { ...prev.level_stars, [key]: Math.max(prevStars, stars) },
        best_times: {
          ...prev.best_times,
          [key]: prevBest === undefined ? elapsedSec : Math.min(prevBest, elapsedSec),
        },
      };
      if (!isPlayerPreview) saveUserProgress(userEmail, next);
      if (doorId >= TOTAL_LEVELS) {
        showToast('Grand Champion! All 1,000 Doors escaped!');
      } else if (bonusHint > 0) {
        showToast(`Door ${String(nextCurrent).padStart(3, '0')} unlocked! +1 bonus hint.`);
      } else {
        showToast(`Door ${String(nextCurrent).padStart(3, '0')} unlocked!`);
      }
      return next;
    });
  };

  const handleConsumeHint = (): boolean => {
    if (save.hints_remaining <= 0) return false;
    updateSave({ ...save, hints_remaining: save.hints_remaining - 1 });
    return true;
  };

  const handleSecretSettingsTap = () => {
    const now = Date.now();
    const recent = secretTapTimesRef.current.filter((t) => now - t <= 3000);
    recent.push(now);
    secretTapTimesRef.current = recent;
    if (recent.length >= 7) {
      secretTapTimesRef.current = [];
      setSettingsOpen(false);
      audioEngine.unlock();
      audioEngine.play('dialClick');
      if (isOwnerVerified) {
        onOpenOwnerDashboard();
      } else {
        onTriggerOwnerVault();
      }
    }
  };

  const handleConfirmReset = () => {
    audioEngine.play('wrongBuzzer');
    const fresh = isPlayerPreview ? createFreshSave() : resetUserProgress(userEmail);
    setSave(fresh);
    setActiveDoorId(1);
    setLevelPage(0);
    setResetConfirmOpen(false);
    setSettingsOpen(false);
    setScreen('MENU');
    showToast('Progress reset to Door 01 (0 stars · 0 badges · 3 hints).');
  };

  const highestUnlocked = Math.max(1, save.highestUnlockedLevel || 1, save.unlocked_level || 1);
  const resumeDoor = Math.max(1, Math.min(highestUnlocked, save.currentLevel || highestUnlocked));
  const totalStars = Object.values(save.level_stars).reduce((acc, n) => acc + n, 0);
  const totalStarGoal = Math.max(15, highestUnlocked * 3);
  const completedCount = Object.keys(save.level_stars).length;
  const isOwnerEmailSignedIn = !isPlayerPreview && isOwnerVerified;

  const openDoor = (doorId: number) => {
    const safeDoor = Math.max(1, Math.floor(doorId));
    audioEngine.unlock();
    audioEngine.play('click');
    setActiveDoorId(safeDoor);
    setSave((prev) => {
      const next: SaveState = { ...prev, currentLevel: safeDoor };
      if (!isPlayerPreview) saveUserProgress(userEmail, next);
      return next;
    });
    setScreen('PLAYING');
  };

  // Pagination calculation for full 1 to 1,000 levels (50 pages × 20 doors)
  const totalPages = Math.ceil(TOTAL_LEVELS / PAGE_SIZE);
  const clampedPage = Math.max(0, Math.min(totalPages - 1, levelPage));
  const pageStart = clampedPage * PAGE_SIZE + 1;
  const pageEnd = Math.min(TOTAL_LEVELS, pageStart + PAGE_SIZE - 1);
  const pageDoors = Array.from({ length: pageEnd - pageStart + 1 }, (_, i) => pageStart + i);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#070608]">
      {/* Subtle floating banner only during Owner's Player View Preview */}
      {isPlayerPreview && (
        <button
          type="button"
          onClick={() => {
            audioEngine.play('click');
            onExitPlayerPreview();
          }}
          className="fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full border border-[#e5be70]/65 bg-[#16110a]/92 px-3.5 py-1.5 text-[11px] font-semibold text-[#fae0a2] shadow-xl backdrop-blur-sm hover:bg-[#241b0f]"
        >
          <Crown className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Fresh Player Preview · Exit to Owner</span>
        </button>
      )}

      {/* Portrait Mobile Stage Shell (Full-bleed on phones, centered 9:16 on desktop) */}
      <div className="relative h-full w-full overflow-hidden sm:aspect-[9/16] sm:h-[min(96dvh,860px)] sm:w-auto sm:max-w-[96vw]">
        {screen === 'PLAYING' ? (
          activeDoorId <= PLAYABLE_DOORS.length ? (
            <EscapeRoomLevel
              doorId={activeDoorId}
              hintsRemaining={save.hints_remaining}
              unlimitedHints={!isPlayerPreview && unlimitedHints}
              instantSolveEnabled={!isPlayerPreview && instantSolveEnabled}
              difficulty={save.difficulty}
              showClueGlints={save.show_clue_glints}
              onToggleGlints={() => updateSave({ ...save, show_clue_glints: !save.show_clue_glints })}
              onConsumeHint={handleConsumeHint}
              onGrantAdHint={() => showToast('Rewarded test ad complete — animated hint ready.')}
              onUnlockAchievement={handleUnlockAchievement}
              onComplete={handleDoorComplete}
              onSelectDoor={(id) => openDoor(id)}
              onOpenLevelSelect={() => {
                setLevelPage(Math.floor((activeDoorId - 1) / PAGE_SIZE));
                setScreen('LEVEL_SELECT');
              }}
              onOpenMainMenu={() => setScreen('MENU')}
            />
          ) : (
            <ProceduralChamberLevel
              doorId={activeDoorId}
              hintsRemaining={save.hints_remaining}
              unlimitedHints={!isPlayerPreview && unlimitedHints}
              instantSolveEnabled={!isPlayerPreview && instantSolveEnabled}
              difficulty={save.difficulty}
              showClueGlints={save.show_clue_glints}
              onToggleGlints={() => updateSave({ ...save, show_clue_glints: !save.show_clue_glints })}
              onConsumeHint={handleConsumeHint}
              onGrantAdHint={() => showToast('Rewarded test ad complete — hint ready.')}
              onUnlockAchievement={handleUnlockAchievement}
              onComplete={handleDoorComplete}
              onSelectDoor={(id) => openDoor(id)}
              onOpenLevelSelect={() => {
                setLevelPage(Math.floor((activeDoorId - 1) / PAGE_SIZE));
                setScreen('LEVEL_SELECT');
              }}
              onOpenMainMenu={() => setScreen('MENU')}
            />
          )
        ) : (
          <div className="relative flex h-full w-full flex-col overflow-hidden rounded-none border-0 bg-[#09080b] shadow-[0_28px_80px_rgba(0,0,0,0.88)] sm:rounded-[28px] sm:border sm:border-[#d4a259]/25">
            {/* Backdrop art */}
            {!menuBgFailed ? (
              <img
                src={MENU_ART}
                alt="Shadowed stone hallway of ancient doors"
                referrerPolicy="no-referrer"
                onError={() => setMenuBgFailed(true)}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-72"
              />
            ) : (
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#17120e] via-[#0c0a0d] to-[#080709]" />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/80 via-black/48 to-black/92" />

            {/* MAIN MENU */}
            {screen === 'MENU' && (
              <div className="relative z-10 flex h-full flex-col justify-between p-5">
                {/* Top Stats & Audio/Settings HUD */}
                <div className="flex items-center justify-between text-xs text-[#d6cec0]">
                  <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5 backdrop-blur-sm tabular-nums">
                    <span className="flex items-center gap-1 text-[#f2cb85]">
                      <Star className="h-3.5 w-3.5 fill-[#e6b45c] text-[#e6b45c]" aria-hidden="true" />
                      {totalStars} / {totalStarGoal}
                    </span>
                    <span aria-hidden="true" className="text-white/25">·</span>
                    <span>Hints: {!isPlayerPreview && unlimitedHints ? '∞' : save.hints_remaining}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.unlock();
                        onToggleMute();
                      }}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/55 text-[#ece6db] hover:border-[#d4a259]/60"
                      aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    >
                      {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-[#d4a259]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.play('click');
                        setSettingsOpen(true);
                      }}
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/55 text-[#ece6db] hover:border-[#d4a259]/60"
                      aria-label="Open settings"
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Hero Title Lockup */}
                <div className="flex flex-col items-center text-center">
                  <div className="relative mb-4">
                    <div className="pointer-events-none absolute -inset-3 rounded-3xl bg-[#d4a259]/18 blur-xl" />
                    <img
                      src={ICON_ASSET}
                      alt="100-DOORS-ESCAPE game icon"
                      className="relative h-28 w-28 rounded-2xl border border-[#e5be70]/55 object-cover shadow-[0_14px_40px_rgba(0,0,0,0.82)]"
                    />
                  </div>
                  <p className="text-[11px] font-medium tracking-[0.22em] text-[#e5be70] uppercase">
                    Infinite Mystery Escape
                  </p>
                  <h1
                    className="mt-1 text-balance text-[26px] leading-tight font-semibold tracking-wider text-[#f7f0e2]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    100-DOORS-ESCAPE
                  </h1>
                  <p className="mt-2 text-xs text-[#bdb3a2] tabular-nums">
                    {completedCount} cleared · Highest: Door {String(highestUnlocked).padStart(2, '0')} · {save.difficulty}
                  </p>

                  <button
                    type="button"
                    onClick={() => openDoor(resumeDoor)}
                    className="gold-ripple-btn mt-6 h-12 w-full max-w-[264px] cursor-pointer rounded-xl px-6 text-sm font-bold tracking-wide text-[#171108] transition-transform active:scale-[0.98]"
                  >
                    Play Door {String(resumeDoor).padStart(2, '0')}
                  </button>

                  <div className="mt-3 flex w-full max-w-[264px] gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.play('click');
                        setLevelPage(Math.floor((resumeDoor - 1) / PAGE_SIZE));
                        setScreen('LEVEL_SELECT');
                      }}
                      className="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/55 text-xs font-medium text-[#ede5d8] hover:border-[#d4a259]/55"
                    >
                      Doors (1,000)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.play('click');
                        setScreen('ACHIEVEMENTS');
                      }}
                      className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 bg-black/55 text-xs font-medium text-[#ede5d8] hover:border-[#d4a259]/55"
                    >
                      <Trophy className="h-3.5 w-3.5 text-[#d4a259]" aria-hidden="true" />
                      <span>Badges ({save.achievements.length})</span>
                    </button>
                  </div>
                </div>

                {/* Signed-in account whisper footer (never leaks internal QA tag) */}
                <p className="truncate text-center text-[10px] text-[#9b9180]">
                  {isPlayerPreview
                    ? 'Preview Mode · Fresh Player State'
                    : userEmail === '__owner_qa_sandbox__'
                      ? 'Owner Testing Session'
                      : userEmail}
                </p>
              </div>
            )}

            {/* UNLIMITED PAGINATED LEVEL SELECT */}
            {screen === 'LEVEL_SELECT' && (
              <div className="relative z-10 flex h-full flex-col p-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#f5ede0]" style={{ fontFamily: 'var(--font-display)' }}>
                      Select Door ({pageStart}–{pageEnd})
                    </h2>
                    <p className="text-[11px] text-[#a8a093] tabular-nums">
                      Unlocked through Door {String(highestUnlocked).padStart(3, '0')} / {TOTAL_LEVELS.toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.play('click');
                      setScreen('MENU');
                    }}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#c8bfb0] hover:text-white"
                    aria-label="Back to menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Pagination Bar */}
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={clampedPage === 0}
                    onClick={() => {
                      audioEngine.play('click');
                      setLevelPage((p) => Math.max(0, p - 1));
                    }}
                    className="flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2.5 text-[11px] font-medium text-[#e4dccf] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev 20
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.play('click');
                      setLevelPage(Math.floor((highestUnlocked - 1) / PAGE_SIZE));
                    }}
                    className="h-8 cursor-pointer rounded-lg border border-[#d4a259]/45 bg-[#d4a259]/12 px-2.5 text-[10px] font-semibold text-[#f3d696]"
                  >
                    Latest ({highestUnlocked})
                  </button>
                  <button
                    type="button"
                    disabled={clampedPage >= totalPages - 1}
                    onClick={() => {
                      audioEngine.play('click');
                      setLevelPage((p) => Math.min(totalPages - 1, p + 1));
                    }}
                    className="flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2.5 text-[11px] font-medium text-[#e4dccf] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next 20 <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Scrollable Level Cards */}
                <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-0.5">
                  {pageDoors.map((num) => {
                    const isUnlocked = num <= highestUnlocked || isOwnerVerified;
                    const stars = save.level_stars[String(num)] ?? 0;
                    const best = save.best_times[String(num)];
                    const crafted = num <= PLAYABLE_DOORS.length ? PLAYABLE_DOORS[num - 1] : null;
                    const gen = crafted ? null : generateLevel(num);
                    const badgeLabel = crafted ? 'Handcrafted' : gen!.difficultyLabel;
                    const badgeClass = crafted
                      ? 'border-[#d4a259]/45 bg-[#d4a259]/12 text-[#f3d696]'
                      : getDifficultyBadgeStyle(gen!.difficultyLabel);
                    const title = crafted ? crafted.title : gen!.chapter.name;
                    const subTag = crafted
                      ? crafted.chapterName
                      : gen!.stages.length > 1
                        ? `Hybrid (${gen!.stages.length} Stages)`
                        : getMechanicLabel(gen!.mechanic);
                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={!isUnlocked}
                        onClick={() => openDoor(num)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all ${
                          isUnlocked
                            ? 'cursor-pointer border-[#d4a259]/35 bg-[#120f0d]/88 hover:border-[#d4a259] active:scale-[0.99]'
                            : 'cursor-not-allowed border-white/8 bg-black/40 opacity-55'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums ${
                              isUnlocked
                                ? 'border-[#d4a259]/45 bg-[#d4a259]/12 text-[#fae0a2]'
                                : 'border-white/10 bg-white/[0.03] text-[#7c7468]'
                            }`}
                          >
                            {isUnlocked ? String(num).padStart(2, '0') : <Lock className="h-3.5 w-3.5" />}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#f4ede2]">
                              Door {String(num).padStart(2, '0')} · {title}
                            </p>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                              <span className={`rounded border px-1.5 text-[9px] font-semibold ${badgeClass}`}>
                                {badgeLabel}
                              </span>
                              <span className="truncate text-[#9e9484]">{subTag}</span>
                              {best !== undefined && (
                                <span className="shrink-0 text-[#c8bfb0] tabular-nums">· {formatSeconds(best)}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          {[1, 2, 3].map((n) => (
                            <Star
                              key={n}
                              className={`h-3 w-3 ${n <= stars ? 'fill-[#e6b45c] text-[#e6b45c]' : 'text-[#423b32]'}`}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ACHIEVEMENTS SCREEN */}
            {screen === 'ACHIEVEMENTS' && (
              <div className="relative z-10 flex h-full flex-col p-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#f5ede0]" style={{ fontFamily: 'var(--font-display)' }}>
                      Achievements
                    </h2>
                    <p className="text-[11px] text-[#a8a093] tabular-nums">
                      {save.achievements.length} / {ACHIEVEMENTS.length} unlocked offline
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.play('click');
                      setScreen('MENU');
                    }}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 text-[#c8bfb0] hover:text-white"
                    aria-label="Back to menu"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-0.5">
                  {ACHIEVEMENTS.map((a) => {
                    const unlocked = save.achievements.includes(a.id);
                    return (
                      <div
                        key={a.id}
                        className={`flex items-start gap-3 rounded-xl border p-3 ${
                          unlocked ? 'border-[#d4a259]/45 bg-[#d4a259]/10' : 'border-white/10 bg-black/45 opacity-65'
                        }`}
                      >
                        <Award
                          className={`mt-0.5 h-5 w-5 shrink-0 ${unlocked ? 'text-[#f2c879]' : 'text-[#6e675d]'}`}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-xs font-semibold text-[#f3eadc]">{a.title}</p>
                          <p className="mt-0.5 text-[11px] text-[#b4ab9c]">{a.description}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* SETTINGS MODAL */}
            {settingsOpen && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
                <div className="animate-card-enter max-h-[92%] w-full max-w-[318px] overflow-y-auto rounded-2xl border border-[#d4a259]/40 bg-[#121015] p-5 shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleSecretSettingsTap}
                      className="cursor-pointer text-left focus:outline-none"
                    >
                      <h2 className="text-base font-semibold text-[#f4ede2]" style={{ fontFamily: 'var(--font-display)' }}>
                        Settings
                      </h2>
                      <p className="text-[10px] tracking-[0.16em] text-[#d4a259] uppercase">100-DOORS-ESCAPE</p>
                    </button>

                    <div className="flex items-center gap-1">
                      {isOwnerEmailSignedIn && (
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.play('click');
                            setSettingsOpen(false);
                            if (isOwnerVerified) {
                              onOpenOwnerDashboard();
                            } else {
                              onTriggerOwnerVault();
                            }
                          }}
                          aria-label="Open Owner Vault"
                          title="Owner Vault"
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#e5be70]/45 bg-[#e5be70]/12 text-[#f2cb7f] hover:bg-[#e5be70]/25"
                        >
                          <Crown className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(false)}
                        aria-label="Close settings"
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#a8a093] hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3 text-xs text-[#c8bfb0]">
                    {/* Background Music (Custom Upload / Bundled ./bgm.mp3 / Built-in Fallback) */}
                    <BgmControls
                      variant="settings"
                      onMusicVolumeChange={(volume) => patchSave({ music_volume: volume })}
                      onBgmEnabledChange={(enabled) => patchSave({ bgm_enabled: enabled })}
                      onNotify={showToast}
                    />

                    {/* SFX Toggle + Volume */}
                    <div className="rounded-xl border border-white/10 bg-black/35 p-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-medium text-[#ede5d8]">
                          <Volume2 className="h-3.5 w-3.5 text-[#d4a259]" aria-hidden="true" />
                          Sound Effects
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.unlock();
                            updateSave({ ...save, sfx_enabled: !save.sfx_enabled });
                          }}
                          className={`h-6 cursor-pointer rounded-md border px-2 text-[10px] font-semibold ${
                            save.sfx_enabled
                              ? 'border-[#d4a259]/55 bg-[#d4a259]/20 text-[#fae0a2]'
                              : 'border-white/15 bg-black/50 text-[#8f8779]'
                          }`}
                        >
                          {save.sfx_enabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      <label className="mt-2 block">
                        <span className="flex justify-between text-[10px] text-[#a89e8c]">
                          <span>SFX Volume</span>
                          <span className="tabular-nums">{Math.round(save.sfx_volume * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={save.sfx_volume}
                          onChange={(e) => {
                            audioEngine.unlock();
                            updateSave({ ...save, sfx_volume: Number(e.target.value) });
                          }}
                          className="mt-1 w-full accent-[#d4a259]"
                        />
                      </label>
                    </div>

                    <div>
                      <span className="block text-[#c8bfb0]">Difficulty</span>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {(['Normal', 'Mystery Master'] as Difficulty[]).map((diff) => (
                          <button
                            key={diff}
                            type="button"
                            onClick={() => {
                              audioEngine.play('click');
                              updateSave({ ...save, difficulty: diff });
                            }}
                            className={`h-9 cursor-pointer rounded-lg text-[11px] font-medium ${
                              save.difficulty === diff
                                ? 'bg-[#d4a259] text-[#130f0a]'
                                : 'border border-white/15 bg-black/40 text-[#c8bfb0]'
                            }`}
                          >
                            {diff}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between">
                      <span>Show interactive clue glints</span>
                      <input
                        type="checkbox"
                        checked={save.show_clue_glints}
                        onChange={(e) => updateSave({ ...save, show_clue_glints: e.target.checked })}
                        className="h-4 w-4 accent-[#d4a259]"
                      />
                    </label>

                    {/* Account Backup & Recovery */}
                    <div className="rounded-xl border border-[#d4a259]/25 bg-black/35 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6be72]">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Account Backup & Recovery</span>
                      </div>
                      <p className="mt-1 text-[10px] leading-relaxed text-[#a8a093]">
                        Save an encrypted code to restore your ID & progress if you switch phones.
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.play('click');
                            setBackupModalMode('export');
                          }}
                          className="flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[#d4a259]/35 bg-[#d4a259]/10 text-[10px] font-semibold text-[#f0ca7b] hover:bg-[#d4a259]/20"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          <span>Export Code</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.play('click');
                            setBackupModalMode('restore');
                          }}
                          className="flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] text-[10px] font-semibold text-[#ede5d8] hover:border-[#d4a259]/50"
                        >
                          <Upload className="h-3 w-3" aria-hidden="true" />
                          <span>Restore Account</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.play('click');
                          setResetConfirmOpen(true);
                        }}
                        className="flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-red-400/35 bg-red-950/30 text-[11px] font-medium text-red-200 hover:bg-red-950/55"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reset Progress</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.play('click');
                          setSettingsOpen(false);
                          onLogout();
                        }}
                        className="flex h-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] text-[11px] font-medium text-[#ede5d8] hover:border-[#d4a259]/50"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Logout</span>
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    className="gold-ripple-btn mt-4 h-10 w-full cursor-pointer rounded-lg text-xs font-bold text-[#130f0a]"
                  >
                    Done
                  </button>

                  <div className="mt-3 flex justify-center">
                    <button
                      type="button"
                      onClick={handleSecretSettingsTap}
                      className="cursor-pointer select-none font-mono text-[10px] tracking-[0.16em] text-[#786e5f] transition-colors hover:text-[#c8bfb0] focus:outline-none"
                      aria-label="App version"
                    >
                      v3.0.0
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* RESET PROGRESS CONFIRMATION MODAL */}
            {resetConfirmOpen && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/85 p-5 backdrop-blur-xs">
                <div className="animate-card-enter w-full max-w-[290px] rounded-2xl border border-red-400/45 bg-[#150e0e] p-5 text-center shadow-2xl">
                  <h3 className="text-base font-semibold text-[#ffe8e3]" style={{ fontFamily: 'var(--font-display)' }}>
                    Reset All Progress?
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#cbbab7]">
                    This permanently clears stars, badges, and best times for this account and returns you to Door 01 with 3 hints.
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setResetConfirmOpen(false)}
                      className="h-10 cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] text-xs font-medium text-[#ece6db]"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmReset}
                      className="h-10 cursor-pointer rounded-lg bg-[#c94a38] text-xs font-semibold text-white hover:bg-[#dc5643]"
                    >
                      Confirm Reset
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {backupModalMode && (
          <AccountBackupModal
            initialMode={backupModalMode}
            activeEmail={userEmail}
            onRestored={(restoredEmail) => {
              setBackupModalMode(null);
              setSettingsOpen(false);
              const restoredSave = loadUserProgress(restoredEmail);
              setSave(restoredSave);
              setActiveDoorId(restoredSave.currentLevel || 1);
              setLevelPage(Math.floor(((restoredSave.highestUnlockedLevel || 1) - 1) / PAGE_SIZE));
              onAccountRestored?.(restoredEmail);
              showToast('Account & progress restored from encrypted backup.');
            }}
            onClose={() => setBackupModalMode(null)}
          />
        )}

        {toastText && (
          <div className="pointer-events-none absolute top-16 left-4 right-4 z-50 rounded-lg border border-[#d4a259]/60 bg-[#14100b]/95 px-3 py-2 text-center text-xs font-medium text-[#fae7bd] shadow-xl">
            {toastText}
          </div>
        )}
      </div>
    </div>
  );
}
