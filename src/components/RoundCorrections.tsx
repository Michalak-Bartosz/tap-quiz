import { Icon } from '../ui/Icon';
import type { RoomSnapshot } from '../domain';
import type { TranslationKey } from '../i18n';
import { canCorrect, verdictsOf, type Correction } from '../round/correction';
import { VerdictList } from './VerdictList';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

/**
 * The Host's way back from a wrong call. While a buzzer question is open: "actually correct" for the latest wrong verdict. After
 * the question: every judged answer can be turned around and the whole question cancelled, tucked away until asked for.
 */
export function RoundCorrections({ snapshot, t, onCorrect }: { snapshot: RoomSnapshot; t: Translate; onCorrect: (change: Correction) => void }) {
  const verdicts = verdictsOf(snapshot);
  if (snapshot.phase === 'QUESTION_ACTIVE') {
    return verdicts.map((verdict) => (
      <button key={verdict.key} type="button" className="text-button verdict-overturn" onClick={() => onCorrect(verdict.change)}>
        <Icon name="refresh" size="1em" /> {t('verdictOverturn', { name: verdict.names.join(', ') })}
      </button>
    ));
  }
  if (!canCorrect(snapshot)) return null;
  const voided = snapshot.review?.voided === true;
  const rejected = verdicts.filter((verdict) => !verdict.correct && verdict.said !== undefined).length;
  return (
    <details className="round-corrections" key={snapshot.questionIndex}>
      <summary>{rejected ? t('fixResultRejected', { count: rejected }) : t('fixResult')}</summary>
      {verdicts.length > 0 && <VerdictList label={t('judgeFixes')} items={verdicts} t={t} onTurn={(verdict) => onCorrect(verdict.change)} />}
      <div className="round-void">
        <button type="button" className={`button button-quiet ${voided ? '' : 'button-danger'}`} onClick={() => onCorrect({ kind: 'void', voided: !voided })}>
          <Icon name={voided ? 'refresh' : 'close'} /> {t(voided ? 'restoreQuestion' : 'voidQuestion')}
        </button>
        {!voided && <small>{t('voidQuestionHint')}</small>}
      </div>
    </details>
  );
}
