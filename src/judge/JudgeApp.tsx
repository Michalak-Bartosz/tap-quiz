import { useEffect, useMemo } from 'react';
import { Icon } from '../ui/Icon';
import { getBrowserLocale, translate, type TranslationKey } from '../i18n';
import { readSettings } from '../app/storage';
import { useWakeLock } from '../app/useWakeLock';
import { AnswerClock } from '../components/AnswerClock';
import { useJudgeRoom, type JudgeLink } from './useJudgeRoom';

/** The page a judge's phone shows: the correct answer of the spoken question and the verdict buttons. No Player, no scores. */
export function JudgeApp({ link }: { link: JudgeLink }) {
  const locale = useMemo(() => readSettings().locale ?? getBrowserLocale(), []);
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const { status, view, answerDeadline, judge } = useJudgeRoom(link);
  useEffect(() => { document.title = `${translate(locale, 'judgeTitle')} · TapQuiz`; }, [locale]);
  useWakeLock(status === 'live', 'judge screen');
  const manual = view?.manual !== false;
  return (
    <main className="judge-page player-page" data-status={status} data-state={view?.state ?? 'IDLE'}>
      <header className="judge-head"><span className="brand-mark small">T</span><h1>{t('judgeTitle')}</h1></header>
      {status === 'invalid' && <p className="judge-note form-error" role="alert">{t('judgeInvalid')}</p>}
      {status === 'connecting' && <p className="judge-note" role="status">{t('judgeConnecting')}</p>}
      {status === 'reconnecting' && <p className="judge-note" role="status">{t('judgeReconnecting')}</p>}
      {status === 'live' && view && (view.state === 'IDLE'
        ? <p className="judge-note" role="status">{t('judgeIdle')}</p>
        : <>
          <h2 className="judge-question">{view.questionText}</h2>
          {manual && <section className="judge-answers" aria-label={t('judgeAnswers')}>
            <p className="eyebrow">{t('judgeAnswers')}</p>
            <ul>{view.parts.map((part) => (
              <li key={part.id}>
                <small>{part.label}</small>
                <strong>{part.value}</strong>
              </li>
            ))}</ul>
          </section>}
          {view.state === 'HELD'
            ? <>
              <p className="judge-holder" role="status"><Icon name="volumeUp" size="1.2em" /> {t('buzzerHolds', { name: view.holder ?? '' })}</p>
              {answerDeadline !== undefined && <AnswerClock deadline={answerDeadline} t={t} />}
              {manual
                ? <div className="judge-verdicts">
                  <button type="button" className="button button-primary button-wide" onClick={() => judge('correct')}><Icon name="check" /> {t('buzzerCorrect')}</button>
                  <button type="button" className="button button-quiet button-danger button-wide" onClick={() => judge('wrong')}><Icon name="close" /> {t('buzzerWrong')}</button>
                </div>
                : <p className="judge-note">{t('judgeAuto')}</p>}
            </>
            : <p className="judge-note" role="status"><Icon name="bolt" size="1.2em" /> {t('judgeWaiting')}</p>}
          {view.shutOut.length > 0 && <p className="judge-note">{t('buzzerShutOut', { names: view.shutOut.join(', ') })}</p>}
        </>)}
    </main>
  );
}
