import type { ShownReaction } from '../game/reactions';

/** Emoji from the Players' phones floating up over the Host screen. Decorative: it never takes focus or clicks. */
export function ReactionLayer({ reactions, contained = false }: { reactions: readonly ShownReaction[]; contained?: boolean }) {
  if (reactions.length === 0) return null;
  return (
    <div className={contained ? 'reaction-layer reaction-layer-contained' : 'reaction-layer'} aria-hidden="true">
      {reactions.map(({ id, emoji, nickname, slot }) => (
        <span key={id} className="reaction-float" style={{ '--slot': slot } as React.CSSProperties}>
          <span className="reaction-emoji">{emoji}</span>
          <span className="reaction-name">{nickname}</span>
        </span>
      ))}
    </div>
  );
}
