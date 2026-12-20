import React, { useCallback, useEffect, useState } from 'react';
import { AdminGateGuard } from './components/AdminGateGuard';
import { AuthGate } from './components/AuthGate';
import { CinematicLoader } from './components/CinematicLoader';
import { GamePortrait } from './components/GamePortrait';
import { OwnerDashboard } from './components/OwnerDashboard';
import { OwnerVaultModal } from './components/OwnerVaultModal';
import { ParticleRoseSurprise } from './components/ParticleRoseSurprise';
import { audioEngine } from './lib/audioEngine';
import { lockAdminGate } from './security/adminGate';
import {
  getAdminLockoutState,
  isOwnerSessionActive,
  setOwnerSessionActive,
} from './lib/ownerAccess';
import {
  getActiveSessionEmail,
  loadUserProgress,
  setActiveSessionEmail,
} from './lib/storage';

type AppStage = 'LOADING' | 'AUTH' | 'SURPRISE' | 'GAME' | 'OWNER';

const OWNER_QA_SLOT = '__owner_qa_sandbox__';

function formatPlayerDisplayName(email: string | null): string {
  if (!email || email === OWNER_QA_SLOT) return 'Player';
  const localPart = email.split('@')[0] || 'Player';
  const cleaned = localPart.replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return 'Player';
  return cleaned
    .split(' ')
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export default function App() {
  const [stage, setStage] = useState<AppStage>('LOADING');
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);

  // Owner Mode stored exclusively in sessionStorage (never localStorage)
  const [ownerVerified, setOwnerVerified] = useState<boolean>(() => isOwnerSessionActive());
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
      audioEngine.setBgmPlaybackAllowed(true);
      setStage('GAME');
    } else {
      setUserEmail(null);
      audioEngine.setBgmPlaybackAllowed(false);
      setStage('AUTH');
    }
  }, []);

  const handleAuthSuccess = (email: string) => {
    setUserEmail(email);
    setPlayerPreview(false);
    setOwnerSessionActive(false);
    setOwnerVerified(false);
    audioEngine.setBgmPlaybackAllowed(false);
    setStage('SURPRISE');
  };

  const handleLogout = () => {
    audioEngine.setBgmPlaybackAllowed(false);
    setActiveSessionEmail(null);
    setUserEmail(null);
    setOwnerSessionActive(false);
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
    setOwnerSessionActive(true);
    setVaultOpen(false);
    setOwnerVerified(true);
    setPlayerPreview(false);
    setStage('OWNER');
  };

  const handleLockOwnerMode = () => {
    // Full security reset on close: wipe sessionStorage Owner Mode, lock Pre-Login Gate & return to active player or login
    lockAdminGate();
    setOwnerSessionActive(false);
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

      {stage === 'SURPRISE' && (
        <ParticleRoseSurprise
          playerName={formatPlayerDisplayName(userEmail)}
          autoContinueMs={0}
          onFinish={() => {
            audioEngine.setBgmPlaybackAllowed(true);
            setStage('GAME');
          }}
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
            if (ownerVerified && !getAdminLockoutState().isLocked) {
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
          onAccountRestored={(restoredEmail) => {
            setUserEmail(restoredEmail);
            setPlayerPreview(false);
            setSaveRefreshToken((t) => t + 1);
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
        <AdminGateGuard
          onClose={() => {
            lockAdminGate();
            setVaultOpen(false);
          }}
        >
          <OwnerVaultModal
            onVerified={handleOwnerVerified}
            onClose={() => {
              lockAdminGate();
              setVaultOpen(false);
            }}
          />
        </AdminGateGuard>
      )}
    </div>
  );
}
