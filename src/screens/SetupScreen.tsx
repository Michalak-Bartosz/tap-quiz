import { useEffect } from 'react';
import { formatQuestionCount, formatTeamCount } from '../i18n';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { CloseSavedRoomButton, SavedRoomInfo } from '../components/SavedRoomBanner';
import type { AppModel } from '../app/useAppModel';
import { BackLink } from '../ui/BackLink';
import { Icon } from '../ui/Icon';
import { RadioCards } from '../ui/RadioCards';
import { Select } from '../ui/Select';
import { hasTranslations, playableLanguages } from '../domain';
import { languageName } from '../editor/translationText';
import { useErrorToast } from '../ui/notify';
import { RulesPanel } from '../components/rules/RulesPanel';
import { matchingPreset, ROOM_PRESET_LABELS, ROOM_PRESETS } from '../game/rulePresets';
import { LabelWithTip } from '../ui/InfoTip';

export function SetupScreen({ app }: { app: AppModel }) {
  const { beginHostRoom, hostBusy, locale, otherTabActive, peerError, peerErrorMessage, roomOptions, setRoomOptions, savedHostSession, scoringMode, selectedQuiz, setScoringMode, roomLanguage, setRoomLanguage, playerLanguage, setPlayerLanguage, setScreen, setTeamAssignment, setTeamCount, setTeamMode, t, teamAssignment, teamCount, teamMode } = app;
  // A quiz can recommend a set of rules: it is selected when the Host sets up a Room with it (and they can still change it).
  const suggested = selectedQuiz.suggestedRules;
  const roomInProgress = Boolean(savedHostSession);
  // The estimate follows a time per question picked in the rules, not only the quiz's own limits.
  const minutes = Math.ceil(selectedQuiz.questions.reduce((sum, item) => sum + (roomOptions.timeLimitOverride ?? item.timeLimit), 0) / 60);
  // The picked quiz was deleted in another tab: a Room opened now would quietly play a demo instead.
  const quizGone = !roomInProgress && !app.allQuizzes.some((quiz) => quiz.id === app.selectedQuizId);
  useEffect(() => {
    if (quizGone) setScreen('library');
  }, [quizGone]);
  useEffect(() => {
    if (suggested && !roomInProgress) setRoomOptions(ROOM_PRESETS[suggested]);
  }, [selectedQuiz.id, suggested, roomInProgress]);
  useErrorToast('host-start-error', peerError && !savedHostSession ? peerErrorMessage : null);

  // The saved Room keeps the quiz and the rules it was opened with, so there is nothing to choose until it is closed.
  if (savedHostSession) {
    return (
      <main className="page setup-page">
        <BackLink label={t('backToLibrary')} onClick={() => setScreen('library')} />
        <section className="panel setup-saved-room">
          <p className="eyebrow">{t('roomSetup')}</p>
          <h1>{t('savedRoomHeadline')}</h1>
          <p className="lede">{t('savedRoomDescription')}</p>
          <div className="resume-banner"><SavedRoomInfo app={app} /></div>
          <div className="setup-room-actions">
            <button className="button button-primary button-wide" disabled={hostBusy} onClick={() => void beginHostRoom(savedHostSession)}>
              {hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')}
            </button>
            <CloseSavedRoomButton app={app} className="button button-quiet" />
          </div>
        </section>
      </main>
    );
  }
  return (
    <main className="page setup-page">
      <BackLink label={t('backToLibrary')} onClick={() => setScreen('library')} />
      <div className="setup-layout">
        <section className="setup-copy">
          <p className="eyebrow">{t('roomSetup')}</p>
          <h1>{t('setupHeadline')}</h1>
          <p className="lede">{t('setupDescription')}</p>
          <div className="setup-quiz-card"><span className="quiz-art" data-color={quizColorFor(selectedQuiz)}><QuizArtworkIcon icon={quizIconFor(selectedQuiz)} /></span><div><small>{t('selectedQuiz')}</small><strong>{selectedQuiz.title}</strong><span>{formatQuestionCount(selectedQuiz.questions.length, locale)} · {t('aboutMinutes')} {new Intl.NumberFormat(locale).format(minutes)} {t('minutesUnit')}</span></div><button className="text-button" onClick={() => setScreen('library')}>{t('change')}</button></div>
          <div className="setup-steps">
            <h2>{t('setupStepsTitle')}</h2>
            <ol>{(['setupStep1', 'setupStep2', 'setupStep3'] as const).map((key) => <li key={key}>{t(key)}</li>)}</ol>
          </div>
        </section>
        <section className="panel setup-options">
          <div><p className="eyebrow">{t('playMode')}</p><h2>{t('chooseGameMode')}</h2></div>
          <RadioCards label={t('chooseGameMode')} value={teamMode} onChange={setTeamMode} options={[
            { value: false, title: t('soloMode'), hint: t('soloSubtitle'), icon: <Icon name="person" size="1.4em" /> },
            { value: true, title: t('teamMode'), hint: t('teamSubtitle'), icon: <Icon name="group" size="1.4em" /> },
          ]} />
          {teamMode && <div className="field-label"><LabelWithTip id="setup-teams-label" label={t('numberOfTeams')} tip={t('tipNumberOfTeams')} /><Select labelledBy="setup-teams-label" value={teamCount} onChange={setTeamCount} options={[2, 3, 4, 5, 6].map((number) => ({ value: number, label: formatTeamCount(number, locale) }))} /></div>}
          {teamMode && <div className="field-label"><LabelWithTip id="setup-assignment-label" label={t('teamAssignment')} tip={t('tipTeamAssignment')} /><Select labelledBy="setup-assignment-label" value={teamAssignment} onChange={setTeamAssignment} options={[{ value: 'AUTO', label: t('autoBalance') }, { value: 'MANUAL', label: t('manualTeams') }]} /></div>}
          <div className="field-label"><LabelWithTip id="setup-scoring-label" label={t('scoringMode')} tip={t('tipScoringMode')} /><Select labelledBy="setup-scoring-label" value={scoringMode} onChange={setScoringMode} options={[{ value: 'DYNAMIC', label: t('dynamicMode') }, { value: 'FIXED', label: t('fixedMode') }]} /></div>
          {suggested && matchingPreset(roomOptions) === suggested && <p className="small-note suggested-rules-note">{t('suggestedRulesNote', { name: t(ROOM_PRESET_LABELS[suggested]) })}</p>}
          <RulesPanel mode="host" options={roomOptions} onChange={setRoomOptions} t={t} />
          {hasTranslations(selectedQuiz) && <div className="field-label"><LabelWithTip id="setup-language-label" label={t('roomLanguage')} tip={t('tipRoomLanguage')} /><Select labelledBy="setup-language-label" value={roomLanguage} onChange={setRoomLanguage} options={playableLanguages(selectedQuiz).map((language) => ({ value: language, label: languageName(language, locale) }))} /></div>}
          {hasTranslations(selectedQuiz) && <div className="field-label"><LabelWithTip id="setup-player-language-label" label={t('playerLanguageMode')} tip={t('tipPlayerLanguage')} /><Select labelledBy="setup-player-language-label" value={playerLanguage} onChange={setPlayerLanguage} options={[{ value: 'OWN', label: t('playerLanguageOwn') }, { value: 'ROOM', label: t('playerLanguageRoom') }]} /></div>}
          <div className="privacy-note"><span><Icon name="lock" size="1.4em" /></span><p><strong>{t('privacyHeadline')}</strong> {t('privacyDescription')}</p></div>
          <button className="button button-primary button-wide" disabled={hostBusy} onClick={() => void beginHostRoom()}>{hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : peerError ? <>{t('retryHosting')} <Icon name="refresh" /></> : <>{t('createRoom')} <Icon name="arrowForward" /></>}</button>
          <p className="small-note">{t('roomLinkReady')}</p>
        </section>
      </div>
    </main>
  );
}
