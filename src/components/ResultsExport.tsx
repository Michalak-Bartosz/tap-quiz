import { SharePodiumButton } from './SharePodiumButton';
import { buildResultsExport, resultsFileStem, resultsToCsv, resultsToJson } from '../game/resultsReport';
import type { RoomSnapshot } from '../domain';
import { downloadBlob } from '../app/library/quizExport';
import { translate, type Locale } from '../i18n';
import { Icon } from '../ui/Icon';

/** Host-only buttons that save the finished game's results to a file. */
export function ResultsExport({ snapshot, locale, notify }: { snapshot: RoomSnapshot; locale: Locale; notify: (message: string, tone?: 'success' | 'error') => void }) {
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  const save = (format: 'csv' | 'json') => {
    const now = new Date();
    const data = buildResultsExport(snapshot, now, locale);
    const stem = resultsFileStem(snapshot.quiz.title, now);
    if (format === 'csv') {
      downloadBlob(new Blob([resultsToCsv(data, locale)], { type: 'text/csv;charset=utf-8' }), `${stem}.csv`);
    } else {
      downloadBlob(new Blob([resultsToJson(data)], { type: 'application/json' }), `${stem}.json`);
    }
  };
  return (
    <div className="results-export" role="group" aria-label={t('exportResults')}>
      <span className="results-export-label"><Icon name="download" /> {t('exportResults')}</span>
      <button className="button button-quiet" onClick={() => save('csv')}>{t('exportResultsCsv')}</button>
      <button className="button button-quiet" onClick={() => save('json')}>{t('exportResultsJson')}</button>
      <SharePodiumButton snapshot={snapshot} locale={locale} notify={notify} />
    </div>
  );
}
