import { questionKindOf, type Delivery, type Question } from '../domain';
import { Icon } from '../ui/Icon';
import type { EditorText } from './editorText';
import { NumberInput } from './NumberInput';
import { BUZZER_PENALTIES, withDelivery } from './questionOps';
import './delivery.css';

type Props = { question: Question; tx: EditorText; onChange: (question: Question) => void };

const OPTIONS: ReadonlyArray<{ value: Delivery; label: 'deliveryAll' | 'deliveryBuzzer' | 'deliverySingle'; icon: 'group' | 'bolt' | 'person' }> = [
  { value: 'all', label: 'deliveryAll', icon: 'group' },
  { value: 'buzzer', label: 'deliveryBuzzer', icon: 'bolt' },
  { value: 'single', label: 'deliverySingle', icon: 'person' },
];

/** Who answers this question: everybody within the time, or the first Player to buzz in (the Host judges them). */
export function DeliveryPanel({ question, tx, onChange }: Props) {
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
  return (
    <section className="editor-card delivery-panel" aria-label={tx('deliveryTitle')}>
      <h3><Icon name="bolt" /> {tx('deliveryTitle')}</h3>
      <div className="chip-row" role="group" aria-label={tx('deliveryTitle')}>
        {OPTIONS.map((option) => (
          <button key={option.value} type="button" aria-pressed={delivery === option.value} disabled={(oral && option.value !== 'buzzer') || (!canBuzz && option.value === 'buzzer')}
            onClick={() => onChange(withDelivery(question, option.value))}><Icon name={option.icon} size="1.1em" /> {tx(option.label)}</button>
        ))}
      </div>
      <small className="field-hint">{!canBuzz ? tx('deliveryNoBuzzer') : oral && delivery === 'all' ? tx('deliveryOralNeedsBuzzer') : tx(delivery === 'buzzer' ? 'deliveryBuzzerHint' : delivery === 'single' ? 'deliverySingleHint' : 'deliveryAllHint')}</small>
      {delivery === 'single' && (
        <div className="setting delivery-settings">
          <span className="setting-label">{tx('singlePickTitle')}</span>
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
            <label className="setting-label" htmlFor={`buzz-sec-${question.id}`}>{tx('buzzAnswerSec')}</label>
            <div className="number-field"><NumberInput id={`buzz-sec-${question.id}`} min={1} max={120} step={1} value={settings.answerSec} optional onCommit={(value) => setBuzzer({ answerSec: value })} /><span>{tx('seconds')}</span></div>
            <small className="field-hint">{tx('buzzAnswerSecHint')}</small>
          </div>
          {question.audioSourceType && (
            <div className="setting">
              <span className="setting-label">{tx('buzzAfterWrong')}</span>
              <div className="chip-row" role="group" aria-label={tx('buzzAfterWrong')}>
                {(['restart', 'resume'] as const).map((mode) => (
                  <button key={mode} type="button" aria-pressed={(settings.afterWrong ?? 'restart') === mode}
                    onClick={() => setBuzzer({ afterWrong: mode === 'restart' ? undefined : mode })}>{tx(mode === 'restart' ? 'buzzRestart' : 'buzzResume')}</button>
                ))}
              </div>
            </div>
          )}
          {question.audioSourceType && (
            <label className="clip-answer-mode">
              <input type="checkbox" checked={settings.bid === true} disabled={question.audioEndSec === undefined && question.audioDurationSec === undefined}
                onChange={(event) => setBuzzer({ bid: event.target.checked ? true : undefined })} />
              <span><strong>{tx('buzzBid')}</strong><small>{tx('buzzBidHint')}{oral && ` ${tx('buzzBidOralHint')}`}</small></span>
            </label>
          )}
          {kind === 'CHOICE' && (
            <label className="clip-answer-mode">
              <input type="checkbox" checked={settings.dropWrongTile === true} onChange={(event) => setBuzzer({ dropWrongTile: event.target.checked ? true : undefined })} />
              <span><strong>{tx('buzzDropTile')}</strong><small>{tx('buzzDropTileHint')}</small></span>
            </label>
          )}
          <div className="setting">
            <span className="setting-label">{tx('buzzPenalty')}</span>
            <div className="chip-row" role="group" aria-label={tx('buzzPenalty')}>
              {BUZZER_PENALTIES.map((share) => (
                <button key={share} type="button" aria-pressed={(settings.wrongPenalty ?? 0) === share}
                  onClick={() => setBuzzer({ wrongPenalty: share === 0 ? undefined : share })}>{share === 0 ? tx('buzzPenaltyNone') : `${share * 100}%`}</button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
