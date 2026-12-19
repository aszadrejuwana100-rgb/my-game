import React, { useCallback, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { CinematicLoader } from './components/CinematicLoader';
import { GamePortrait } from './components/GamePortrait';
import { OwnerDashboard } from './components/OwnerDashboard';
import { OwnerVaultModal } from './components/OwnerVaultModal';
import {
  getActiveSessionEmail,
  isAuthorizedOwnerEmail,
  loadUserProgress,
  OWNER_EMAIL,
  setActiveSessionEmail,
} from './lib/storage';

type AppStage = 'LOADING' | 'AUTH' | 'GAME' | 'OWNER';

export default function App() {
  const [stage, setStage] = useState<AppStage>('LOADING');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  // Strict Owner Mode state (never auto-enabled on fresh launch)
  const [ownerVerified, setOwnerVerified] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [vaultPrefill, setVaultPrefill] = useState('');
  const [unlimitedHints, setUnlimitedHints] = useState(false);
  const [instantSolveEnabled, setInstantSolveEnabled] = useState(false);
  const [playerPreview, setPlayerPreview] = useState(false);
  const [forcedDoorId, setForcedDoorId] = useState<number | null>(null);
  const [saveRefreshToken, setSaveRefreshToken] = useState(0);

  const handleLoaderComplete = useCallback((sessionEmail: string | null) => {
    if (sessionEmail) {
      setUserEmail(sessionEmail);
      setStage('GAME');
    } else {
      setUserEmail(null);
      setStage('AUTH');
    }
  }, []);

  const handleAuthSuccess = (email: string) => {
    setUserEmail(email);
    setPlayerPreview(false);
    setStage('GAME');
  };

  const handleLogout = () => {
    setActiveSessionEmail(null);
    setUserEmail(null);
    setOwnerVerified(false);
    setUnlimitedHints(false);
    setInstantSolveEnabled(false);
    setPlayerPreview(false);
    setForcedDoorId(null);
    setStage('AUTH');
  };

  const handleTriggerOwnerVault = (prefillEmail = '') => {
    setVaultPrefill(prefillEmail);
    setVaultOpen(true);
  };

  const handleOwnerVerified = () => {
    setVaultOpen(false);
    setOwnerVerified(true);
    setPlayerPreview(false);
    setStage('OWNER');
  };

  const handleLockOwnerMode = () => {
    setOwnerVerified(false);
    setUnlimitedHints(false);
    setInstantSolveEnabled(false);
    setPlayerPreview(false);
    const activeSession = getActiveSessionEmail();
    if (activeSession) {
      setUserEmail(activeSession);
      setStage('GAME');
    } else {
      setUserEmail(null);
      setStage('AUTH');
    }
  };

  const currentUnlockedLevel = userEmail ? loadUserProgress(userEmail).unlocked_level : 1;
  const canViewOwnerDashboard = ownerVerified && stage === 'OWNER';

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-[100vw] items-center justify-center overflow-hidden bg-[#070608] text-[#ece6db]">
      {stage === 'LOADING' && <CinematicLoader onComplete={handleLoaderComplete} />}

      {stage === 'AUTH' && (
        <AuthGate
          onAuthSuccess={handleAuthSuccess}
          onTriggerOwnerVault={handleTriggerOwnerVault}
        />
      )}

      {stage === 'GAME' && userEmail && (
        <GamePortrait
          userEmail={userEmail}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          isOwnerVerified={ownerVerified && isAuthorizedOwnerEmail(userEmail)}
          isPlayerPreview={playerPreview}
          unlimitedHints={ownerVerified && unlimitedHints}
          instantSolveEnabled={ownerVerified && instantSolveEnabled}
          forcedDoorId={forcedDoorId}
          onClearForcedDoor={() => setForcedDoorId(null)}
          saveRefreshToken={saveRefreshToken}
          onLogout={handleLogout}
          onTriggerOwnerVault={handleTriggerOwnerVault}
          onOpenOwnerDashboard={() => {
            if (ownerVerified && isAuthorizedOwnerEmail(userEmail)) {
              setPlayerPreview(false);
              setStage('OWNER');
            } else {
              handleTriggerOwnerVault(userEmail);
            }
          }}
          onExitPlayerPreview={() => {
            setPlayerPreview(false);
            if (ownerVerified) {
              setStage('OWNER');
            }
          }}
        />
      )}

      {canViewOwnerDashboard && (
        <div className="h-full w-full overflow-hidden sm:aspect-[9/16] sm:h-[min(96dvh,860px)] sm:w-auto sm:max-w-[96vw] sm:rounded-[28px] sm:border sm:border-[#e5be70]/35 sm:shadow-[0_28px_80px_rgba(0,0,0,0.9)]">
          <OwnerDashboard
            currentUnlockedLevel={currentUnlockedLevel}
            unlimitedHints={unlimitedHints}
            instantSolveEnabled={instantSolveEnabled}
            onToggleUnlimitedHints={() => setUnlimitedHints((v) => !v)}
            onToggleInstantSolve={() => setInstantSolveEnabled((v) => !v)}
            onJumpToDoor={(doorNumber) => {
              if (!userEmail) {
                setUserEmail(OWNER_EMAIL);
              }
              setPlayerPreview(false);
              setForcedDoorId(doorNumber);
              setStage('GAME');
            }}
            onStartPlayerPreview={() => {
              if (!userEmail) {
                setUserEmail(OWNER_EMAIL);
              }
              setPlayerPreview(true);
              setForcedDoorId(null);
              setStage('GAME');
            }}
            onRefreshActiveSave={() => setSaveRefreshToken((t) => t + 1)}
            onLockExit={handleLockOwnerMode}
          />
        </div>
      )}

      {vaultOpen && (
        <OwnerVaultModal
          prefillEmail={vaultPrefill}
          onVerified={handleOwnerVerified}
          onClose={() => setVaultOpen(false)}
        />
      )}
    </div>
  );
}
