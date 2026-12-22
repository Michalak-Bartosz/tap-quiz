import type { Locale } from '../i18n';
import type { LocalizedError } from '../i18n';
import { docsUrl } from '../ai/quizFormat';

/** Peer errors that a page of the guide explains: the cause is a network, not a mistake in the invitation. */
const GUIDED_PEER_ERRORS = new Set(['network', 'offline', 'peer-connect', 'peer-connect-no-turn', 'host-not-found', 'host-not-found-relays', 'webrtc', 'socket-error', 'socket-closed', 'disconnected', 'negotiation-failed']);

/** True when the error is a connectivity problem the troubleshooting guide helps with. */
export function hasConnectionHelp(error: LocalizedError | null): boolean {
  return error?.kind === 'peer' && GUIDED_PEER_ERRORS.has(error.code);
}

/** Absolute URL of the "Connection problems" guide in the Player's language. */
export function connectionHelpUrl(locale: Locale, origin?: string): string {
  return docsUrl(locale === 'pl' ? 'pl/troubleshooting/' : 'troubleshooting/', origin);
}
