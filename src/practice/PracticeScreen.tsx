import { useMarkPracticeQuestionOpen } from '../ui/notify/questionOpen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatQuestionCount, type Locale } from '../i18n';
import { baseLanguageOf, hasTranslations, playerOptions, questionKindOf, playableLanguages, type Question, type Quiz, type QuizLanguage } from '../domain';
import { AnswerOption } from '../components/AnswerOption';
import type { AppModel } from '../app/useAppModel';
import { OrderingAnswer } from '../components/OrderingAnswer';
import { SliderAnswer, TextAnswer } from '../components/FreeAnswerInputs';
import { playSound } from '../audio/sfx';
import { useCountdownSound } from '../audio/useCountdownSound';
import { HostMediaPlayer } from '../HostMediaPlayer';
import { RevealImage, hasRevealImage } from '../components/RevealImage';
import { hasCinemaMedia } from '../mediaKind';
import { preloadImage } from '../preloadImage';
import { CinemaToggle, useCinemaMode } from '../useCinemaMode';
import { Icon } from '../ui/Icon';
import { ConfirmDialog } from '../ui/notify';
import { formatSeconds } from '../i18n/format';
import { Select } from '../ui/Select';
import {
  DEFAULT_PRACTICE_OPTIONS,
  buildPracticeQuestions,
  evaluatePracticeAnswer,
  isInstantAnswerKind,
  summarizePractice,
  type PracticeAnswer,
  type PracticeOptions,
  type PracticeResult,
} from './practiceEngine';
import { formatCorrectAnswer, formatPracticeAnswer } from './practiceFormat';
import { practiceLimitSeconds } from '../clipAnswerWindow';


type Phase = 'options' | 'playing' | 'feedback' | 'summary';

const LANGUAGE_NAMES: Record<QuizLanguage, string> = { en: 'English', pl: 'Polski' };

export function PracticeScreen({ app, quiz }: { app: AppModel; quiz: Quiz }) {
  const { hapticsEnabled, locale, setScreen, t } = app;
  const [options, setOptions] = useState<PracticeOptions>(() => ({ ...DEFAULT_PRACTICE_OPTIONS, language: baseLanguageOf(quiz) }));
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
  const start = () => begin(buildPracticeQuestions(quiz, options));
  const [confirmingExit, setConfirmingExit] = useState(false);
  const exit = () => setScreen('library');
  const askExit = () => setConfirmingExit(true);
  const answer = (given: PracticeAnswer, elapsed: number) => {
    const question = questions[index];
    setResults((previous) => [...previous, evaluatePracticeAnswer(question, given, options.timed ? elapsed : 0, options)]);
    setPhase('feedback');
  };
  const next = () => {
    if (index + 1 >= questions.length) { setPhase('summary'); return; }
    setIndex(index + 1);
    setPhase('playing');
  };

  useEffect(() => { if (phase === 'playing' || phase === 'feedback') preloadImage(questions[index + 1]?.imageUrl); }, [phase, index, questions]);
  if (phase === 'options') return <OptionsView quiz={quiz} locale={locale} options={options} setOptions={setOptions} onStart={start} onExit={exit} t={t} />;
  if (phase === 'summary') {
    const summary = summarizePractice(results, options);
    return <SummaryView summary={summary} timed={options.timed} locale={locale} t={t} onRetry={() => begin(summary.mistakes.map((result) => result.question))}
      onAgain={start} onExit={exit} />;
  }
  const question = questions[index];
  const totalScore = results.reduce((sum, result) => sum + result.points, 0);
  const dialog = confirmingExit && (
    <ConfirmDialog tone="danger" title={t('practiceExitTitle')} body={t('practiceExitBody')} cancelLabel={t('practiceKeepGoing')} confirmLabel={t('practiceExitConfirm')}
      onCancel={() => setConfirmingExit(false)} onConfirm={exit} />
  );
  if (phase === 'feedback') {
    return <>{dialog}<FeedbackView question={question} result={results[results.length - 1]} index={index} total={questions.length} score={totalScore} locale={locale} t={t} onNext={next} onExit={askExit} /></>;
  }
  return <>{dialog}<QuestionView key={`${index}-${question.id}-${results.length}`} question={question} index={index} total={questions.length} score={totalScore}
    timed={options.timed} haptics={hapticsEnabled} locale={locale} t={t} onAnswer={answer} onExit={askExit} paused={confirmingExit} /></>;
}

type T = AppModel['t'];

function OptionsView({ quiz, locale, options, setOptions, onStart, onExit, t }: {
  quiz: Quiz; locale: Locale; options: PracticeOptions; setOptions: (options: PracticeOptions) => void; onStart: () => void; onExit: () => void; t: T;
}) {
  const toggles: Array<{ key: 'shuffleQuestions' | 'shuffleOptions' | 'timed'; label: Parameters<T>[0]; hint: Parameters<T>[0] }> = [
    { key: 'shuffleQuestions', label: 'practiceShuffleQuestions', hint: 'practiceShuffleQuestionsHint' },
    { key: 'shuffleOptions', label: 'practiceShuffleOptions', hint: 'practiceShuffleOptionsHint' },
    { key: 'timed', label: 'practiceTimed', hint: 'practiceTimedHint' },
  ];
  return (
    <main className="page practice-page">
      <button className="back-link" onClick={onExit}><Icon name="arrowBack" /> {t('backToLibrary')}</button>
      <section className="panel practice-options">
        <p className="eyebrow">{t('practiceEyebrow')}</p>
        <h1>{quiz.title}</h1>
        <p className="lede">{t('practiceDescription')}</p>
        <p className="practice-meta">{formatQuestionCount(quiz.questions.length, locale)}</p>
        {toggles.map(({ key, label, hint }) => (
          <label key={key} className="practice-toggle">
            <input type="checkbox" checked={options[key]} onChange={(event) => setOptions({ ...options, [key]: event.target.checked })} />
            <span><strong>{t(label)}</strong><small>{t(hint)}</small></span>
          </label>
        ))}
        {hasTranslations(quiz) && (
          <div className="field-label"><span id="practice-language-label">{t('practiceQuizLanguage')}</span>
            <Select labelledBy="practice-language-label" value={options.language ?? baseLanguageOf(quiz)} onChange={(language) => setOptions({ ...options, language })}
              options={playableLanguages(quiz).map((language) => ({ value: language, label: LANGUAGE_NAMES[language] }))} />
          </div>
        )}
        <button className="button button-primary button-wide" onClick={onStart} autoFocus>{t('practiceStart')} <Icon name="arrowForward" /></button>
      </section>
    </main>
  );
}

function Header({ index, total, score, locale, t, onExit, children }: { index: number; total: number; score: number; locale: Locale; t: T; onExit: () => void; children?: React.ReactNode }) {
  return (
    <>
      <div className="player-topline practice-topline">
        <span><b>{t('practiceQuestionOf', { current: index + 1, total })}</b></span>
        {children}
        <button type="button" className="button button-quiet practice-quit" onClick={onExit}>{t('practiceExit')}</button>
      </div>
      <p className="practice-score">{t('practiceScore')}: <strong>{new Intl.NumberFormat(locale).format(score)}</strong> {t('pointsUnit')}</p>
    </>
  );
}

function QuestionView({ question, index, total, score, timed, haptics, paused, locale, t, onAnswer, onExit }: {
  question: Question; index: number; total: number; score: number; timed: boolean; haptics: boolean; paused: boolean; locale: Locale; t: T; onAnswer: (answer: PracticeAnswer, elapsedMs: number) => void; onExit: () => void;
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
      if (Number.isInteger(number) && number >= 1 && number <= question.options.length && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target instanceof HTMLInputElement)) submit({ code: number - 1 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused]);
  useCountdownSound(remaining, timed && !clockPaused, { timeUp: true, haptics });
  // Keyboard and screen-reader users land on the new question instead of an empty page.
  const questionRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { questionRef.current?.focus({ preventScroll: true }); }, []);
  const options = playerOptions(question);
  // Cinema mode like on the Host: once a clip plays it goes big and the answers come back when it ends (or on F).
  // A clip that never starts (blocked autoplay, offline, broken link) therefore never hides the answers.
  const hasClip = hasCinemaMedia(question);
  const hasStageMedia = hasClip || Boolean(question.imageUrl);
  const [clipPlaying, setClipPlaying] = useState(false);
  const { cinema, setCinema } = useCinemaMode({ enabled: hasStageMedia, questionKey: question.id, defaultValue: clipPlaying });
  return (
    <main className={`player-page answering-page practice-play ${question.imageUrl || question.audioSourceType ? 'has-media' : ''} ${cinema ? 'is-cinema' : ''}`}>
      <Header index={index} total={total} score={score} locale={locale} t={t} onExit={onExit}>
        {timed && <span role="timer" aria-label={`${remaining}s`} className={`player-clock ${remaining <= 5 ? 'urgent' : ''}`}>{remaining}s</span>}
      </Header>
      {timed && <div className="player-progress"><span style={{ width: `${Math.max(0, Math.min(100, remaining / limitSec * 100))}%` }} /></div>}
      {(question.imageUrl || question.audioSourceType) && <div className="practice-media">
        <HostMediaPlayer key={question.id} question={question} locale={locale} onClipStarted={() => setClipPlaying(true)} onClipEnded={() => setClipPlaying(false)} onAdChange={setAdPlaying} onReplay={() => setCinema(true)} cinemaKey={hasClip} onImageActivate={() => setCinema(!cinema)} imageWheelZoom={cinema} />
        {hasStageMedia && <CinemaToggle cinema={cinema} onChange={setCinema} cinemaLabel={t('cinemaMode')} answersLabel={t('showAnswersView')} />}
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
        ? <SliderAnswer slider={question.slider} sentIndex={null} locked={false} onSubmit={(code) => submit({ code })} t={t} />
        : kind === 'TEXT'
          ? <TextAnswer sentText={null} locked={false} onSubmit={(text) => submit({ code: 0, text })} t={t} />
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

function FeedbackView({ question, result, index, total, score, locale, t, onNext, onExit }: {
  question: Question; result: PracticeResult; index: number; total: number; score: number; locale: Locale; t: T; onNext: () => void; onExit: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { headingRef.current?.focus(); playSound(result.correct ? 'correct' : 'wrong'); }, []);
  const last = index + 1 >= total;
  const picture = hasRevealImage(question);
  const details = (
    <>
      <div className={`result-mark ${result.correct ? 'correct' : 'incorrect'}`}><Icon name={result.correct ? 'check' : 'close'} size="1em" label={result.correct ? t('answerWasCorrect') : t('answerWasIncorrect')} /></div>
      <h1 ref={headingRef} tabIndex={-1} role="status">{result.timedOut ? t('practiceTimeUp') : result.correct ? t('practiceCorrect') : t('practiceWrong')}</h1>
      <p className="practice-question-recap">{question.text}</p>
      <div className="result-answers">
        <div className="correct-answer"><span className="correct-label">{t('yourAnswer')}</span><strong>{formatPracticeAnswer(question, result.answer, t('practiceNoAnswer'), { knew: t('practiceKnew'), missed: t('practiceMissed') })}</strong></div>
        {!result.correct && <div className="correct-answer"><span className="correct-label">{t('correctAnswer')}</span><strong>{formatCorrectAnswer(question, t('practiceNoAnswer'))}</strong></div>}
      </div>
      <div className="result-stats">
        <div><span>{t('roundPoints')}</span><strong>{t('practicePoints', { points: new Intl.NumberFormat(locale).format(result.points) })}</strong></div>
        <div><span>{t('yourTotal')}</span><strong>{new Intl.NumberFormat(locale).format(score)}</strong></div>
      </div>
      {result.correct && result.speedBonus > 0 && <p className="result-timing">{t('answeredIn', { time: formatSeconds(result.elapsedMs, locale) })} · {t('speedBonus', { points: result.speedBonus })}</p>}
      <button className="button button-primary button-wide" onClick={onNext}>{last ? t('practiceSeeResults') : t('practiceNext')} <Icon name="arrowForward" /></button>
    </>
  );
  return (
    <main className="player-page result-page practice-feedback">
      <Header index={index} total={total} score={score} locale={locale} t={t} onExit={onExit} />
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
        <div className="practice-big-score"><strong>{format(summary.score)}</strong><span>{t('pointsUnit')} · {t('practiceMaxScore', { max: format(summary.maxScore) })}</span></div>
        <div className="result-stats">
          <div><span>{t('practiceAccuracy')}</span><strong>{summary.accuracy}%</strong></div>
          <div><span>{t('practiceCorrectCount', { correct: summary.correctCount, total: summary.total })}</span><strong>{summary.correctCount}/{summary.total}</strong></div>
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
                    <span className="practice-wrong"><Icon name="close" size="1em" /> {formatPracticeAnswer(result.question, result.answer, t('practiceNoAnswer'), { knew: t('practiceKnew'), missed: t('practiceMissed') })}</span>
                    <span className="practice-right"><Icon name="check" size="1em" /> {formatCorrectAnswer(result.question, t('practiceNoAnswer'))}</span>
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
