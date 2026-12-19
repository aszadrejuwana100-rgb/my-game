import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, Mail, Sparkles } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { registerPlayerAccount, signInPlayerAccount } from '../lib/storage';

const ICON_ASSET = '/assets/aistudio/100_doors_under_1mb_06fc9d6b.jpg';

interface AuthGateProps {
  onAuthSuccess: (email: string) => void;
  onTriggerOwnerVault: (prefillEmail?: string) => void;
}

type AuthMode = 'SIGN_IN' | 'CREATE';

function RisingEmbersCanvas() {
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

    const embers = Array.from({ length: 34 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.9 + Math.random() * 2.1,
      vx: -9 + Math.random() * 18,
      vy: -22 - Math.random() * 34,
      a: 0.25 + Math.random() * 0.55,
      hue: Math.random() > 0.35 ? '245, 198, 102' : '255, 146, 62',
    }));

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const e of embers) {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.y < -10) {
          e.y = h + 10;
          e.x = Math.random() * w;
        }
        if (e.x < -10) e.x = w + 10;
        if (e.x > w + 10) e.x = -10;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${e.hue}, ${e.a})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full opacity-90" aria-hidden="true" />;
}

export function AuthGate({ onAuthSuccess, onTriggerOwnerVault }: AuthGateProps) {
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [mode, setMode] = useState<AuthMode>('SIGN_IN');
  const [tabKey, setTabKey] = useState(0);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cardShake, setCardShake] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  // Hidden 5-tap trigger tracker (no visible Admin/Owner button on login UI)
  const tapTimesRef = useRef<number[]>([]);

  useEffect(() => {
    const t = window.setTimeout(() => setDoorsOpen(true), 180);
    return () => clearTimeout(t);
  }, []);

  const handleSecretTitleTap = () => {
    const now = Date.now();
    const recent = tapTimesRef.current.filter((ts) => now - ts <= 2400);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 5) {
      tapTimesRef.current = [];
      audioEngine.unlock();
      audioEngine.play('dialClick');
      onTriggerOwnerVault(email.trim());
    }
  };

  const switchMode = (next: AuthMode) => {
    if (next === mode) return;
    audioEngine.unlock();
    audioEngine.play('click');
    setMode(next);
    setTabKey((k) => k + 1);
    setError('');
    setConfirmPassword('');
  };

  const triggerShake = () => {
    setCardShake(false);
    requestAnimationFrame(() => {
      setCardShake(true);
      window.setTimeout(() => setCardShake(false), 380);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || unlocking) return;
    audioEngine.unlock();
    setError('');

    if (mode === 'CREATE' && password !== confirmPassword) {
      audioEngine.play('wrongBuzzer');
      setError('Passwords do not match. Please re-enter.');
      triggerShake();
      return;
    }

    setBusy(true);
    const res =
      mode === 'SIGN_IN'
        ? await signInPlayerAccount(email, password)
        : await registerPlayerAccount(email, password);
    setBusy(false);

    if (!res.ok) {
      audioEngine.play('wrongBuzzer');
      setError(res.error);
      triggerShake();
      return;
    }

    // Play golden Seal Unlocked flash + door open into Main Menu
    audioEngine.play('doorUnlock');
    setUnlocking(true);
    window.setTimeout(() => {
      onAuthSuccess(res.email);
    }, 820);
  };

  return (
    <div className="obsidian-backdrop relative flex h-full w-full items-center justify-center overflow-hidden px-4 py-5">
      {/* Background atmospheric glow + rising golden embers */}
      <div className="animate-godray pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_28%,rgba(232,182,94,0.22)_0%,transparent_58%)] mix-blend-screen" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,transparent_38%,rgba(0,0,0,0.8)_100%)]" />
      <RisingEmbersCanvas />

      {/* Glassmorphic obsidian card with rotating golden light-border sweep */}
      <div
        className={`relative z-10 w-full max-w-[356px] overflow-hidden rounded-[26px] p-[1.5px] shadow-[0_28px_90px_rgba(0,0,0,0.92)] ${
          cardShake ? 'animate-shake' : 'animate-card-3d'
        }`}
      >
        {/* Oversized rotating conic-gradient sheen clipped to crisp 1.5px border */}
        <div
          aria-hidden="true"
          className="animate-border-sweep pointer-events-none absolute top-1/2 left-1/2 h-[220%] w-[220%] bg-[conic-gradient(from_0deg,transparent_0deg,transparent_220deg,rgba(242,199,112,0.9)_280deg,rgba(255,232,168,1)_310deg,transparent_360deg)]"
        />

        <div className="relative overflow-hidden rounded-[24.5px] bg-[#0e0b0a]/92 px-5 py-6 backdrop-blur-xl">
          {/* Seal Unlocked overlay flash */}
          {unlocking && (
            <div className="animate-seal-flash pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[radial-gradient(circle,rgba(255,222,138,0.85)_0%,rgba(212,162,89,0.32)_46%,rgba(0,0,0,0.4)_100%)]">
              <div className="flex flex-col items-center gap-2 rounded-xl border border-[#fae2a0]/75 bg-black/82 px-5 py-3 shadow-2xl">
                <Sparkles className="h-5 w-5 text-[#f7d78c]" aria-hidden="true" />
                <span
                  className="text-xs font-semibold tracking-[0.22em] text-[#fae0a2] uppercase"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Seal Unlocked
                </span>
              </div>
            </div>
          )}

          {/* Brand Emblem + Title (Hidden 5-tap Owner trigger) */}
          <div className="flex flex-col items-center text-center">
            <button
              type="button"
              onClick={handleSecretTitleTap}
              className="group flex cursor-pointer flex-col items-center focus:outline-none"
              aria-label="100-DOORS-ESCAPE emblem"
            >
              <div className="relative h-16 w-16 overflow-hidden rounded-2xl border border-[#e5be70]/60 shadow-[0_0_26px_rgba(212,162,89,0.34)] transition-transform group-active:scale-95">
                <img src={ICON_ASSET} alt="100-DOORS-ESCAPE" className="h-full w-full object-cover" draggable={false} />
              </div>
              <h1
                className="mt-3 text-[20px] font-semibold tracking-[0.12em] text-[#f7eedc]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                100-DOORS-ESCAPE
              </h1>
            </button>
            <p className="mt-1 text-[11px] tracking-wide text-[#b5a78f]">
              {mode === 'SIGN_IN' ? 'Enter your seal to resume your escape' : 'Forge your offline explorer account'}
            </p>
          </div>

          {/* Animated 3D Tab Switcher */}
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/55 p-1">
            <button
              type="button"
              onClick={() => switchMode('SIGN_IN')}
              className={`h-9 cursor-pointer rounded-lg text-xs font-semibold transition-all duration-200 ${
                mode === 'SIGN_IN'
                  ? 'bg-gradient-to-r from-[#d4a259] to-[#e6be72] text-[#171108] shadow-[0_4px_14px_rgba(212,162,89,0.35)]'
                  : 'text-[#afa38e] hover:text-[#f2e8d6]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('CREATE')}
              className={`h-9 cursor-pointer rounded-lg text-xs font-semibold transition-all duration-200 ${
                mode === 'CREATE'
                  ? 'bg-gradient-to-r from-[#d4a259] to-[#e6be72] text-[#171108] shadow-[0_4px_14px_rgba(212,162,89,0.35)]'
                  : 'text-[#afa38e] hover:text-[#f2e8d6]'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Form with Floating Labels */}
          <form key={tabKey} onSubmit={handleSubmit} className="animate-tab-morph mt-5 space-y-3.5">
            {/* Email Floating Field */}
            <div className="relative">
              <Mail
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#b89a64]"
                aria-hidden="true"
              />
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder=" "
                autoComplete="email"
                required
                className="peer h-12 w-full rounded-xl border border-white/15 bg-black/55 pt-4 pr-3.5 pb-1 pl-10 text-sm text-[#f7eedc] transition-all focus:border-[#e5be70] focus:shadow-[0_0_0_3px_rgba(229,190,112,0.18)] focus:outline-none"
              />
              <label
                htmlFor="auth-email"
                className="pointer-events-none absolute top-1/2 left-10 -translate-y-1/2 text-xs text-[#9e917d] transition-all peer-focus:top-2.5 peer-focus:text-[10px] peer-focus:font-medium peer-focus:text-[#e8c375] peer-[:not(:placeholder-shown)]:top-2.5 peer-[:not(:placeholder-shown)]:text-[10px] peer-[:not(:placeholder-shown)]:text-[#cbb382]"
              >
                Email Address
              </label>
            </div>

            {/* Password Floating Field */}
            <div className="relative">
              <Lock
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#b89a64]"
                aria-hidden="true"
              />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder=" "
                autoComplete={mode === 'SIGN_IN' ? 'current-password' : 'new-password'}
                required
                className="peer h-12 w-full rounded-xl border border-white/15 bg-black/55 pt-4 pr-11 pb-1 pl-10 text-sm text-[#f7eedc] transition-all focus:border-[#e5be70] focus:shadow-[0_0_0_3px_rgba(229,190,112,0.18)] focus:outline-none"
              />
              <label
                htmlFor="auth-password"
                className="pointer-events-none absolute top-1/2 left-10 -translate-y-1/2 text-xs text-[#9e917d] transition-all peer-focus:top-2.5 peer-focus:text-[10px] peer-focus:font-medium peer-focus:text-[#e8c375] peer-[:not(:placeholder-shown)]:top-2.5 peer-[:not(:placeholder-shown)]:text-[10px] peer-[:not(:placeholder-shown)]:text-[#cbb382]"
              >
                {mode === 'SIGN_IN' ? 'Password' : 'Password (min 6 characters)'}
              </label>
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-1 flex w-9 cursor-pointer items-center justify-center text-[#9e917d] hover:text-[#f0ca7b]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {/* Confirm Password for Create Account */}
            {mode === 'CREATE' && (
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#b89a64]"
                  aria-hidden="true"
                />
                <input
                  id="auth-confirm"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder=" "
                  autoComplete="new-password"
                  required
                  className="peer h-12 w-full rounded-xl border border-white/15 bg-black/55 pt-4 pr-3.5 pb-1 pl-10 text-sm text-[#f7eedc] transition-all focus:border-[#e5be70] focus:shadow-[0_0_0_3px_rgba(229,190,112,0.18)] focus:outline-none"
                />
                <label
                  htmlFor="auth-confirm"
                  className="pointer-events-none absolute top-1/2 left-10 -translate-y-1/2 text-xs text-[#9e917d] transition-all peer-focus:top-2.5 peer-focus:text-[10px] peer-focus:font-medium peer-focus:text-[#e8c375] peer-[:not(:placeholder-shown)]:top-2.5 peer-[:not(:placeholder-shown)]:text-[10px] peer-[:not(:placeholder-shown)]:text-[#cbb382]"
                >
                  Confirm Password
                </label>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[#e06a52]/55 bg-[#2a110d]/85 px-3 py-2 text-center text-xs font-medium text-[#ffcec2]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || unlocking}
              className="gold-ripple-btn mt-1 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-xs font-bold tracking-[0.14em] text-[#171108] uppercase transition-transform active:scale-[0.98] disabled:opacity-65"
            >
              <span>
                {busy
                  ? mode === 'SIGN_IN'
                    ? 'Verifying...'
                    : 'Forging Seal...'
                  : mode === 'SIGN_IN'
                    ? 'Enter Sanctuary'
                    : 'Create Account'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="mt-4 text-center text-[10px] leading-relaxed text-[#8d8271]">
            Progress is saved privately per account on this device. Every new account begins at Door 01.
          </p>
        </div>
      </div>

      {/* Heavy Stone-and-Gold Temple Doors Slide Apart on Entrance */}
      <div
        aria-hidden="true"
        className={`temple-door-left pointer-events-none fixed inset-y-0 left-0 z-30 w-1/2 border-r-2 border-[#d4a259]/75 bg-[linear-gradient(90deg,#08070a_0%,#15100c_72%,#24190f_100%)] shadow-[inset_-12px_0_32px_rgba(212,162,89,0.18)] ${
          doorsOpen ? 'is-open' : ''
        }`}
      >
        <div className="absolute inset-y-12 right-5 w-[2px] bg-gradient-to-b from-transparent via-[#d4a259]/55 to-transparent" />
      </div>
      <div
        aria-hidden="true"
        className={`temple-door-right pointer-events-none fixed inset-y-0 right-0 z-30 w-1/2 border-l-2 border-[#d4a259]/75 bg-[linear-gradient(270deg,#08070a_0%,#15100c_72%,#24190f_100%)] shadow-[inset_12px_0_32px_rgba(212,162,89,0.18)] ${
          doorsOpen ? 'is-open' : ''
        }`}
      >
        <div className="absolute inset-y-12 left-5 w-[2px] bg-gradient-to-b from-transparent via-[#d4a259]/55 to-transparent" />
      </div>

      {/* Golden Keyhole Zoom Flash */}
      {doorsOpen && (
        <div
          aria-hidden="true"
          className="animate-keyhole-zoom pointer-events-none fixed inset-0 z-40 flex items-center justify-center"
        >
          <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#f6d98c] bg-[radial-gradient(circle,rgba(255,229,158,0.8)_0%,rgba(212,162,89,0.2)_60%,transparent_100%)] shadow-[0_0_48px_rgba(242,199,112,0.7)]">
            <KeyRound className="h-9 w-9 text-[#1c1308]" />
          </div>
        </div>
      )}
    </div>
  );
}
