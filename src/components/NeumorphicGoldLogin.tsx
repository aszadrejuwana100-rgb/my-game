import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Upload,
  User,
  X,
} from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { isValidEmail } from '../lib/storage';
import { AccountBackupModal } from './AccountBackupModal';
import { AuthResultSwitch } from './AuthResultSwitch';

export type AuthOutcome = { ok: true; email: string } | { ok: false; error: string };

interface NeumorphicGoldLoginProps {
  onAuthenticate: (
    email: string,
    password: string,
    mode: 'login' | 'register',
  ) => Promise<AuthOutcome>;
  onTransitionComplete: (email: string) => void;
  onTriggerOwnerVault: () => void;
}

interface SwitchState {
  outcome: 'success' | 'error';
  title: string;
  subtitle: string;
  email?: string;
}

const ICON_ASSET = './assets/aistudio/100_doors_under_1mb_06fc9d6b.jpg';
const RING_RADIUS = 56;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const NeumorphicGoldLogin: React.FC<NeumorphicGoldLoginProps> = ({
  onAuthenticate,
  onTransitionComplete,
  onTriggerOwnerVault,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<number>(0);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const [authStatus, setAuthStatus] = useState<'idle' | 'ok' | 'err'>('idle');
  const [exiting, setExiting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [switchState, setSwitchState] = useState<SwitchState | null>(null);
  const [showRestore, setShowRestore] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const secretTapRef = useRef<number[]>([]);
  const submittingRef = useRef(false);

  const totalSteps = mode === 'login' ? 2 : 3;
  const emailStep = mode === 'login' ? 0 : 1;
  const passStep = mode === 'login' ? 1 : 2;
  const isFinalStep = step === totalSteps - 1;

  const emailOk = isValidEmail(email);
  const minPassLen = mode === 'register' ? 8 : 6;
  const passOk = password.length >= minPassLen;

  const currentStepReady =
    step === emailStep ? emailOk : step === passStep ? passOk : true;

  const progressFraction = (() => {
    if (authStatus === 'ok') return 1;
    if (mode === 'login') {
      let score = 0;
      if (emailOk) score += 0.5;
      else if (email.trim().length > 0) score += 0.16;
      if (passOk) score += 0.5;
      else if (password.length > 0) score += Math.min(0.4, (password.length / minPassLen) * 0.36);
      return score;
    }
    let score = 0;
    if (fullName.trim().length > 0) score += 0.25;
    if (emailOk) score += 0.375;
    else if (email.trim().length > 0) score += 0.12;
    if (passOk) score += 0.375;
    else if (password.length > 0) score += Math.min(0.3, (password.length / minPassLen) * 0.28);
    return Math.min(1, score);
  })();

  const dashOffset = RING_CIRCUMFERENCE * (1 - progressFraction);

  useEffect(() => {
    if (!switchState && !showRestore && !exiting) {
      const t = window.setTimeout(() => {
        inputRef.current?.focus({ preventScroll: true });
      }, 180);
      return () => clearTimeout(t);
    }
  }, [mode, step, switchState, showRestore, exiting]);

  const switchMode = (nextMode: 'login' | 'register') => {
    if (nextMode === mode || verifying || authStatus === 'ok') return;
    audioEngine.play('click');
    setMode(nextMode);
    setStep(0);
    setErrorMsg('');
    setAuthStatus('idle');
    setShowPass(false);
  };

  const handleSecretTap = () => {
    const now = Date.now();
    const recent = [...secretTapRef.current.filter((ts) => now - ts < 3000), now];
    secretTapRef.current = recent;
    if (recent.length >= 7) {
      secretTapRef.current = [];
      audioEngine.play('click');
      onTriggerOwnerVault();
    }
  };

  const handleDotClick = (targetStep: number) => {
    if (verifying || authStatus === 'ok' || targetStep === step) return;
    if (targetStep < step) {
      audioEngine.play('click');
      setErrorMsg('');
      setAuthStatus('idle');
      setStep(targetStep);
      return;
    }
    if (targetStep > emailStep && !emailOk) {
      setErrorMsg('Please enter a valid email address first.');
      setStep(emailStep);
      return;
    }
    audioEngine.play('click');
    setErrorMsg('');
    setStep(targetStep);
  };

  const handleBack = () => {
    if (step === 0 || verifying || authStatus === 'ok') return;
    audioEngine.play('click');
    setErrorMsg('');
    setAuthStatus('idle');
    setStep((s) => Math.max(0, s - 1));
  };

  const handleSubmitOrNext = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (verifying || authStatus === 'ok' || submittingRef.current) return;

    setErrorMsg('');
    setAuthStatus('idle');

    // Step validation & advance
    if (!isFinalStep) {
      if (step === emailStep && !emailOk) {
        audioEngine.play('wrongBuzzer');
        setErrorMsg('Please enter a valid email address.');
        setAuthStatus('err');
        return;
      }
      audioEngine.play('click');
      setStep((s) => Math.min(totalSteps - 1, s + 1));
      return;
    }

    // Final step: real authentication
    if (!emailOk) {
      audioEngine.play('wrongBuzzer');
      setErrorMsg('Please enter a valid email address.');
      setAuthStatus('err');
      setStep(emailStep);
      return;
    }
    if (!passOk) {
      audioEngine.play('wrongBuzzer');
      setErrorMsg(
        mode === 'register'
          ? 'Password must be at least 8 characters long.'
          : 'Password must be at least 6 characters long.',
      );
      setAuthStatus('err');
      return;
    }

    submittingRef.current = true;
    setVerifying(true);
    try {
      const result = await onAuthenticate(email, password, mode);
      if (result.ok) {
        try {
          if (mode === 'register' && fullName.trim()) {
            localStorage.setItem(`d100_display_name_${result.email}`, fullName.trim());
          }
        } catch {
          // ignore storage errors
        }
        setAuthStatus('ok');
        navigator.vibrate?.([14, 24, 18]);
        window.setTimeout(() => {
          setSwitchState({
            outcome: 'success',
            title: mode === 'register' ? 'Account Created' : "You're In",
            subtitle:
              mode === 'register'
                ? 'Your sanctuary seal is active and securely saved on this device.'
                : 'Identity verified. Opening the golden doors now.',
            email: result.email,
          });
        }, 380);
      } else {
        setAuthStatus('err');
        setErrorMsg(result.error);
        navigator.vibrate?.([28, 32, 28]);
        setSwitchState({
          outcome: 'error',
          title: mode === 'register' ? 'Registration Failed' : 'Access Denied',
          subtitle: result.error,
        });
      }
    } catch {
      const fallback = 'Unable to verify your seal right now. Please try again.';
      setAuthStatus('err');
      setErrorMsg(fallback);
      setSwitchState({
        outcome: 'error',
        title: 'Verification Error',
        subtitle: fallback,
      });
    } finally {
      setVerifying(false);
      submittingRef.current = false;
    }
  };

  const handleSwitchComplete = useCallback(() => {
    setSwitchState((current) => {
      if (!current) return null;
      if (current.outcome === 'success' && current.email) {
        setExiting(true);
        const authedEmail = current.email;
        window.setTimeout(() => {
          onTransitionComplete(authedEmail);
        }, 320);
      }
      return null;
    });
  }, [onTransitionComplete]);

  const handleRestored = useCallback(
    (restoredEmail: string) => {
      setShowRestore(false);
      setAuthStatus('ok');
      setSwitchState({
        outcome: 'success',
        title: 'Account Restored',
        subtitle: 'Your encrypted backup has been verified and restored.',
        email: restoredEmail,
      });
    },
    [],
  );

  const heading =
    authStatus === 'ok'
      ? "You're in"
      : mode === 'login'
        ? 'Welcome back'
        : 'Create account';

  const subtitle =
    authStatus === 'ok'
      ? 'Signed in securely'
      : mode === 'login'
        ? 'Sign in to your space'
        : 'It takes ten seconds';

  const fieldLabel =
    step === emailStep ? 'Email' : step === passStep ? 'Password' : 'Full name';

  return (
    <div className="nm-root">
      {/* Main Warm Ivory & Champagne Gold Neumorphic Card */}
      <main className={`nm-card ${exiting ? 'is-exiting' : ''}`}>
        {/* Pill Mode Switcher */}
        <div className="nm-tabs" role="tablist" aria-label="Authentication mode">
          <div className={`nm-tab-thumb ${mode === 'register' ? 'is-join' : ''}`} />
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`nm-tab-btn ${mode === 'login' ? 'is-active' : ''}`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => switchMode('register')}
            className={`nm-tab-btn ${mode === 'register' ? 'is-active' : ''}`}
          >
            Join
          </button>
        </div>

        {/* Earlier Rotating Golden 100-DOORS Emblem Icon Animation */}
        <button
          type="button"
          onClick={handleSecretTap}
          aria-label="100-DOORS-ESCAPE emblem"
          className="nm-seal-wrap"
        >
          {/* Outer spinning golden tick ring */}
          <svg
            viewBox="0 0 180 180"
            className="animate-emblem-spin pointer-events-none absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)] text-[#c69034]/75"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="90" cy="90" r="82" stroke="currentColor" strokeWidth="1.4" strokeDasharray="6 8" />
            <circle cx="90" cy="90" r="74" stroke="currentColor" strokeWidth="1" strokeOpacity="0.45" />
            {Array.from({ length: 12 }, (_, i) => {
              const angle = (i * Math.PI * 2) / 12;
              const x1 = 90 + Math.cos(angle) * 66;
              const y1 = 90 + Math.sin(angle) * 66;
              const x2 = 90 + Math.cos(angle) * 74;
              const y2 = 90 + Math.sin(angle) * 74;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="#c69034"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {/* Reverse spinning inner dashed ring */}
          <svg
            viewBox="0 0 180 180"
            className="animate-emblem-spin-rev pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] text-[#b88232]/50"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="90" cy="90" r="66" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 10" />
          </svg>

          {/* Step completion golden progress arc */}
          <svg
            className="nm-seal-ring"
            viewBox="0 0 120 120"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="60"
              cy="60"
              r={RING_RADIUS}
              stroke="currentColor"
              strokeWidth="2"
              className="opacity-15"
            />
            <circle
              cx="60"
              cy="60"
              r={RING_RADIUS}
              strokeWidth="3.5"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={verifying ? RING_CIRCUMFERENCE * 0.65 : dashOffset}
              style={authStatus === 'err' ? { stroke: '#dc2626' } : undefined}
              className={`nm-seal-arc ${verifying ? 'is-spinning' : ''}`}
            />
          </svg>

          {/* Pulsing Golden Game Icon */}
          <div
            className={`animate-emblem-pulse relative h-[76px] w-[76px] overflow-hidden rounded-full border-2 shadow-[0_0_24px_rgba(198,144,52,0.45)] ${
              authStatus === 'err' ? 'border-red-500' : 'border-[#d4a24d]'
            }`}
          >
            <img
              src={ICON_ASSET}
              alt="100-DOORS-ESCAPE"
              className="h-full w-full object-cover"
            />
            {authStatus === 'ok' && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#c69034]/82 text-white backdrop-blur-[1px]">
                <Check className="h-8 w-8 stroke-[3]" />
              </div>
            )}
            {authStatus === 'err' && (
              <div className="absolute inset-0 flex items-center justify-center bg-red-600/75 text-white backdrop-blur-[1px]">
                <X className="h-8 w-8 stroke-[3]" />
              </div>
            )}
          </div>
        </button>

        {/* Heading */}
        <div className="mb-5 text-center">
          <h1
            className="text-[22px] font-bold tracking-tight"
            style={{ color: 'var(--nm-text)' }}
          >
            {heading}
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--nm-muted)' }}>
            {subtitle}
          </p>
        </div>

        {/* Single-Field Step Form */}
        <form onSubmit={handleSubmitOrNext} noValidate>
          <div className="mb-1.5 flex items-center justify-between px-1">
            <label
              htmlFor={`nm-field-${mode}-${step}`}
              className="text-[11px] font-semibold tracking-wide"
              style={{ color: 'var(--nm-muted)' }}
            >
              {fieldLabel}
              {mode === 'register' && step === 0 && (
                <span className="ml-1 font-normal opacity-75">(optional)</span>
              )}
            </label>

            {step === passStep && mode === 'login' && (
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('click');
                  setShowRestore(true);
                }}
                className="cursor-pointer bg-transparent p-0 text-[11px] font-semibold transition-opacity hover:opacity-100"
                style={{ color: 'var(--nm-gold-deep)', opacity: 0.95 }}
              >
                Forgot?
              </button>
            )}
          </div>

          <div key={`${mode}-${step}`} className="nm-step-slide nm-field-well">
            {step === emailStep ? (
              <Mail
                className="h-4 w-4 shrink-0"
                style={{ color: emailOk ? 'var(--nm-gold-deep)' : 'var(--nm-muted)' }}
                aria-hidden="true"
              />
            ) : step === passStep ? (
              <Lock
                className="h-4 w-4 shrink-0"
                style={{ color: passOk ? 'var(--nm-gold-deep)' : 'var(--nm-muted)' }}
                aria-hidden="true"
              />
            ) : (
              <User
                className="h-4 w-4 shrink-0"
                style={{
                  color: fullName.trim().length > 0 ? 'var(--nm-gold-deep)' : 'var(--nm-muted)',
                }}
                aria-hidden="true"
              />
            )}

            {step === emailStep ? (
              <input
                ref={inputRef}
                id={`nm-field-${mode}-${step}`}
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg('');
                  if (authStatus === 'err') setAuthStatus('idle');
                }}
                placeholder="you@example.com"
                autoComplete="email"
                inputMode="email"
                enterKeyHint="next"
                disabled={verifying || authStatus === 'ok'}
                className="nm-input"
              />
            ) : step === passStep ? (
              <input
                ref={inputRef}
                id={`nm-field-${mode}-${step}`}
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg('');
                  if (authStatus === 'err') setAuthStatus('idle');
                }}
                placeholder={
                  mode === 'register' ? 'At least 8 characters' : 'Enter your password'
                }
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                enterKeyHint="done"
                disabled={verifying || authStatus === 'ok'}
                className="nm-input"
              />
            ) : (
              <input
                ref={inputRef}
                id={`nm-field-${mode}-${step}`}
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="Your player name"
                autoComplete="name"
                enterKeyHint="next"
                disabled={verifying || authStatus === 'ok'}
                className="nm-input"
              />
            )}

            {step === passStep && (
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="flex shrink-0 cursor-pointer items-center justify-center bg-transparent p-1"
                style={{ color: 'var(--nm-muted)' }}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            )}

            {((step === emailStep && emailOk) || (step === passStep && passOk)) && (
              <Check
                className="h-4 w-4 shrink-0 stroke-[2.6]"
                style={{ color: 'var(--nm-gold-deep)' }}
                aria-hidden="true"
              />
            )}
          </div>

          {/* Step Dots + Optional Back Button */}
          <div className="mt-4 flex min-h-[20px] items-center justify-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Previous step"
                className="mr-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-transparent transition-opacity hover:opacity-100"
                style={{ color: 'var(--nm-muted)', opacity: 0.8 }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}

            {Array.from({ length: totalSteps }).map((_, idx) => {
              const isDone =
                idx === emailStep
                  ? emailOk
                  : idx === passStep
                    ? passOk
                    : fullName.trim().length > 0;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleDotClick(idx)}
                  aria-label={`Go to step ${idx + 1}`}
                  className={`nm-step-dot ${
                    idx === step ? 'is-active' : isDone ? 'is-done' : ''
                  }`}
                />
              );
            })}
          </div>

          {/* Inline Error Alert */}
          {errorMsg && (
            <p
              role="alert"
              className="mt-3 text-center text-[11px] font-semibold leading-snug text-red-600"
            >
              {errorMsg}
            </p>
          )}

          {/* Circular Tactile Action Button */}
          <div className="mt-5 flex justify-center">
            <button
              type="submit"
              disabled={verifying || authStatus === 'ok'}
              aria-label={isFinalStep ? 'Submit authentication' : 'Next step'}
              className={`nm-action-btn ${currentStepReady && !verifying ? 'is-ready' : ''}`}
            >
              {verifying ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : authStatus === 'ok' ? (
                <Check className="h-6 w-6 stroke-[2.6]" />
              ) : (
                <ArrowRight className="h-6 w-6 stroke-[2.2]" />
              )}
            </button>
          </div>
        </form>

        {/* Bottom Utility Row: Restore Account + Hidden 7-tap Version Seal */}
        <div
          className="mt-6 flex items-center justify-between border-t pt-3.5 text-[11px]"
          style={{ borderColor: 'var(--nm-border)', color: 'var(--nm-muted)' }}
        >
          <button
            type="button"
            onClick={() => {
              audioEngine.play('click');
              setShowRestore(true);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 bg-transparent p-0 font-semibold transition-opacity hover:opacity-100"
            style={{ color: 'var(--nm-gold-deep)', opacity: 0.95 }}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Restore Account</span>
          </button>

          <button
            type="button"
            onClick={handleSecretTap}
            className="cursor-pointer bg-transparent p-0 font-mono text-[10px] tracking-wider opacity-70 transition-opacity hover:opacity-100"
            style={{ color: 'var(--nm-muted)' }}
          >
            v3.0.0
          </button>
        </div>
      </main>

      {/* 3D Floating Glass Success / Failure Toggle Latch */}
      {switchState && (
        <AuthResultSwitch
          outcome={switchState.outcome}
          title={switchState.title}
          subtitle={switchState.subtitle}
          onComplete={handleSwitchComplete}
        />
      )}

      {/* Encrypted Backup Restore Modal */}
      {showRestore && (
        <AccountBackupModal
          initialMode="restore"
          onRestored={handleRestored}
          onClose={() => setShowRestore(false)}
        />
      )}
    </div>
  );
};
