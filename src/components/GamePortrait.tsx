import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  ChevronRight,
  Crown,
  Lock,
  LogOut,
  RotateCcw,
  Settings,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  ACHIEVEMENTS,
  CHAPTERS,
  Difficulty,
  formatSeconds,
  MENU_ART,
  PLAYABLE_DOORS,
  SaveState,
} from '../lib/gameData';
import {
  createFreshSave,
  isAuthorizedOwnerEmail,
  loadUserProgress,
  resetUserProgress,
  saveUserProgress,
} from '../lib/storage';
import { EscapeRoomLevel } from './EscapeRoomLevel';

type ShellScreen = 'MENU' | 'LEVEL_SELECT' | 'ACHIEVEMENTS' | 'PLAYING';

const ICON_ASSET = '/assets/aistudio/100_doors_under_1mb_06fc9d6b.jpg';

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
  onTriggerOwnerVault: (prefillEmail?: string) => void;
  onOpenOwnerDashboard: () => void;
  onExitPlayerPreview: () => void;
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
}: GamePortraitProps) {
  const [screen, setScreen] = useState<ShellScreen>('MENU');
  const [save, setSave] = useState<SaveState>(() =>
    isPlayerPreview ? createFreshSave() : loadUserProgress(userEmail),
  );
  const [activeDoorId, setActiveDoorId] = useState<number>(1);
  const [activeChapterId, setActiveChapterId] = useState<number>(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const [menuBgFailed, setMenuBgFailed] = useState(false);

  // Hidden 5-tap trigger inside Settings header
  const secretTapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    setSave(isPlayerPreview ? createFreshSave() : loadUserProgress(userEmail));
    if (isPlayerPreview) {
      setScreen('MENU');
      setActiveDoorId(1);
    }
  }, [userEmail, isPlayerPreview, saveRefreshToken]);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioEngine.setVolumes(save.music_volume, save.sfx_volume);
  }, [save.music_volume, save.sfx_volume]);

  const showToast = (text: string) => {
    setToastText(text);
    window.setTimeout(() => setToastText((curr) => (curr === text ? null : curr)), 3200);
  };

  useEffect(() => {
    if (forcedDoorId === null) return;
    if (forcedDoorId >= 1 && forcedDoorId <= PLAYABLE_DOORS.length) {
      setActiveDoorId(forcedDoorId);
      setScreen('PLAYING');
    } else if (forcedDoorId > PLAYABLE_DOORS.length && forcedDoorId <= 100) {
      const targetChapter = Math.min(5, Math.max(1, Math.ceil(forcedDoorId / 20)));
      setActiveChapterId(targetChapter);
      setSave((prev) => {
        const next: SaveState = { ...prev, unlocked_level: Math.max(prev.unlocked_level, forcedDoorId) };
        if (!isPlayerPreview) saveUserProgress(userEmail, next);
        return next;
      });
      setScreen('LEVEL_SELECT');
      showToast(`Door ${String(forcedDoorId).padStart(2, '0')} slot unlocked in Chapter ${targetChapter} (Stage 4 queue).`);
    }
    onClearForcedDoor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forcedDoorId]);

  const updateSave = (next: SaveState) => {
    setSave(next);
    if (!isPlayerPreview) {
      saveUserProgress(userEmail, next);
    }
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
      const next: SaveState = {
        ...prev,
        unlocked_level: Math.max(prev.unlocked_level, Math.min(doorId + 1, PLAYABLE_DOORS.length)),
        hints_remaining: prev.hints_remaining + bonusHint,
        level_stars: { ...prev.level_stars, [key]: Math.max(prevStars, stars) },
        best_times: {
          ...prev.best_times,
          [key]: prevBest === undefined ? elapsedSec : Math.min(prevBest, elapsedSec),
        },
      };
      if (!isPlayerPreview) saveUserProgress(userEmail, next);
      if (bonusHint > 0) showToast('3 Stars earned! +1 bonus hint added.');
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
    const recent = secretTapTimesRef.current.filter((t) => now - t <= 2400);
    recent.push(now);
    secretTapTimesRef.current = recent;
    if (recent.length >= 5) {
      secretTapTimesRef.current = [];
      setSettingsOpen(false);
      audioEngine.unlock();
      audioEngine.play('dialClick');
      if (isOwnerVerified && isAuthorizedOwnerEmail(userEmail)) {
        onOpenOwnerDashboard();
      } else {
        onTriggerOwnerVault(userEmail);
      }
    }
  };

  const handleConfirmReset = () => {
    audioEngine.play('wrongBuzzer');
    const fresh = isPlayerPreview ? createFreshSave() : resetUserProgress(userEmail);
    setSave(fresh);
    setActiveDoorId(1);
    setResetConfirmOpen(false);
    setSettingsOpen(false);
    setScreen('MENU');
    showToast('Progress reset to Door 01 (0 stars · 0 badges · 3 hints).');
  };

  const totalStars = Object.values(save.level_stars).reduce((acc, n) => acc + n, 0);
  const completedCount = Object.keys(save.level_stars).length;
  const currentUnlockedPlayable = Math.max(1, Math.min(save.unlocked_level, PLAYABLE_DOORS.length));
  const selectedChapter = CHAPTERS.find((c) => c.id === activeChapterId) ?? CHAPTERS[0];
  const isOwnerEmailSignedIn = !isPlayerPreview && isAuthorizedOwnerEmail(userEmail);

  const openDoor = (doorId: number) => {
    audioEngine.unlock();
    audioEngine.play('click');
    setActiveDoorId(doorId);
    setScreen('PLAYING');
  };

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
            onSelectDoor={(id) => setActiveDoorId(id)}
            onOpenLevelSelect={() => setScreen('LEVEL_SELECT')}
            onOpenMainMenu={() => setScreen('MENU')}
          />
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
                      {totalStars} / 15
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
                    Offline Mystery Escape
                  </p>
                  <h1
                    className="mt-1 text-balance text-[26px] leading-tight font-semibold tracking-wider text-[#f7f0e2]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    100-DOORS-ESCAPE
                  </h1>
                  <p className="mt-2 text-xs text-[#bdb3a2] tabular-nums">
                    {completedCount} of {PLAYABLE_DOORS.length} chapter doors escaped · {save.difficulty}
                  </p>

                  <button
                    type="button"
                    onClick={() => openDoor(currentUnlockedPlayable)}
                    className="gold-ripple-btn mt-6 h-12 w-full max-w-[264px] cursor-pointer rounded-xl px-6 text-sm font-bold tracking-wide text-[#171108] transition-transform active:scale-[0.98]"
                  >
                    Play Door {String(currentUnlockedPlayable).padStart(2, '0')}
                  </button>

                  <div className="mt-3 flex w-full max-w-[264px] gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.unlock();
                        audioEngine.play('click');
                        setScreen('LEVEL_SELECT');
                      }}
                      className="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/55 text-xs font-medium text-[#ede5d8] hover:border-[#d4a259]/55"
                    >
                      Chapters (100)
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

                {/* Signed-in account whisper footer */}
                <p className="truncate text-center text-[10px] text-[#9b9180]">
                  {isPlayerPreview ? 'Preview Mode · Fresh Player State' : userEmail}
                </p>
              </div>
            )}

            {/* CHAPTERS & 100 DOORS SELECTION */}
            {screen === 'LEVEL_SELECT' && (
              <div className="relative z-10 flex h-full flex-col p-4">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#f5ede0]" style={{ fontFamily: 'var(--font-display)' }}>
                      5 Chapters · 100 Doors
                    </h2>
                    <p className="text-[11px] text-[#a8a093]">All 5 chapter showcase doors are handcrafted & playable</p>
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

                {/* Chapter Tabs */}
                <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
                  {CHAPTERS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        audioEngine.play('click');
                        setActiveChapterId(ch.id);
                      }}
                      className={`shrink-0 cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        ch.id === activeChapterId
                          ? 'bg-[#d4a259] text-[#130f0a]'
                          : 'border border-white/10 bg-black/45 text-[#c8bfb0] hover:text-white'
                      }`}
                    >
                      Ch {ch.id}
                    </button>
                  ))}
                </div>

                {/* Selected Chapter Showcase Card */}
                <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-0.5">
                  {(() => {
                    const d = PLAYABLE_DOORS.find((p) => p.chapterId === selectedChapter.id)!;
                    const stars = save.level_stars[String(d.doorId)] ?? 0;
                    const best = save.best_times[String(d.doorId)];
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => openDoor(d.doorId)}
                          className="group relative w-full cursor-pointer overflow-hidden rounded-xl border border-[#d4a259]/45 bg-[#120f0d] text-left transition-transform hover:border-[#d4a259] active:scale-[0.99]"
                        >
                          <div className="relative h-36 w-full overflow-hidden">
                            <img
                              src={d.image}
                              alt={d.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#0f0c09] via-black/35 to-transparent" />
                            <div className="absolute right-3 bottom-2 left-3 flex items-end justify-between">
                              <div>
                                <p className="text-[10px] font-medium tracking-wider text-[#e8bf72] uppercase">
                                  Playable Showcase · Door {String(d.doorId).padStart(2, '0')}
                                </p>
                                <h3 className="text-base font-semibold text-[#f7f0e2]" style={{ fontFamily: 'var(--font-display)' }}>
                                  {selectedChapter.name}: {d.title}
                                </h3>
                              </div>
                              <ChevronRight className="h-5 w-5 text-[#e8bf72]" aria-hidden="true" />
                            </div>
                          </div>
                          <div className="p-3">
                            <p className="text-xs leading-relaxed text-[#bdb4a5]">{d.subtitle}</p>
                            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#9e9688] tabular-nums">
                              <span>{d.puzzleType}</span>
                              <span className="flex items-center gap-1 text-[#e8bf72]">
                                {[1, 2, 3].map((n) => (
                                  <Star
                                    key={n}
                                    className={`h-3 w-3 ${n <= stars ? 'fill-[#e6b45c] text-[#e6b45c]' : 'text-[#4c453a]'}`}
                                  />
                                ))}
                                {best !== undefined && <span className="ml-1 text-[#c8bfb0]">{formatSeconds(best)}</span>}
                              </span>
                            </div>
                          </div>
                        </button>

                        {/* Honest roadmap grid for remaining 19 doors */}
                        <div className="rounded-xl border border-white/10 bg-black/45 p-3">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-[#d8d0c2]">
                              Doors {selectedChapter.range[0]}–{selectedChapter.range[1]} Roadmap
                            </span>
                            <span className="text-[#8f877a]">Stage 4 queue</span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-5 gap-1.5">
                            {Array.from({ length: 19 }, (_, idx) => {
                              const num = selectedChapter.range[0] + idx + (selectedChapter.id === 1 ? 1 : 0);
                              const labelNum = num > selectedChapter.range[1] ? selectedChapter.range[0] + idx : num;
                              const isUnlockedByOwner = save.unlocked_level >= labelNum && labelNum > 5;
                              return (
                                <div
                                  key={idx}
                                  className={`flex h-9 items-center justify-center gap-0.5 rounded-md border font-mono text-[10px] tabular-nums ${
                                    isUnlockedByOwner
                                      ? 'border-[#e5be70]/45 bg-[#e5be70]/10 text-[#f3d696]'
                                      : 'border-white/8 bg-white/[0.03] text-[#736c61]'
                                  }`}
                                  title={`Door ${labelNum}`}
                                >
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>{labelNum}</span>
                                </div>
                              );
                            })}
                          </div>
                          <p className="mt-2 text-[10px] leading-relaxed text-[#8f877a]">
                            No fake duplicate rooms: doors above stay sealed until their unique art and puzzle logic are added.
                          </p>
                        </div>
                      </>
                    );
                  })()}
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
                <div className="animate-card-enter w-full max-w-[310px] rounded-2xl border border-[#d4a259]/40 bg-[#121015] p-5 shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    {/* Hidden 5-tap trigger on golden header title */}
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
                      {/* Subtle golden Crown icon ONLY when authorized Owner email is signed in */}
                      {isOwnerEmailSignedIn && (
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.play('click');
                            setSettingsOpen(false);
                            if (isOwnerVerified) {
                              onOpenOwnerDashboard();
                            } else {
                              onTriggerOwnerVault(userEmail);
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

                  <div className="mt-4 space-y-3.5 text-xs text-[#c8bfb0]">
                    <label className="block">
                      <span className="flex justify-between">
                        <span>Music & Rain Ambience</span>
                        <span className="tabular-nums">{Math.round(save.music_volume * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={save.music_volume}
                        onChange={(e) => updateSave({ ...save, music_volume: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[#d4a259]"
                      />
                    </label>

                    <label className="block">
                      <span className="flex justify-between">
                        <span>Sound Effects</span>
                        <span className="tabular-nums">{Math.round(save.sfx_volume * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={save.sfx_volume}
                        onChange={(e) => updateSave({ ...save, sfx_volume: Number(e.target.value) })}
                        className="mt-1.5 w-full accent-[#d4a259]"
                      />
                    </label>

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

        {toastText && (
          <div className="pointer-events-none absolute top-16 left-4 right-4 z-50 rounded-lg border border-[#d4a259]/60 bg-[#14100b]/95 px-3 py-2 text-center text-xs font-medium text-[#fae7bd] shadow-xl">
            {toastText}
          </div>
        )}
      </div>
    </div>
  );
}
