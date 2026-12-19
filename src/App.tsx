import React, { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { CinematicLoader } from './components/CinematicLoader';
import { GamePortrait } from './components/GamePortrait';
import { OwnerDashboard } from './components/OwnerDashboard';
import { OwnerVaultModal } from './components/OwnerVaultModal';
import { audioEngine } from './lib/audioEngine';
import {
  getActiveSessionEmail,
  isAuthorizedOwnerEmail,
  loadUserProgress,
  setActiveSessionEmail,
} from './lib/storage';

type AppStage = 'LOADING' | 'AUTH' | 'GAME' | 'OWNER';

const OWNER_QA_SLOT = '__owner_qa_sandbox__';

export default function App() {
  const [stage, setStage] = useState<AppStage>('LOADING');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  // Strict in-memory Owner state (NEVER saved to localStorage, always wiped on close)
  const [ownerVerified, setOwnerVerified] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [unlimitedHints, setUnlimitedHints] = useState(false);
  const [instantSolveEnabled, setInstantSolveEnabled] = useState(false);
  const [playerPreview, setPlayerPreview] = useState(false);
  const [forcedDoorId, setForcedDoorId] = useState<number | null>(null);
  const [saveRefreshToken, setSaveRefreshToken] = useState(0);

  // Hydrate custom/bundled BGM metadata & unlock AudioContext smoothly on first user gesture
  useEffect(() => {
    void audioEngine.initBgmFromStorage();
    const unsubscribe = audioEngine.subscribeBgmStatus((status) => {
      setMuted(status.muted);
    });
    const unlockOnce = () => {
      audioEngine.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('touchstart', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('touchstart', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      unsubscribe();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('touchstart', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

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
    setOwnerVerified(false);
    setStage('GAME');
  };

  const handleLogout = () => {
    setActiveSessionEmail(null);
    setUserEmail(null);
    setOwnerVerified(false);
    setVaultOpen(false);
    setUnlimitedHints(false);
    setInstantSolveEnabled(false);
    setPlayerPreview(false);
    setForcedDoorId(null);
    setStage('AUTH');
  };

  const handleTriggerOwnerVault = () => {
    setVaultOpen(true);
  };

  const handleOwnerVerified = () => {
    setVaultOpen(false);
    setOwnerVerified(true);
    setPlayerPreview(false);
    setStage('OWNER');
  };

  const handleLockOwnerMode = () => {
    // Full security reset on close: wipe Owner status & return to active player or login
    setOwnerVerified(false);
    setVaultOpen(false);
    setUnlimitedHints(false);
    setInstantSolveEnabled(false);
    setPlayerPreview(false);
    setForcedDoorId(null);
    const activeSession = getActiveSessionEmail();
    if (activeSession) {
      setUserEmail(activeSession);
      setStage('GAME');
    } else {
      setUserEmail(null);
      setStage('AUTH');
    }
  };

  const currentUnlockedLevel = userEmail ? loadUserProgress(userEmail).highestUnlockedLevel : 1;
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
          onToggleMute={() => audioEngine.setMuted(!audioEngine.getBgmStatus().muted)}
          isOwnerVerified={ownerVerified}
          isPlayerPreview={playerPreview}
          unlimitedHints={ownerVerified && unlimitedHints}
          instantSolveEnabled={ownerVerified && instantSolveEnabled}
          forcedDoorId={forcedDoorId}
          onClearForcedDoor={() => setForcedDoorId(null)}
          saveRefreshToken={saveRefreshToken}
          onLogout={handleLogout}
          onTriggerOwnerVault={handleTriggerOwnerVault}
          onOpenOwnerDashboard={() => {
            if (ownerVerified && (userEmail === OWNER_QA_SLOT || isAuthorizedOwnerEmail(userEmail))) {
              setPlayerPreview(false);
              setStage('OWNER');
            } else {
              handleTriggerOwnerVault();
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
                setUserEmail(OWNER_QA_SLOT);
              }
              setPlayerPreview(false);
              setForcedDoorId(doorNumber);
              setStage('GAME');
            }}
            onStartPlayerPreview={() => {
              if (!userEmail) {
                setUserEmail(OWNER_QA_SLOT);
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
          onVerified={handleOwnerVerified}
          onClose={() => setVaultOpen(false)}
        />
      )}
    </div>
  );
}
