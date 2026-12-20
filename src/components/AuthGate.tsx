import React from 'react';
import { registerPlayerAccount, signInPlayerAccount } from '../lib/storage';
import { NeumorphicGoldLogin } from './NeumorphicGoldLogin';

interface AuthGateProps {
  onAuthSuccess: (email: string) => void;
  onTriggerOwnerVault: () => void;
}

export function AuthGate({ onAuthSuccess, onTriggerOwnerVault }: AuthGateProps) {
  return (
    <NeumorphicGoldLogin
      onAuthenticate={async (email, password, mode) => {
        return mode === 'login'
          ? signInPlayerAccount(email, password)
          : registerPlayerAccount(email, password);
      }}
      onTransitionComplete={(authedEmail) => {
        if (authedEmail) {
          onAuthSuccess(authedEmail);
        }
      }}
      onTriggerOwnerVault={onTriggerOwnerVault}
    />
  );
}
