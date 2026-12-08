import { formatQuestionCount, formatTeamCount } from '../i18n';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { SavedRoomInfo } from '../components/SavedRoomBanner';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

export function SetupScreen({ app }: { app: AppModel }) {
  const { beginHostRoom, closeSavedHostRoom, hostBusy, isPeerRateLimited, locale, otherTabActive, peerError, peerErrorMessage, savedHostSession, scoringMode, selectedQuiz, setScoringMode, setScreen, setTeamAssignment, setTeamCount, setTeamMode, t, teamAssignment, teamCount, teamMode } = app;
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
          {teamMode && <label className="field-label">{t('numberOfTeams')}<select value={teamCount} onChange={(event) => setTeamCount(Number(event.target.value))}>{[2, 3, 4, 5, 6].map((number) => <option key={number} value={number}>{formatTeamCount(number, locale)}</option>)}</select></label>}
          {teamMode && <label className="field-label">{t('teamAssignment')}<select value={teamAssignment} onChange={(event) => setTeamAssignment(event.target.value === 'MANUAL' ? 'MANUAL' : 'AUTO')}><option value="AUTO">{t('autoBalance')}</option><option value="MANUAL">{t('manualTeams')}</option></select></label>}
          <label className="field-label">{t('scoringMode')}<select value={scoringMode} onChange={(event) => setScoringMode(event.target.value === 'FIXED' ? 'FIXED' : 'DYNAMIC')}><option value="DYNAMIC">{t('dynamicMode')}</option><option value="FIXED">{t('fixedMode')}</option></select></label>
          <div className="privacy-note"><span><Icon name="lock" size="1.4em" /></span><p><strong>{t('privacyHeadline')}</strong> {t('privacyDescription')}</p></div>
          {peerError && !savedHostSession && <p className="form-error" role="alert">{peerErrorMessage}</p>}
          {savedHostSession ? (
            <div className="setup-room-actions">
              <button className="button button-primary button-wide" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom(savedHostSession)}>
                {hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')}
              </button>
              <button className="button button-quiet" disabled={hostBusy} onClick={closeSavedHostRoom}>{t('closeRoom')}</button>
            </div>
          ) : (
            <button className="button button-primary button-wide" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom()}>{hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : peerError ? <>{t('retryHosting')} <span>↻</span></> : <>{t('createRoom')} <Icon name="arrowForward" /></>}</button>
          )}
          <p className="small-note">{t('roomLinkReady')}</p>
        </section>
      </div>
    </main>
  );
}
