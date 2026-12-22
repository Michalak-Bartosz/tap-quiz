import type { FocusEventHandler, ReactNode } from 'react';
import { questionKindOf, type Delivery, type Question } from '../domain';
import { Icon } from '../ui/Icon';
import { CheckRow } from '../ui/CheckRow';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
import { TipField } from './TipField';
import { LabelWithTip } from '../ui/InfoTip';
import { DEFAULT_BUZZ_ANSWER_SEC } from '../quiz/questionTypes';
import { BUZZER_PENALTIES, withDelivery } from './questionOps';

type Props = { question: Question; tx: EditorText; issues: ReactNode; onBlur: FocusEventHandler<HTMLElement>; onChange: (question: Question) => void };

const OPTIONS: ReadonlyArray<{ value: Delivery; label: 'deliveryAll' | 'deliveryBuzzer' | 'deliverySingle'; icon: 'group' | 'bolt' | 'person' }> = [
  { value: 'all', label: 'deliveryAll', icon: 'group' },
  { value: 'buzzer', label: 'deliveryBuzzer', icon: 'bolt' },
  { value: 'single', label: 'deliverySingle', icon: 'person' },
];

/** Who answers this question: everybody within the time, or the first Player to buzz in (the Host judges them). */
export function DeliveryPanel({ question, tx, issues, onBlur, onChange }: Props) {
  const delivery = question.delivery ?? 'all';
  const oral = questionKindOf(question) === 'ORAL';
  const kind = questionKindOf(question);
  const canBuzz = kind !== 'ORDERING' && kind !== 'SLIDER';
  const settings = question.buzzer ?? {};
  const setBuzzer = (patch: Partial<NonNullable<Question['buzzer']>>) => {
    const next = { ...settings, ...patch };
    const clean = Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined));
    onChange({ ...question, buzzer: Object.keys(clean).length ? clean : undefined });
  };
  // Only a spoken answer is judged by the Host; tiles and typed text are checked by the app.
  const buzzerHint = tx(kind === 'ORAL' ? 'deliveryBuzzerHint' : kind === 'TEXT' ? 'deliveryBuzzerTypeHint' : 'deliveryBuzzerPickHint');
  const hintOf = (value: Delivery) => value === 'buzzer' ? buzzerHint : tx(value === 'single' ? 'deliverySingleHint' : 'deliveryAllHint');
  // The auction is always listed for questions that can use the buzzer; what is still missing is said next to it.
  const bidBlocker =
    delivery !== 'buzzer' ? 'buzzBidNeedsBuzzer'
    : !question.audioSourceType ? 'buzzBidNeedsClip'
    : question.audioEndSec === undefined && question.audioDurationSec === undefined ? 'buzzBidNeedsEnd'
    : null;
  return (
    <section className="editor-card delivery-panel" aria-label={tx('deliveryTitle')} onBlur={onBlur}>
      <h3><Icon name="bolt" /> <LabelWithTip label={tx('deliveryTitle')} tip={tx('deliveryTip')} /></h3>
      <div className="segmented delivery-segmented" role="group" aria-label={tx('deliveryTitle')}>
        {OPTIONS.map((option) => (
          <button key={option.value} type="button" aria-pressed={delivery === option.value} title={hintOf(option.value)} disabled={(oral && option.value !== 'buzzer') || (!canBuzz && option.value === 'buzzer')}
            onClick={() => onChange(withDelivery(question, option.value))}><Icon name={option.icon} size="1.1em" /> {tx(option.label)}</button>
        ))}
      </div>
      <small className="field-hint">{!canBuzz ? tx('deliveryNoBuzzer') : oral && delivery === 'all' ? tx('deliveryOralNeedsBuzzer') : hintOf(delivery)}</small>
      {delivery === 'single' && (
        <div className="setting delivery-settings">
          <LabelWithTip label={<span className="setting-label">{tx('singlePickTitle')}</span>} tip={tx('singlePickTip')} />
          <div className="chip-row" role="group" aria-label={tx('singlePickTitle')}>
            {(['rotate', 'random', 'host'] as const).map((pick) => (
              <button key={pick} type="button" aria-pressed={(question.single?.pick ?? 'rotate') === pick}
                onClick={() => onChange({ ...question, single: pick === 'rotate' ? undefined : { pick } })}>{tx(pick === 'rotate' ? 'pickRotate' : pick === 'random' ? 'pickRandom' : 'pickHost')}</button>
            ))}
          </div>
        </div>
      )}
      {delivery === 'buzzer' && (
        <div className="settings-grid delivery-settings">
          <div className="setting">
            <TipField id={`buzz-sec-${question.id}`} label={<span className="setting-label">{tx('buzzAnswerSec')}</span>} tip={tx('buzzAnswerSecHint')}>
              <div className="number-field"><NumberInput id={`buzz-sec-${question.id}`} min={1} max={120} step={1} value={settings.answerSec} placeholder={String(DEFAULT_BUZZ_ANSWER_SEC)} optional onCommit={(value) => setBuzzer({ answerSec: value })} /><span>{tx('seconds')}</span></div>
            </TipField>
          </div>
          {question.audioSourceType && (
            <div className="setting">
              <LabelWithTip label={<span className="setting-label">{tx('buzzAfterWrong')}</span>} tip={tx('buzzAfterWrongTip')} />
              <div className="chip-row" role="group" aria-label={tx('buzzAfterWrong')}>
                {(['restart', 'resume'] as const).map((mode) => (
                  <button key={mode} type="button" aria-pressed={(settings.afterWrong ?? 'restart') === mode}
                    onClick={() => setBuzzer({ afterWrong: mode === 'restart' ? undefined : mode })}>{tx(mode === 'restart' ? 'buzzRestart' : 'buzzResume')}</button>
                ))}
              </div>
            </div>
          )}
          {kind === 'CHOICE' && (
            <CheckRow checked={settings.dropWrongTile === true} onChange={(checked) => setBuzzer({ dropWrongTile: checked ? true : undefined })} label={tx('buzzDropTile')} tip={tx('buzzDropTileHint')} />
          )}
          <div className="setting">
            <LabelWithTip label={<span className="setting-label">{tx('buzzPenalty')}</span>} tip={tx('buzzPenaltyTip')} />
            <div className="chip-row" role="group" aria-label={tx('buzzPenalty')}>
              <button type="button" aria-pressed={settings.wrongPenalty === undefined} onClick={() => setBuzzer({ wrongPenalty: undefined })}>{tx('buzzPenaltyRoom')}</button>
              {BUZZER_PENALTIES.map((share) => (
                <button key={share} type="button" aria-pressed={settings.wrongPenalty === share}
                  onClick={() => setBuzzer({ wrongPenalty: share })}>{share === 0 ? tx('buzzPenaltyNone') : `${share * 100}%`}</button>
              ))}
            </div>
          </div>
        </div>
      )}
      {canBuzz && (
        <div className="delivery-bid">
          <CheckRow checked={settings.bid === true} disabled={bidBlocker !== null && settings.bid !== true}
            onChange={(checked) => setBuzzer({ bid: checked ? true : undefined })} label={tx('buzzBid')} tip={tx('buzzBidHint')}
            hint={bidBlocker ? tx(bidBlocker) : undefined} />
        </div>
      )}
      {issues}
    </section>
  );
}
