import { useEffect } from 'react';
import { TeamMark } from '../components/TeamMark';
import { decodeChoices, sliderValueAt } from '../quiz/questionTypes';
import { decodeSequence, type PlayerRoomSnapshot, type PublicQuestion } from '../domain';
import { persistPlayerSnapshot } from '../app/storage';
import type { AppModel } from '../app/useAppModel';
import { playSound } from '../audio/sfx';
import { Confetti } from '../components/Confetti';
import { Icon } from '../ui/Icon';
import { Lives, livesTotal } from '../components/Lives';
import { gapAround, nobodyScored, rankMovement, roundTotal } from '../game/standings';
import { RankMove } from '../components/RankMove';
import { formatNumberText, formatRoundPoints, formatSeconds } from '../i18n/format';
import { teamLabel } from '../i18n/teamNames';
import { LeaveRoomButton } from '../components/LeaveRoomButton';
import { PlayerConnectionBanner } from '../components/PlayerConnectionBanner';
import { ReactionBar } from '../components/ReactionBar';

export function PlayerResultScreen({ app, snapshot, currentQuestion }: { app: AppModel; snapshot: PlayerRoomSnapshot; currentQuestion: PublicQuestion }) {
  const formatAnswer = (code: number | null | undefined, text?: string | null) => {
    if (code === undefined || code === null) return t('noAnswerSubmitted');
    if (currentQuestion.kind === 'TEXT' || currentQuestion.kind === 'ORAL') return text || t('noAnswerSubmitted');
    if (currentQuestion.kind === 'SLIDER' && currentQuestion.slider) return formatNumberText(sliderValueAt(currentQuestion.slider, code), locale);
    if (currentQuestion.kind === 'MULTI') return decodeChoices(code).map((index) => currentQuestion.options[index]).join(' + ');
    if (currentQuestion.kind !== 'ORDERING') return currentQuestion.options[code] ?? t('noAnswerSubmitted');
    return decodeSequence(code, currentQuestion.options.length).map((index) => currentQuestion.options[index]).join(' → ');
  };
  const { hapticsEnabled, locale, player, playerTeam, sendReaction, setScreen, setSnapshot, t } = app;
  const lastCorrect = player?.lastCorrect === true;
  // What was said or picked on the buzzer stays on the Host; the phone shows only the correct answer.
  const isBuzzer = currentQuestion.delivery === 'buzzer';
  // Single delivery: somebody else was asked; this Player only watched.
  const watched = currentQuestion.delivery === 'single' && snapshot.single !== undefined && snapshot.single.targetId !== snapshot.self.id;
  // On the buzzer, whoever never took the floor was neither right nor wrong.
  const voided = snapshot.voided === true;
  const satOut = voided || watched || player?.lastCorrect === undefined;
  // A miss that still earned points: a near answer on a slider that pays for closeness, or some of several correct answers.
  const partly = currentQuestion.kind === 'MULTI';
  const close = !satOut && !lastCorrect && (player?.roundScore ?? 0) > 0;
  const showRanking = snapshot.showRoundRanking !== false;
  const gap = showRanking && !snapshot.teamMode ? gapAround(snapshot.players, snapshot.self.id) : null;
  const streak = player?.streak ?? 0;
  const yourAnswerText = formatAnswer(snapshot.self.lastAnswer, snapshot.self.lastAnswerText);
  const hasCorrectAnswer = snapshot.lastCorrectText !== undefined || (currentQuestion.options.length > 0 && snapshot.lastCorrectOption !== undefined);
  const correctAnswerText = formatAnswer(snapshot.lastCorrectOption ?? 0, snapshot.lastCorrectText);
  // A correct answer that matches the key verbatim needs one card, not two identical ones.
  const sameAnswer = lastCorrect && yourAnswerText === correctAnswerText;
  // One short buzz for a correct answer, a longer one for a miss; skipped when haptics are off.
  // Whoever only watched gets neither.
  useEffect(() => {
    if (satOut) return;
    playSound(lastCorrect ? 'correct' : close ? 'reveal' : 'wrong');
    if (hapticsEnabled && 'vibrate' in navigator) navigator.vibrate?.(lastCorrect ? [30, 40, 30] : close ? 60 : 120);
  }, [snapshot.questionIndex]);
  return (
    <main className="player-page result-page">
      <div className="player-topline"><span><span className="brand-mark small">T</span> {t('roundLabel')} {snapshot.questionIndex + 1}</span><LeaveRoomButton app={app} className="text-button danger" /></div>
      <PlayerConnectionBanner app={app} />
      {lastCorrect && <Confetti count={22} />}
      <div className="result-headline">
        <div className={`result-mark ${satOut || close ? 'neutral' : lastCorrect ? 'correct' : 'incorrect'}`}><Icon name={voided ? 'info' : watched ? 'person' : satOut ? 'bolt' : lastCorrect ? 'check' : close ? (partly ? 'check' : 'tune') : 'close'} size="1em" label={satOut ? undefined : t(lastCorrect ? 'answerWasCorrect' : close ? partly ? 'partlyAnswer' : 'closeAnswer' : 'answerWasIncorrect')} /></div>
        <p className="eyebrow">{voided ? t('questionVoided') : watched ? t('singleNotYou', { name: snapshot.single?.targetNickname ?? '' }) : satOut ? t(isBuzzer ? 'buzzerSatOut' : 'notInRound') : lastCorrect ? t('niceOne') : close ? t('almost') : t('notThisTime')}</p>
        <h1>{voided ? t('voidedNoPoints') : satOut ? t('roundOver') : isBuzzer ? (lastCorrect ? t('buzzerYouWon') : t('buzzerYouMissed')) : lastCorrect ? t('youGotIt') : close ? t(partly ? 'partlyTitle' : 'closeTitle') : t('answerWas')}</h1>
        {snapshot.lastRoundResult?.answerTimeMs !== undefined && <p className="result-timing">{t('answeredIn', { time: formatSeconds(snapshot.lastRoundResult.answerTimeMs, locale) })}{(snapshot.lastRoundResult.speedBonus ?? 0) > 0 && <> · {t('speedBonus', { points: snapshot.lastRoundResult.speedBonus ?? 0 })}</>}</p>}
      </div>
      <div className="result-details">
        {!voided && (!isBuzzer || hasCorrectAnswer) && <div className="result-answers">
          {!satOut && !isBuzzer && <div className="correct-answer">
            <span className="correct-label">{sameAnswer ? t('correctAnswer') : t('yourAnswer')}</span>
            <strong>{yourAnswerText}</strong>
          </div>}
          {(satOut || isBuzzer || !sameAnswer) && <div className="correct-answer">
            <span className="correct-label">{t('correctAnswer')}</span>
            <strong>{correctAnswerText}</strong>
          </div>}
        </div>}
        {snapshot.nominate && (
          <section className="nominate" aria-labelledby="nominate-title" data-offline={app.playerConnectionState !== 'connected' || undefined}>
            <h2 id="nominate-title">{t('nominatePrompt')}</h2>
            <div className="chip-row">
              {snapshot.nominate.choices.map((choice) => (
                <button key={choice.id} type="button" className={`chip ${snapshot.nominate?.chosenId === choice.id ? 'is-selected' : ''}`} aria-pressed={snapshot.nominate?.chosenId === choice.id}
                  aria-disabled={app.playerConnectionState !== 'connected' || undefined} onClick={() => { if (app.playerConnectionState === 'connected') app.nominatePlayer(choice.id); }}><TeamMark teams={snapshot.teams} teamId={snapshot.players.find((person) => person.id === choice.id)?.teamId} locale={locale} compact />{choice.nickname} <Lives lives={choice.lives} total={livesTotal(snapshot.players, choice.lives)} label={t('livesLeft', { count: choice.lives })} /></button>
              ))}
            </div>
            <p className="small-note">{t('nominateHint')}</p>
          </section>
        )}
        <Lives lives={snapshot.self.lives} total={livesTotal(snapshot.players, snapshot.self.lives)} label={t('livesLeft', { count: snapshot.self.lives ?? 0 })} />
        <div className="result-stats"><div><span>{t('roundPoints')}</span><strong>{formatRoundPoints(roundTotal(player), locale)}</strong>{Boolean(player?.roundBonus) && <small>{t('hostPointsNote', { points: formatRoundPoints(player?.roundBonus ?? 0, locale) })}</small>}</div><div><span>{t('yourTotal')}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)}</strong></div>
          {snapshot.showRoundRanking !== false && player?.rank !== undefined && <div><span>{t('yourRank')}</span><strong>{nobodyScored(snapshot.players) ? t('rankTiedAll') : t('rankOf', { rank: player.rank, total: snapshot.players.length })}<RankMove t={t} change={rankMovement(player)} /></strong></div>}
          {snapshot.showRoundRanking !== false && snapshot.teamMode && playerTeam && snapshot.teamRank !== undefined && !nobodyScored(snapshot.players) && <div><span>{t('teamStanding')}</span><strong>{t('teamStandingValue', { rank: snapshot.teamRank, score: new Intl.NumberFormat(locale).format(snapshot.teamScore ?? 0) })}</strong><small>{teamLabel(playerTeam, locale)}</small></div>}
      </div>
        {(streak >= 2 || gap) && <p className="result-momentum">
          {streak >= 2 && <span className="streak-chip"><Icon name="bolt" size="1em" /> {t('streakCount', { count: streak })}</span>}
          {gap && <span>{gap.kind === 'behind' ? t('gapBehind', { points: new Intl.NumberFormat(locale).format(gap.points), name: gap.name }) : t('gapAhead', { points: new Intl.NumberFormat(locale).format(gap.points) })}</span>}
        </p>}
        {snapshot.finalPodium
          ? <button className="button button-primary button-wide" onClick={() => {
            const finalSnapshot: PlayerRoomSnapshot = {
              ...snapshot,
              phase: 'FINAL_PODIUM',
              uiPhase: 'FINAL_PODIUM',
            };
            persistPlayerSnapshot(finalSnapshot, true);
            sessionStorage.removeItem('tapquiz_final_podium_snapshot');
            setSnapshot(finalSnapshot);
            setScreen('playerPodium');
          }}>{t('seePodium')} <Icon name="arrowForward" /></button>
          : <div className="result-waiting"><span className="waiting-dots"><i /><i /><i /></span><span>{t('waitingForHost')}</span></div>}
      </div>
      {snapshot.reactionsOpen && app.playerConnectionState === 'connected' && <ReactionBar onReact={sendReaction} t={t} />}
    </main>
  );
}
