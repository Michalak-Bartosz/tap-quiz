// Trystero sends a description as soon as it is made and each route (ICE candidate) on its own after it, and drops a
// route that arrives while the other side is still opening the offer. A phone left without the Host's routes cannot open
// a path from its side, which the NAT of a mobile network needs, and the join fails as "blocked". So a description is
// held back until the routes known at once are in it; later ones still follow on their own.

/** The longest a join waits on each side when no STUN server answers (offline network, blocked UDP). */
const GATHER_LIMIT_MS = 1_500;
/** After the first public route, the time given to its siblings. */
const SETTLE_MS = 150;

export function routesGathered(connection: RTCPeerConnection): Promise<void> {
  return new Promise((resolve) => {
    if (connection.iceGatheringState === 'complete') return resolve();
    let settle: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(limit);
      clearTimeout(settle);
      connection.removeEventListener('icecandidate', onCandidate);
      resolve();
    };
    // An empty candidate is the end of gathering.
    const onCandidate = ({ candidate }: RTCPeerConnectionIceEvent) => {
      if (!candidate) done();
      else if (/ typ (srflx|relay) /.test(candidate.candidate)) settle ??= setTimeout(done, SETTLE_MS);
    };
    const limit = setTimeout(done, GATHER_LIMIT_MS);
    connection.addEventListener('icecandidate', onCandidate);
  });
}

/** The `rtcPolyfill` for Trystero; undefined outside a browser with WebRTC. */
export function gatheringPeerConnection(): typeof RTCPeerConnection | undefined {
  if (typeof RTCPeerConnection === 'undefined') return undefined;
  return class extends RTCPeerConnection {
    override async setLocalDescription(description?: RTCLocalSessionDescriptionInit): Promise<void> {
      await super.setLocalDescription(description);
      if (description?.type !== 'rollback') await routesGathered(this);
    }
  };
}
