import React, { useEffect, useState } from 'react';
import { Award, ChevronRight, Lock, Settings, Star, Trophy, X } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import {
  ACHIEVEMENTS,
  CHAPTERS,
  DEFAULT_SAVE,
  Difficulty,
  formatSeconds,
  loadSaveState,
  MENU_ART,
  persistSaveState,
  PLAYABLE_DOORS,
  SaveState,
} from '../lib/gameData';
import { EscapeRoomLevel } from './EscapeRoomLevel';

type ShellScreen = 'MENU' | 'LEVEL_SELECT' | 'ACHIEVEMENTS' | 'PLAYING';

export function GamePortrait({ muted }: { muted: boolean }) {
  const [screen, setScreen] = useState<ShellScreen>('MENU');
  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [activeDoorId, setActiveDoorId] = useState<number>(1);
  const [activeChapterId, setActiveChapterId] = useState<number>(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const [menuBgFailed, setMenuBgFailed] = useState(false);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioEngine.setVolumes(save.music_volume, save.sfx_volume);
  }, [save.music_volume, save.sfx_volume]);

  const updateSave = (next: SaveState) => {
    setSave(next);
    persistSaveState(next);
  };

  const showToast = (text: string) => {
    setToastText(text);
    window.setTimeout(() => setToastText((curr) => (curr === text ? null : curr)), 3200);
  };

  const handleUnlockAchievement = (id: string) => {
    setSave((prev) => {
      if (prev.achievements.includes(id)) return prev;
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      const next = { ...prev, achievements: [...prev.achievements, id] };
      persistSaveState(next);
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
        unlocked_level: Math.max(prev.unlocked_level, Math.min(doorId + 1, 5)),
        hints_remaining: prev.hints_remaining + bonusHint,
        level_stars: { ...prev.level_stars, [key]: Math.max(prevStars, stars) },
        best_times: {
          ...prev.best_times,
          [key]: prevBest === undefined ? elapsedSec : Math.min(prevBest, elapsedSec),
        },
      };
      persistSaveState(next);
      if (bonusHint > 0) showToast('3 Stars earned! +1 bonus hint added.');
      return next;
    });
  };

  const handleConsumeHint = (): boolean => {
    if (save.hints_remaining <= 0) return false;
    updateSave({ ...save, hints_remaining: save.hints_remaining - 1 });
    return true;
  };

  const totalStars = Object.values(save.level_stars).reduce((acc, n) => acc + n, 0);
  const completedCount = Object.keys(save.level_stars).length;
  const currentDoorMeta = PLAYABLE_DOORS.find((d) => d.doorId === activeDoorId) ?? PLAYABLE_DOORS[0];
  const selectedChapter = CHAPTERS.find((c) => c.id === activeChapterId) ?? CHAPTERS[0];

  const openDoor = (doorId: number) => {
    audioEngine.unlock();
    audioEngine.play('click');
    setActiveDoorId(doorId);
    setScreen('PLAYING');
  };

  return (
    <div className="flex w-full items-center justify-center px-3 py-4 sm:py-6">
      {/* ACTIVE LEVEL STAGE */}
      {screen === 'PLAYING' ? (
        <div className="relative flex flex-col items-center">
          <EscapeRoomLevel
            doorId={activeDoorId}
            hintsRemaining={save.hints_remaining}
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
          {toastText && (
            <div className="pointer-events-none absolute top-20 z-50 rounded-lg border border-[#d4a259]/60 bg-[#14100b]/95 px-4 py-2 text-xs font-medium text-[#fae7bd] shadow-xl">
              {toastText}
            </div>
          )}
        </div>
      ) : (
        /* PORTRAIT SHELL FOR MENU, LEVEL SELECT & ACHIEVEMENTS */
        <div className="relative flex aspect-[9/16] h-[min(86vh,820px)] max-h-[820px] w-auto max-w-full flex-col overflow-hidden rounded-[26px] border border-[#d4a259]/25 bg-[#09080b] shadow-[0_28px_80px_rgba(0,0,0,0.88)]">
          {/* Backdrop art */}
          {!menuBgFailed ? (
            <img
              src={MENU_ART}
              alt="Shadowed stone hallway of ancient doors"
              referrerPolicy="no-referrer"
              onError={() => setMenuBgFailed(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-70"
            />
          ) : (
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#17120e] via-[#0c0a0d] to-[#080709]" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/78 via-black/48 to-black/90" />

          {/* MENU SCREEN (No forced login!) */}
          {screen === 'MENU' && (
            <div className="relative z-10 flex h-full flex-col justify-between p-5">
              {/* Top Stats Strip */}
              <div className="flex items-center justify-between text-xs text-[#d6cec0]">
                <div className="flex items-center gap-2 tabular-nums">
                  <span className="flex items-center gap-1 text-[#f2cb85]">
                    <Star className="h-3.5 w-3.5 fill-[#e6b45c] text-[#e6b45c]" aria-hidden="true" />
                    {totalStars} / 15
                  </span>
                  <span aria-hidden="true" className="text-white/25">·</span>
                  <span>Hints: {save.hints_remaining}</span>
                </div>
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

              {/* Hero Title Lockup */}
              <div className="flex flex-col items-center text-center">
                <svg viewBox="0 0 64 64" className="mb-3 h-12 w-12 text-[#d4a259]" fill="none" aria-hidden="true">
                  <path d="M18 54V28C18 18.6 24.3 11 32 11C39.7 11 46 18.6 46 28V54H18Z" stroke="currentColor" strokeWidth="2.4" />
                  <circle cx="32" cy="30" r="4" stroke="currentColor" strokeWidth="2.2" />
                  <path d="M30 33L28 42H36L34 33" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
                <p className="text-[11px] font-medium tracking-[0.22em] text-[#d4a259] uppercase">
                  100% Offline Escape Puzzle
                </p>
                <h1
                  className="mt-1 text-balance text-[30px] leading-tight font-semibold tracking-wider text-[#f7f0e2]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  100 Doors Mystery
                </h1>
                <p className="mt-2 text-xs text-[#b8afa0] tabular-nums">
                  {completedCount} of 5 playable chapter doors escaped · {save.difficulty}
                </p>

                <button
                  type="button"
                  onClick={() => openDoor(Math.min(save.unlocked_level, 5))}
                  className="mt-6 h-12 w-full max-w-[260px] cursor-pointer rounded-xl bg-[#d4a259] px-6 text-sm font-semibold text-[#130f0a] transition-transform hover:bg-[#e1b46f] active:scale-[0.98]"
                >
                  Play Door {String(Math.min(save.unlocked_level, 5)).padStart(2, '0')}
                </button>

                <div className="mt-3 flex w-full max-w-[260px] gap-2">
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

              {/* Bottom flat hint line */}
              <p className="text-center text-[11px] text-[#9b9385]">
                Tap clues · Inspect & combine items · Solve unique door locks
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

                      {/* Honest roadmap grid for remaining 19 doors in this chapter */}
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
                            return (
                              <div
                                key={idx}
                                className="flex h-9 items-center justify-center gap-0.5 rounded-md border border-white/8 bg-white/[0.03] font-mono text-[10px] text-[#736c61] tabular-nums"
                                title={`Door ${labelNum} — Planned unique room`}
                              >
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>{labelNum}</span>
                              </div>
                            );
                          })}
                        </div>
                        <p className="mt-2 text-[10px] leading-relaxed text-[#8f877a]">
                          No fake duplicate rooms: doors above remain locked until their unique art and puzzle logic are built in Stage 4.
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
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/78 p-4">
              <div className="w-full max-w-[300px] rounded-2xl border border-[#d4a259]/35 bg-[#121015] p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-[#f4ede2]" style={{ fontFamily: 'var(--font-display)' }}>
                    Settings
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(false)}
                    aria-label="Close settings"
                    className="cursor-pointer text-[#a8a093] hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-4 text-xs text-[#c8bfb0]">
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

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.play('wrongBuzzer');
                      updateSave({ ...DEFAULT_SAVE });
                      showToast('Offline progress reset.');
                    }}
                    className="h-9 w-full cursor-pointer rounded-lg border border-red-400/30 bg-red-950/30 text-[11px] font-medium text-red-200 hover:bg-red-950/50"
                  >
                    Reset Saved Progress
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="mt-4 h-10 w-full cursor-pointer rounded-lg bg-[#d4a259] text-xs font-semibold text-[#130f0a]"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {toastText && (
            <div className="pointer-events-none absolute top-14 left-4 right-4 z-50 rounded-lg border border-[#d4a259]/60 bg-[#14100b]/95 px-3 py-2 text-center text-xs font-medium text-[#fae7bd] shadow-xl">
              {toastText}
            </div>
          )}
        </div>
      )}

      {/* Side Quick-Jump Rail on wide desktops (keeps portrait stage unobstructed) */}
      <aside className="ml-8 hidden max-w-[300px] flex-col gap-5 lg:flex">
        <div>
          <p className="text-xs font-medium text-[#d4a259]">5 Unique Handcrafted Doors</p>
          <h2 className="mt-1 text-2xl font-semibold text-[#f4ede2]" style={{ fontFamily: 'var(--font-display)' }}>
            {screen === 'PLAYING' ? currentDoorMeta.title : 'Quick Jump'}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#a8a093]">
            {screen === 'PLAYING'
              ? currentDoorMeta.subtitle
              : 'Every chapter opens with a distinct environment, custom lighting, and working puzzle mechanism.'}
          </p>
        </div>

        <div className="space-y-1.5 border-t border-white/10 pt-4">
          {PLAYABLE_DOORS.map((d) => {
            const isActive = screen === 'PLAYING' && activeDoorId === d.doorId;
            const stars = save.level_stars[String(d.doorId)] ?? 0;
            return (
              <button
                key={d.doorId}
                type="button"
                onClick={() => openDoor(d.doorId)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                  isActive
                    ? 'border-[#d4a259]/60 bg-[#d4a259]/15 text-[#f7e2b5]'
                    : 'border-white/10 bg-white/[0.02] text-[#c8bfb0] hover:border-white/25 hover:text-white'
                }`}
              >
                <span className="truncate">
                  <span className="font-mono text-[#d4a259]">{String(d.doorId).padStart(2, '0')}</span> · {d.title}
                </span>
                <span className="ml-2 flex shrink-0 items-center gap-0.5 tabular-nums">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`h-3 w-3 ${n <= stars ? 'fill-[#e6b45c] text-[#e6b45c]' : 'text-[#3f3930]'}`}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] leading-relaxed text-[#8f877a]">
          Clue highlights stay enabled by default for easy testing. Toggle them with the Eye button in the top HUD.
        </p>
      </aside>
    </div>
  );
}
