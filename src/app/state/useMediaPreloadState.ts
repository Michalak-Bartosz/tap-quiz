import { useEffect, useMemo, useState } from 'react';
import { preloadMediaQuestion } from '../../media/mediaPreload';
import type { PlayerRoomSnapshot, Quiz, RoomSnapshot } from '../../domain';
import type { Screen } from '../types';

/** Preloads the next few audio/YouTube clips while the Host is in the lobby or between questions. */
export function useMediaPreloadState(screen: Screen, hostQuiz: Quiz, snapshot: RoomSnapshot | PlayerRoomSnapshot | null) {
  const [mediaPreload, setMediaPreload] = useState<{
    key: string;
    status: 'loading' | 'ready' | 'error';
    failedQuestion?: number;
    continueAnyway?: boolean;
  }>({ key: '', status: 'ready' });
  const hostPhase = snapshot && !('self' in snapshot) ? snapshot.phase : null;
  const preloadStartIndex = screen === 'lobby'
    ? 0
    : (screen === 'question' || screen === 'summary') && hostPhase
      ? (snapshot && !('self' in snapshot) ? snapshot.questionIndex + 1 : 0)
      : -1;
  const mediaPreloadQuestions = useMemo(() => preloadStartIndex < 0 ? [] : hostQuiz.questions
    .map((question, index) => ({ question, index }))
    .filter(({ question, index }) => index >= preloadStartIndex &&
      (question.audioSourceType === 'url' || question.audioSourceType === 'youtube'))
    .slice(0, 3), [hostQuiz, preloadStartIndex]);
  const mediaPreloadKey = `${hostQuiz.id}:${mediaPreloadQuestions.map(({ question, index }) =>
    `${index}-${question.id}-${question.audioUrl ?? question.youtubeVideoId ?? ''}`).join(',')}`;
  const canStartAfterPreload = mediaPreloadQuestions.length === 0 ||
    (mediaPreload.key === mediaPreloadKey &&
      (mediaPreload.status === 'ready' || mediaPreload.continueAnyway === true));

  useEffect(() => {
    if (preloadStartIndex < 0) return;
    const controller = new AbortController();
    let active = true;
    setMediaPreload({ key: mediaPreloadKey, status: 'loading' });
    void (async () => {
      for (const { question, index } of mediaPreloadQuestions) {
        try {
          await preloadMediaQuestion(question, 15_000, controller.signal);
        } catch (error) {
          if (!active || (error instanceof DOMException && error.name === 'AbortError')) return;
          setMediaPreload((current) => ({ ...current, key: mediaPreloadKey, status: 'error', failedQuestion: index + 1 }));
        }
      }
      if (active) {
        setMediaPreload((current) => current.status === 'error' ? current : { key: mediaPreloadKey, status: 'ready' });
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [mediaPreloadKey, mediaPreloadQuestions, preloadStartIndex]);

  return { mediaPreload, setMediaPreload, hostPhase, preloadStartIndex, mediaPreloadQuestions, mediaPreloadKey, canStartAfterPreload };
}
