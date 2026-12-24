import { useEffect, useMemo } from 'react';
import { Icon, type IconName } from '../ui/Icon';
import { getBrowserLocale, localizeError, translate, type TranslationKey } from '../i18n';
import { readSettings } from '../app/storage';
import { useWakeLock } from '../app/useWakeLock';
import { AnswerClock } from '../components/AnswerClock';
import { VerdictList } from '../components/VerdictList';
import { useJudgeRoom, type JudgeLink } from './useJudgeRoom';

/** A state without anything to judge, centred on the page. */
function JudgeMessage({ icon, title, hint, alert }: { icon: IconName; title: string; hint?: string; alert?: boolean }) {
  return (
    <section className="judge-message" role={alert ? 'alert' : 'status'}>
      <span className="judge-message-icon"><Icon name={icon} size="1em" /></span>
      <strong className="judge-note">{title}</strong>
      {hint && <span>{hint}</span>}
    </section>
  );
}

/** The page a judge's phone shows: the correct answer of a question answered out loud and the verdict buttons. No Player, no scores. */
export function JudgeApp({ link }: { link: JudgeLink }) {
  const locale = useMemo(() => readSettings().locale ?? getBrowserLocale(), []);
  const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
  const { status, view, answerDeadline, judge, correct } = useJudgeRoom(link);
  useEffect(() => { document.title = `${translate(locale, 'judgeTitle')} · TapQuiz`; }, [locale]);
  useWakeLock(status === 'live', 'judge screen');
  const manual = view?.manual !== false;
  // After the game the Room closing changes nothing: the judge has already been thanked.
  const done = view?.state === 'DONE' && (status === 'live' || status === 'ended');
  return (
    <main className="judge-page player-page" data-status={status} data-state={view?.state ?? 'IDLE'}>
      <header className="judge-head"><span className="brand-mark small">T</span><h1>{t('judgeTitle')}</h1></header>
      {status === 'invalid' && <JudgeMessage icon="info" alert title={t('judgeInvalid')} />}
      {status === 'connecting' && <JudgeMessage icon="refresh" title={t('judgeConnecting')} />}
      {status === 'reconnecting' && <JudgeMessage icon="refresh" title={t('judgeReconnecting')} />}
      {status === 'ended' && !done && <JudgeMessage icon="info" alert title={localizeError(locale, { kind: 'protocol', code: 'HOST_ENDED_EARLY' })} />}
      {done && <JudgeMessage icon="trophy" title={t('judgeDone')} hint={t('judgeDoneHint')} />}
      {status === 'live' && view && view.state !== 'DONE' && (view.state === 'IDLE'
        ? <JudgeMessage icon="bolt" title={t('judgeIdle')} hint={t('judgeIdleHint')} />
        : <>
          <h2 className="judge-question">{view.questionText}</h2>
          {manual && <section className="judge-answers" aria-label={t('judgeAnswers')}>
            <p className="eyebrow">{t('judgeAnswers')}</p>
            <ul data-numbered={view.askedId && view.parts.length > 1 ? true : undefined}>{view.parts.map((part) => (
              <li key={part.id}>
                {part.label && <small>{part.label}</small>}
                <strong>{part.value}</strong>
              </li>
            ))}</ul>
          </section>}
          {view.shutOut.length > 0 && <p className="judge-note">{t('buzzerShutOut', { names: view.shutOut.join(', ') })}</p>}
          {view.state === 'HELD'
            // Who answers, how long they have and the verdict stay together at the bottom of the screen, however long the answer is.
            ? <div className="judge-verdicts">
              <div className="judge-turn">
                <p className="judge-holder" role="status"><Icon name="volumeUp" size="1.2em" /> {t(view.askedId ? 'singleAnswers' : 'buzzerHolds', { name: view.holder ?? '' })}</p>
                {answerDeadline !== undefined && <AnswerClock deadline={answerDeadline} totalMs={view.answerTotalMs} t={t} />}
              </div>
              {manual
                ? <>
                  <button type="button" className="button button-primary button-wide" onClick={() => judge('correct')}><Icon name="check" /> {t('buzzerCorrect')}</button>
                  <button type="button" className="button button-quiet button-danger button-wide" onClick={() => judge('wrong')}><Icon name="close" /> {t('buzzerWrong')}</button>
                </>
                : <p className="judge-note">{t('judgeAuto')}</p>}
            </div>
            : <p className="judge-note" role="status"><Icon name="bolt" size="1.2em" /> {t('judgeWaiting')}</p>}
        </>)}
      {status === 'live' && view?.fixes && <section className="judge-fixes">
        <p className="eyebrow">{t('judgeFixes')}</p>
        <VerdictList label={t('judgeFixes')} items={view.fixes.map((fix) => ({ ...fix, names: [fix.name] }))} t={t} onTurn={(fix) => correct(fix.key, !fix.correct)} />
      </section>}
    </main>
  );
}
