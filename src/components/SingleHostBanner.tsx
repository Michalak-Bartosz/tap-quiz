import { Icon } from '../ui/Icon';
import type { RoomSnapshot } from '../domain';
import type { Locale, TranslationKey } from '../i18n';
import { TeamMark } from './TeamMark';
import { canRetarget } from '../round/singleRound';
import { namesTile, type SpokenAnswer } from '../round/spoken';
import { mayNominate } from '../round/rules';
import { nominationChoices } from '../round/lives';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** Between questions: who the last correct answerer picked to be asked next. */
export function NextTargetNote({ snapshot, t }: { snapshot: RoomSnapshot; t: Translate }) {
  const next = snapshot.players.find((person) => person.id === snapshot.nextTarget);
  if (!next || snapshot.phase !== 'ROUND_SUMMARY') return null;
  return <div className="single-host" role="status"><p className="single-target"><Icon name="person" size="1.2em" /> {t('nominatedNext', { name: next.nickname })}</p></div>;
}

/** Who answers a single-delivery question; with "Host picks" the Host can hand it to somebody else until an answer arrives. */
export function SingleHostBanner({ snapshot, locale, t, onRetarget, onSpoken }: { snapshot: RoomSnapshot; locale: Locale; t: Translate; onRetarget: (playerId: string) => void; onSpoken: (answer: SpokenAnswer) => void }) {
  const target = snapshot.players.find((person) => person.id === snapshot.target);
  if (!target) return null;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const choices = question?.single?.pick === 'host' ? snapshot.players.filter((person) => canRetarget(snapshot, person.id)) : [];
  return (
    <div className="single-host" role="status">
      <p className="single-target"><Icon name="person" size="1.2em" /> {t('singleAnswers', { name: target.nickname })} <TeamMark teams={snapshot.teams} teamId={target.teamId} locale={locale} /></p>
      {target.noPhone && (namesTile(snapshot)
        ? <p className="spoken-hint">{t('spokenTileHint')}</p>
        : <>
          <p className="spoken-hint">{t('buzzerJudgeHint')}</p>
          <div className="buzzer-verdicts">
            <button type="button" className="button button-primary button-large" onClick={() => onSpoken({ correct: true })}><Icon name="check" /> {t('buzzerCorrect')}</button>
            <button type="button" className="button button-quiet button-danger button-large" onClick={() => onSpoken({ correct: false })}><Icon name="close" /> {t('buzzerWrong')}</button>
          </div>
        </>)}
      {choices.length > 0 && (
        <div className="chip-row" role="group" aria-label={t('singleHostPick')}>
          <span className="chip-row-label" aria-hidden="true">{t('singleHostPickShort')}</span>
          {choices.map((person) => <button key={person.id} type="button" className="chip" onClick={() => onRetarget(person.id)}><TeamMark teams={snapshot.teams} teamId={person.teamId} locale={locale} compact /> {person.nickname}</button>)}
        </div>
      )}
    </div>
  );
}

/** After a correct answer said aloud there is no phone to pick who is next, so the Host taps the name they call out. */
export function SpokenNomination({ snapshot, locale, t, onNominate }: { snapshot: RoomSnapshot; locale: Locale; t: Translate; onNominate: (playerId: string) => void }) {
  const chooser = snapshot.players.find((person) => person.id === snapshot.target && person.noPhone);
  if (!chooser || !mayNominate(snapshot, chooser.id)) return null;
  return (
    <div className="single-host spoken-nomination">
      <p className="spoken-hint">{t('nominateFor', { name: chooser.nickname })}</p>
      <div className="chip-row" role="group" aria-label={t('nominateFor', { name: chooser.nickname })}>
        {nominationChoices(snapshot.players, chooser.id).map((person) => <button key={person.id} type="button" className="chip" aria-pressed={snapshot.nextTarget === person.id} onClick={() => onNominate(person.id)}><TeamMark teams={snapshot.teams} teamId={person.teamId} locale={locale} compact /> {person.nickname}</button>)}
      </div>
    </div>
  );
}
