import { useId, useRef, useState } from 'react';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/notify/Modal';
import type { RoomSnapshot } from '../domain';
import type { Locale, TranslationKey } from '../i18n';
import { formatRoundPoints } from '../i18n/format';
import { canCorrect, verdictsOf, type Correction } from '../round/correction';
import { VerdictList } from './VerdictList';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;
type Props = { snapshot: RoomSnapshot; t: Translate; onCorrect: (change: Correction) => void };

/** While a buzzer question is open: "actually correct" for the latest wrong verdict. */
export function OverturnVerdict({ snapshot, t, onCorrect }: Props) {
  const [latest] = verdictsOf(snapshot);
  if (!latest) return null;
  return (
    <button type="button" className="text-button" onClick={() => onCorrect(latest.change)}>
      <Icon name="refresh" size="1em" /> {t('verdictOverturn', { name: latest.names.join(', ') })}
    </button>
  );
}

/**
 * After a question: every judged answer can be turned around and the whole question cancelled. A button beside the one that
 * moves on opens it, so the round's result keeps the whole screen.
 */
export function RoundCorrections(props: Props & { locale: Locale }) {
  const [openFor, setOpenFor] = useState<number>();
  const { snapshot, t } = props;
  if (!canCorrect(snapshot)) return null;
  const rejected = verdictsOf(snapshot).filter((verdict) => !verdict.correct && verdict.said !== undefined).length;
  return (
    <>
      <button type="button" className="button button-quiet round-corrections" aria-haspopup="dialog" onClick={() => setOpenFor(snapshot.questionIndex)}>
        {rejected ? t('fixResultRejected', { count: rejected }) : t('fixResult')}
      </button>
      {openFor === snapshot.questionIndex && <CorrectionsDialog {...props} onClose={() => setOpenFor(undefined)} />}
    </>
  );
}

/** How much one tap of the Host's ± gives or takes. */
const MANUAL_POINTS_STEP = 100;

/** The Host's own points for those who played the question, listed by name so a row does not move when its score does. */
function ManualPoints({ snapshot, locale, t, onCorrect }: Props & { locale: Locale }) {
  const players = snapshot.players.filter((person) => snapshot.review?.before[person.id])
    .sort((a, b) => a.nickname.localeCompare(b.nickname, locale, { numeric: true }));
  const number = new Intl.NumberFormat(locale);
  return (
    <details className="manual-points">
      <summary className="disclosure">{t('manualPoints')}</summary>
      <ul>
        {players.map((person) => (
          <li key={person.id}>
            <span className="manual-points-who">{person.nickname}</span>
            <output>{number.format(person.score)}{Boolean(person.roundBonus) && <small> ({formatRoundPoints(person.roundBonus ?? 0, locale)})</small>}</output>
            {[-MANUAL_POINTS_STEP, MANUAL_POINTS_STEP].map((delta) => {
              const points = formatRoundPoints(delta, locale);
              const unavailable = delta < 0 && person.score <= 0;
              return <button key={delta} type="button" className="button button-quiet" aria-disabled={unavailable || undefined}
                aria-label={t('manualPointsFor', { points, name: person.nickname })}
                onClick={() => { if (!unavailable) onCorrect({ kind: 'points', playerId: person.id, delta }); }}>{points}</button>;
            })}
          </li>
        ))}
      </ul>
    </details>
  );
}

function CorrectionsDialog({ snapshot, t, locale, onCorrect, onClose }: Props & { locale: Locale; onClose: () => void }) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const verdicts = verdictsOf(snapshot);
  const voided = snapshot.review?.voided === true;
  return (
    <Modal labelledBy={titleId} initialFocus={closeRef} onDismiss={onClose}>
      <h2 id={titleId}>{t('fixResult')}</h2>
      {voided && <p role="status">{t('questionVoided')}. {t('questionVoidedNote')}</p>}
      {verdicts.length > 0 && <VerdictList label={t('judgeFixes')} items={verdicts} t={t} onTurn={(verdict) => onCorrect(verdict.change)} />}
      <ManualPoints snapshot={snapshot} locale={locale} t={t} onCorrect={onCorrect} />
      {!voided && <p>{t('voidQuestionHint')}</p>}
      <div className="dialog-actions">
        <button type="button" className="button button-quiet" onClick={() => onCorrect({ kind: 'void', voided: !voided })}>
          <Icon name={voided ? 'refresh' : 'close'} /> {t(voided ? 'restoreQuestion' : 'voidQuestion')}
        </button>
        <button ref={closeRef} type="button" className="button button-primary" onClick={onClose}>{t('closeDialog')}</button>
      </div>
    </Modal>
  );
}
