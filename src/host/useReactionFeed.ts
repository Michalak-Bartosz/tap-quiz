import { useCallback, useEffect, useRef, useState } from 'react';
import type { HostRuntime } from '../app/types';
import { REACTION_LIFETIME_MS, withReaction, type ReactionEmoji, type ShownReaction } from '../game/reactions';

/** The reactions currently floating on the Host screen. They are ephemeral: never saved, never sent to other phones. */
export function useReactionFeed() {
  const [reactions, setReactions] = useState<ShownReaction[]>([]);
  const timers = useRef(new Set<number>());
  const counter = useRef(0);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);
  const showReaction = useCallback((runtime: HostRuntime, playerId: string, emoji: ReactionEmoji) => {
    const person = runtime.snapshot.players.find((candidate) => candidate.id === playerId);
    if (!person) return;
    counter.current += 1;
    const id = `${playerId}-${counter.current}`;
    setReactions((shown) => withReaction(shown, { id, nickname: person.nickname, emoji, slot: Math.floor(Math.random() * 100) }));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      setReactions((shown) => shown.filter((item) => item.id !== id));
    }, REACTION_LIFETIME_MS);
    timers.current.add(timer);
  }, []);
  return { reactions, showReaction };
}
