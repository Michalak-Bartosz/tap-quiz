import { buzzKeyOf } from '../game/buzzer';
import { hasAnswerTiles, questionKindOf } from '../quiz/questionTypes';
import { MultiAnswer } from './MultiAnswer';
import { useEffect, useState } from 'react';
import { AnswerOption } from './AnswerOption';
import { TextAnswer } from './FreeAnswerInputs';
import { BidPanel } from './BidPanel';
import { Icon } from '../ui/Icon';
import { PlayerConnectionBanner } from './PlayerConnectionBanner';
import { answerLockKey } from '../player/answerLock';
import { AnswerClock, useSecondsUntil } from './AnswerClock';
import { stoppedSeconds } from '../round/pauseRound';
import type { PlayerRoomSnapshot, PublicQuestion } from '../domain';
import type { AppModel } from '../app/useAppModel';

/** Winning the floor puts the answers under the thumb still tapping BUZZ: they take a moment before they count. */
const FLOOR_SETTLE_MS = 600;

/** The phone while a question is answered by buzzing in: one big button, and who holds the floor. */
export function BuzzerAnswering({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const { countdown, player, submitBuzz, submitBuzzAnswer, buzzedKey, t } = app;
  const [picked, setPicked] = useState<{ key: string; option: number; text?: string } | null>(null);
  const buzz = snapshot.buzz;
  // The buzzer opens (or a false start ends) at a set moment: re-render then, whatever else is going on. Both moments are on the
  // Host's clock, which the clock of this phone may be minutes away from.
  const [now, setNow] = useState(() => Date.now());
  const onThisPhone = (at: number | undefined) => (at === undefined ? undefined : at - app.clockOffsetRef.current);
  const opensAt = onThisPhone(buzz?.opensAt);
  const lockedUntil = onThisPhone(buzz?.lockedUntil);
  const gates = [opensAt, lockedUntil].filter((at): at is number => at !== undefined && at > now);
  const nextGate = gates.length > 0 ? Math.min(...gates) : undefined;
  useEffect(() => {
    if (nextGate === undefined) return;
    const id = window.setTimeout(() => setNow(Date.now()), Math.max(0, nextGate - Date.now()) + 20);
    return () => window.clearTimeout(id);
  }, [nextGate]);
  const reading = opensAt !== undefined && now < opensAt;
  const falseStart = lockedUntil !== undefined && now < lockedUntil;
  const listening = snapshot.clipPending === true;
  const timeIsUp = snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive;
  const stopped = stoppedSeconds(snapshot);
  // The time it takes to read the question is on its clock too: the bar drains through it, as the Host's ring does.
  const clockSeconds = currentQuestion.timeLimit + Math.round(((buzz?.opensAt ?? snapshot.startTime ?? 0) - (snapshot.startTime ?? 0)) / 1000);
  const sent = buzz !== undefined && buzzedKey === buzzKeyOf(snapshot);
  const mine = buzz?.step === 'HELD' && buzz.holderId === snapshot.self.id;
  const paused = snapshot.pausedAt !== undefined;
  const answerDeadline = mine && !paused && buzz?.answerBy !== undefined ? buzz.answerBy - app.clockOffsetRef.current : undefined;
  const answerSecondsLeft = useSecondsUntil(answerDeadline);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!mine) { setSettled(false); return; }
    const id = window.setTimeout(() => setSettled(true), FLOOR_SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [mine]);
  const theirs = buzz?.step === 'HELD' && !mine;
  const auction = buzz?.bid !== undefined && !buzz.bid.done;
  const bidPlay = buzz?.bid?.done === true && buzz.bid.bestSeconds !== undefined && buzz.attempt === 0 && buzz.step === 'ARMED';
  const state = paused ? 'paused' : auction ? 'auction' : bidPlay ? 'bidPlay' : mine ? 'mine' : theirs ? 'other' : buzz?.blocked ? 'blocked' : falseStart ? 'early' : reading ? 'reading' : listening ? 'listen' : timeIsUp ? 'closed' : sent ? 'sent' : 'ready';
  const lockKey = answerLockKey(app.playerConnectionState);
  const offline = lockKey !== null;
  // A pick made as the link died, or as the Host paused, may have gone nowhere: had the Host taken it, the attempt would have moved on.
  useEffect(() => { if (offline || paused) setPicked(null); }, [offline, paused]);
  const attemptKey = `${snapshot.game ?? 0}:${snapshot.questionIndex}:${buzz?.attempt ?? 0}`;
  const mineAnswer = picked?.key === attemptKey ? picked : null;
  const isText = currentQuestion.kind === 'TEXT';
  const isMulti = currentQuestion.kind === 'MULTI';
  const hasTiles = hasAnswerTiles(questionKindOf(currentQuestion));
  const answer = (option: number, text?: string) => {
    setPicked({ key: attemptKey, option, ...(text !== undefined ? { text } : {}) });
    submitBuzzAnswer(option, text);
  };
  const bannerIcon = ({ auction: 'bolt', bidPlay: 'bolt', mine: 'volumeUp', other: 'volumeUp', blocked: 'lock', listen: 'musicNote', early: 'lock', reading: 'bolt', closed: 'lock', sent: 'check', ready: 'bolt', paused: 'pause' } as const)[state];
  // Holding the floor, the message names what this question asks for: a tile, typed text or a spoken answer.
  const yours = t(isMulti ? 'buzzerYoursMulti' : hasTiles ? 'buzzerYoursPick' : isText ? 'buzzerYoursType' : 'buzzerYours');
  const message = {
    auction: t('bidAuction'),
    bidPlay: buzz?.bid?.mine ? t('bidYours', { seconds: buzz.bid.bestSeconds ?? 0 }) : t('bidPlaying', { name: buzz?.bid?.bestNickname ?? '', seconds: buzz?.bid?.bestSeconds ?? 0 }),
    mine: yours,
    other: t('buzzerOther', { name: buzz?.holderNickname ?? '' }),
    blocked: t('buzzerBlocked'),
    early: t('buzzerEarly'),
    reading: t('buzzerReading'),
    listen: t('buzzerListen'),
    closed: t('buzzerClosed'),
    sent: t('buzzerSent'),
    ready: t('buzzerReady'),
    paused: t('questionPaused'),
  }[state];
  return (
    <main className="player-page answering-page buzzer-page" data-buzzer-state={state} data-offline={offline || undefined}>
      <div className="player-topline"><span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span><span role="timer" aria-label={`${stopped ?? countdown}s`} className={`player-clock ${countdown <= 5 && snapshot.endsAt !== undefined && stopped === undefined ? 'urgent' : ''}`} data-stopped={stopped !== undefined || undefined}>{stopped !== undefined ? <><Icon name="pause" /> {stopped}s</> : snapshot.endsAt === undefined || mine || theirs ? (snapshot.audioClipActive ? <Icon name="musicNote" /> : '…') : `${countdown}s`}</span></div>
      <PlayerConnectionBanner app={app} lockShown />
      {/* The question's own clock, as on the other answering screens; it stands still while somebody has the floor. */}
      {snapshot.endsAt !== undefined && <div className="player-progress"><span className={countdown <= 5 && stopped === undefined ? 'urgent' : undefined} style={{ width: `${Math.max(0, Math.min(100, (stopped ?? countdown) / clockSeconds * 100))}%` }} /></div>}
      <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
      <h1 className="player-question-text">{currentQuestion.text}</h1>
      <div className="answer-status buzzer-status buzzer-banner" role="status"><Icon name={lockKey ? 'refresh' : bannerIcon} size="1.25em" /><span>{lockKey ? t(lockKey) : message}</span></div>
      {answerDeadline !== undefined && <AnswerClock deadline={answerDeadline} t={t} sound />}
      {auction && <BidPanel app={app} snapshot={snapshot} />}
      {isMulti && (
        <div className={`buzzer-multi ${mine ? '' : 'is-preview'}`}>
          <MultiAnswer key={attemptKey} options={currentQuestion.options} sentCode={mineAnswer?.option ?? null} locked={offline || paused || !settled || !mine || mineAnswer !== null} secondsLeft={mine ? answerSecondsLeft : null} onSubmit={(code) => answer(code)} t={t} />
        </div>
      )}
      {hasTiles && !isMulti && (
        <div className={`answer-board ${currentQuestion.kind === 'TRUE_FALSE' ? 'is-true-false' : ''} ${mine ? '' : 'is-preview'}`}>
          {currentQuestion.options.map((option, index) => buzz?.dropped?.includes(index) ? null : (
            <AnswerOption key={index} index={index} text={option} disabled={offline || paused || !settled || !mine || mineAnswer !== null}
              state={mineAnswer === null ? undefined : mineAnswer.option === index ? 'selected' : 'dim'} onClick={() => answer(index)} />
          ))}
        </div>
      )}
      {isText && mine && <TextAnswer key={attemptKey} sentText={mineAnswer ? mineAnswer.text ?? '' : null} locked={offline || paused || mineAnswer !== null} secondsLeft={answerSecondsLeft} onSubmit={(text) => answer(0, text)} t={t} />}
      {mine && !hasTiles && !isText && (
        <section className="buzzer-floor" aria-label={yours}>
          <span className="buzzer-floor-ring"><Icon name="volumeUp" size="2.5em" /></span>
          <strong>{t('buzzerFloorTitle')}</strong>
          <span>{t('buzzerFloorSub')}</span>
        </section>
      )}
      {!auction && !mine && <button type="button" className="buzzer-button" aria-disabled={offline || state !== 'ready'} aria-pressed={sent || mine} onClick={() => { if (!offline && (state === 'ready' || state === 'reading')) submitBuzz(); }}>
        <span className="buzzer-stage">
          <span className="buzzer-dome">
            <Icon name="bolt" size="2.75em" />
            <span>{t('buzzerButton')}</span>
          </span>
        </span>
      </button>}
      <div className="player-score-line"><span>{player?.nickname}</span><strong>{new Intl.NumberFormat(app.locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
    </main>
  );
}
