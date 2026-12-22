import { roomErrorForPeerError } from '../../net/reconnect';

/** Peer errors whose cause is already known (the discovery timeout waited long enough): shown, not retried. */
const DIAGNOSED_PEER_ERRORS = new Set(['peer-connect', 'peer-connect-no-turn', 'host-not-found', 'host-not-found-relays', 'offline']);

export type PeerFailureAction =
  /** The Room is gone: end the session. */
  | 'room-unavailable'
  /** Show the diagnosed error and let the Player retry by hand. */
  | 'show-and-stop'
  /** Reconnect in the background. */
  | 'retry'
  /** A superseded connection failed while a retry is scheduled: nothing to do. */
  | 'ignore'
  /** A superseded connection failed with no retry scheduled: stop the busy state. */
  | 'settle';

/** What to do when the Player's peer reports an error; `current` says it is still the active connection. */
export function peerFailureAction(errorType: string, current: boolean, retryScheduled: boolean): PeerFailureAction {
  if (current && roomErrorForPeerError(errorType)) return 'room-unavailable';
  if (current) return DIAGNOSED_PEER_ERRORS.has(errorType) ? 'show-and-stop' : 'retry';
  return retryScheduled ? 'ignore' : 'settle';
}

/** What to do when the connection closes: reconnect when there is a session to return to. */
export function connectionClosedAction(current: boolean, hasSavedSession: boolean, retryScheduled: boolean): 'retry' | 'settle' | 'ignore' {
  if (current && hasSavedSession) return 'retry';
  return retryScheduled ? 'ignore' : 'settle';
}
