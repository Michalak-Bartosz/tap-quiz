import { useEffect, useRef, useState } from 'react';
import { REACTION_COOLDOWN_MS, REACTION_EMOJI, type ReactionEmoji } from '../game/reactions';
import type { TranslationKey } from '../i18n';

const LABELS: Record<ReactionEmoji, TranslationKey> = {
  '👏': 'reactionClap', '😂': 'reactionLaugh', '🔥': 'reactionFire', '❤️': 'reactionHeart', '😮': 'reactionWow', '🎉': 'reactionParty',
};

/** A row of emoji the Player can tap while the Room waits or celebrates. After a tap the row rests briefly, as the Host also limits the rate. Buttons use aria-disabled so keyboard focus stays put. */
export function ReactionBar({ onReact, t }: { onReact: (emoji: ReactionEmoji) => void; t: (key: TranslationKey) => string }) {
  const [resting, setResting] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  const send = (emoji: ReactionEmoji) => {
    if (resting) return;
    onReact(emoji);
    setResting(true);
    timer.current = window.setTimeout(() => setResting(false), REACTION_COOLDOWN_MS);
  };
  return (
    <div className="reaction-bar" role="group" aria-label={t('reactionsLabel')} data-resting={resting || undefined}>
      {REACTION_EMOJI.map((emoji) => (
        <button key={emoji} type="button" className="reaction-button" aria-disabled={resting || undefined} aria-label={t(LABELS[emoji])} onClick={() => send(emoji)}>
          <span aria-hidden="true">{emoji}</span>
        </button>
      ))}
    </div>
  );
}
