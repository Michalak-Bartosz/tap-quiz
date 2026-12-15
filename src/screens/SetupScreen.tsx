import { useEffect } from 'react';
import { formatQuestionCount, formatTeamCount } from '../i18n';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { SavedRoomInfo } from '../components/SavedRoomBanner';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';
import { Select } from '../ui/Select';
import { hasTranslations, playableLanguages } from '../domain';
import { languageName } from '../editor/translationText';
import { useErrorToast } from '../ui/notify';
import { RoomOptionsPanel } from '../components/RoomOptionsPanel';
import { matchingPreset, ROOM_PRESET_LABELS, ROOM_PRESETS } from '../rulePresets';

export function SetupScreen({ app }: { app: AppModel }) {
  const { beginHostRoom, closeSavedHostRoom, hostBusy, locale, otherTabActive, peerError, peerErrorMessage, roomOptions, setRoomOptions, savedHostSession, scoringMode, selectedQuiz, setScoringMode, roomLanguage, setRoomLanguage, playerLanguage, setPlayerLanguage, setScreen, setTeamAssignment, setTeamCount, setTeamMode, t, teamAssignment, teamCount, teamMode } = app;
  // A quiz can recommend a set of rules: it is selected when the Host sets up a Room with it (and they can still change it).
  const suggested = selectedQuiz.suggestedRules;
  useEffect(() => {
    if (suggested && !savedHostSession) setRoomOptions(ROOM_PRESETS[suggested]);
  }, [selectedQuiz.id, suggested]);
  useErrorToast('host-start-error', peerError && !savedHostSession ? peerErrorMessage : null);
  return (
    <main className="page setup-page">
      <button className="back-link" onClick={() => setScreen('library')}><Icon name="arrowBack" /> {t('backToLibrary')}</button>
      {savedHostSession && <div className="resume-banner"><SavedRoomInfo app={app} /></div>}
      <div className="setup-layout">
        <section className="setup-copy">
          <p className="eyebrow">{t('roomSetup')}</p>
          <h1>{t('setupHeadline')}</h1>
          <p className="lede">{t('setupDescription')}</p>
          <div className="setup-quiz-card"><span className="quiz-art" data-color={quizColorFor(selectedQuiz)}><QuizArtworkIcon icon={quizIconFor(selectedQuiz)} /></span><div><small>{t('selectedQuiz')}</small><strong>{selectedQuiz.title}</strong><span>{formatQuestionCount(selectedQuiz.questions.length, locale)} · {t('aboutMinutes')} {new Intl.NumberFormat(locale).format(Math.ceil(selectedQuiz.questions.reduce((sum, item) => sum + item.timeLimit, 0) / 60))} {t('minutesUnit')}</span></div><button className="text-button" onClick={() => setScreen('library')}>{t('change')}</button></div>
        </section>
        <section className="panel setup-options">
          <div><p className="eyebrow">{t('playMode')}</p><h2>{t('chooseGameMode')}</h2></div>
          <button className={`mode-option ${!teamMode ? 'active' : ''}`} onClick={() => setTeamMode(false)}><span className="mode-icon" aria-hidden="true"><Icon name="person" size="1.4em" /></span><span><strong>{t('soloMode')}</strong><small>{t('soloSubtitle')}</small></span><i>{!teamMode ? '●' : '○'}</i></button>
          <button className={`mode-option ${teamMode ? 'active' : ''}`} onClick={() => setTeamMode(true)}><span className="mode-icon teams" aria-hidden="true"><Icon name="group" size="1.4em" /></span><span><strong>{t('teamMode')}</strong><small>{t('teamSubtitle')}</small></span><i>{teamMode ? '●' : '○'}</i></button>
          {teamMode && <div className="field-label"><span id="setup-teams-label">{t('numberOfTeams')}</span><Select labelledBy="setup-teams-label" value={teamCount} onChange={setTeamCount} options={[2, 3, 4, 5, 6].map((number) => ({ value: number, label: formatTeamCount(number, locale) }))} /></div>}
          {teamMode && <div className="field-label"><span id="setup-assignment-label">{t('teamAssignment')}</span><Select labelledBy="setup-assignment-label" value={teamAssignment} onChange={setTeamAssignment} options={[{ value: 'AUTO', label: t('autoBalance') }, { value: 'MANUAL', label: t('manualTeams') }]} /></div>}
          <div className="field-label"><span id="setup-scoring-label">{t('scoringMode')}</span><Select labelledBy="setup-scoring-label" value={scoringMode} onChange={setScoringMode} options={[{ value: 'DYNAMIC', label: t('dynamicMode') }, { value: 'FIXED', label: t('fixedMode') }]} /></div>
          {suggested && !savedHostSession && matchingPreset(roomOptions) === suggested && <p className="small-note suggested-rules-note">{t('suggestedRulesNote', { name: t(ROOM_PRESET_LABELS[suggested]) })}</p>}
          {!savedHostSession && <RoomOptionsPanel options={roomOptions} onChange={setRoomOptions} t={t} />}
          {hasTranslations(selectedQuiz) && <div className="field-label"><span id="setup-language-label">{t('roomLanguage')}</span><Select labelledBy="setup-language-label" value={roomLanguage} onChange={setRoomLanguage} options={playableLanguages(selectedQuiz).map((language) => ({ value: language, label: languageName(language, locale) }))} /></div>}
          {hasTranslations(selectedQuiz) && <div className="field-label"><span id="setup-player-language-label">{t('playerLanguageMode')}</span><Select labelledBy="setup-player-language-label" value={playerLanguage} onChange={setPlayerLanguage} options={[{ value: 'OWN', label: t('playerLanguageOwn') }, { value: 'ROOM', label: t('playerLanguageRoom') }]} /></div>}
          <div className="privacy-note"><span><Icon name="lock" size="1.4em" /></span><p><strong>{t('privacyHeadline')}</strong> {t('privacyDescription')}</p></div>
          {savedHostSession ? (
            <div className="setup-room-actions">
              <button className="button button-primary button-wide" disabled={hostBusy} onClick={() => void beginHostRoom(savedHostSession)}>
                {hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')}
              </button>
              <button className="button button-quiet" disabled={hostBusy} onClick={closeSavedHostRoom}>{t('closeRoom')}</button>
            </div>
          ) : (
            <button className="button button-primary button-wide" disabled={hostBusy} onClick={() => void beginHostRoom()}>{hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : peerError ? <>{t('retryHosting')} <Icon name="refresh" /></> : <>{t('createRoom')} <Icon name="arrowForward" /></>}</button>
          )}
          <p className="small-note">{t('roomLinkReady')}</p>
        </section>
      </div>
    </main>
  );
}
