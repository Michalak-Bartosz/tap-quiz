import { useEffect, useRef, useState } from 'react';
import type { TranslationKey } from '../i18n';
import { stoppedSeconds } from '../round/pauseRound';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Snapshot = {
  phase: string;
  questionIndex: number;
  pausedAt?: number;
  endsAt?: number;
  buzz?: { step: 'ARMED' | 'HELD'; pausedMs?: number };
  quiz: { questions: unknown[] };
  players: Array<{ id: string; nickname: string; connected?: boolean }>;
} | null;

const URGENT_SECONDS = 5;

/**
 * Spoken updates for game changes that do not move focus: a question opens, the clock runs low, the Host pauses
 * or resumes, a player joins or leaves. One short message at a time, for a polite live region (WCAG 4.1.3).
 */
/** `clockOffset` is how far the Host's clock, which `endsAt` is on, is ahead of this device's. */
export function useLiveAnnouncements(snapshot: Snapshot, isHost: boolean, t: Translate, clockOffset: { current: number }): string {
  const [message, setMessage] = useState('');
  const previous = useRef<Snapshot>(null);
  const urgentFor = useRef(-1);

  useEffect(() => {
    const before = previous.current;
    previous.current = snapshot;
    if (!snapshot) { urgentFor.current = -1; return; }
    const say = (text: string) => setMessage((current) => (current === text ? `${text}\u00a0` : text));

    if (snapshot.phase === 'QUESTION_ACTIVE' && (before?.phase !== 'QUESTION_ACTIVE' || before.questionIndex !== snapshot.questionIndex)) {
      urgentFor.current = -1;
      say(t('announceQuestion', { number: snapshot.questionIndex + 1, total: snapshot.quiz.questions.length }));
    } else if (snapshot.phase === 'ROUND_SUMMARY' && before?.phase === 'QUESTION_ACTIVE') {
      say(t('announceRoundOver'));
    } else if (snapshot.phase === 'QUESTION_ACTIVE' && before) {
      if (snapshot.pausedAt && !before.pausedAt) say(t('announcePaused'));
      else if (!snapshot.pausedAt && before.pausedAt) say(t('announceResumed'));
    }

    if (isHost && before) {
      const known = new Map(before.players.map((player) => [player.id, player]));
      const present = new Map(snapshot.players.map((player) => [player.id, player]));
      const joined = snapshot.players.find((player) => !known.has(player.id));
      if (joined) say(t('announcePlayerJoined', { name: joined.nickname }));
      else {
        // Gone for good (left or removed) or only offline: either way they are not playing any more.
        const left = before.players.find((player) => player.connected && !present.get(player.id)?.connected);
        if (left) say(t('announcePlayerLeft', { name: left.nickname }));
      }
    }
  }, [snapshot, isHost, t]);

  // The last seconds of a timed question, said once per question.
  useEffect(() => {
    // Nor while the buzzer has stopped the clock: it is not running low while somebody has the floor.
    if (!snapshot || snapshot.phase !== 'QUESTION_ACTIVE' || snapshot.endsAt === undefined || snapshot.pausedAt || stoppedSeconds(snapshot) !== undefined) return;
    if (urgentFor.current === snapshot.questionIndex) return;
    const wait = snapshot.endsAt - Date.now() - clockOffset.current - URGENT_SECONDS * 1000;
    const announce = () => {
      urgentFor.current = snapshot.questionIndex;
      setMessage(t('announceTimeLow', { seconds: URGENT_SECONDS }));
    };
    if (wait <= 0) { if (wait > -1500) announce(); return; }
    const timer = window.setTimeout(announce, wait);
    return () => window.clearTimeout(timer);
  }, [snapshot, t, clockOffset]);

  return message;
}
