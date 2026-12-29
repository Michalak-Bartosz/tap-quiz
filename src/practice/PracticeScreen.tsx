import { useMarkPracticeQuestionOpen } from '../ui/notify/questionOpen';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from '../i18n';
import { baseLanguageOf, playerOptions, questionKindOf, type Question, type Quiz } from '../domain';
import { AnswerOption } from '../components/AnswerOption';
import type { AppModel } from '../app/useAppModel';
import { OrderingAnswer } from '../components/OrderingAnswer';
import { MultiAnswer } from '../components/MultiAnswer';
import { SliderAnswer, TextAnswer } from '../components/FreeAnswerInputs';
import { playSound } from '../audio/sfx';
import { useCountdownSound } from '../audio/useCountdownSound';
import { HostMediaPlayer } from '../media/HostMediaPlayer';
import { RevealImage, hasRevealImage } from '../components/RevealImage';
import { hasCinemaMedia, hasStageMedia, startsInCinema } from '../media/mediaKind';
import { preloadImage } from '../media/preloadImage';
import { CinemaToggle, useCinemaMode } from '../media/useCinemaMode';
import { Icon } from '../ui/Icon';
import { useOwnClicks } from '../ui/pressGuard';
import { ConfirmDialog } from '../ui/notify';
import { BackAction } from '../ui/overlayStack';
import { formatRoundPoints, formatSeconds } from '../i18n/format';
import { Lives } from '../components/Lives';
import { PracticeOptionsView } from './PracticeOptionsView';
import { readPracticeRules, type PracticeOptions, suggestedPracticeRules, writePracticeRules, matchingPracticePreset } from './practiceRules';
import { ROOM_PRESET_LABELS } from '../game/rulePresets';
import {
  buildPracticeQuestions,
  evaluatePracticeAnswer,
  isInstantAnswerKind,
  practiceProgress,
  summarizePractice,
  type PracticeAnswer,
  type PracticeResult,
} from './practiceEngine';
import { formatCorrectAnswer, formatPracticeAnswer } from './practiceFormat';
import { practiceLimitSeconds } from '../media/clipAnswerWindow';
import { useScrollToTop } from '../ui/useScrollToTop';


type Phase = 'options' | 'playing' | 'feedback' | 'summary';

export function PracticeScreen({ app, quiz }: { app: AppModel; quiz: Quiz }) {
  const { hapticsEnabled, locale, setScreen, t } = app;
  // A quiz can suggest rules (as for a Room); otherwise the run starts with the rules of the last one.
  const suggested = useMemo(() => suggestedPracticeRules(quiz), [quiz]);
  const [options, setOptions] = useState<PracticeOptions>(() => ({ ...(suggested ?? readPracticeRules()), language: baseLanguageOf(quiz) }));
  const [phase, setPhase] = useState<Phase>('options');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<PracticeResult[]>([]);

  const begin = (list: Question[]) => {
    setQuestions(list);
    setResults([]);
    setIndex(0);
    setPhase('playing');
  };
  const start = () => {
    writePracticeRules(options);
    begin(buildPracticeQuestions(quiz, options));
  };
  const [confirmingExit, setConfirmingExit] = useState(false);
  const viewKey = `practice:${phase}:${index}:${results.length}`;
  useOwnClicks(viewKey);
  useScrollToTop(viewKey);
  const exit = () => setScreen('library');
  const askExit = () => setConfirmingExit(true);
  // The rules decide when a run is over: out of lives or a target score reached end it before the last question.
  const progress = practiceProgress(results, options);
  const answer = (given: PracticeAnswer, elapsed: number) => {
    const question = questions[index];
    setResults((previous) => [...previous, evaluatePracticeAnswer(question, given, options.timed ? elapsed : 0, options, progress.score)]);
    setPhase('feedback');
  };
  const next = () => {
    if (index + 1 >= questions.length || progress.ending) { setPhase('summary'); return; }
    setIndex(index + 1);
    setPhase('playing');
  };

  const running = phase === 'playing' || phase === 'feedback';
  useEffect(() => { if (running) preloadImage(questions[index + 1]?.imageUrl); }, [running, index, questions]);
  // A reload or a closed tab would lose the run: the browser asks first, as Back and the quit button do.
  useEffect(() => {
    if (!running) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);
  if (phase === 'options') {
    const matchesSuggestion = suggested !== null && quiz.suggestedRules !== undefined && matchingPracticePreset(options) === quiz.suggestedRules;
    return <PracticeOptionsView quiz={quiz} locale={locale} options={options} setOptions={setOptions} onStart={start} onExit={exit} t={t}
      suggestedName={matchesSuggestion && quiz.suggestedRules ? t(ROOM_PRESET_LABELS[quiz.suggestedRules]) : null} />;
  }
  if (phase === 'summary') {
    const summary = summarizePractice(results, options, questions.length);
    return <SummaryView summary={summary} timed={options.timed} locale={locale} t={t} onRetry={() => begin(summary.mistakes.map((result) => result.question))}
      onAgain={start} onExit={exit} />;
  }
  const question = questions[index];
  const hearts = progress.lives === undefined ? undefined : { left: progress.lives, total: options.lives };
  const totalScore = progress.score;
  const dialog = confirmingExit && (
    <ConfirmDialog tone="danger" title={t('practiceExitTitle')} body={t('practiceExitBody')} cancelLabel={t('practiceKeepGoing')} confirmLabel={t('practiceExitConfirm')}
      onCancel={() => setConfirmingExit(false)} onConfirm={exit} />
  );
  // Back in the middle of a run asks like the quit button does, instead of dropping the run for the library.
  const backAsks = <BackAction onBack={askExit} />;
  if (phase === 'feedback') {
    return <>{backAsks}{dialog}<FeedbackView question={question} result={results[results.length - 1]} index={index} total={questions.length} score={totalScore} hearts={hearts} last={index + 1 >= questions.length || progress.ending !== null} locale={locale} t={t} onNext={next} onExit={askExit} /></>;
  }
  return <>{backAsks}{dialog}<QuestionView key={`${index}-${question.id}-${results.length}`} question={question} index={index} total={questions.length} score={totalScore} hearts={hearts}
    timed={options.timed} haptics={hapticsEnabled} locale={locale} t={t} onAnswer={answer} onExit={askExit} paused={confirmingExit} /></>;
}

type T = AppModel['t'];

type Hearts = { left: number; total: number } | undefined;

function Header({ index, total, score, hearts, locale, t, onExit, children }: { index: number; total: number; score: number; hearts: Hearts; locale: Locale; t: T; onExit: () => void; children?: React.ReactNode }) {
  return (
    <>
      <div className="player-topline practice-topline">
        <span><b>{t('practiceQuestionOf', { current: index + 1, total })}</b></span>
        {children}
        <button type="button" className="button button-quiet practice-quit" onClick={onExit}>{t('practiceExit')}</button>
      </div>
      <p className="practice-score">{t('practiceScore')}: <strong>{new Intl.NumberFormat(locale).format(score)}</strong> {t('pointsUnit')}
        {hearts && <Lives lives={hearts.left} total={hearts.total} label={t('livesLeft', { count: hearts.left })} />}</p>
    </>
  );
}

function QuestionView({ question, index, total, score, hearts, timed, haptics, paused, locale, t, onAnswer, onExit }: {
  question: Question; index: number; total: number; score: number; hearts: Hearts; timed: boolean; haptics: boolean; paused: boolean; locale: Locale; t: T; onAnswer: (answer: PracticeAnswer, elapsedMs: number) => void; onExit: () => void;
}) {
  const kind = questionKindOf(question);
  const limitSec = practiceLimitSeconds(question);
  const [remaining, setRemaining] = useState(limitSec);
  const answered = useRef(false);
  const deadline = useRef(Date.now() + limitSec * 1000);
  // Time spent thinking: the quit dialog's pause is already shifted out of the deadline, so it never costs speed bonus.
  const submit = (answer: PracticeAnswer) => {
    if (answered.current) return;
    answered.current = true;
    const limitMs = limitSec * 1000;
    onAnswer(answer, answer === null ? limitMs : Math.min(limitMs, Math.max(0, limitMs - (deadline.current - (pausedAt.current ?? Date.now())))));
  };
  useMarkPracticeQuestionOpen();
  // A YouTube ad in front of the clip stops the clock too, so the question does not run out before the clip starts.
  const [adPlaying, setAdPlaying] = useState(false);
  // A spoken question stops its clock when the answer is revealed: the Player then says whether they knew it.
  const [revealed, setRevealed] = useState(false);
  const clockPaused = paused || adPlaying || revealed;
  const pausedAt = useRef<number | null>(null);
  useEffect(() => {
    // The clock stands still while the quit dialog is open or an ad plays.
    if (clockPaused) { pausedAt.current = Date.now(); return undefined; }
    if (pausedAt.current !== null) { deadline.current += Date.now() - pausedAt.current; pausedAt.current = null; }
    if (!timed) return undefined;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) { window.clearInterval(timer); submit(null); }
    }, 200);
    return () => window.clearInterval(timer);
  }, [timed, clockPaused]);
  useEffect(() => {
    if (!isInstantAnswerKind(question)) return undefined;
    if (paused) return undefined;
    const onKey = (event: KeyboardEvent) => {
      const number = Number(event.key);
      if (Number.isInteger(number) && number >= 1 && number <= question.options.length && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target instanceof HTMLInputElement)) submit({ code: number - 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused]);
  useCountdownSound(remaining, timed && !clockPaused, { timeUp: true, haptics });
  // Keyboard and screen-reader users land on the new question instead of an empty page.
  const questionRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { questionRef.current?.focus({ preventScroll: true }); }, []);
  const options = playerOptions(question);
  // Cinema mode like on the Host: a clip goes big once it plays and the answers come back when it ends (or on F);
  // a still picture set to open in cinema mode does so from the start. A clip that never starts (blocked autoplay,
  // offline, broken link) therefore never hides the answers.
  const hasClip = hasCinemaMedia(question);
  const stageMedia = hasStageMedia(question);
  const [clipPlaying, setClipPlaying] = useState(false);
  const cinemaByItself = startsInCinema(question) && (question.audioSourceType ? clipPlaying : true);
  const { cinema, setCinema, replayCinema, endReplay } = useCinemaMode({ enabled: stageMedia, questionKey: question.id, defaultValue: cinemaByItself });
  return (
    <main className={`player-page answering-page practice-play ${question.imageUrl || question.audioSourceType ? 'has-media' : ''} ${cinema ? 'is-cinema' : ''}`}>
      <Header index={index} total={total} score={score} hearts={hearts} locale={locale} t={t} onExit={onExit}>
        {timed && <span role="timer" aria-label={`${remaining}s`} className={`player-clock ${remaining <= 5 ? 'urgent' : ''}`}>{remaining}s</span>}
      </Header>
      {timed && <div className="player-progress"><span style={{ width: `${Math.max(0, Math.min(100, remaining / limitSec * 100))}%` }} /></div>}
      {(question.imageUrl || question.audioSourceType) && <div className="practice-media">
        <HostMediaPlayer key={question.id} question={question} locale={locale} onClipStarted={() => setClipPlaying(true)} onAdChange={setAdPlaying} onReplay={replayCinema} onPlaybackEnd={() => { setClipPlaying(false); endReplay(); }} cinemaKey={hasClip} onImageActivate={() => setCinema(!cinema)} imageWheelZoom={cinema} />
        {stageMedia && <CinemaToggle cinema={cinema} onChange={setCinema} cinemaLabel={t('cinemaMode')} answersLabel={t('showAnswersView')} />}
      </div>}
      <h1 ref={questionRef} tabIndex={-1} className="player-question-text">{question.text}</h1>
      {kind === 'ORAL'
        ? (revealed
          ? <div className="practice-oral">
            <ul className="buzzer-parts">{(question.parts ?? []).map((part) => <li key={part.id}><small>{part.label}</small> <strong>{part.value}</strong></li>)}</ul>
            <p className="answer-status">{t('practiceOralJudge')}</p>
            <div className="buzzer-verdicts">
              <button type="button" className="button button-primary" onClick={() => submit({ code: 1 })}><Icon name="check" /> {t('practiceKnew')}</button>
              <button type="button" className="button button-quiet button-danger" onClick={() => submit({ code: 0 })}><Icon name="close" /> {t('practiceMissed')}</button>
            </div>
          </div>
          : <div className="practice-oral"><p className="answer-status">{t('practiceOralHint')}</p>
            <button type="button" className="button button-primary button-wide" onClick={() => setRevealed(true)}>{t('practiceShowAnswer')}</button></div>)
        : kind === 'SLIDER' && question.slider
        ? <>{Boolean(question.slider.closeRange) && <p className="answer-status">{t('tapSliderClose')}</p>}<SliderAnswer slider={question.slider} sentIndex={null} locked={false} onSubmit={(code) => submit({ code })} locale={locale} t={t} /></>
        : kind === 'TEXT'
          ? <TextAnswer sentText={null} locked={false} secondsLeft={timed ? remaining : null} onSubmit={(text) => submit({ code: 0, text })} t={t} />
          : kind === 'MULTI'
            ? <><p className="answer-status">{t('tapAllCorrect')}</p><MultiAnswer options={options} sentCode={null} locked={paused} secondsLeft={timed ? remaining : null} hotkeys={!paused} onSubmit={(code) => submit({ code })} t={t} /></>
          : kind === 'ORDERING'
            ? <OrderingAnswer options={options} sentCode={null} locked={false} onSubmit={(code) => submit({ code })} t={t} />
            : (
              <div className={`answer-board ${kind === 'TRUE_FALSE' ? 'is-true-false' : ''}`}>
                {options.map((option, optionIndex) => (
                  <AnswerOption key={optionIndex} index={optionIndex} text={option} onClick={() => submit({ code: optionIndex })} />
                ))}
              </div>
            )}
    </main>
  );
}

/** A long answer (a whole order, several correct ones) is set smaller so the result stays one screen. */
const AnswerCard = ({ label, text }: { label: string; text: string }) =>
  <div className="correct-answer"><span className="correct-label">{label}</span><strong data-long={text.length > 90 || undefined}>{text}</strong></div>;

function FeedbackView({ question, result, index, total, score, hearts, last, locale, t, onNext, onExit }: {
  question: Question; result: PracticeResult; index: number; total: number; score: number; hearts: Hearts; last: boolean; locale: Locale; t: T; onNext: () => void; onExit: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // A miss that still earned points: a near answer on a slider that pays for closeness, or some of several correct answers.
  const partly = questionKindOf(question) === 'MULTI';
  const close = !result.correct && result.points > 0;
  useEffect(() => { headingRef.current?.focus(); playSound(result.correct ? 'correct' : close ? 'reveal' : 'wrong'); }, []);
  const picture = hasRevealImage(question);
  const details = (
    <>
      <div className={`result-mark ${result.correct ? 'correct' : close ? 'neutral' : 'incorrect'}`}><Icon name={result.correct ? 'check' : close ? (partly ? 'check' : 'tune') : 'close'} size="1em" label={t(result.correct ? 'answerWasCorrect' : close ? partly ? 'partlyAnswer' : 'closeAnswer' : 'answerWasIncorrect')} /></div>
      <h1 ref={headingRef} tabIndex={-1}>{result.timedOut ? t('practiceTimeUp') : result.correct ? t('practiceCorrect') : close ? t(partly ? 'partlyTitle' : 'closeTitle') : t('practiceWrong')}</h1>
      <p className="practice-question-recap">{question.text}</p>
      <div className="result-answers">
        <AnswerCard label={t('yourAnswer')} text={formatPracticeAnswer(question, result.answer, t('practiceNoAnswer'), locale, { knew: t('practiceKnew'), missed: t('practiceMissed') })} />
        {!result.correct && <AnswerCard label={t('correctAnswer')} text={formatCorrectAnswer(question, t, locale)} />}
      </div>
      <div className="result-stats">
        <div><span>{t('roundPoints')}</span><strong>{formatRoundPoints(result.points, locale)}</strong></div>
        <div><span>{t('yourTotal')}</span><strong>{new Intl.NumberFormat(locale).format(score)}</strong></div>
      </div>
      {result.correct && result.speedBonus > 0 && <p className="result-timing">{t('answeredIn', { time: formatSeconds(result.elapsedMs, locale) })} · {t('speedBonus', { points: result.speedBonus })}</p>}
      <button className="button button-primary button-wide" onClick={onNext}>{last ? t('practiceSeeResults') : t('practiceNext')} <Icon name="arrowForward" /></button>
    </>
  );
  return (
    <main className="player-page result-page practice-feedback">
      <Header index={index} total={total} score={score} hearts={hearts} locale={locale} t={t} onExit={onExit} />
      {picture
        ? <div className="practice-feedback-body"><RevealImage key={index} question={question} locale={locale} /><div className="practice-feedback-info">{details}</div></div>
        : details}
    </main>
  );
}

function SummaryView({ summary, timed, locale, t, onRetry, onAgain, onExit }: {
  summary: ReturnType<typeof summarizePractice>; timed: boolean; locale: Locale; t: T; onRetry: () => void; onAgain: () => void; onExit: () => void;
}) {
  const format = (value: number) => new Intl.NumberFormat(locale).format(value);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); playSound(summary.accuracy >= 50 ? 'fanfare' : 'reveal'); }, []);
  const mistakes = useMemo(() => summary.mistakes, [summary]);
  return (
    <main className="page practice-page practice-summary">
      <section className="panel practice-options">
        <p className="eyebrow">{t('practiceEyebrow')}</p>
        <h1 ref={headingRef} tabIndex={-1}>{t('practiceResultsTitle')}</h1>
        {summary.ending !== 'finished' && (
          <p className={`practice-ending ${summary.ending === 'outOfLives' ? 'is-out' : 'is-goal'}`} role="status">
            <strong>{t(summary.ending === 'outOfLives' ? 'practiceOutOfLives' : 'practiceTargetReached')}</strong>
            {summary.total < summary.planned && <span>{t('practiceEndedEarly', { played: summary.total, planned: summary.planned })}</span>}
          </p>
        )}
        <div className="practice-big-score"><strong>{format(summary.score)}</strong><span>{t('practiceMaxScore', { max: format(summary.maxScore) })} {t('pointsUnit')}</span></div>
        <div className="result-stats">
          <div><span>{t('practiceAccuracy')}</span><strong>{summary.accuracy}%</strong></div>
          <div><span>{t('practiceCorrectAnswers')}</span><strong>{summary.correctCount}/{summary.total}</strong></div>
          {timed && <div><span>{t('practiceAvgTime')}</span><strong>{summary.answeredCount > 0 ? `${formatSeconds(summary.averageMs, locale)} s` : '—'}</strong></div>}
        </div>
        {mistakes.length === 0
          ? <p className="practice-flawless">{t('practiceAllCorrect')}</p>
          : (
            <>
              <h2>{t('practiceMistakes')}</h2>
              <ol className="practice-mistakes">
                {mistakes.map((result) => (
                  <li key={result.question.id}>
                    <strong>{result.question.text}</strong>
                    <span className="practice-wrong"><Icon name="close" size="1em" /> {formatPracticeAnswer(result.question, result.answer, t('practiceNoAnswer'), locale, { knew: t('practiceKnew'), missed: t('practiceMissed') })}</span>
                    <span className="practice-right"><Icon name="check" size="1em" /> {formatCorrectAnswer(result.question, t, locale)}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
        <div className="practice-actions">
          {mistakes.length > 0 && <button className="button button-primary" onClick={onRetry}><Icon name="replay" /> {t('practiceRetryWrong', { count: mistakes.length })}</button>}
          <button className={`button ${mistakes.length ? 'button-quiet' : 'button-primary'}`} onClick={onAgain}><Icon name="refresh" /> {t('practicePlayAgain')}</button>
          <button className="button button-quiet" onClick={onExit}>{t('backToLibrary')}</button>
        </div>
      </section>
    </main>
  );
}
