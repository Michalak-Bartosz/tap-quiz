import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomPeer } from '../net/p2p';
import type { JudgeView } from '../round/judgeView';
import { createOrderedReceiver, importRoomKey, isValidRoomId, normalizeRoomId, sendSecure } from '../net/transport';

export type JudgeStatus = 'connecting' | 'live' | 'invalid' | 'reconnecting' | 'ended';
type JudgeMessage = { type: string; view?: JudgeView; errorCode?: string };

/** The Host sends the view at least every 5 s; this long without a word means the link is dead. */
const SILENCE_LIMIT_MS = 15_000;
const RETRY_MS = 2_500;

export type JudgeLink = { roomId: string; token: string; key: string };

/** Reads the judge link of this page: the Room, the judge's secret and the Room key. Null when the page is not a judge link. */
export function readJudgeLink(location: Pick<Location, 'search' | 'hash'> = window.location): JudgeLink | null {
  const params = new URLSearchParams(location.search);
  const token = params.get('judge');
  const roomId = normalizeRoomId(params.get('join') ?? '');
  if (!token || !isValidRoomId(roomId)) return null;
  return { roomId, token, key: new URLSearchParams(location.hash.slice(1)).get('key') ?? '' };
}

/** The judge's connection to the Host: shows what the Host sends and sends the verdict back. It is not a Player. */
export function useJudgeRoom(link: JudgeLink) {
  const [status, setStatus] = useState<JudgeStatus>('connecting');
  const [view, setView] = useState<JudgeView | null>(null);
  // The Host sends how long is left, not a time: the two devices' clocks need not agree.
  const [answerDeadline, setAnswerDeadline] = useState<number>();
  const live = useRef<{ send: (message: Record<string, unknown>) => void } | null>(null);

  useEffect(() => {
    let stopped = false;
    let peer: RoomPeer | null = null;
    let retry: number | undefined;
    let watchdog: number | undefined;
    let lastSeen = Date.now();

    const tryAgain = () => {
      if (stopped || retry !== undefined) return;
      window.clearInterval(watchdog);
      live.current = null;
      setStatus('reconnecting');
      retry = window.setTimeout(() => { retry = undefined; void connect(); }, RETRY_MS);
    };

    const connect = async () => {
      let key: CryptoKey;
      try {
        key = await importRoomKey(link.key);
      } catch {
        setStatus('invalid');
        return;
      }
      try {
        const p2p = await import('../net/p2p');
        peer = await p2p.createPlayerPeerReady(link.roomId, link.key);
        if (stopped) { peer.destroy(); return; }
        const current = peer;
        const connection = current.connect();
        const scheduleRetry = () => {
          if (stopped || retry !== undefined) return;
          tryAgain();
          current.destroy();
        };
        const receive = createOrderedReceiver<JudgeMessage>(key, (message) => {
          lastSeen = Date.now();
          // The Host refused the link (wrong secret, or another room), or closed the Room: nothing to come back to.
          if (message.type === 'JOIN_ACK' || message.type === 'SESSION_ENDED') {
            stopped = true;
            setStatus(message.type === 'JOIN_ACK' ? 'invalid' : 'ended');
            connection.close();
            current.destroy();
          } else if (message.type === 'JUDGE_STATE' && message.view) {
            setStatus('live');
            setView(message.view);
            setAnswerDeadline(message.view.answerLeftMs === undefined ? undefined : Date.now() + message.view.answerLeftMs);
          }
        }, (error) => console.warn('Ignored an invalid room message.', error));
        connection.on('open', () => {
          lastSeen = Date.now();
          live.current = { send: (message) => void sendSecure(connection, message, key, current.id) };
          void sendSecure(connection, { type: 'JUDGE_JOIN', judgeToken: link.token }, key, current.id);
        });
        connection.on('data', (data) => receive(data, connection.peer));
        connection.on('close', () => scheduleRetry());
        current.on('error', () => scheduleRetry());
        window.clearInterval(watchdog);
        watchdog = window.setInterval(() => {
          // Only an open link can go silent. One still being set up is bounded by the discovery timeout: counting the
          // silence of the lost link against it would cut every attempt short after a long outage.
          if (connection.open && Date.now() - lastSeen > SILENCE_LIMIT_MS) { connection.close(); scheduleRetry(); }
        }, 3_000);
      } catch {
        // No network or no relay yet: the link itself is fine, so keep trying.
        tryAgain();
      }
    };
    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.clearInterval(watchdog);
      peer?.destroy();
    };
  }, [link.roomId, link.token, link.key]);

  const judge = useCallback((verdict: 'correct' | 'wrong') => {
    if (!view || view.state !== 'HELD') return;
    live.current?.send({ type: 'JUDGE_VERDICT', questionIndex: view.questionIndex, attempt: view.attempt, verdict, ...(view.askedId ? { askedId: view.askedId } : {}) });
  }, [view]);

  const correct = useCallback((key: string, verdict: boolean) => {
    if (view) live.current?.send({ type: 'JUDGE_CORRECT', questionIndex: view.questionIndex, key, correct: verdict });
  }, [view]);

  return { status, view, answerDeadline, judge, correct };
}
