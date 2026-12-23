import { Suspense, useMemo } from 'react';
import { lazyScreen } from '../chunks/lazyScreen';
import { ChunkErrorBoundary } from '../chunks/ChunkErrorBoundary';
import type { RoomSnapshot } from '../domain';
import { formatPlayerCount, formatQuestionCount, translate, type Locale, type TranslationKey } from '../i18n';
import { buildQuizStats, type AnswerBucket, type QuestionStats } from '../quiz/quizStats';
import { Icon } from '../ui/Icon';
// Only opened after the game, so it stays out of the entry bundle.
const PlayerStatsSection = lazyScreen(() => import('./PlayerStatsSection'), 'PlayerStatsSection');

/** Host-only post-game statistics: class summary, hardest/easiest questions and a per-question answer distribution. */
export function QuizStats({ snapshot, locale }: { snapshot: RoomSnapshot; locale: Locale }) {
  const stats = useMemo(() => buildQuizStats(snapshot, locale), [snapshot, locale]);
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const percent = (rate: number) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(rate);
  const seconds = (value: number | null) => (value === null ? '–' : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)} s`);
  const bucketLabel = (bar: AnswerBucket) => (bar.kind === 'none' ? t('statsNoAnswer') : bar.kind === 'other' ? t('statsOtherAnswers') : bar.label);

  if (stats.questions.length === 0) return null;
  const { summary } = stats;
  const tiles: Array<[string, string]> = [
    [t('statsQuestionsPlayed'), String(summary.playedQuestions)],
    [t('statsPlayers'), String(summary.players)],
    [t('statsCorrectRate'), percent(summary.correctRate)],
    [t('statsAnswerRate'), percent(summary.answerRate)],
    [t('statsAvgTime'), seconds(summary.avgTimeSec)],
  ];

  const ranking = (title: string, items: QuestionStats[], tone: 'hard' | 'easy') => items.length > 0 && (
    <div className="quiz-stats-ranking">
      <h3>{title}</h3>
      <ol>
        {items.map((item) => (
          <li key={item.questionIndex}>
            <span className="quiz-stats-rank-text"><strong>{t('statsQuestionN', { n: item.number })}</strong> {item.text}</span>
            <span className={`quiz-stats-rate quiz-stats-rate-${tone}`}>{percent(item.correctRate)}</span>
          </li>
        ))}
      </ol>
    </div>
  );

  return (
    <section className="quiz-stats" aria-labelledby="quiz-stats-title">
      <h2 id="quiz-stats-title"><Icon name="trophy" /> {t('statsTitle')}</h2>
      <details className="stats-section">
        <summary className="disclosure"><span>{t('statsOverview')}</span><span className="stats-section-hint">{t('statsOverviewHint', { correct: percent(summary.correctRate), players: formatPlayerCount(summary.players, locale) })}</span></summary>
      <dl className="quiz-stats-summary" aria-label={t('statsSummaryLabel')}>
        {tiles.map(([label, value]) => (
          <div key={label} className="quiz-stats-tile"><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      {(stats.hardest.length > 0 || stats.easiest.length > 0) && (
        <div className="quiz-stats-rankings">
          {ranking(t('statsHardest'), stats.hardest, 'hard')}
          {ranking(t('statsEasiest'), stats.easiest, 'easy')}
        </div>
      )}
      </details>
      <ChunkErrorBoundary quiet><Suspense fallback={null}><PlayerStatsSection snapshot={snapshot} locale={locale} /></Suspense></ChunkErrorBoundary>
      <details className="stats-section">
        <summary className="disclosure"><span>{t('statsByQuestion')}</span><span className="stats-section-hint">{formatQuestionCount(stats.questions.length, locale)}</span></summary>
      <div className="quiz-stats-questions">
        {stats.questions.map((item) => (
          <article key={item.questionIndex} className="quiz-stats-card" aria-labelledby={`quiz-stats-q${item.number}`}>
            <header>
              <h4 id={`quiz-stats-q${item.number}`}><span>{t('statsQuestionN', { n: item.number })}</span> {item.text}</h4>
              <p className="quiz-stats-facts">
                <strong>{percent(item.correctRate)}</strong>
                <span>{t('statsCorrectOf', { correct: item.correct, total: item.participants })}</span>
                {item.avgTimeSec !== null && <span>{t('statsAvgTimeShort', { seconds: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(item.avgTimeSec) })}</span>}
              </p>
            </header>
            <ul className="quiz-stats-bars">
              {item.distribution.map((bar, index) => (
                <li key={index} className={`quiz-stats-bar${bar.correct ? ' is-correct' : ''}${bar.kind === 'none' || bar.kind === 'other' ? ' is-muted' : ''}`}>
                  <span className="quiz-stats-bar-label">
                    {bar.correct && <><Icon name="check" /><span className="sr-only">{t('statsCorrectMark')}: </span></>}
                    {bucketLabel(bar)}
                  </span>
                  <span className="quiz-stats-bar-track" aria-hidden="true">
                    <i style={{ width: `${item.participants ? (bar.count / item.participants) * 100 : 0}%` }} />
                  </span>
                  <span className="quiz-stats-bar-count">{bar.count}</span>
                </li>
              ))}
            </ul>
            {item.topWrong && <p className="quiz-stats-wrong">
              <span>{t('statsTopWrong')}:</span>{' '}
              <strong>{t('statsTopWrongCount', { label: item.topWrong.label, count: item.topWrong.count })}</strong>
            </p>}
          </article>
        ))}
      </div>
      </details>
    </section>
  );
}
