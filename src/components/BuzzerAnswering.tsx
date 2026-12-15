import { Icon } from '../ui/Icon';
import { PlayerConnectionBanner } from './PlayerConnectionBanner';
import type { PlayerRoomSnapshot, PublicQuestion } from '../domain';
import type { AppModel } from '../app/useAppModel';

/** The phone while a question is answered by buzzing in: one big button, and who holds the floor. */
export function BuzzerAnswering({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { countdown, player, submitBuzz, buzzedKey, t } = app;
  const buzz = snapshot.buzz;
  const listening = snapshot.clipPending === true;
  const timeIsUp = snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive;
  const sent = buzz !== undefined && buzzedKey === `${snapshot.questionIndex}:${buzz.attempt}`;
  const mine = buzz?.step === 'HELD' && buzz.holderId === snapshot.self.id;
  const theirs = buzz?.step === 'HELD' && !mine;
  const state = mine ? 'mine' : theirs ? 'other' : buzz?.blocked ? 'blocked' : listening ? 'listen' : timeIsUp ? 'closed' : sent ? 'sent' : 'ready';
  const message = {
    mine: t('buzzerYours'),
    other: t('buzzerOther', { name: buzz?.holderNickname ?? '' }),
    blocked: t('buzzerBlocked'),
    listen: t('buzzerListen'),
    closed: t('buzzerClosed'),
    sent: t('buzzerSent'),
    ready: t('buzzerReady'),
  }[state];
  return (
    <main className="player-page answering-page buzzer-page" data-buzzer-state={state}>
      <div className="player-topline"><span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span><span role="timer" aria-label={`${countdown}s`} className={`player-clock ${countdown <= 5 && snapshot.endsAt !== undefined && !mine ? 'urgent' : ''}`}>{snapshot.endsAt === undefined || mine || theirs ? (snapshot.audioClipActive ? <Icon name="musicNote" /> : '…') : `${countdown}s`}</span></div>
      <PlayerConnectionBanner app={app} />
      <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
      <h1 className="player-question-text">{currentQuestion.text}</h1>
      <div className="answer-status buzzer-status" role="status">{message}</div>
      <button type="button" className="buzzer-button" disabled={state !== 'ready'} aria-pressed={sent || mine} onClick={submitBuzz}>
        <Icon name={mine ? 'volumeUp' : 'bolt'} size="1.4em" />
        <span>{t('buzzerButton')}</span>
      </button>
      <div className="player-score-line"><span>{player?.nickname}</span><strong>{new Intl.NumberFormat(app.locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
    </main>
  );
}
