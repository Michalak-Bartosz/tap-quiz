import type { RoomOptions } from '../../game/roomOptions';
import { matchingPresetIn, type RulesMode } from '../../game/ruleScope';
import { describeRules } from '../../game/rulesSummary';
import { describePracticeRules } from '../../practice/practiceFormat';
import { practiceRulesOf } from '../../practice/practiceRules';
import { RuleFields } from './RuleFields';
import { RulePresets } from './RulePresets';
import type { RulesTranslate } from './types';

/**
 * The rules of a game in one place for the Host's Setup and for Practice: presets, saved sets, a one-line summary and the
 * collapsible "Advanced" groups. `timed` is only passed in solo mode, where the run can also be played without a countdown.
 * `onChange` receives the whole new set of rules (and the new countdown choice in solo mode).
 */
export function RulesPanel({ mode, options, timed = true, onChange, t, defaultOpen = false }: {
  mode: RulesMode; options: RoomOptions; timed?: boolean;
  onChange: (options: RoomOptions, timed?: boolean) => void; t: RulesTranslate;
  /** Opens the "Advanced" groups at the start (practice has little else on its page). */
  defaultOpen?: boolean;
}) {
  const preset = matchingPresetIn(mode, options, timed);
  const summary = mode === 'solo' ? describePracticeRules(practiceRulesOf(options, timed), t) : describeRules(options, t);
  return (
    <div className="room-options">
      <RulePresets mode={mode} options={options} timed={timed} summary={summary} onChange={onChange} t={t} />
      <details className="room-advanced" open={defaultOpen || undefined}>
        <summary className="disclosure">{t('advancedOptions')}{preset === null && <small>{t('presetCustom')}</small>}</summary>
        <div className="room-advanced-body">
          <RuleFields mode={mode} options={options} timed={timed} onChange={onChange} t={t} />
        </div>
      </details>
      <p className="small-note">{t('roomOptionsRemembered')}</p>
    </div>
  );
}
