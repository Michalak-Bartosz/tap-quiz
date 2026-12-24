import { Icon } from '../ui/Icon';
import { AnswerClock } from './AnswerClock';
import { BidClock } from './BidClock';
import { CorrectAnswer } from './CorrectAnswer';
import { correctAnswerText, type RoomSnapshot } from '../domain';
import { bidSecondsToPlay, isAuctionOpen, isAutoJudgedIn, winningAttempt } from '../round/buzzRound';
import { namesTile, spokenHolder } from '../round/spoken';
import { DEFAULT_BUZZ_ANSWER_SEC } from '../quiz/questionTypes';
import type { Locale, TranslationKey } from '../i18n';
import { TeamMark } from './TeamMark';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/** The Host's controls while a buzzer question is open: who holds the floor and the verdict on their spoken answer. */
export function BuzzerHostPanel({ snapshot, locale, t, onJudge }: { snapshot: RoomSnapshot; locale: Locale; t: Translate; onJudge: (verdict: 'correct' | 'wrong') => void }) {
  const buzz = snapshot.buzz;
  // Choice and short-answer questions are judged by the app from the tile or text; the Host can only skip a Player who is not answering.
  const auto = isAutoJudgedIn(snapshot);
  const typed = snapshot.quiz.questions[snapshot.questionIndex]?.kind === 'TEXT';
  const holder = buzz?.holder ? snapshot.players.find((person) => person.id === buzz.holder) : undefined;
  // A holder without a phone says the answer: the Host taps the tile they name, or judges anything else.
  const spoken = auto && spokenHolder(snapshot) !== undefined;
  const byTile = spoken && namesTile(snapshot);
  const shutOut = (buzz?.blocked ?? []).map((id) => snapshot.players.find((person) => person.id === id)?.nickname).filter(Boolean);
  const bid = buzz?.bid;
  const bidder = bid?.best ? snapshot.players.find((person) => person.id === bid.best?.playerId) : undefined;
  return (
    <div className="buzzer-host" data-holder={holder ? 'yes' : 'no'} data-step={buzz?.step ?? 'ARMED'} data-spoken={byTile ? 'tile' : undefined}>
      {bid && !holder && <p className="buzzer-holder" role="status"><Icon name="bolt" size="1.2em" /> {!bid.done ? (bidder ? t('bidHostBest', { name: bidder.nickname, seconds: bid.best?.seconds ?? 0 }) : t('bidHostOpen', { length: bid.length })) : bidder && buzz?.attempt === 0 ? t('bidHostWon', { name: bidder.nickname, seconds: bid.best?.seconds ?? 0 }) : t('bidHostNone')}</p>}
      {bid && !bid.done && !holder && snapshot.pausedAt === undefined && <BidClock deadline={bid.endsAt} hasBid={bid.best !== undefined} t={t} />}
      {holder ? (
        <>
          <span className="buzzer-avatar" aria-hidden="true">{[...holder.nickname][0]?.toUpperCase()}</span>
          <p className="buzzer-holder" role="status"><Icon name="volumeUp" size="1.2em" /> {t('buzzerHolds', { name: holder.nickname })} <TeamMark teams={snapshot.teams} teamId={holder.teamId} locale={locale} /></p>
          {buzz?.answerBy !== undefined && snapshot.pausedAt === undefined && <AnswerClock deadline={buzz.answerBy} totalMs={(snapshot.quiz.questions[snapshot.questionIndex].buzzer?.answerSec ?? DEFAULT_BUZZ_ANSWER_SEC) * 1000} t={t} sound />}
          <p className="buzzer-hint">{t(byTile ? 'spokenTileHint' : !auto || spoken ? 'buzzerJudgeHint' : typed ? 'buzzerTypeHint' : 'buzzerPickHint')}</p>
          <div className="buzzer-verdicts">
            {(!auto || (spoken && !byTile)) && <button type="button" className="button button-primary button-large" onClick={() => onJudge('correct')}><Icon name="check" /> {t('buzzerCorrect')}</button>}
            <button type="button" className="button button-quiet button-danger button-large" onClick={() => onJudge('wrong')}><Icon name="close" /> {t('buzzerWrong')}</button>
          </div>
        </>
      ) : !isAuctionOpen(buzz) && bidSecondsToPlay(buzz) === undefined && (
        // During an auction, and while its winner listens, nobody can buzz in.
        <p className="buzzer-waiting" role="status"><Icon name="bolt" size="1.2em" /> {t('buzzerWaiting')}</p>
      )}
      {shutOut.length > 0 && <p className="buzzer-shut-out">{t('buzzerShutOut', { names: shutOut.join(', ') })}</p>}
    </div>
  );
}

/** The round summary of a buzzer question: who won it and what the correct answer was. */
export function BuzzerSummary({ snapshot, locale, t }: { snapshot: RoomSnapshot; locale: Locale; t: Translate }) {
  const winner = winningAttempt(snapshot.buzz);
  const person = winner ? snapshot.players.find((candidate) => candidate.id === winner.playerId) : undefined;
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const hasAnswer = question.options.length > 0 || correctAnswerText(question) !== null;
  return (
    <div className="correct-reveal buzzer-summary" data-winner={person ? 'yes' : 'no'}>
      <Icon name={person ? 'checkCircle' : 'info'} size="1.6em" />
      <div>
        <strong>{person ? t('buzzerWinner', { name: person.nickname }) : t('buzzerNoWinner')}</strong>
        {hasAnswer && <><small>{t('correctAnswerLabel')}</small><CorrectAnswer question={question} locale={locale} t={t} /></>}
      </div>
    </div>
  );
}
