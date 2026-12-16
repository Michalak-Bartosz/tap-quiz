import { useId, useState } from 'react';
import { deleteSavedPreset, PRESET_NAME_MAX_LENGTH, readSavedPresets, savePreset, type SavedPreset } from '../app/customPresets';
import { PENALTY_CHOICES, PLAYER_LIMIT_CHOICES, TARGET_SCORE_CHOICES, TIME_LIMIT_CHOICES, TURNS, type RoomOptions } from '../game/roomOptions';
import { matchingPreset, ROOM_PRESET_IDS, ROOM_PRESET_LABELS, ROOM_PRESETS, sameRoomOptions } from '../game/rulePresets';
import { describeRules } from '../game/rulesSummary';
import type { TranslationKey } from '../i18n';
import { Select } from '../ui/Select';
import { CheckRow } from '../ui/CheckRow';
import { LabelWithTip } from '../ui/InfoTip';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const TURN_LABELS: Record<RoomOptions['turn'], TranslationKey> = { quiz: 'turnQuiz', all: 'turnAll', single: 'turnSingle', buzzer: 'turnBuzzer' };

type ToggleKey = { [K in keyof RoomOptions]: RoomOptions[K] extends boolean ? K : never }[keyof RoomOptions];
type ToggleSpec = { key: ToggleKey; label: TranslationKey; tip?: TranslationKey };
const PLAYER_TOGGLES: ToggleSpec[] = [
  { key: 'lockJoinAfterStart', label: 'optionLockJoin', tip: 'optionLockJoinHint' },
  { key: 'uniqueNicknames', label: 'optionUniqueNicknames', tip: 'tipUniqueNicknames' },
  { key: 'profanityFilter', label: 'optionProfanityFilter', tip: 'tipProfanityFilter' },
  { key: 'manualApproval', label: 'optionManualApproval', tip: 'optionManualApprovalHint' },
];
const ROUND_TOGGLES: ToggleSpec[] = [
  { key: 'autoEndWhenAllAnswered', label: 'optionAutoEnd', tip: 'optionAutoEndHint' },
  { key: 'lockAnswerAfterFirstChoice', label: 'optionLockAnswer', tip: 'optionLockAnswerHint' },
  { key: 'shuffleQuestions', label: 'optionShuffleQuestions', tip: 'tipShuffleQuestions' },
  { key: 'shuffleAnswers', label: 'optionShuffleAnswers', tip: 'optionShuffleAnswersHint' },
  { key: 'showRoundRanking', label: 'optionShowRanking', tip: 'tipShowRanking' },
];

/** Presets and the collapsible "Advanced" Room rules on the setup screen. */
export function RoomOptionsPanel({ options, onChange, t }: { options: RoomOptions; onChange: (options: RoomOptions) => void; t: Translate }) {
  const id = useId();
  const preset = matchingPreset(options);
  const [saved, setSaved] = useState<SavedPreset[]>(readSavedPresets);
  const [naming, setNaming] = useState<string | null>(null);
  const savedMatch = saved.find((entry) => sameRoomOptions(entry.options, options));
  const toggles = (specs: ToggleSpec[]) => specs.map(({ key, label, tip }) => <CheckRow key={key} checked={options[key]} onChange={(checked) => set(key, checked)} label={t(label)} tip={tip && t(tip)} />);
  const set = <K extends keyof RoomOptions>(key: K, value: RoomOptions[K]) => onChange({ ...options, [key]: value });
  return (
    <div className="room-options">
      <div className="room-presets" role="group" aria-label={t('roomOptionsPresets')}>
        <span className="field-caption">{t('roomOptionsPresets')}</span>
        {ROOM_PRESET_IDS.map((presetId) => (
          <button key={presetId} type="button" className={`chip ${preset === presetId ? 'active' : ''}`} aria-pressed={preset === presetId}
            onClick={() => onChange(ROOM_PRESETS[presetId])}>{t(ROOM_PRESET_LABELS[presetId])}</button>
        ))}
      </div>
      {saved.length > 0 && (
        <div className="room-presets" role="group" aria-label={t('customPresets')}>
          <span className="field-caption">{t('customPresets')}</span>
          {saved.map((entry) => (
            <span key={entry.id} className="saved-preset">
              <button type="button" className={`chip ${savedMatch?.id === entry.id ? 'active' : ''}`} aria-pressed={savedMatch?.id === entry.id} onClick={() => onChange(entry.options)}>{entry.name}</button>
              <button type="button" className="saved-preset-delete" aria-label={t('deleteSavedRules', { name: entry.name })} onClick={() => setSaved(deleteSavedPreset(entry.id, saved))}>×</button>
            </span>
          ))}
        </div>
      )}
      <p className="rules-summary" role="status" data-preset={preset ?? 'custom'}>{describeRules(options, t)}</p>
      {preset === null && !savedMatch && (naming === null
        ? <button type="button" className="text-button save-rules" onClick={() => setNaming('')}>{t('saveRules')}</button>
        : (
          <form className="save-rules-form" onSubmit={(event) => { event.preventDefault(); setSaved(savePreset(naming, options, saved)); setNaming(null); }}>
            <input value={naming} maxLength={PRESET_NAME_MAX_LENGTH} onChange={(event) => setNaming(event.target.value)} placeholder={t('saveRulesName')} aria-label={t('saveRulesName')} autoFocus />
            <button type="submit" className="button button-quiet" disabled={naming.trim() === ''}>{t('saveRulesConfirm')}</button>
          </form>
        ))}
      <details className="room-advanced">
        <summary>{t('advancedOptions')}{preset === null && <small>{t('presetCustom')}</small>}</summary>
        <div className="room-advanced-body">
          <fieldset className="rules-group">
            <legend>{t('rulesGroupPlayers')}</legend>
            <div className="field-label"><LabelWithTip id={`${id}-max`} label={t('maxPlayers')} tip={t('tipMaxPlayers')} />
              <Select labelledBy={`${id}-max`} value={options.maxPlayers} onChange={(value) => set('maxPlayers', value)}
                options={PLAYER_LIMIT_CHOICES.map((count) => ({ value: count as number, label: t('maxPlayersValue', { count }) }))} />
            </div>
            <div className="check-list">{toggles(PLAYER_TOGGLES)}</div>
          </fieldset>
          <fieldset className="rules-group">
            <legend>{t('rulesGroupRound')}</legend>
            <div className="field-label"><LabelWithTip id={`${id}-time`} label={t('timePerQuestion')} tip={t('tipTimePerQuestion')} />
              <Select labelledBy={`${id}-time`} value={options.timeLimitOverride ?? 0} onChange={(value) => set('timeLimitOverride', value === 0 ? null : value)}
                options={[{ value: 0, label: t('timePerQuestionOriginal') }, ...TIME_LIMIT_CHOICES.map((seconds) => ({ value: seconds as number, label: t('timePerQuestionValue', { seconds }) }))]} />
            </div>
            <div className="field-label"><LabelWithTip id={`${id}-turn`} label={t('optionTurn')} tip={t('turnHint')} />
              <Select labelledBy={`${id}-turn`} value={options.turn} onChange={(value) => set('turn', value)}
                options={TURNS.map((turn) => ({ value: turn, label: t(TURN_LABELS[turn]) }))} />
            </div>
            <div className="check-list">
              {options.turn !== 'all' && options.turn !== 'buzzer' && <CheckRow checked={options.nominate} onChange={(checked) => set('nominate', checked)} label={t('optionNominate')} tip={t('tipNominate')} />}
              {toggles(ROUND_TOGGLES)}
            </div>
          </fieldset>
          <fieldset className="rules-group">
            <legend>{t('rulesGroupScoring')}</legend>
            <div className="field-label"><LabelWithTip id={`${id}-lives`} label={t('optionLives')} tip={t('livesHint')} />
              <Select labelledBy={`${id}-lives`} value={options.lives} onChange={(value) => set('lives', value)}
                options={[0, 1, 2, 3, 4, 5].map((count) => ({ value: count, label: count === 0 ? t('livesOff') : String(count) }))} />
            </div>
            {options.turn === 'single' && options.lives > 0 && (
              <div className="field-label"><LabelWithTip id={`${id}-buzzer-from`} label={t('optionBuzzerFrom')} tip={t('buzzerFromHint')} />
                <Select labelledBy={`${id}-buzzer-from`} value={options.buzzerFrom} onChange={(value) => set('buzzerFrom', value)}
                  options={[0, 2, 3, 4, 5].map((count) => ({ value: count, label: count === 0 ? t('buzzerFromNever') : t('buzzerFromValue', { count }) }))} />
              </div>
            )}
            <div className="field-label"><LabelWithTip id={`${id}-penalty`} label={t('optionPenalty')} tip={t('tipPenalty')} />
              <Select labelledBy={`${id}-penalty`} value={options.wrongPenalty} onChange={(value) => set('wrongPenalty', value)}
                options={PENALTY_CHOICES.map((share) => ({ value: share as number, label: share === 0 ? t('penaltyNone') : t('penaltyValue', { percent: Math.round(share * 100) }) }))} />
            </div>
            <div className="field-label"><LabelWithTip id={`${id}-target`} label={t('optionTarget')} tip={t('tipTarget')} />
              <Select labelledBy={`${id}-target`} value={options.targetScore} onChange={(value) => set('targetScore', value)}
                options={TARGET_SCORE_CHOICES.map((points) => ({ value: points as number, label: points === 0 ? t('targetNone') : t('targetValue', { points }) }))} />
            </div>
          </fieldset>
        </div>
      </details>
      <p className="small-note">{t('roomOptionsRemembered')}</p>
    </div>
  );
}
