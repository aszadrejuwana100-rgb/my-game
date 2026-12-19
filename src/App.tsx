import React, { useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { GamePortrait } from './components/GamePortrait';
import { ApkChecklistView, GodotProjectView } from './components/GodotStudioView';

type AppTab = 'PLAY' | 'FILES' | 'AUDIT';

export default function App() {
  const [tab, setTab] = useState<AppTab>('PLAY');
  const [muted, setMuted] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-[#0b0a0d] text-[#ece6db]">
      {/* Minimal 3-zone top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-6 border-b border-white/10 bg-[#0b0a0d]/92 px-4 backdrop-blur-md sm:px-6">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setTab('PLAY');
          }}
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-base font-semibold tracking-wide text-[#f4ede2]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <img
            src="/assets/aistudio/100_doors_under_1mb_06fc9d6b.jpg"
            alt="100-doors-escape icon"
            className="h-8 w-8 rounded-lg border border-[#d4a259]/40 object-cover"
          />
          <span>100-doors-escape</span>
        </a>

        <nav className="flex items-center gap-5 text-xs font-medium sm:gap-7 sm:text-sm" aria-label="Workspace views">
          <button
            type="button"
            onClick={() => setTab('PLAY')}
            className={`shrink-0 cursor-pointer whitespace-nowrap border-b-2 py-1 transition-colors ${
              tab === 'PLAY'
                ? 'border-[#d4a259] text-[#f5d9a4]'
                : 'border-transparent text-[#a8a093] hover:text-[#ece6db]'
            }`}
          >
            Play Game
          </button>
          <button
            type="button"
            onClick={() => setTab('FILES')}
            className={`shrink-0 cursor-pointer whitespace-nowrap border-b-2 py-1 transition-colors ${
              tab === 'FILES'
                ? 'border-[#d4a259] text-[#f5d9a4]'
                : 'border-transparent text-[#a8a093] hover:text-[#ece6db]'
            }`}
          >
            Godot Project
          </button>
          <button
            type="button"
            onClick={() => setTab('AUDIT')}
            className={`shrink-0 cursor-pointer whitespace-nowrap border-b-2 py-1 transition-colors ${
              tab === 'AUDIT'
                ? 'border-[#d4a259] text-[#f5d9a4]'
                : 'border-transparent text-[#a8a093] hover:text-[#ece6db]'
            }`}
          >
            APK Checklist
          </button>
        </nav>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium whitespace-nowrap text-[#e4dccf] transition-colors hover:border-[#d4a259]/60"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5 text-[#d4a259]" aria-hidden="true" />}
          <span className="hidden sm:inline">{muted ? 'Muted' : 'Sound On'}</span>
        </button>
      </header>

      <main className="flex flex-1 flex-col">
        {tab === 'PLAY' && <GamePortrait muted={muted} />}
        {tab === 'FILES' && <GodotProjectView />}
        {tab === 'AUDIT' && <ApkChecklistView />}
      </main>
    </div>
  );
}
