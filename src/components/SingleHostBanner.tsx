import { Icon } from '../ui/Icon';
import type { RoomSnapshot } from '../domain';
import type { TranslationKey } from '../i18n';
import { canRetarget } from '../round/singleRound';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** "1 z 10", between questions: who the last correct answerer picked to be asked next. */
export function NextTargetNote({ snapshot, t }: { snapshot: RoomSnapshot; t: Translate }) {
  const next = snapshot.players.find((person) => person.id === snapshot.nextTarget);
  if (!next || snapshot.phase !== 'ROUND_SUMMARY') return null;
  return <div className="single-host" role="status"><p className="single-target"><Icon name="person" size="1.2em" /> {t('nominatedNext', { name: next.nickname })}</p></div>;
}

/** Who answers a single-delivery question; with "Host picks" the Host can hand it to somebody else until an answer arrives. */
export function SingleHostBanner({ snapshot, t, onRetarget }: { snapshot: RoomSnapshot; t: Translate; onRetarget: (playerId: string) => void }) {
  const target = snapshot.players.find((person) => person.id === snapshot.target);
  if (!target) return null;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const choices = question?.single?.pick === 'host' ? snapshot.players.filter((person) => canRetarget(snapshot, person.id)) : [];
  return (
    <div className="single-host" role="status">
      <p className="single-target"><Icon name="person" size="1.2em" /> {t('singleAnswers', { name: target.nickname })}</p>
      {choices.length > 0 && (
        <div className="chip-row" role="group" aria-label={t('singleHostPick')}>
          {choices.map((person) => <button key={person.id} type="button" className="chip" onClick={() => onRetarget(person.id)}>{person.nickname}</button>)}
        </div>
      )}
    </div>
  );
}
