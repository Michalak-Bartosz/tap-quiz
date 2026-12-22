import { Icon } from '../ui/Icon';
import type { PlayerRoomSnapshot } from '../domain';

/** The top line of the phone during a question: which one it is and how much time is left. */
export function PlayerTopline({ snapshot, countdown }: { snapshot: PlayerRoomSnapshot; countdown: number }) {
  const timed = snapshot.endsAt !== undefined;
  return (
    <div className="player-topline">
      <span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span>
      <span role="timer" aria-label={`${countdown}s`} className={`player-clock ${countdown <= 5 && timed ? 'urgent' : ''}`}>{timed ? `${countdown}s` : snapshot.audioClipActive ? <Icon name="musicNote" /> : '…'}</span>
    </div>
  );
}
