import React, { useEffect, useRef, useState } from 'react';
import { CRYPTEX_ART, MENU_ART, PLAYABLE_DOORS } from '../lib/gameData';
import { getActiveSessionEmail } from '../lib/storage';
import { initializeSecureVault } from '../security/secureVault';

const ICON_ASSET = './assets/aistudio/100_doors_under_1mb_06fc9d6b.jpg';

const PRELOAD_IMAGES = [
  ICON_ASSET,
  MENU_ART,
  CRYPTEX_ART,
  ...PLAYABLE_DOORS.map((d) => d.image),
];

function GoldenDustCanvas() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    const w = 420;
    const h = 760;
    canvas.width = w;
    canvas.height = h;

    const particles = Array.from({ length: 42 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.7 + Math.random() * 1.9,
      vx: -5 + Math.random() * 10,
      vy: -14 - Math.random() * 20,
      a: 0.16 + Math.random() * 0.5,
    }));

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -8) {
          p.y = h + 8;
          p.x = Math.random() * w;
        }
        if (p.x < -8) p.x = w + 8;
        if (p.x > w + 8) p.x = -8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(244, 206, 128, ${p.a})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />;
}

interface CinematicLoaderProps {
  onComplete: (sessionEmail: string | null) => void;
}

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    const done = () => resolve();
    img.onload = done;
    img.onerror = done;
    img.src = src;
    if (img.complete) resolve();
  });
}

export function CinematicLoader({ onComplete }: CinematicLoaderProps) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('Initializing Puzzle Engine...');
  const [openingDoors, setOpeningDoors] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      const totalSteps = PRELOAD_IMAGES.length + 3;
      let completed = 0;

      const advance = (label: string) => {
        if (cancelled) return;
        completed += 1;
        setStatus(label);
        setProgress(Math.min(100, Math.round((completed / totalSteps) * 100)));
      };

      // Step 1: Engine init
      await new Promise((r) => window.setTimeout(r, 180));
      advance('Loading Ancient Chamber Textures...');

      // Step 2: Actually preload every real image asset
      for (let i = 0; i < PRELOAD_IMAGES.length; i++) {
        await preloadImage(PRELOAD_IMAGES[i]);
        if (i === Math.floor(PRELOAD_IMAGES.length / 2)) {
          advance('Loading Cryptic Artifacts & Audio...');
        } else {
          advance('Loading Ancient Chamber Textures...');
        }
      }

      // Step 3: Wait for web fonts
      if (document.fonts?.ready) {
        try {
          await Promise.race([
            document.fonts.ready,
            new Promise((r) => window.setTimeout(r, 600)),
          ]);
        } catch {
          // ignore
        }
      }
      advance('Verifying Player Seal...');

      // Step 4: Initialize dual persistent vault (IndexedDB + localStorage) & verify signatures
      const vaultReport = await initializeSecureVault();
      advance(
        vaultReport.restoredFromTamper
          ? 'Integrity Verified · Restored Safe State...'
          : vaultReport.restoredFromClearedLocal
            ? 'Restoring Account From Permanent Vault...'
            : 'Preparing Escape Doors...',
      );
      const sessionEmail = getActiveSessionEmail();
      await new Promise((r) => window.setTimeout(r, 220));

      if (cancelled) return;
      await new Promise((r) => window.setTimeout(r, 240));
      if (cancelled) return;

      // Trigger golden door-parting transition
      setOpeningDoors(true);
      await new Promise((r) => window.setTimeout(r, 820));
      if (!cancelled) onComplete(sessionEmail);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [onComplete]);

  return (
    <div className="obsidian-backdrop relative flex h-full w-full flex-col items-center justify-center overflow-hidden">
      {/* Volumetric gold rays */}
      <div className="animate-godray pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgba(232,188,104,0.22)_0%,transparent_58%)] mix-blend-screen" />
      <GoldenDustCanvas />

      {/* Center Content — fades softly as doors part */}
      <div
        className={`relative z-10 flex w-full max-w-[320px] flex-col items-center px-6 text-center transition-opacity duration-500 ${
          openingDoors ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Rotating Golden 100-DOORS Emblem */}
        <div className="relative flex h-40 w-40 items-center justify-center">
          <svg
            viewBox="0 0 180 180"
            className="animate-emblem-spin absolute inset-0 h-full w-full text-[#d4a259]/75"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="90" cy="90" r="82" stroke="currentColor" strokeWidth="1.2" strokeDasharray="6 8" />
            <circle cx="90" cy="90" r="74" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.45" />
            {Array.from({ length: 12 }, (_, i) => {
              const angle = (i * Math.PI * 2) / 12;
              const x1 = 90 + Math.cos(angle) * 66;
              const y1 = 90 + Math.sin(angle) * 66;
              const x2 = 90 + Math.cos(angle) * 74;
              const y2 = 90 + Math.sin(angle) * 74;
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f3cf85" strokeWidth="1.8" strokeLinecap="round" />;
            })}
          </svg>
          <svg
            viewBox="0 0 180 180"
            className="animate-emblem-spin-rev absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] text-[#e8bf72]/45"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="90" cy="90" r="66" stroke="currentColor" strokeWidth="1" strokeDasharray="2 10" />
          </svg>
          <div className="animate-emblem-pulse relative h-24 w-24 overflow-hidden rounded-full border-2 border-[#e5be70] shadow-[0_0_32px_rgba(212,162,89,0.45)]">
            <img
              src={ICON_ASSET}
              alt="100-DOORS-ESCAPE emblem"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <h1
          className="mt-7 text-[22px] font-semibold tracking-[0.14em] text-[#f5ecd9]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          100-DOORS-ESCAPE
        </h1>
        <p className="mt-1.5 text-[11px] tracking-[0.2em] text-[#c7a76c] uppercase">
          Ancient Chamber Edition
        </p>

        {/* Sleek Metallic Gold Progress Bar */}
        <div className="mt-8 w-full">
          <div className="relative h-2 w-full overflow-hidden rounded-full border border-[#d4a259]/35 bg-[#120f0b]">
            <div
              className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#8f6225] via-[#e2b45d] to-[#f9dfa2] transition-[width] duration-200 ease-out"
              style={{ width: `${progress}%` }}
            >
              <div className="animate-shimmer absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/60 to-transparent" />
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[11px]">
            <span className="truncate pr-2 text-[#b8ab95]">{status}</span>
            <span className="shrink-0 font-mono font-medium text-[#efd08e] tabular-nums">{progress}%</span>
          </div>
        </div>
      </div>

      {/* Golden door-parting panels triggered cleanly at 100% */}
      <div
        className={`pointer-events-none fixed inset-y-0 left-0 z-20 w-1/2 border-r-2 border-[#e5be70]/70 bg-gradient-to-r from-[#070608] via-[#130e09] to-[#1e150c] transition-transform duration-700 ease-in-out ${
          openingDoors ? '-translate-x-full opacity-95' : 'translate-x-0 opacity-0'
        }`}
      />
      <div
        className={`pointer-events-none fixed inset-y-0 right-0 z-20 w-1/2 border-l-2 border-[#e5be70]/70 bg-gradient-to-l from-[#070608] via-[#130e09] to-[#1e150c] transition-transform duration-700 ease-in-out ${
          openingDoors ? 'translate-x-full opacity-95' : 'translate-x-0 opacity-0'
        }`}
      />
      {openingDoors && (
        <div className="animate-seal-flash pointer-events-none absolute inset-0 z-30 bg-[radial-gradient(circle,rgba(255,224,148,0.85)_0%,rgba(212,162,89,0.28)_38%,transparent_72%)]" />
      )}
    </div>
  );
}
