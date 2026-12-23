import type { PlayerConnectionState } from '../app/types';
import type { TranslationKey } from '../i18n';

/**
 * Without a healthy link to the Host a tap goes nowhere, so the phone locks its answer controls and says why.
 * Returns the message key, or null while connected.
 */
export function answerLockKey(state: PlayerConnectionState): TranslationKey | null {
  if (state === 'connected') return null;
  if (state === 'replaced') return 'answersLockedReplaced';
  return state === 'disconnected' ? 'answersLockedOffline' : 'answersLockedReconnecting';
}
