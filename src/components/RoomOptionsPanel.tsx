import { useId, useState } from 'react';
import { deleteSavedPreset, PRESET_NAME_MAX_LENGTH, readSavedPresets, savePreset, type SavedPreset } from '../app/customPresets';
import { PENALTY_CHOICES, PLAYER_LIMIT_CHOICES, TARGET_SCORE_CHOICES, TIME_LIMIT_CHOICES, TURNS, type RoomOptions } from '../roomOptions';
import { matchingPreset, ROOM_PRESET_IDS, ROOM_PRESET_LABELS, ROOM_PRESETS, sameRoomOptions } from '../rulePresets';
import { describeRules } from '../rulesSummary';
import type { TranslationKey } from '../i18n';
import { Select } from '../ui/Select';
import { CheckRow } from '../ui/CheckRow';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

const TURN_LABELS: Record<RoomOptions['turn'], TranslationKey> = { quiz: 'turnQuiz', all: 'turnAll', single: 'turnSingle', buzzer: 'turnBuzzer' };

type ToggleKey = { [K in keyof RoomOptions]: RoomOptions[K] extends boolean ? K : never }[keyof RoomOptions];
type ToggleSpec = { key: ToggleKey; label: TranslationKey; hint?: TranslationKey };
const PLAYER_TOGGLES: ToggleSpec[] = [
  { key: 'lockJoinAfterStart', label: 'optionLockJoin', hint: 'optionLockJoinHint' },
  { key: 'uniqueNicknames', label: 'optionUniqueNicknames' },
  { key: 'profanityFilter', label: 'optionProfanityFilter' },
  { key: 'manualApproval', label: 'optionManualApproval', hint: 'optionManualApprovalHint' },
];
const ROUND_TOGGLES: ToggleSpec[] = [
  { key: 'autoEndWhenAllAnswered', label: 'optionAutoEnd', hint: 'optionAutoEndHint' },
  { key: 'lockAnswerAfterFirstChoice', label: 'optionLockAnswer', hint: 'optionLockAnswerHint' },
  { key: 'shuffleQuestions', label: 'optionShuffleQuestions' },
  { key: 'shuffleAnswers', label: 'optionShuffleAnswers', hint: 'optionShuffleAnswersHint' },
  { key: 'showRoundRanking', label: 'optionShowRanking' },
];

/** Presets and the collapsible "Advanced" Room rules on the setup screen. */
export function RoomOptionsPanel({ options, onChange, t }: { options: RoomOptions; onChange: (options: RoomOptions) => void; t: Translate }) {
  const id = useId();
  const preset = matchingPreset(options);
  const [saved, setSaved] = useState<SavedPreset[]>(readSavedPresets);
  const [naming, setNaming] = useState<string | null>(null);
  const savedMatch = saved.find((entry) => sameRoomOptions(entry.options, options));
  const toggles = (specs: ToggleSpec[]) => specs.map(({ key, label, hint }) => <CheckRow key={key} checked={options[key]} onChange={(checked) => set(key, checked)} label={t(label)} hint={hint && t(hint)} />);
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
            <div className="field-label"><span id={`${id}-max`}>{t('maxPlayers')}</span>
              <Select labelledBy={`${id}-max`} value={options.maxPlayers} onChange={(value) => set('maxPlayers', value)}
                options={PLAYER_LIMIT_CHOICES.map((count) => ({ value: count as number, label: t('maxPlayersValue', { count }) }))} />
            </div>
            <div className="check-list">{toggles(PLAYER_TOGGLES)}</div>
          </fieldset>
          <fieldset className="rules-group">
            <legend>{t('rulesGroupRound')}</legend>
            <div className="field-label"><span id={`${id}-time`}>{t('timePerQuestion')}</span>
              <Select labelledBy={`${id}-time`} value={options.timeLimitOverride ?? 0} onChange={(value) => set('timeLimitOverride', value === 0 ? null : value)}
                options={[{ value: 0, label: t('timePerQuestionOriginal') }, ...TIME_LIMIT_CHOICES.map((seconds) => ({ value: seconds as number, label: t('timePerQuestionValue', { seconds }) }))]} />
            </div>
            <div className="field-label"><span id={`${id}-turn`}>{t('optionTurn')}</span>
              <Select labelledBy={`${id}-turn`} value={options.turn} onChange={(value) => set('turn', value)}
                options={TURNS.map((turn) => ({ value: turn, label: t(TURN_LABELS[turn]) }))} />
              {options.turn !== 'quiz' && <small>{t('turnHint')}</small>}
            </div>
            <div className="check-list">
              {options.turn !== 'all' && options.turn !== 'buzzer' && <CheckRow checked={options.nominate} onChange={(checked) => set('nominate', checked)} label={t('optionNominate')} />}
              {toggles(ROUND_TOGGLES)}
            </div>
          </fieldset>
          <fieldset className="rules-group">
            <legend>{t('rulesGroupScoring')}</legend>
            <div className="field-label"><span id={`${id}-lives`}>{t('optionLives')}</span>
              <Select labelledBy={`${id}-lives`} value={options.lives} onChange={(value) => set('lives', value)}
                options={[0, 1, 2, 3, 4, 5].map((count) => ({ value: count, label: count === 0 ? t('livesOff') : String(count) }))} />
              {options.lives > 0 && <small>{t('livesHint')}</small>}
            </div>
            {options.turn === 'single' && options.lives > 0 && (
              <div className="field-label"><span id={`${id}-buzzer-from`}>{t('optionBuzzerFrom')}</span>
                <Select labelledBy={`${id}-buzzer-from`} value={options.buzzerFrom} onChange={(value) => set('buzzerFrom', value)}
                  options={[0, 2, 3, 4, 5].map((count) => ({ value: count, label: count === 0 ? t('buzzerFromNever') : t('buzzerFromValue', { count }) }))} />
                <small>{t('buzzerFromHint')}</small>
              </div>
            )}
            <div className="field-label"><span id={`${id}-penalty`}>{t('optionPenalty')}</span>
              <Select labelledBy={`${id}-penalty`} value={options.wrongPenalty} onChange={(value) => set('wrongPenalty', value)}
                options={PENALTY_CHOICES.map((share) => ({ value: share as number, label: share === 0 ? t('penaltyNone') : t('penaltyValue', { percent: Math.round(share * 100) }) }))} />
            </div>
            <div className="field-label"><span id={`${id}-target`}>{t('optionTarget')}</span>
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
