// src/components/LevelCompleteJourney.tsx
// Pro-grade 3-Phase Cinematic Transition:
// Phase 1: Speed-based Praise ("INTELLIGENT!", "WONDERFUL!", "GREAT!")
// Phase 2: 3D Perspective Door Unlock & Volumetric Light Spill
// Phase 3: 60fps Canvas 3D Corridor Journey to Next Level

import React, { useEffect, useRef, useState } from 'react';
import { LockOpen } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';

export interface LevelCompleteJourneyProps {
  completedLevel: number;
  nextLevel: number;
  completionTimeSec: number;
  timeBonusTargetSec: number;
  chapterName: string;
  nextChapterName: string;
  accentColor?: string;
  onJourneyComplete: () => void;
}

type AnimationPhase = 'praise' | 'door_open' | 'journey' | 'fade_out';

interface PraiseRank {
  title: string;
  subtitle: string;
  stars: number;
  badgeColor: string;
  glowColor: string;
}

function getPraiseRank(timeSec: number, targetSec: number): PraiseRank {
  const ratio = timeSec / Math.max(10, targetSec);
  if (ratio <= 0.45) {
    return {
      title: 'INTELLIGENT!',
      subtitle: 'GENIUS SPEED · FLAWLESS LOGIC',
      stars: 3,
      badgeColor: '#FFD700',
      glowColor: 'rgba(255, 215, 0, 0.75)',
    };
  }
  if (ratio <= 0.85) {
    return {
      title: 'WONDERFUL!',
      subtitle: 'SHARP MIND · FAST ESCAPE',
      stars: 3,
      badgeColor: '#00F5D4',
      glowColor: 'rgba(0, 245, 212, 0.7)',
    };
  }
  return {
    title: 'GREAT!',
    subtitle: 'DOOR UNLOCKED · MYSTERY SOLVED',
    stars: 2,
    badgeColor: '#A78BFA',
    glowColor: 'rgba(167, 139, 250, 0.7)',
  };
}

export const LevelCompleteJourney: React.FC<LevelCompleteJourneyProps> = ({
  completedLevel,
  nextLevel,
  completionTimeSec,
  timeBonusTargetSec,
  chapterName,
  nextChapterName,
  accentColor = '#D4AF37',
  onJourneyComplete,
}) => {
  const [phase, setPhase] = useState<AnimationPhase>('praise');
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [cameraZoom, setCameraZoom] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const finishedRef = useRef(false);
  const phaseRef = useRef<AnimationPhase>('praise');
  const onCompleteRef = useRef(onJourneyComplete);
  onCompleteRef.current = onJourneyComplete;

  const rank = getPraiseRank(completionTimeSec, timeBonusTargetSec);

  const finishNow = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Master Choreography Timeline (Total ~5.45 seconds)
  useEffect(() => {
    audioEngine.playCinematicCue('chime');
    const t1 = window.setTimeout(() => {
      setPhase('door_open');
      audioEngine.playCinematicCue('unlock');
    }, 1750);
    const t2 = window.setTimeout(() => {
      setDoorsOpen(true);
    }, 2050);
    const t3 = window.setTimeout(() => {
      setCameraZoom(true);
      setPhase('journey');
      audioEngine.playCinematicCue('whoosh');
    }, 3350);
    const t4 = window.setTimeout(() => {
      setPhase('fade_out');
    }, 4950);
    const t5 = window.setTimeout(() => {
      finishNow();
    }, 5450);

    return () => {
      [t1, t2, t3, t4, t5].forEach(clearTimeout);
    };
  }, []);

  // 60fps HTML5 Canvas Engine: Celebration Sparks -> Light Beams -> 3D Corridor Tunnel
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    interface Particle {
      x: number;
      y: number;
      z: number;
      size: number;
      alpha: number;
    }

    const stars: Particle[] = Array.from({ length: 130 }, () => ({
      x: (Math.random() - 0.5) * 1600,
      y: (Math.random() - 0.5) * 1600,
      z: Math.random() * 1000 + 80,
      size: Math.random() * 2.4 + 0.8,
      alpha: Math.random() * 0.8 + 0.2,
    }));

    const corridorRings = Array.from({ length: 10 }, (_, i) => i * 110);
    let speed = 2.5;

    const render = () => {
      const currentPhase = phaseRef.current;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;
      ctx.clearRect(0, 0, w, h);

      const targetSpeed =
        currentPhase === 'journey' || currentPhase === 'fade_out'
          ? 32
          : currentPhase === 'door_open'
            ? 9
            : 2.5;
      speed += (targetSpeed - speed) * 0.06;

      // 3D Architectural Archway Tunnel during Journey
      if (currentPhase === 'journey' || currentPhase === 'fade_out') {
        for (let i = 0; i < corridorRings.length; i++) {
          corridorRings[i] -= speed * 0.85;
          if (corridorRings[i] <= 15) corridorRings[i] += 1100;
          const depth = corridorRings[i];
          const scale = 320 / depth;
          const rw = Math.min(w * 2.2, 240 * scale);
          const rh = Math.min(h * 2.2, 420 * scale);
          const opacity = Math.max(0, Math.min(0.65, 1 - depth / 1100));
          ctx.strokeStyle = accentColor;
          ctx.globalAlpha = opacity * 0.72;
          ctx.lineWidth = Math.max(1, 3 * scale * 0.25);
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(cx - rw / 2, cy - rh / 2, rw, rh, Math.max(4, 18 * scale * 0.2));
          } else {
            ctx.rect(cx - rw / 2, cy - rh / 2, rw, rh);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // 3D Golden Dust / Warp Light Streaks
      for (const p of stars) {
        p.z -= speed;
        if (p.z <= 10) {
          p.z = 1000;
          p.x = (Math.random() - 0.5) * 1600;
          p.y = (Math.random() - 0.5) * 1600;
        }
        const k = 300 / p.z;
        const px = cx + p.x * k;
        const py = cy + p.y * k;
        const prevK = 300 / (p.z + speed * 2.2);
        const prevX = cx + p.x * prevK;
        const prevY = cy + p.y * prevK;
        if (px < -40 || px > w + 40 || py < -40 || py > h + 40) continue;

        const radius = Math.max(0.8, p.size * k * 0.85);
        ctx.strokeStyle = currentPhase === 'praise' ? rank.badgeColor : accentColor;
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = Math.min(1, (1 - p.z / 1000) * p.alpha);

        if (currentPhase === 'journey' || currentPhase === 'fade_out') {
          ctx.lineWidth = Math.min(3.5, radius);
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(px, py);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [accentColor, rank.badgeColor]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden select-none"
      style={{
        background: 'radial-gradient(circle at center, #1b1626 0%, #07060b 80%)',
      }}
      role="dialog"
      aria-label={`Level ${completedLevel} complete transition to Level ${nextLevel}`}
    >
      {/* 60fps Particle & 3D Corridor Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      />

      {/* PHASE 1: SPEED-BASED PRAISE OVERLAY */}
      {phase === 'praise' && (
        <div className="animate-lcj-pop relative z-10 max-w-[90vw] px-6 py-7 text-center">
          <div className="mb-4 flex justify-center gap-3.5">
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className="animate-lcj-star inline-block leading-none"
                style={{
                  fontSize: idx === 1 ? 48 : 38,
                  color: idx < rank.stars ? rank.badgeColor : 'rgba(255,255,255,0.18)',
                  textShadow: idx < rank.stars ? `0 0 24px ${rank.glowColor}` : 'none',
                  animationDelay: `${0.15 + idx * 0.14}s`,
                }}
              >
                ★
              </span>
            ))}
          </div>

          <h2
            className="text-[clamp(2.3rem,9vw,3.8rem)] leading-[1.05] font-black tracking-[0.08em] text-white"
            style={{
              fontFamily: 'var(--font-display)',
              textShadow: `0 0 28px ${rank.glowColor}, 0 4px 20px rgba(0,0,0,0.85)`,
            }}
          >
            {rank.title}
          </h2>

          <p
            className="mt-2.5 text-xs font-bold tracking-[0.22em] uppercase"
            style={{ color: rank.badgeColor }}
          >
            {rank.subtitle}
          </p>

          <div
            className="mt-5 inline-flex items-center gap-3 rounded-full border bg-white/[0.07] px-5 py-2.5 text-xs font-semibold text-[#f3f4f6] backdrop-blur-md tabular-nums"
            style={{ borderColor: `${rank.badgeColor}66` }}
          >
            <span>DOOR {String(completedLevel).padStart(4, '0')}</span>
            <span className="opacity-35">·</span>
            <span style={{ color: rank.badgeColor }}>{completionTimeSec.toFixed(1)}s</span>
          </div>
          <p className="mt-2 text-[11px] tracking-wider text-[#b5aa98] uppercase">{chapterName}</p>
        </div>
      )}

      {/* PHASE 2 & 3: 3D PERSPECTIVE MYSTERY VAULT DOOR + CAMERA FLY-THROUGH */}
      {(phase === 'door_open' || phase === 'journey' || phase === 'fade_out') && (
        <div
          className={`relative z-10 h-[min(62vh,460px)] w-[min(76vw,300px)] ${
            phase === 'door_open' && !doorsOpen ? 'animate-lcj-door-shake' : ''
          }`}
          style={{
            perspective: '1100px',
            transform: cameraZoom ? 'scale(3.4)' : 'scale(1)',
            opacity: phase === 'journey' || phase === 'fade_out' ? 0 : 1,
            transition:
              'transform 1.35s cubic-bezier(0.55, 0.05, 0.25, 1), opacity 0.9s ease-in',
          }}
        >
          {/* Outer Stone/Metal Arch Frame */}
          <div
            className="relative h-full w-full overflow-visible rounded-t-[18px] rounded-b-[4px] border-4 bg-[#050408]"
            style={{
              borderColor: accentColor,
              boxShadow: `0 0 55px ${accentColor}55, inset 0 0 40px rgba(0,0,0,0.9)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Volumetric Golden Portal Light Inside Open Door */}
            <div
              className="absolute inset-0 rounded-t-[14px]"
              style={{
                background: `radial-gradient(circle at 50% 48%, #FFFFFF 0%, ${accentColor} 38%, rgba(0,0,0,0.95) 85%)`,
                opacity: doorsOpen ? 1 : 0.15,
                transition: 'opacity 0.9s ease-out',
                boxShadow: doorsOpen ? `0 0 110px 28px ${accentColor}` : 'none',
              }}
            />

            {/* LEFT 3D DOOR PANEL */}
            <div
              className="absolute top-0 left-0 flex h-full w-1/2 items-center justify-end rounded-tl-[14px] border-r-2 pr-2.5"
              style={{
                transformOrigin: 'left center',
                transform: doorsOpen ? 'rotateY(-112deg)' : 'rotateY(0deg)',
                transition: 'transform 1.25s cubic-bezier(0.22, 1, 0.36, 1)',
                background: 'linear-gradient(135deg, #272133 0%, #14111c 65%, #0c0a12 100%)',
                borderColor: accentColor,
                boxShadow: 'inset -6px 0 18px rgba(0,0,0,0.75)',
                backfaceVisibility: 'hidden',
              }}
            >
              <div
                className="h-16 w-7 rounded-md border-2 bg-black/55"
                style={{
                  borderColor: accentColor,
                  boxShadow: `0 0 16px ${accentColor}88`,
                }}
              />
            </div>

            {/* RIGHT 3D DOOR PANEL */}
            <div
              className="absolute top-0 right-0 flex h-full w-1/2 items-center justify-start rounded-tr-[14px] border-l-2 pl-2.5"
              style={{
                transformOrigin: 'right center',
                transform: doorsOpen ? 'rotateY(112deg)' : 'rotateY(0deg)',
                transition: 'transform 1.25s cubic-bezier(0.22, 1, 0.36, 1)',
                background: 'linear-gradient(225deg, #272133 0%, #14111c 65%, #0c0a12 100%)',
                borderColor: accentColor,
                boxShadow: 'inset 6px 0 18px rgba(0,0,0,0.75)',
                backfaceVisibility: 'hidden',
              }}
            >
              <div
                className="h-16 w-7 rounded-md border-2 bg-black/55"
                style={{
                  borderColor: accentColor,
                  boxShadow: `0 0 16px ${accentColor}88`,
                }}
              />
            </div>

            {/* Center Glowing Keyhole Emblem */}
            <div
              className="pointer-events-none absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] text-[#120e1a]"
              style={{
                borderColor: accentColor,
                background: `radial-gradient(circle, #fff 0%, ${accentColor} 60%, #111 100%)`,
                boxShadow: `0 0 36px ${accentColor}`,
                opacity: doorsOpen ? 0 : 1,
                transition: 'opacity 0.28s ease-out',
              }}
            >
              <LockOpen className="h-7 w-7" aria-hidden="true" />
            </div>

            {/* Top Door Plaque */}
            <div
              className="absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border bg-[#120f1c] px-4 py-1 text-xs font-extrabold tracking-[0.18em] uppercase tabular-nums"
              style={{
                borderColor: accentColor,
                color: accentColor,
                boxShadow: `0 0 20px ${accentColor}44`,
              }}
            >
              DOOR {String(nextLevel).padStart(4, '0')}
            </div>
          </div>
        </div>
      )}

      {/* PHASE 3: WARP TUNNEL NEXT-LEVEL CALLOUT */}
      {(phase === 'journey' || phase === 'fade_out') && (
        <div className="animate-lcj-pulse pointer-events-none absolute inset-x-6 z-20 text-center">
          <p
            className="text-[11px] font-bold tracking-[0.28em] uppercase"
            style={{ color: accentColor }}
          >
            Entering Next Chamber
          </p>
          <p
            className="mt-1.5 text-2xl font-bold tracking-wider text-white sm:text-3xl tabular-nums"
            style={{
              fontFamily: 'var(--font-display)',
              textShadow: `0 0 26px ${accentColor}`,
            }}
          >
            DOOR {String(nextLevel).padStart(4, '0')}
          </p>
          <p className="mt-1 text-xs font-medium tracking-widest text-[#e5dccb] uppercase">
            {nextChapterName}
          </p>
        </div>
      )}

      {/* Final soft flash fade out */}
      <div
        className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-500"
        style={{
          background: `radial-gradient(circle at center, #ffffff 0%, ${accentColor} 60%, #07060b 100%)`,
          opacity: phase === 'fade_out' ? 0.96 : 0,
        }}
        aria-hidden="true"
      />

      {/* Skip Transition Button */}
      <button
        type="button"
        onClick={finishNow}
        className="absolute right-4 bottom-5 z-40 cursor-pointer rounded-full border border-white/20 bg-black/55 px-4 py-1.5 text-[11px] font-semibold tracking-wider text-[#e8dfcf] uppercase backdrop-blur-sm transition-colors hover:border-[#e5be70]/70 hover:text-white"
      >
        Skip
      </button>
    </div>
  );
};
