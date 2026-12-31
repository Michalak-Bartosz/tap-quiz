import { useEffect, useRef, type CSSProperties } from 'react';
import { eventBelongsToOtherControl } from '../media/mediaClip';
import { hasCinemaMedia, hasStageMedia, startsInCinema } from '../media/mediaKind';
import { preloadImage } from '../media/preloadImage';
import { CinemaToggle, useCinemaMode } from '../media/useCinemaMode';
import { Icon } from '../ui/Icon';
import { CountdownRing } from './CountdownRing';
import { playSound } from '../audio/sfx';
import { useCountdownSound } from '../audio/useCountdownSound';
import { HostMediaPlayer } from '../media/HostMediaPlayer';
import { RevealImage, hasRevealImage } from './RevealImage';
import { formatNumberText, formatRoundPoints } from '../i18n/format';
import { formatPlayerCount, translate, type Locale, type TranslationKey } from '../i18n';
import { correctOptions, hasAnswerTiles, pickedOptions, playerOptions, questionKindOf, playedTeams, rankTeams, rankPlayers, type RoomSnapshot } from '../domain';
import { AnswerOption } from './AnswerOption';
import { CorrectAnswer } from './CorrectAnswer';
import { RankMove } from './RankMove';
import { nobodyScored, rankLabel, rankMovement, roundTotal } from '../game/standings';
import { Lives, LivesLeft, livesTotal } from './Lives';
import { hasLives, isAlive, teamLives } from '../round/lives';
import { bidSecondsToPlay, isAuctionOpen, questionClockSeconds } from '../round/buzzRound';
import { NextTargetNote, SingleHostBanner, SpokenNomination } from './SingleHostBanner';
import { namesTile, spokenHolder, spokenTarget, type SpokenAnswer } from '../round/spoken';
import { TeamSelector } from './TeamSelector';
import { OverturnVerdict, RoundCorrections } from './RoundCorrections';
import { PlayerMenu } from './PlayerMenu';
import type { Correction } from '../round/correction';
import { BuzzerHostPanel, BuzzerSummary } from './BuzzerHostPanel';
import { teamLabel } from '../i18n/teamNames';
import { canPause, stoppedSeconds } from '../round/pauseRound';
import { GetReady } from './GetReady';
import { useWholeBarLabels } from './useWholeBarLabels';

export function HostQuestionPanel({ snapshot, readySeconds, countdown, autoEndMs, autoPlay, showIndividualStandings, onToggleStandings, onEnd, onPause, onAdvance, onKick, onMoveTeam, onBalanceTeams, onClipStarted, onClipEnded, onSkipAudio, onJudge, onRetarget, onSpoken, onNominate, onCorrect, locale }: {
  snapshot: RoomSnapshot;
  /** Seconds left of the 3-2-1, or 0; counted by the screen, which lays itself out by it. */
  readySeconds: number;
  locale: Locale;
  countdown: number;
  /** Pause left before the question closes because everyone answered, or null when not closing. */
  autoEndMs?: number | null;
  autoPlay: boolean;
  showIndividualStandings: boolean;
  onToggleStandings: () => void;
  onEnd: () => void;
  onPause: () => void;
  onAdvance: (skipMissingMedia?: boolean) => void;
  onKick: (id: string) => void;
  onMoveTeam: (playerId: string, teamId: string) => void;
  onBalanceTeams: (shuffle: boolean) => void;
  onClipStarted: (clipSeconds?: number) => void;
  onClipEnded: () => void;
  onSkipAudio: () => void;
  onJudge: (verdict: 'correct' | 'wrong') => void;
  onRetarget: (playerId: string) => void;
  /** What a Player without a phone said, as the Host heard it. */
  onSpoken: (answer: SpokenAnswer) => void;
  onNominate: (playerId: string) => void;
  /** A verdict turned around, or the question cancelled. */
  onCorrect: (...changes: Correction[]) => void;
}) {
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const question = snapshot.quiz.questions[snapshot.questionIndex];
  const nextQuestion = snapshot.quiz.questions[snapshot.questionIndex + 1];
  const nextQuestionMissingMedia = nextQuestion?.audioSourceType === 'upload' && !nextQuestion.uploadedMediaId;
  const active = snapshot.phase === 'QUESTION_ACTIVE';
  // Auction: the clip waits for the bids, then plays only the seconds the best bidder asked for.
  const auctionOpen = isAuctionOpen(snapshot.buzz);
  const bidSeconds = bidSecondsToPlay(snapshot.buzz);
  // Everyone who can answer, online or not: right after a Host reload no phone is back yet, which is not "0 of 0".
  // With one Player asked, the round waits for them alone.
  // A question for everybody passes by a Player who is only a button.
  const answeringPlayers = snapshot.players.filter((person) => snapshot.target !== undefined ? person.id === snapshot.target : !person.noPhone && (person.lastAnswer !== undefined || isAlive(person)));
  const answeredPlayers = answeringPlayers.filter((person) => person.lastAnswer !== undefined).length;
  const kind = questionKindOf(question);
  const isBuzzer = snapshot.buzz !== undefined;
  const showRanking = snapshot.options?.showRoundRanking !== false;
  const rankedTeams = rankTeams(playedTeams(snapshot.teams, snapshot.players), snapshot.players);
  const teamsScoreless = nobodyScored(rankedTeams.map((entry) => ({ score: entry.score, lives: teamLives(snapshot.players, entry.team.id) })));
  const playersScoreless = nobodyScored(snapshot.players);
  const isOrdering = kind === 'ORDERING';
  const isFreeForm = kind === 'SLIDER' || kind === 'TEXT';
  const correctVersusOther = isOrdering || isFreeForm;
  // A slider that pays for closeness has a third group: a miss that earned points.
  const closeness = question.slider?.closeRange !== undefined;
  const nearMiss = (person: RoomSnapshot['players'][number]) => closeness && person.lastCorrect === false && (person.roundScore ?? 0) > 0;
  const answerCounts = correctVersusOther
    ? [snapshot.players.filter((person) => person.lastCorrect === true).length,
      ...(closeness ? [snapshot.players.filter(nearMiss).length] : []),
      snapshot.players.filter((person) => (person.lastAnswer !== undefined || snapshot.answers?.[person.token]?.aloud === false) && person.lastCorrect !== true && !nearMiss(person)).length]
    : question.options.map((_, optionIndex) =>
      snapshot.players.filter((person) => person.lastAnswer !== undefined && pickedOptions(kind, person.lastAnswer).includes(optionIndex)).length);
  // The groups of a typed, slider or ordering question, with the name each one's bar is styled by.
  const groups: Array<[string, string]> = [
    ['right', t('correctCountLabel')],
    ...(closeness ? [['close', t('closeCountLabel')] as [string, string]] : []),
    ['other', isOrdering ? t('otherAnswersLabel') : t('wrongAnswersLabel')],
  ];
  // With several correct answers one Player counts in several bars, so the shares are of the Players, not of the picks.
  const isMulti = kind === 'MULTI';
  const answeredCount = isMulti
    ? snapshot.players.filter((person) => person.lastAnswer !== undefined).length
    : answerCounts.reduce((total, count) => total + count, 0);
  const hasMedia = Boolean(question.imageUrl || question.audioSourceType);
  const revealImage = !active && hasRevealImage(question);
  // Cinema mode: the media takes the whole stage, on request (click, tap or F) or by itself when the question says so
  // (films by default): a clip while it plays, a still picture from the start. When it ends the layout settles into
  // media on the left, question and answers on the right. A picture can be zoomed and panned there.
  const hasClip = hasCinemaMedia(question);
  const stageMedia = hasStageMedia(question);
  const gettingReady = active && readySeconds > 0;
  // A clip loads behind the 3-2-1, out of sight, so it plays as soon as the question opens. An auction's clip waits for the bids.
  const warming = gettingReady && Boolean(question.audioSourceType) && !auctionOpen;
  const clipRunning = snapshot.clipPending === true || snapshot.audioClipActive === true;
  const cinemaByItself = startsInCinema(question) && (question.audioSourceType ? clipRunning : true);
  // Someone has the floor: the stage leaves cinema mode so the whole room sees who answers. The key changes too, so an
  // earlier manual choice does not keep the media full screen; the Host can still switch back with F.
  const floorHeld = snapshot.buzz?.step === 'HELD';
  // A Player without a phone who is asked alone or has the floor says the answer.
  const spokenBy = spokenTarget(snapshot) ?? spokenHolder(snapshot);
  // They have only this screen: cinema mode would take the question's answers and the Host's verdict off it.
  const { cinema, setCinema, replayCinema, endReplay } = useCinemaMode({ enabled: active && stageMedia && !auctionOpen && !gettingReady, questionKey: floorHeld ? `${snapshot.questionIndex}:floor:${snapshot.buzz?.attempt}` : snapshot.questionIndex, defaultValue: cinemaByItself && !floorHeld && !auctionOpen && !spokenBy });
  useEffect(() => { preloadImage(snapshot.quiz.questions[snapshot.questionIndex + 1]?.imageUrl); }, [snapshot.quiz, snapshot.questionIndex]);
  const barsRef = useWholeBarLabels();
  const paused = active && snapshot.pausedAt !== undefined;
  const voided = !active && snapshot.review?.voided === true;
  // On a question with tiles the Host taps the one a spoken answer names.
  const tile = (option: string, index: number) => spokenBy && namesTile(snapshot)
    ? <AnswerOption key={index} index={index} text={option} className="is-spoken-pick" onClick={() => onSpoken({ option: index })} />
    : <AnswerOption key={index} as="div" index={index} text={option} className={isMulti ? 'is-multi' : undefined} />;
  const timed = active && snapshot.endsAt !== undefined;
  // Somebody has the floor, or their wrong answer restarted the clip: the question's clock stands still.
  const stopped = active ? stoppedSeconds(snapshot) : undefined;
  // While an audio clip plays the answer window has not opened yet: show the full time limit rather than a misleading 0.
  const shownSeconds = stopped ?? (timed ? countdown : question.timeLimit);
  // The question of a Player asked aloud stays open past its time: say so, the Host's verdict is what closes it.
  const overdue = timed && spokenBy !== undefined && countdown <= 0 && Date.now() >= snapshot.endsAt!;
  const ringTotal = questionClockSeconds(snapshot);
  useCountdownSound(countdown, timed && !clipRunning && !paused && stopped === undefined, { timeUp: true });
  useEffect(() => { if (gettingReady) playSound('tick'); }, [gettingReady, readySeconds]);
  // The start of a question sounds when it opens, after its countdown.
  useEffect(() => { if (!gettingReady) playSound(active ? 'start' : 'reveal'); }, [active, gettingReady, snapshot.questionIndex]);
  // P pauses and resumes, unless the Host is typing somewhere or a dialog is open.
  const pauseRef = useRef(onPause);
  pauseRef.current = onPause;
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      // A held key repeats: it must not flip the pause back and forth.
      if (event.key.toLowerCase() !== 'p' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (eventBelongsToOtherControl(event, true)) return;
      pauseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
  // A result with short texts gives the screen to the revealed picture (host-big-picture.css): beside a ranking of up to
  // four rows it takes everything but one column; with a longer one the question moves on top and the picture shares the
  // height with the answer. Long texts, ordering, several correct answers and more than twelve ranked Players keep the two
  // even columns, which hold more. A team game has its controls in the ranking's column, so it never gets the one column.
  const shortResult = revealImage && !isBuzzer && !isOrdering && !isMulti
    && question.text.length <= 80 && question.options.every((option) => option.length <= 30)
    && (snapshot.teamMode || snapshot.players.length <= 12);
  const rankingRows = !showRanking ? 0 : snapshot.teamMode ? rankedTeams.length : snapshot.players.length;
  // Names past a dozen letters fit only two to a row, hearts or not.
  const longNames = snapshot.players.some((person) => person.nickname.length > 12);
  // Long names with hearts beside them wrap in the one column next to a big picture: they take the wider one under the question.
  const crampedRows = hasLives(snapshot) && longNames;
  const pictureLayout = shortResult ? rankingRows <= 4 && !crampedRows && !snapshot.teamMode ? 'is-picture-first' : 'is-split is-picture-wide' : undefined;
  // More Players than one column shows on a 720p screen: the ranking takes two columns (team games only list a top five).
  // Beside a picture, and with long names that wrap beside hearts, a column holds two rows fewer. Without a picture a long
  // question keeps one column: the wider ranking of a crowd would leave the question too narrow.
  const crowd = showRanking && !snapshot.teamMode && snapshot.players.length > (revealImage || (crampedRows && question.text.length <= 80) ? 6 : 8);
  const rankRows = crowd ? Math.ceil(snapshot.players.length / 2) : snapshot.players.length;
  // Beside the answers the names stand under the picture or clip, which leaves room for this many of them to a row. A row of
  // hearts there cut long names short, so they show one heart and the count.
  const namesPerRow = snapshot.players.length > 40 ? 6 : snapshot.players.length > 16 ? 4 : hasLives(snapshot) || longNames ? 2 : 3;
  const stageHeader = (
    <div className="stage-question"><div className={`timer-orb ${timed && stopped === undefined && countdown <= 5 ? 'urgent' : ''}`} data-stopped={stopped !== undefined || undefined} aria-live="off">{active && <CountdownRing value={shownSeconds} total={ringTotal} />}<span>{active ? shownSeconds : snapshot.questionIndex + 1}</span></div><div><p className="eyebrow">{paused ? t('questionPausedHost') : stopped !== undefined || (active && floorHeld) ? t('questionClockStopped') : overdue ? t('answerTimeUp') : active ? isMulti ? `${t('timeLeft')} · ${t('multiHostHint')}` : t('timeLeft') : t('roundComplete')}</p><h2 data-long={question.text.length > 180 ? 'xl' : question.text.length > 80 || undefined} data-wraps={(question.text.length > 40 && question.text.length <= 80) || undefined}>{question.text}</h2></div></div>
  );
  const summaryInfo = (
    <>
          <div className="summary-answer">
          {voided ? <div className="correct-reveal"><Icon name="info" size="1.6em" /><div><strong>{t('questionVoided')}</strong><small>{t('questionVoidedNote')}</small></div></div>
          : isBuzzer ? <BuzzerSummary snapshot={snapshot} locale={locale} t={t} /> : <>
          <div className="correct-reveal"><Icon name="checkCircle" size="1.6em" /><div><small>{t('correctAnswerLabel')}</small><CorrectAnswer question={question} locale={locale} t={t} /></div></div>
          <div ref={barsRef} className="answer-distribution" data-close={closeness || undefined} aria-label={t('answerDistribution')}>
            {(correctVersusOther ? groups.map(([, label]) => label) : question.options.map((option, index) => `${String.fromCharCode(65 + index)} · ${option}`)).map((label, index) => {
              const share = answeredCount ? Math.round(answerCounts[index] / answeredCount * 100) : 0;
              const isRight = correctVersusOther ? index === 0 : correctOptions(question).includes(index);
              return <div key={index} className={`distribution-row ${isRight ? 'is-right' : ''}`} data-option={correctVersusOther ? groups[index][0] : index} style={{ '--share': `${share}%` } as CSSProperties}><span data-long={label.length > 45 || undefined}>{isRight && !correctVersusOther && <Icon name="check" size="1em" />}{label}</span><strong>{answerCounts[index]} <span className="distribution-share">({share}%)</span></strong></div>;
            })}
          </div></>}
          </div>
          <div className="summary-ranking">
          {snapshot.teamMode && <>
            <div className="team-control-row">
              {!snapshot.finalPodium && <>
                <button className="button button-quiet" onClick={() => onBalanceTeams(false)}>{t('balanceTeams')}</button>
                <button className="button button-quiet" onClick={() => onBalanceTeams(true)}>{t('shuffleTeams')}</button>
              </>}
              {showRanking && <button className="text-button" onClick={onToggleStandings}>{showIndividualStandings ? t('showTeamStandings') : t('showIndividualTop5')}</button>}
            </div>
            {showRanking && !showIndividualStandings && <div className="team-standings">{rankedTeams.map((standing) => (
              <div key={standing.team.id}><span className="rank-number">{rankLabel(standing.rank, teamsScoreless)}</span><strong>{teamLabel(standing.team, locale)}</strong><LivesLeft lives={teamLives(snapshot.players, standing.team.id)} t={t} /><small>{formatPlayerCount(standing.membersCount, locale)}</small><b>{new Intl.NumberFormat(locale).format(standing.score)} {t('pointsUnit')}</b></div>
            ))}</div>}
            <details className="team-assignment-controls"><summary className="disclosure">{t('managePlayersTeams')}</summary>
              {snapshot.players.map((person) => (
                <div key={person.id}>
                  <strong>{person.nickname}</strong>
                  {!snapshot.finalPodium && <TeamSelector
                    locale={locale}
                    teams={snapshot.teams}
                    value={person.teamId}
                    label={t('movePlayerToTeam', { name: person.nickname })}
                    onChange={(teamId) => onMoveTeam(person.id, teamId)}
                  />}
                  <button className="text-button danger" onClick={() => onKick(person.id)}><Icon name="personRemove" /> {t('kickPlayer')}</button>
                </div>
              ))}
            </details>
          </>}
          {showRanking && ( !snapshot.teamMode || showIndividualStandings) &&
            <div className="stage-scores" data-crowd={crowd || undefined} >{rankPlayers(snapshot.players)
              .slice(0, snapshot.teamMode ? 5 : undefined)
              .map((person) => <div key={person.id}><span className="rank-number">{rankLabel(person.rank, playersScoreless)}</span><strong data-long={person.nickname.length > 12 || undefined}>{person.nickname}<RankMove t={t} change={rankMovement(person)} />{(person.streak ?? 0) >= 3 && <span className="streak-chip"><Icon name="bolt" size="1em" /> {person.streak}</span>}</strong><LivesLeft lives={person.lives} t={t} /><span className="round-delta" data-sign={Math.sign(roundTotal(person))}>{formatRoundPoints(roundTotal(person), locale)}</span><span className="total-score">{new Intl.NumberFormat(locale).format(person.score)} {t('pointsUnit')}</span>{!snapshot.teamMode && <PlayerMenu person={person} t={t} onKick={onKick} />}</div>)}</div>}
          </div>
    </>
  );
  // In the pinned footer, where it takes no row of its own; cinema mode hides the footer, so there it stays with the question.
  const autoEndNote = !gettingReady && autoEndMs != null && <p className="auto-end-note" role="status" style={{ '--auto-end-ms': `${autoEndMs}ms` } as CSSProperties}>{t('autoEndNote')}<span className="auto-end-bar" aria-hidden="true" /></p>;
  const getReady = gettingReady && (
    <>
      <GetReady seconds={readySeconds} title={t('getReadyTitle')} caption={t('getReadyQuestion', { number: snapshot.questionIndex + 1, total: snapshot.quiz.questions.length })} />
      {paused && <button type="button" className="button button-primary button-wide" onClick={onPause} aria-keyshortcuts="P"><Icon name="playArrow" /> {t('resumeQuestion')}</button>}
    </>
  );
  if (gettingReady && !warming) return <div className="host-stage">{getReady}</div>;
  // From here on the 3-2-1 of a clip question shares the tree with the open question, so the player that loads behind it is
  // the one that plays. Nothing else of the question is on the page until it opens.
  return (
    <div className={`host-stage ${pictureLayout ?? (!active && (snapshot.teamMode || (showRanking && (revealImage || snapshot.players.length >= (question.text.length > 80 ? 1 : 3)))) ? 'is-split' : '')} ${!active && crowd ? 'is-crowd' : ''}`} style={!active && showRanking ? { '--rank-rows': rankRows } as CSSProperties : undefined}>
      {getReady}
      {!active && stageHeader}
      {!gettingReady && <NextTargetNote snapshot={snapshot} t={t} />}
      {!gettingReady && <SpokenNomination snapshot={snapshot} locale={locale} t={t} onNominate={onNominate} />}
      {active ? (
        <>
          <div className={gettingReady ? 'host-clip-warmup' : `host-question-body ${hasMedia ? 'has-media' : ''} ${cinema ? 'is-cinema' : ''}`}
            style={hasMedia ? { '--roster-rows': Math.ceil(snapshot.players.length / namesPerRow) } as CSSProperties : undefined}>
            {!gettingReady && stageHeader}
            {cinema && autoEndNote}
            {hasMedia && <div className="host-question-media">
          {(question.imageUrl || question.audioSourceType) &&
            <HostMediaPlayer
              key={`${snapshot.questionIndex}:${question.id}:${auctionOpen ? 'auction' : 'play'}:${bidSeconds ?? 0}`}
              warming={warming}
              question={bidSeconds !== undefined ? { ...question, audioEndSec: undefined, audioDurationSec: bidSeconds } : question}
              autoPlay={autoPlay && !auctionOpen}
              held={auctionOpen}
              stopPlayback={auctionOpen || (!snapshot.clipPending && !snapshot.audioClipActive) || snapshot.buzz?.step === 'HELD'}
              clipCommand={snapshot.buzz && snapshot.buzz.attempt > 0 ? { id: snapshot.buzz.attempt, mode: question.buzzer?.afterWrong ?? 'restart' } : undefined}
              onClipStarted={onClipStarted}
              onClipEnded={onClipEnded}
              // Replaying for the Player who has the floor must not hide their name and the verdict buttons.
              onReplay={() => { if (!floorHeld) replayCinema(); }}
              onPlaybackEnd={endReplay}
              cinemaKey={hasClip}
              onImageActivate={() => setCinema(!cinema)}
              imageWheelZoom={cinema}
              locale={locale}
              actions={!auctionOpen && !gettingReady && clipRunning && <button type="button" className="button button-quiet" onClick={onSkipAudio}><Icon name="skipNext" /> {t('skipAudio')}</button>}
            />}
              {stageMedia && !auctionOpen && !gettingReady && <CinemaToggle cinema={cinema} onChange={setCinema} cinemaLabel={t('cinemaMode')} answersLabel={t('showAnswersView')} />}
            </div>}
            {!gettingReady && <div className="host-question-answers">
          {snapshot.target && snapshot.phase === 'QUESTION_ACTIVE' && <SingleHostBanner snapshot={snapshot} locale={locale} t={t} onRetarget={onRetarget} onSpoken={onSpoken} />}
          {isBuzzer
            ? <>
              {hasAnswerTiles(kind) && <div className={`answer-board ${kind === 'TRUE_FALSE' ? 'is-true-false' : ''}`}>{question.options.map((option, index) => snapshot.buzz?.attempts.some((attempt) => attempt.verdict === 'wrong' && attempt.answer?.option === index) && question.buzzer?.dropWrongTile ? null : tile(option, index))}</div>}
              <BuzzerHostPanel snapshot={snapshot} locale={locale} t={t} onJudge={onJudge} />
            </>
            : isFreeForm
            ? <div className="host-answer-frame">
              {question.slider && <p className="host-slider-range" aria-label={t('sliderRange', { min: formatNumberText(question.slider.min, locale), max: formatNumberText(question.slider.max, locale) })}><b>{formatNumberText(question.slider.min, locale)}</b><span aria-hidden="true" /><b>{formatNumberText(question.slider.max, locale)}</b></p>}
              {!spokenBy && <p className="host-free-answer-hint">{kind === 'SLIDER' ? t(question.slider?.closeRange ? 'tapSliderClose' : 'tapSlider') : t('typeAnswer')}</p>}
            </div>
            : isOrdering
            ? <div className="host-answer-frame">
              <ul className="host-order-pool">{playerOptions(question).map((option, index) => <li key={index} data-long={option.length > 45 || undefined}>{option}</li>)}</ul>
              {!spokenBy && <p className="order-hint">{t('tapInOrder')}</p>}
            </div>
            : <div className="answer-board">{question.options.map(tile)}</div>}
            </div>}
          {!gettingReady && <ul className="active-player-list" data-density={snapshot.players.length > 40 ? 'dense' : snapshot.players.length > 16 ? 'medium' : 'roomy'} aria-label={t('playersInRoom')}>
            {snapshot.players.map((person) => {
              const team = snapshot.teamMode ? snapshot.teams.find((candidate) => candidate.id === person.teamId) : undefined;
              return (
              <li key={person.id} data-team={team?.id} style={team ? { ['--team-color' as string]: team.color } : undefined} className={`${person.lives === undefined ? '' : 'has-lives'} ${person.lives === 0 ? 'out-of-game' : ''} ${person.connected ? '' : 'away'} ${snapshot.target === person.id ? 'is-asked' : ''} ${person.lastAnswer !== undefined ? 'answered' : ''} ${snapshot.buzz?.holder === person.id ? 'has-floor' : ''} ${snapshot.buzz?.blocked.includes(person.id) ? 'shut-out' : ''}`}>
                <span className={`player-dot ${person.connected ? '' : 'waiting'}`} title={person.connected ? t('here') : t('away')} />
                <span className="active-player-name">{person.nickname}</span>
                {team && <span className="sr-only">{teamLabel(team, locale)}</span>}
                <Lives lives={person.lives} total={livesTotal(snapshot.players)} compact={snapshot.players.length > 40 || (hasMedia && longNames)} label={t('livesLeft', { count: person.lives ?? 0 })} />
                {person.lastAnswer !== undefined && <Icon name="checkCircle" size="1em" />}
                {snapshot.buzz?.holder === person.id && <span className="floor-badge" role="img" title={t('buzzerFloorBadge')} aria-label={t('buzzerFloorBadge')}><Icon name="volumeUp" size="1em" /></span>}
                {snapshot.buzz?.blocked.includes(person.id) && <span className="floor-badge" role="img" title={t('buzzerOutBadge')} aria-label={t('buzzerOutBadge')}><Icon name="lock" size="1em" /></span>}
                <PlayerMenu person={person} t={t} onKick={onKick} />
              </li>
              );
            })}
          </ul>}
          </div>
          {!gettingReady && <div className="stage-footer"><div className="stage-status">{isBuzzer ? <span className="stage-progress"><OverturnVerdict snapshot={snapshot} t={t} onCorrect={onCorrect} /></span> : <span className="stage-progress" role="status">{t('answeredProgress', {
            answered: new Intl.NumberFormat(locale).format(answeredPlayers),
            total: new Intl.NumberFormat(locale).format(answeringPlayers.length),
          })}</span>}{!cinema && autoEndNote}</div><span className="stage-actions">
            {(canPause(snapshot) || paused) && <button className="button button-quiet" onClick={onPause} aria-keyshortcuts="P" title="P"><Icon name={paused ? 'playArrow' : 'pause'} /> {t(paused ? 'resumeQuestion' : 'pauseQuestion')}</button>}
            <button className="button button-primary" onClick={onEnd}>{t('endQuestion')} <Icon name="arrowForward" /></button></span></div>}
        </>
      ) : (
        <>
          {revealImage
            ? <div className="host-summary-body"><RevealImage key={snapshot.questionIndex} question={question} locale={locale} /><div className="host-summary-info">{summaryInfo}</div></div>
            : summaryInfo}
          <div className="summary-actions">
            <RoundCorrections snapshot={snapshot} locale={locale} t={t} onCorrect={onCorrect} />
            <button className="button button-primary button-wide" onClick={() => onAdvance(nextQuestionMissingMedia)}>{snapshot.questionIndex + 1 >= snapshot.quiz.questions.length || snapshot.finalPodium ? t('seeFinalPodium') : nextQuestionMissingMedia ? t('nextQuestionSkipMedia') : t('nextQuestion')} <Icon name="arrowForward" /></button>
          </div>
        </>
      )}
    </div>
  );
}
