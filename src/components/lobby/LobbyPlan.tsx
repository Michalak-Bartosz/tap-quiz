import { useState } from 'react';
import type { AppModel } from '../../app/useAppModel';
import { hasTranslations, resolveQuizLanguage, type Quiz, type RoomSnapshot } from '../../domain';
import { DEFAULT_ROOM_OPTIONS } from '../../game/roomOptions';
import { keepingAccess, matchingPreset, ROOM_PRESET_LABELS, ROOM_PRESETS } from '../../game/rulePresets';
import { describeRules } from '../../game/rulesSummary';
import type { RoomSettings } from '../../host/hostRoomState';
import { formatQuestionCount, formatTeamCount } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { QuizPickerDialog } from './QuizPickerDialog';
import { RoomRulesDialog } from './RoomRulesDialog';

/** What the next game will be: the quiz and the rules, both changeable while the Players stay in the lobby. */
export function LobbyPlan({ app, snapshot, quiz }: { app: AppModel; snapshot: RoomSnapshot; quiz: Quiz }) {
  const { allQuizzes, changeRoomSetup, locale, setNotice, t } = app;
  const [open, setOpen] = useState<'quiz' | 'rules' | null>(null);
  const options = snapshot.options ?? DEFAULT_ROOM_OPTIONS;
  const current: RoomSettings = {
    quiz,
    options,
    teamMode: snapshot.teamMode,
    teamCount: snapshot.teams.length || app.teamCount,
    teamAssignment: snapshot.teamAssignment ?? app.teamAssignment,
    scoringMode: snapshot.scoringMode ?? 'DYNAMIC',
    roomLanguage: resolveQuizLanguage(quiz, snapshot.roomLanguage ?? locale),
    playerLanguage: snapshot.playerLanguage ?? 'OWN',
  };
  // A limit or an approval the Host set for this Room does not turn a ready-made set into the Host's own.
  const preset = matchingPreset(keepingAccess(options, DEFAULT_ROOM_OPTIONS));
  // With no preset the rules are spelled out, unless they say nothing more than "as the quiz's author set them".
  const described = describeRules(options, t);
  const rules = preset ? t(ROOM_PRESET_LABELS[preset]) : described === `${t('sumTurnQuiz')}.` ? null : described;
  const plan = [formatQuestionCount(snapshot.quiz.questions.length, locale), snapshot.teamMode ? formatTeamCount(snapshot.teams.length, locale) : t('soloMode'), rules].filter(Boolean).join(' · ');
  // The Setup screen keeps the same choices: the next Room starts from what this one was last set to.
  const apply = (settings: RoomSettings) => {
    app.setSelectedQuizId(settings.quiz.id);
    app.setTeamMode(settings.teamMode);
    app.setTeamCount(settings.teamCount);
    app.setTeamAssignment(settings.teamAssignment);
    app.setScoringMode(settings.scoringMode);
    app.setRoomOptions(settings.options);
    app.setRoomLanguage(settings.roomLanguage);
    app.setPlayerLanguage(settings.playerLanguage);
    changeRoomSetup(settings);
    setOpen(null);
  };
  const pickQuiz = (picked: Quiz) => {
    if (picked.id === snapshot.quiz.id) { setOpen(null); return; }
    const suggested = picked.suggestedRules;
    // A quiz without translations gave the Host no language to choose: the next one follows the language of the app.
    apply({ ...current, quiz: picked, roomLanguage: hasTranslations(quiz) ? current.roomLanguage : locale, ...(suggested ? { options: keepingAccess(ROOM_PRESETS[suggested], current.options) } : {}) });
    setNotice(suggested ? t('quizChangedWithRules', { title: picked.title, name: t(ROOM_PRESET_LABELS[suggested]) }) : t('quizChanged', { title: picked.title }), 'success');
  };
  return (
    <div className="lobby-plan" role="group" aria-label={t('nextGame')}>
      <div className="lobby-plan-text">
        <strong title={snapshot.quiz.title}>{snapshot.quiz.title}</strong>
        <small title={plan}>{plan}</small>
      </div>
      <div className="lobby-plan-actions">
        <button type="button" className="button button-quiet" onClick={() => setOpen('quiz')}><Icon name="list" /> {t('changeQuiz')}</button>
        <button type="button" className="button button-quiet" onClick={() => setOpen('rules')}><Icon name="tune" /> {t('changeRules')}</button>
      </div>
      {open === 'quiz' && <QuizPickerDialog quizzes={allQuizzes} currentId={snapshot.quiz.id} onPick={pickQuiz} onDismiss={() => setOpen(null)} locale={locale} t={t} />}
      {open === 'rules' && <RoomRulesDialog initial={current} quiz={quiz} onApply={(value) => apply({ ...value, quiz })} onDismiss={() => setOpen(null)} locale={locale} t={t} />}
    </div>
  );
}
