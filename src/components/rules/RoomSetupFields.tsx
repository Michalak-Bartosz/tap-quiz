import { hasTranslations, playableLanguages, type Quiz } from '../../domain';
import { languageName } from '../../editor/translationText';
import { matchingPreset, ROOM_PRESET_LABELS } from '../../game/rulePresets';
import type { RoomSettings } from '../../host/hostRoomState';
import { formatTeamCount, type Locale } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { LabelWithTip } from '../../ui/InfoTip';
import { RadioCards } from '../../ui/RadioCards';
import { Select } from '../../ui/Select';
import { RulesPanel } from './RulesPanel';
import type { RulesTranslate } from './types';

export type RoomSetupValue = Omit<RoomSettings, 'quiz'>;

/** Everything a Room is set up with besides its quiz: on the Setup screen and in the lobby's rules dialog. */
export function RoomSetupFields({ value, onChange, quiz, locale, t }: {
  value: RoomSetupValue; onChange: (patch: Partial<RoomSetupValue>) => void; quiz: Quiz; locale: Locale; t: RulesTranslate;
}) {
  const { teamMode, teamCount, teamAssignment, scoringMode, options, roomLanguage, playerLanguage } = value;
  const suggested = quiz.suggestedRules;
  return (
    <>
      <RadioCards label={t('chooseGameMode')} value={teamMode} onChange={(next) => onChange({ teamMode: next })} options={[
        { value: false, title: t('soloMode'), hint: t('soloSubtitle'), icon: <Icon name="person" size="1.4em" /> },
        { value: true, title: t('teamMode'), hint: t('teamSubtitle'), icon: <Icon name="group" size="1.4em" /> },
      ]} />
      {teamMode && <div className="field-label"><LabelWithTip id="setup-teams-label" label={t('numberOfTeams')} tip={t('tipNumberOfTeams')} /><Select labelledBy="setup-teams-label" value={teamCount} onChange={(next) => onChange({ teamCount: next })} options={[2, 3, 4, 5, 6].map((number) => ({ value: number, label: formatTeamCount(number, locale) }))} /></div>}
      {teamMode && <div className="field-label"><LabelWithTip id="setup-assignment-label" label={t('teamAssignment')} tip={t('tipTeamAssignment')} /><Select labelledBy="setup-assignment-label" value={teamAssignment} onChange={(next) => onChange({ teamAssignment: next })} options={[{ value: 'AUTO', label: t('autoBalance') }, { value: 'MANUAL', label: t('manualTeams') }]} /></div>}
      <div className="field-label"><LabelWithTip id="setup-scoring-label" label={t('scoringMode')} tip={t('tipScoringMode')} /><Select labelledBy="setup-scoring-label" value={scoringMode} onChange={(next) => onChange({ scoringMode: next })} options={[{ value: 'DYNAMIC', label: t('dynamicMode') }, { value: 'FIXED', label: t('fixedMode') }]} /></div>
      {suggested && matchingPreset(options) === suggested && <p className="small-note suggested-rules-note">{t('suggestedRulesNote', { name: t(ROOM_PRESET_LABELS[suggested]) })}</p>}
      <RulesPanel mode="host" options={options} onChange={(next) => onChange({ options: next })} t={t} />
      {hasTranslations(quiz) && <div className="field-label"><LabelWithTip id="setup-language-label" label={t('roomLanguage')} tip={t('tipRoomLanguage')} /><Select labelledBy="setup-language-label" value={roomLanguage} onChange={(next) => onChange({ roomLanguage: next })} options={playableLanguages(quiz).map((language) => ({ value: language, label: languageName(language, locale) }))} /></div>}
      {hasTranslations(quiz) && <div className="field-label"><LabelWithTip id="setup-player-language-label" label={t('playerLanguageMode')} tip={t('tipPlayerLanguage')} /><Select labelledBy="setup-player-language-label" value={playerLanguage} onChange={(next) => onChange({ playerLanguage: next })} options={[{ value: 'OWN', label: t('playerLanguageOwn') }, { value: 'ROOM', label: t('playerLanguageRoom') }]} /></div>}
    </>
  );
}
