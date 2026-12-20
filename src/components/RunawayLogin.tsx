import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Upload } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { AccountBackupModal } from './AccountBackupModal';

export interface RunawayLoginProps {
  onAuthenticate: (
    email: string,
    password: string,
    mode: 'login' | 'register',
  ) => Promise<{ ok: true; email: string } | { ok: false; error?: string } | boolean>;
  onTransitionComplete?: (email?: string) => void;
  onTriggerOwnerVault?: () => void;
}

type Stage = 'idle' | 'signing' | 'done' | 'exiting';

interface TrailState {
  id: number;
  visible: boolean;
  fromPx: number;
  toPx: number;
}

export const RunawayLogin: React.FC<RunawayLoginProps> = ({
  onAuthenticate,
  onTransitionComplete,
  onTriggerOwnerVault,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [offsetX, setOffsetX] = useState(0);
  const [stage, setStage] = useState<Stage>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [trail, setTrail] = useState<TrailState>({ id: 0, visible: false, fromPx: 0, toPx: 0 });
  const [wakeDir, setWakeDir] = useState<'left' | 'right' | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const lastDodgeTime = useRef(0);
  const prevValidRef = useRef(false);
  const authedEmailRef = useRef<string | undefined>(undefined);
  const secretTapTimesRef = useRef<number[]>([]);

  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isPasswordValid = password.length >= 8;
  const validCount = (isEmailValid ? 1 : 0) + (isPasswordValid ? 1 : 0);
  const isFormValid = validCount === 2;

  // Snap smoothly back to center with directional cyan wake when both fields become valid
  useEffect(() => {
    if (isFormValid && !prevValidRef.current) {
      if (offsetX !== 0) {
        setWakeDir(offsetX > 0 ? 'right' : 'left');
        window.setTimeout(() => setWakeDir(null), 540);
      }
      setOffsetX(0);
      setTrail((t) => ({ ...t, visible: false }));
    }
    prevValidRef.current = isFormValid;
  }, [isFormValid, offsetX]);

  const handleSecretTap = () => {
    if (!onTriggerOwnerVault) return;
    const now = Date.now();
    const recent = secretTapTimesRef.current.filter((ts) => now - ts <= 3000);
    recent.push(now);
    secretTapTimesRef.current = recent;
    if (recent.length >= 7) {
      secretTapTimesRef.current = [];
      audioEngine.unlock();
      audioEngine.play('dialClick');
      onTriggerOwnerVault();
    }
  };

  const dodgeButton = useCallback(
    (e?: React.SyntheticEvent) => {
      if (isFormValid || stage !== 'idle') return;
      if (e) e.preventDefault();

      // Prevent double-firing between touchStart and mouseEnter on Android WebView
      const now = Date.now();
      if (now - lastDodgeTime.current < 130) return;
      lastDodgeTime.current = now;

      const trackWidth = trackRef.current?.clientWidth ?? 320;
      const btnWidth = 122;
      const maxTravel = Math.max(40, (trackWidth - btnWidth) / 2 - 10);

      // Full reach on 0 valid, shorter slower dodge on 1 valid
      const reachMultiplier = validCount === 0 ? 1 : 0.54;
      const targetMagnitude = Math.round(maxTravel * reachMultiplier);

      // Jump to the opposite side from current position
      const nextOffset = offsetX > 5 ? -targetMagnitude : targetMagnitude;

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(16);
        } catch {
          // ignore unsupported vibrate calls
        }
      }

      audioEngine.unlock();
      audioEngine.play('click');
      setTrail((prev) => ({ id: prev.id + 1, visible: true, fromPx: offsetX, toPx: nextOffset }));
      setOffsetX(nextOffset);
    },
    [isFormValid, stage, validCount, offsetX],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stage !== 'idle') return;
    if (!isFormValid) {
      dodgeButton();
      return;
    }

    audioEngine.unlock();
    setErrorMsg('');
    setStage('signing');
    try {
      const res = await onAuthenticate(email.trim(), password, mode);
      const ok = typeof res === 'boolean' ? res : res.ok;
      const errorText = typeof res === 'object' && !res.ok && res.error ? res.error : 'Invalid email or password.';
      if (typeof res === 'object' && res.ok) {
        authedEmailRef.current = res.email;
      } else {
        authedEmailRef.current = email.trim().toLowerCase();
      }

      if (ok) {
        audioEngine.play('achievement');
        setStage('done');
        window.setTimeout(() => {
          setStage('exiting');
          window.setTimeout(() => {
            onTransitionComplete?.(authedEmailRef.current);
          }, 480);
        }, 650);
      } else {
        audioEngine.play('wrongBuzzer');
        setStage('idle');
        setErrorMsg(errorText);
      }
    } catch {
      audioEngine.play('wrongBuzzer');
      setStage('idle');
      setErrorMsg('Authentication failed. Please try again.');
    }
  };

  // Transition speed slows down when 1 field is valid
  const moveDuration = isFormValid ? '0.42s' : validCount === 1 ? '0.38s' : '0.24s';
  const moveCurve = isFormValid
    ? 'cubic-bezier(0.22, 1, 0.36, 1)'
    : 'cubic-bezier(0.34, 1.48, 0.64, 1)';

  // Calculate glowing trail position inside track
  const trackHalf = (trackRef.current?.clientWidth ?? 320) / 2;
  const originX = trackHalf + trail.fromPx;
  const targetX = trackHalf + trail.toPx;
  const lineLeft = Math.min(originX, targetX);
  const lineWidth = Math.abs(targetX - originX);
  const lineGradient =
    trail.toPx >= trail.fromPx
      ? 'linear-gradient(90deg, rgba(255,255,255,0.65), rgba(255,255,255,0.05))'
      : 'linear-gradient(270deg, rgba(255,255,255,0.65), rgba(255,255,255,0.05))';

  const statusText =
    stage === 'signing'
      ? 'Signing you in...'
      : stage === 'done' || stage === 'exiting'
        ? 'Signed in.'
        : isFormValid
          ? 'Got it. Go ahead.'
          : validCount === 1
            ? "One more. It's slowing down."
            : 'Fill both fields to catch it.';

  const dotColor =
    stage === 'done' || stage === 'exiting' || isFormValid
      ? '#e5bf73'
      : validCount === 1
        ? '#f59e0b'
        : '#786b57';

  return (
    <div className="rl-backdrop">
      <form
        onSubmit={handleSubmit}
        noValidate
        className={`rl-card ${stage === 'exiting' ? 'rl-exiting' : ''}`}
      >
        <button
          type="button"
          onClick={handleSecretTap}
          className="rl-brand"
          aria-label="100 Doors Mystery emblem"
        >
          <span className="rl-brand-badge">100</span>
          <span>100 DOORS MYSTERY</span>
        </button>

        <h1 className="rl-title">{mode === 'login' ? 'Sign In' : 'Create Account'}</h1>
        <p className="rl-subtitle">
          {mode === 'login'
            ? 'Welcome back. Fill in both fields and the button will stop running.'
            : 'Create your offline account. Every new player begins at Door 01.'}
        </p>

        {/* Email */}
        <div className="rl-label-row">
          <label className="rl-label" htmlFor="rl-email">
            Email
          </label>
        </div>
        <div className={`rl-input-wrap ${isEmailValid ? 'is-valid' : ''}`}>
          <span className="rl-icon" aria-hidden="true">
            <Mail className="h-4 w-4" />
          </span>
          <input
            id="rl-email"
            type="email"
            className="rl-input"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setErrorMsg('');
            }}
            placeholder="you@example.com"
            autoComplete="email"
            disabled={stage !== 'idle'}
          />
          {isEmailValid && <span className="rl-check" aria-hidden="true">✓</span>}
        </div>

        {/* Password */}
        <div className="rl-label-row">
          <label className="rl-label" htmlFor="rl-pass">
            Password
          </label>
          {mode === 'login' && (
            <button
              type="button"
              className="rl-forgot"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.play('click');
                setRestoreOpen(true);
              }}
            >
              Forgot?
            </button>
          )}
        </div>
        <div className={`rl-input-wrap ${isPasswordValid ? 'is-valid' : ''}`}>
          <span className="rl-icon" aria-hidden="true">
            <Lock className="h-4 w-4" />
          </span>
          <input
            id="rl-pass"
            type={showPass ? 'text' : 'password'}
            className="rl-input"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrorMsg('');
            }}
            placeholder="At least 8 characters"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            disabled={stage !== 'idle'}
          />
          <button
            type="button"
            className="rl-eye-btn"
            onClick={() => setShowPass((s) => !s)}
            aria-label="Toggle password visibility"
          >
            {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          {isPasswordValid && <span className="rl-check" aria-hidden="true">✓</span>}
        </div>

        {errorMsg && (
          <p role="alert" className="rl-error">
            {errorMsg}
          </p>
        )}

        {/* Capsule Track with Runaway Button */}
        <div ref={trackRef} className="rl-track">
          {trail.visible && !isFormValid && (
            <React.Fragment key={trail.id}>
              <div
                className="rl-trail-line"
                style={{
                  left: `${lineLeft}px`,
                  width: `${lineWidth}px`,
                  background: lineGradient,
                }}
              />
              <div className="rl-trail-dot" style={{ left: `${originX}px` }} />
            </React.Fragment>
          )}
          {wakeDir && (
            <div
              className="rl-cyan-wake"
              style={{
                left: wakeDir === 'right' ? '42%' : '14%',
                width: '44%',
                transform:
                  wakeDir === 'left'
                    ? 'translateY(-50%) scaleX(-1)'
                    : 'translateY(-50%)',
              }}
            />
          )}
          <button
            type="submit"
            onMouseEnter={dodgeButton}
            onTouchStart={dodgeButton}
            onPointerDown={(e) => {
              if (!isFormValid) dodgeButton(e);
            }}
            disabled={stage !== 'idle'}
            className={`rl-btn ${isFormValid ? 'is-ready' : ''}`}
            style={{
              transform: `translateX(${offsetX}px)`,
              transition: `transform ${moveDuration} ${moveCurve}, background 0.35s ease, box-shadow 0.35s ease, color 0.3s ease`,
            }}
          >
            {stage === 'signing' ? (
              <span className="rl-spinner" aria-label="Signing in" />
            ) : stage === 'done' || stage === 'exiting' ? (
              <span className="rl-done-check" aria-label="Signed in">✓</span>
            ) : mode === 'login' ? (
              'Log in'
            ) : (
              'Sign up'
            )}
          </button>
        </div>

        {/* Status Indicator */}
        <div className="rl-status">
          <span
            className="rl-status-dot"
            style={{
              backgroundColor: dotColor,
              boxShadow: isFormValid ? '0 0 8px #e5bf73' : 'none',
            }}
          />
          <span style={{ color: isFormValid ? '#f3d286' : '#a99b83' }}>
            {statusText}
          </span>
        </div>

        {/* Mode Switch + Restore Account + Hidden 7-tap Version Label */}
        <div className="rl-footer">
          <div>
            {mode === 'login' ? 'No account yet?' : 'Already have an account?'}
            <button
              type="button"
              className="rl-link-btn"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setErrorMsg('');
                setOffsetX(0);
                setTrail((prev) => ({ id: prev.id, visible: false, fromPx: 0, toPx: 0 }));
              }}
            >
              {mode === 'login' ? 'Create one' : 'Sign in'}
            </button>
          </div>
          <div className="mt-3 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => {
                audioEngine.unlock();
                audioEngine.play('click');
                setRestoreOpen(true);
              }}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#b5a78f] transition-colors hover:text-[#e5bf73]"
            >
              <Upload className="h-3 w-3" aria-hidden="true" />
              <span>Restore Account</span>
            </button>
            <button
              type="button"
              onClick={handleSecretTap}
              className="cursor-pointer select-none font-mono text-[10px] tracking-[0.14em] text-[#786b57] transition-colors hover:text-[#b5a78f]"
              aria-label="App version"
            >
              v3.0.0
            </button>
          </div>
        </div>
      </form>

      {restoreOpen && (
        <AccountBackupModal
          initialMode="restore"
          activeEmail={null}
          onRestored={(restoredEmail) => {
            setRestoreOpen(false);
            onTransitionComplete?.(restoredEmail);
          }}
          onClose={() => setRestoreOpen(false)}
        />
      )}
    </div>
  );
};
