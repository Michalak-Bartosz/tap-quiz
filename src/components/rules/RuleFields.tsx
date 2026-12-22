import { useId } from 'react';
import { PENALTY_CHOICES, PLAYER_LIMIT_CHOICES, TARGET_SCORE_CHOICES, TIME_LIMIT_CHOICES, TURNS, type RoomOptions } from '../../game/roomOptions';
import type { RulesMode } from '../../game/ruleScope';
import type { TranslationKey } from '../../i18n';
import { CheckRow } from '../../ui/CheckRow';
import { LabelWithTip } from '../../ui/InfoTip';
import { Select } from '../../ui/Select';
import type { RulesTranslate } from './types';

const TURN_LABELS: Record<RoomOptions['turn'], TranslationKey> = { quiz: 'turnQuiz', all: 'turnAll', single: 'turnSingle', buzzer: 'turnBuzzer' };

type ToggleKey = { [K in keyof RoomOptions]: RoomOptions[K] extends boolean ? K : never }[keyof RoomOptions];
type ToggleSpec = { key: ToggleKey; label: TranslationKey; tip?: TranslationKey };
const PLAYER_TOGGLES: ToggleSpec[] = [
  { key: 'lockJoinAfterStart', label: 'optionLockJoin', tip: 'optionLockJoinHint' },
  { key: 'uniqueNicknames', label: 'optionUniqueNicknames', tip: 'tipUniqueNicknames' },
  { key: 'profanityFilter', label: 'optionProfanityFilter', tip: 'tipProfanityFilter' },
  { key: 'manualApproval', label: 'optionManualApproval', tip: 'optionManualApprovalHint' },
  { key: 'reactions', label: 'optionReactions', tip: 'optionReactionsHint' },
];
const HOST_ROUND_TOGGLES: ToggleSpec[] = [
  { key: 'getReady', label: 'optionGetReady', tip: 'optionGetReadyHint' },
  { key: 'autoEndWhenAllAnswered', label: 'optionAutoEnd', tip: 'optionAutoEndHint' },
  { key: 'lockAnswerAfterFirstChoice', label: 'optionLockAnswer', tip: 'optionLockAnswerHint' },
];
const ORDER_TOGGLES: ToggleSpec[] = [
  { key: 'shuffleQuestions', label: 'optionShuffleQuestions', tip: 'tipShuffleQuestions' },
  { key: 'shuffleAnswers', label: 'optionShuffleAnswers', tip: 'optionShuffleAnswersHint' },
];
const RANKING_TOGGLE: ToggleSpec = { key: 'showRoundRanking', label: 'optionShowRanking', tip: 'tipShowRanking' };

const LIVES_CHOICES = [0, 1, 2, 3, 4, 5];
const BUZZER_FROM_CHOICES = [0, 2, 3, 4, 5];

/**
 * The rule groups (Players, Questions, Points and lives) of one mode. A Host sees every rule; practice shows only the ones
 * that mean something alone, and its countdown switch. The same label is used for the same rule in both, and a hint is
 * written per mode only where the rule works differently (lives, penalty, target).
 */
export function RuleFields({ mode, options, timed, onChange, t }: {
  mode: RulesMode; options: RoomOptions; timed: boolean;
  onChange: (options: RoomOptions, timed?: boolean) => void; t: RulesTranslate;
}) {
  const id = useId();
  const solo = mode === 'solo';
  const set = <K extends keyof RoomOptions>(key: K, value: RoomOptions[K]) => onChange({ ...options, [key]: value });
  const toggles = (specs: ToggleSpec[]) => specs.map(({ key, label, tip }) => <CheckRow key={key} checked={options[key]} onChange={(checked) => set(key, checked)} label={t(label)} tip={tip && t(tip)} />);
  const hint = (host: TranslationKey, alone: TranslationKey) => t(solo ? alone : host);
  const timeLimitShown = !solo || timed;
  const penaltyChoices = PENALTY_CHOICES.map((share) => ({ value: share as number, label: share === 0 ? t('penaltyNone') : t('penaltyValue', { percent: Math.round(share * 100) }) }));
  return (
    <>
      {!solo && (
        <fieldset className="rules-group">
          <legend>{t('rulesGroupPlayers')}</legend>
          <div className="field-label"><LabelWithTip id={`${id}-max`} label={t('maxPlayers')} tip={t('tipMaxPlayers')} />
            <Select labelledBy={`${id}-max`} value={options.maxPlayers} onChange={(value) => set('maxPlayers', value)}
              options={PLAYER_LIMIT_CHOICES.map((count) => ({ value: count as number, label: t('maxPlayersValue', { count }) }))} />
          </div>
          <div className="check-list">{toggles(PLAYER_TOGGLES)}</div>
        </fieldset>
      )}
      <fieldset className="rules-group">
        <legend>{t('rulesGroupRound')}</legend>
        {timeLimitShown && (
          <div className="field-label"><LabelWithTip id={`${id}-time`} label={t('timePerQuestion')} tip={t('tipTimePerQuestion')} />
            <Select labelledBy={`${id}-time`} value={options.timeLimitOverride ?? 0} onChange={(value) => set('timeLimitOverride', value === 0 ? null : value)}
              options={[{ value: 0, label: t('timePerQuestionOriginal') }, ...TIME_LIMIT_CHOICES.map((seconds) => ({ value: seconds as number, label: t('timePerQuestionValue', { seconds }) }))]} />
          </div>
        )}
        {!solo && (
          <div className="field-label"><LabelWithTip id={`${id}-turn`} label={t('optionTurn')} tip={t('turnHint')} />
            <Select labelledBy={`${id}-turn`} value={options.turn} onChange={(value) => set('turn', value)}
              options={TURNS.map((turn) => ({ value: turn, label: t(TURN_LABELS[turn]) }))} />
          </div>
        )}
        <div className="check-list">
          {!solo && options.turn !== 'all' && options.turn !== 'buzzer' && <CheckRow checked={options.nominate} onChange={(checked) => set('nominate', checked)} label={t('optionNominate')} tip={t('tipNominate')} />}
          {!solo && toggles(HOST_ROUND_TOGGLES)}
          {toggles(ORDER_TOGGLES)}
          {!solo && toggles([RANKING_TOGGLE])}
          {solo && <CheckRow checked={timed} onChange={(checked) => onChange(options, checked)} label={t('practiceTimed')} tip={t('practiceTimedHint')} />}
        </div>
      </fieldset>
      <fieldset className="rules-group">
        <legend>{t('rulesGroupScoring')}</legend>
        <div className="field-label"><LabelWithTip id={`${id}-lives`} label={solo ? t('practiceLives') : t('optionLives')} tip={hint('livesHint', 'practiceLivesHint')} />
          <Select labelledBy={`${id}-lives`} value={options.lives} onChange={(value) => set('lives', value)}
            options={LIVES_CHOICES.map((count) => ({ value: count, label: count === 0 ? t('livesOff') : String(count) }))} />
        </div>
        {!solo && options.turn === 'single' && options.lives > 0 && (
          <div className="field-label"><LabelWithTip id={`${id}-buzzer-from`} label={t('optionBuzzerFrom')} tip={t('buzzerFromHint')} />
            <Select labelledBy={`${id}-buzzer-from`} value={options.buzzerFrom} onChange={(value) => set('buzzerFrom', value)}
              options={BUZZER_FROM_CHOICES.map((count) => ({ value: count, label: count === 0 ? t('buzzerFromNever') : t('buzzerFromValue', { count }) }))} />
          </div>
        )}
        {!solo && options.turn !== 'all' && (
          <div className="field-label"><LabelWithTip id={`${id}-buzzer-penalty`} label={t('optionBuzzerPenalty')} tip={t('tipBuzzerPenalty')} />
            <Select labelledBy={`${id}-buzzer-penalty`} value={options.buzzerPenalty} onChange={(value) => set('buzzerPenalty', value)} options={penaltyChoices} />
          </div>
        )}
        <div className="field-label"><LabelWithTip id={`${id}-penalty`} label={t('optionPenalty')} tip={hint('tipPenalty', 'practicePenaltyHint')} />
          <Select labelledBy={`${id}-penalty`} value={options.wrongPenalty} onChange={(value) => set('wrongPenalty', value)} options={penaltyChoices} />
        </div>
        <div className="field-label"><LabelWithTip id={`${id}-target`} label={t('optionTarget')} tip={hint('tipTarget', 'practiceTargetHint')} />
          <Select labelledBy={`${id}-target`} value={options.targetScore} onChange={(value) => set('targetScore', value)}
            options={TARGET_SCORE_CHOICES.map((points) => ({ value: points as number, label: points === 0 ? t('targetNone') : t('targetValue', { points }) }))} />
        </div>
      </fieldset>
    </>
  );
}
