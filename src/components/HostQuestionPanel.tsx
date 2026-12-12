import { useEffect, type CSSProperties } from 'react';
import { hasCinemaMedia } from '../mediaKind';
import { preloadImage } from '../preloadImage';
import { CinemaToggle, useCinemaMode } from '../useCinemaMode';
import { Icon } from '../ui/Icon';
import { CountdownRing } from './CountdownRing';
import { playSound } from '../audio/sfx';
import { useCountdownSound } from '../audio/useCountdownSound';
import { HostMediaPlayer } from '../HostMediaPlayer';
import { RevealImage, hasRevealImage } from './RevealImage';
import { formatPlayerCount, translate, type Locale, type TranslationKey } from '../i18n';
import { correctAnswerText, questionKindOf, rankTeams, rankPlayers, type RoomSnapshot } from '../domain';
import { answersFromClipStart } from '../clipAnswerWindow';
import { AnswerOption } from './AnswerOption';
import { TeamSelector } from './TeamSelector';
import { teamLabel } from '../i18n/teamNames';

export function HostQuestionPanel({ snapshot, countdown, autoEndMs, autoPlay, showIndividualStandings, onToggleStandings, onEnd, onAdvance, onKick, onMoveTeam, onBalanceTeams, onClipStarted, onClipEnded, onSkipAudio, locale }: {
  snapshot: RoomSnapshot;
  locale: Locale;
  countdown: number;
  /** Pause left before the question closes because everyone answered, or null when not closing. */
  autoEndMs?: number | null;
  autoPlay: boolean;
  showIndividualStandings: boolean;
  onToggleStandings: () => void;
  onEnd: () => void;
  onAdvance: (skipMissingMedia?: boolean) => void;
  onKick: (id: string) => void;
  onMoveTeam: (playerId: string, teamId: string) => void;
  onBalanceTeams: (shuffle: boolean) => void;
  onClipStarted: () => void;
  onClipEnded: () => void;
  onSkipAudio: () => void;
}) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const nextQuestion = snapshot.quiz.questions[snapshot.questionIndex + 1];
  const nextQuestionMissingMedia = nextQuestion?.audioSourceType === 'upload' && !nextQuestion.uploadedMediaId;
  const active = snapshot.phase === 'QUESTION_ACTIVE';
  const connectedPlayers = snapshot.players.filter((person) => person.connected);
  const answeredPlayers = connectedPlayers.filter((person) => person.lastAnswer !== undefined).length;
  const kind = questionKindOf(question);
  const showRanking = snapshot.options?.showRoundRanking !== false;
  const isOrdering = kind === 'ORDERING';
  const isFreeForm = kind === 'SLIDER' || kind === 'TEXT';
  const correctVersusOther = isOrdering || isFreeForm;
  const revealedAnswer = correctAnswerText(question);
  const answerCounts = correctVersusOther
    ? [snapshot.players.filter((person) => person.lastCorrect === true).length,
      snapshot.players.filter((person) => person.lastAnswer !== undefined && person.lastCorrect !== true).length]
    : question.options.map((_, optionIndex) =>
      snapshot.players.filter((person) => person.lastAnswer === optionIndex).length);
  const answeredCount = answerCounts.reduce((total, count) => total + count, 0);
  const hasMedia = Boolean(question.imageUrl || question.audioSourceType);
  const revealImage = !active && hasRevealImage(question);
  // Cinema mode: while a video or clip plays (and on request) the media takes the whole stage; when it ends the
  // layout settles into media on the left, question and answers on the right. A picture goes to cinema mode only on
  // request (click, tap or F) and can be zoomed and panned there.
  const hasClip = hasCinemaMedia(question);
  const hasStageMedia = hasClip || Boolean(question.imageUrl);
  const clipRunning = snapshot.clipPending === true || snapshot.audioClipActive === true;
  const { cinema, setCinema } = useCinemaMode({ enabled: active && hasStageMedia, questionKey: snapshot.questionIndex, defaultValue: clipRunning });
  useEffect(() => { preloadImage(snapshot.quiz.questions[snapshot.questionIndex + 1]?.imageUrl); }, [snapshot.quiz, snapshot.questionIndex]);
  const countingFromClipStart = active &&
    answersFromClipStart(question) &&
    snapshot.audioClipActive === true &&
    snapshot.answerWindowStartTime !== undefined;
  const timed = active && (snapshot.endsAt !== undefined || countingFromClipStart);
  const knownClipSec = question.audioDurationSec
    ?? (question.audioEndSec !== undefined ? Math.max(0, question.audioEndSec - (question.audioStartSec ?? 0)) : 0);
  const totalSeconds = countingFromClipStart && snapshot.endsAt === undefined
    ? question.timeLimit + knownClipSec
    : question.timeLimit;
  // While an audio clip plays the answer window has not opened yet: show the full time limit rather than a misleading 0.
  const shownSeconds = timed ? countdown : totalSeconds;
  useCountdownSound(countdown, timed, { timeUp: true });
  useEffect(() => { playSound(active ? 'start' : 'reveal'); }, [active, snapshot.questionIndex]);
  const stageHeader = (
      <div className="stage-question"><div className={`timer-orb ${timed && countdown <= 5 ? 'urgent' : ''}`} aria-live="off">{active && <CountdownRing value={shownSeconds} total={totalSeconds} />}<span>{active ? shownSeconds : snapshot.questionIndex + 1}</span></div><div><p className="eyebrow">{active ? t('timeLeft') : t('roundComplete')}</p><h2>{question.text}</h2></div></div>
  );
  const summaryInfo = (
    <>
          <div className="correct-reveal"><Icon name="checkCircle" size="1.6em" /><div><small>{t('correctAnswerLabel')}</small>{isOrdering
            ? <ol className="host-order-list" aria-label={t('correctOrderLabel')}>{question.options.map((option, index) => <li key={index}>{option}</li>)}</ol>
            : isFreeForm
            ? <strong>{kind === 'SLIDER' && question.slider
              ? (question.slider.tolerance > 0 ? t('sliderCorrectRange', { value: revealedAnswer ?? '', tolerance: question.slider.tolerance }) : revealedAnswer)
              : (question.acceptedAnswers ?? []).join(' / ')}</strong>
            : <strong>{question.options[question.correctOptionIndex]}</strong>}</div></div>
          <div className="answer-distribution" aria-label={t('answerDistribution')}>
            {(correctVersusOther ? [t('correctCountLabel'), isOrdering ? t('otherAnswersLabel') : t('wrongAnswersLabel')] : question.options.map((option, index) => `${String.fromCharCode(65 + index)} · ${option}`)).map((label, index) => {
              const share = answeredCount ? Math.round(answerCounts[index] / answeredCount * 100) : 0;
              const isRight = correctVersusOther ? index === 0 : index === question.correctOptionIndex;
              return <div key={index} className={`distribution-row ${isRight ? 'is-right' : ''}`} data-option={correctVersusOther ? (index === 0 ? 'right' : 'other') : index} style={{ '--share': `${share}%` } as CSSProperties}><span>{isRight && !correctVersusOther && <Icon name="check" size="1em" />}{label}</span><strong>{answerCounts[index]} ({share}%)</strong></div>;
            })}
          </div>
          {snapshot.teamMode && <>
            <div className="team-control-row">
              <button className="button button-quiet" onClick={() => onBalanceTeams(false)}>{t('balanceTeams')}</button>
              <button className="button button-quiet" onClick={() => onBalanceTeams(true)}><Icon name="shuffle" /> {t('shuffleTeams')}</button>
              {showRanking && <button className="text-button" onClick={onToggleStandings}>{showIndividualStandings ? t('showTeamStandings') : t('showIndividualTop5')}</button>}
            </div>
            {showRanking && !showIndividualStandings && <div className="team-standings">{rankTeams(snapshot.teams, snapshot.players).map((standing) => (
              <div key={standing.team.id}><span className="rank-number">{standing.rank}</span><strong>{teamLabel(standing.team, locale)}</strong><small>{formatPlayerCount(standing.membersCount, locale)}</small><b>{new Intl.NumberFormat(locale).format(standing.averageScore)} {t('averagePerPlayerUnit')}</b></div>
            ))}</div>}
            <details className="team-assignment-controls"><summary>{t('managePlayersTeams')}</summary>
              {snapshot.players.map((person) => (
                <div key={person.id}>
                  <strong>{person.nickname}</strong>
                  <TeamSelector
                    locale={locale}
                    teams={snapshot.teams}
                    value={person.teamId}
                    label={t('movePlayerToTeam', { name: person.nickname })}
                    onChange={(teamId) => onMoveTeam(person.id, teamId)}
                  />
                  <button className="text-button danger" onClick={() => onKick(person.id)}><Icon name="personRemove" /> {t('kickPlayer')}</button>
                </div>
              ))}
            </details>
          </>}
          {showRanking && ( !snapshot.teamMode || showIndividualStandings) &&
            <div className="stage-scores">{rankPlayers(snapshot.players)
              .slice(0, snapshot.teamMode ? 5 : undefined)
              .map((person) => <div key={person.id}><span className="rank-number">{person.rank}</span><strong>{person.nickname}</strong><span className="round-delta">+{new Intl.NumberFormat(locale).format(person.roundScore ?? 0)}</span><span className="total-score">{new Intl.NumberFormat(locale).format(person.score)} {t('pointsUnit')}</span>{!snapshot.teamMode && <details className="row-menu"><summary aria-label={t('kickPlayer')}>⋯</summary><button className="text-button danger" onClick={() => onKick(person.id)}><Icon name="personRemove" /> {t('kickPlayer')}</button></details>}</div>)}</div>}
    </>
  );
  return (
    <div className="host-stage">
      {!active && stageHeader}
      {active ? (
        <>
          <div className={`host-question-body ${hasMedia ? 'has-media' : ''} ${cinema ? 'is-cinema' : ''}`}>
            {stageHeader}
            {autoEndMs != null && <p className="auto-end-note" role="status" style={{ '--auto-end-ms': `${autoEndMs}ms` } as CSSProperties}>{t('autoEndNote')}<span className="auto-end-bar" aria-hidden="true" /></p>}
            {hasMedia && <div className="host-question-media">
          {(question.imageUrl || question.audioSourceType) &&
            <HostMediaPlayer
              key={`${snapshot.questionIndex}:${question.id}`}
              question={question}
              autoPlay={autoPlay}
              stopPlayback={!snapshot.clipPending && !snapshot.audioClipActive}
              onClipStarted={onClipStarted}
              onClipEnded={onClipEnded}
              onReplay={() => setCinema(true)}
              cinemaKey={hasClip}
              onImageActivate={() => setCinema(!cinema)}
              imageWheelZoom={cinema}
              locale={locale}
            />}
          {question.audioSourceType && (snapshot.clipPending || snapshot.audioClipActive) &&
            <button className="button button-quiet" onClick={onSkipAudio}><Icon name="skipNext" /> {t('skipAudio')}</button>}
              {hasStageMedia && <CinemaToggle cinema={cinema} onChange={setCinema} cinemaLabel={t('cinemaMode')} answersLabel={t('showAnswersView')} />}
            </div>}
            <div className="host-question-answers">
          {isFreeForm
            ? <p className="host-free-answer-hint">{kind === 'SLIDER' ? t('tapSlider') : t('typeAnswer')}</p>
            : isOrdering
            ? <p className="order-hint">{t('tapInOrder')}</p>
            : <div className="answer-board">{question.options.map((option, index) => <AnswerOption key={index} as="div" index={index} text={option} />)}</div>}
            </div>
          <ul className="active-player-list" data-density={snapshot.players.length > 40 ? 'dense' : snapshot.players.length > 16 ? 'medium' : 'roomy'} aria-label={t('playersInRoom')}>
            {snapshot.players.map((person) => (
              <li key={person.id} className={`${person.connected ? '' : 'away'} ${person.lastAnswer !== undefined ? 'answered' : ''}`}>
                <span className={`player-dot ${person.connected ? '' : 'waiting'}`} title={person.connected ? t('here') : t('away')} />
                <span className="active-player-name">{person.nickname}</span>
                {person.lastAnswer !== undefined && <Icon name="checkCircle" size="1em" />}
                <button className="text-button danger" onClick={() => onKick(person.id)} aria-label={`${t('kickPlayer')}: ${person.nickname}`} title={t('kickPlayer')}><Icon name="personRemove" /></button>
              </li>
            ))}
          </ul>
          </div>
          <div className="stage-footer"><span className="stage-progress" role="status">{t('answeredProgress', {
            answered: new Intl.NumberFormat(locale).format(answeredPlayers),
            connected: new Intl.NumberFormat(locale).format(connectedPlayers.length),
          })}</span><button className="button button-primary" onClick={onEnd}>{t('endQuestion')} <Icon name="arrowForward" /></button></div>
        </>
      ) : (
        <>
          {revealImage
            ? <div className="host-summary-body"><RevealImage key={snapshot.questionIndex} question={question} locale={locale} /><div className="host-summary-info">{summaryInfo}</div></div>
            : summaryInfo}
          <button className="button button-primary button-wide" onClick={() => onAdvance(nextQuestionMissingMedia)}>{snapshot.questionIndex + 1 >= snapshot.quiz.questions.length ? t('seeFinalPodium') : nextQuestionMissingMedia ? t('nextQuestionSkipMedia') : t('nextQuestion')} <Icon name="arrowForward" /></button>
        </>
      )}
    </div>
  );
}
