import { importRoomKey, payloadEncryptionEnabled, sendSecure } from '../net/transport';
import type { SavedHostSession } from '../app/types';

/** A phone that lost its Host looks for it again every half a minute or so: long enough for every one of them to drop by. */
const FAREWELL_MS = 60_000;

/**
 * A Room closed after a reload has no connection to tell anyone over, so the phones would go on looking for it. It is opened
 * once more, unseen, only to answer each of them that the Host ended it.
 */
export async function farewellRoom({ roomId, roomKey }: SavedHostSession): Promise<void> {
  const key = payloadEncryptionEnabled ? await importRoomKey(roomKey) : null;
  const { createHostPeerReady } = await import('../net/p2p');
  const peer = await createHostPeerReady(roomId, roomKey);
  peer.on('connection', (connection) => {
    // Whatever a phone says first, it is listening by then.
    connection.on('data', () => void sendSecure(connection, { type: 'SESSION_ENDED', reason: 'HOST_ENDED_EARLY' }, key, peer.id));
  });
  window.setTimeout(() => peer.destroy(), FAREWELL_MS);
}
