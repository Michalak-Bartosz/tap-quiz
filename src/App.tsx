import { type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { formatPlayerCount, formatQuestionCount, formatRateLimitDuration, formatTeamCount, type TranslationKey } from './i18n';
import { QUIZ_COLOR_IDS, QUIZ_ICON_IDS, demoQuiz, demoQuizTwo, newQuestion, type PlayerRoomSnapshot } from './domain';
import { saveUploadedMedia } from './media';
import { OPTION_SYMBOLS, OPTION_CLASSES, QUIZ_ICON_LABELS, QUIZ_COLOR_LABELS } from './app/constants';
import { quizIconFor, quizColorFor } from './app/quizVisuals';
import { readSavedPlayer, persistPlayerSnapshot } from './app/storage';
import { clearRoomAccessFromUrl } from './app/roomUrl';
import { QuizArtworkIcon } from './components/QuizArtworkIcon';
import { QuestionEditor } from './components/QuestionEditor';
import { HostQuestionPanel } from './components/HostQuestionPanel';
import { TeamSelector } from './components/TeamSelector';
import { LanguageToggle } from './components/LanguageToggle';
import { Podium } from './components/Podium';
import { useAppModel } from './app/useAppModel';

function App() {
  const {
    advanceHost,
    allQuizzes,
    balanceTeams,
    beginHostRoom,
    canStartAfterPreload,
    changePlayerTeam,
    closeSavedHostRoom,
    confirmDiscard,
    connectPlayer,
    connectedPlayersCount,
    copyRoomCode,
    copyRoomLink,
    copyState,
    countdown,
    currentQuestion,
    customQuizzes,
    editQuiz,
    editingQuiz,
    editingQuizColor,
    editingQuizIcon,
    editorError,
    editorIssues,
    editorLiveIssueCount,
    endAudioClip,
    endHostRoom,
    exportQuiz,
    exportQuizWithMedia,
    finishRound,
    hapticsEnabled,
    hostBusy,
    hostRef,
    hostRuntime,
    importQuiz,
    isPeerRateLimited,
    joinError,
    joinErrorMessage,
    joinInfo,
    joinRoomId,
    joinTeamCounts,
    joinTeams,
    kickPlayer,
    leaveEditor,
    leaveRoom,
    locale,
    markAudioClipStarted,
    mediaPreload,
    mediaPreloadKey,
    mediaPreloadQuestions,
    missingMediaQuestions,
    movePlayerToTeam,
    nickname,
    notice,
    orderedPlayers,
    otherTabActive,
    peerError,
    peerErrorMessage,
    peerRateLimitRemainingSeconds,
    peerStatus,
    peerStatusKey,
    player,
    playerBusy,
    playerConnectionState,
    playerConnectionStatusKey,
    playerError,
    playerErrorMessage,
    playerTeam,
    reconnectAttemptsRef,
    removeQuizEntry,
    retryHosting,
    retryPlayerConnectionManually,
    roomCodeCopyState,
    roomCodeInput,
    roomId,
    roomUrl,
    saveEditedQuiz,
    savedHostSession,
    savedPlayerAtStart,
    scoringMode,
    screen,
    secureRoomCode,
    selectedOption,
    selectedQuiz,
    selectedQuizId,
    selectedTeamId,
    setConfirmDiscard,
    setEditingQuiz,
    setEditorError,
    setEditorIssues,
    setHapticsEnabled,
    setJoinError,
    setLocale,
    setMediaPreload,
    setNickname,
    setNotice,
    setRoomCodeInput,
    setScoringMode,
    setScreen,
    setSelectedQuizId,
    setSelectedTeamId,
    setShowIndividualStandings,
    setShowRoomCodeInput,
    setSnapshot,
    setTeamAssignment,
    setTeamCount,
    setTeamMode,
    setTheme,
    showIndividualStandings,
    showRoomCodeInput,
    snapshot,
    startQuestion,
    submitAnswer,
    submitJoin,
    t,
    teamAssignment,
    teamChangeBusy,
    teamChangeError,
    teamChangeErrorMessage,
    teamCount,
    teamMode,
    theme,
    uploadPendingMediaFiles
  } = useAppModel();

  const isPlayerScreen = screen === 'join' || screen === 'playerLobby' ||
    screen === 'answering' || screen === 'playerResult' || screen === 'playerPodium';
  const minimumTeamSize = joinTeams.length
    ? Math.min(...joinTeams.map((team) => joinTeamCounts[team.id] ?? 0))
    : 0;
  const savedRoomInfo = savedHostSession && (
    <>
      <div className="resume-room-info"><span>↻</span><div><strong>{t('roomInProgress')}</strong><small>{savedHostSession.snapshot.quiz.title} · {formatPlayerCount(savedHostSession.snapshot.players.length, locale)}</small></div></div>
      {otherTabActive && <small className="resume-error" role="status">{t('passiveHostTab')}</small>}
      {peerError && <small className="resume-error" role="alert">{peerErrorMessage}</small>}
    </>
  );
  const savedRoomBanner = savedHostSession && (
    <div className="resume-banner">
      {savedRoomInfo}
      <div className="resume-actions">
        <button className="button button-primary" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom(savedHostSession)}>
          {hostBusy ? (locale === 'pl' ? 'Ponowne łączenie…' : 'Reconnecting…') : `${t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')} →`}
        </button>
        <button className="text-button danger" disabled={hostBusy} onClick={closeSavedHostRoom}>{t('closeRoom')}</button>
      </div>
    </div>
  );

  return (
    <div className={`app-shell ${isPlayerScreen ? 'player-shell' : ''} ${screen === 'playerLobby' ? 'player-lobby-shell' : ''}`}>
      <header className="topbar">
        <button className="brand" onClick={() => {
          if (!hostRuntime && (!isPlayerScreen || screen === 'join')) setScreen(joinRoomId ? 'join' : 'library');
        }} aria-label={t('tapquizHome')}>
          <span className="brand-mark">T</span>
          <span><strong>TapQuiz</strong><small>{t('playTogether')}</small></span>
        </button>
        <div className="topbar-actions">
          <LanguageToggle locale={locale} label={t('language')} onChange={setLocale} />
          <button className="theme-toggle haptics-toggle" aria-pressed={hapticsEnabled} aria-label={t('haptics')}
            onClick={() => setHapticsEnabled((enabled) => !enabled)}>⌁ <span>{t('haptics')}</span></button>
          <button className="theme-toggle" aria-pressed={theme === 'dark'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={t(theme === 'light' ? 'switchToDark' : 'switchToLight')}>
            {theme === 'light' ? '☾' : '☀'} <span>{theme === 'light' ? t('dark') : t('light')}</span>
          </button>
        </div>
      </header>

      {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')} aria-label={t('dismiss')}>×</button></div>}
      {isPeerRateLimited && peerRateLimitRemainingSeconds > 0 && (
        <div className="peer-rate-limit-banner" role="status" aria-live="off">
          <span aria-hidden="true">⏱</span>
          <div>
            <strong>{t('peerRateLimitTitle')}</strong>
            <p>{t('peerRateLimitMessage', {
              time: formatRateLimitDuration(peerRateLimitRemainingSeconds, locale),
            })}</p>
          </div>
        </div>
      )}

      {screen === 'library' && (
        <main className="page library-page">
          {savedRoomBanner}
          <div className="welcome-row">
            <div>
              <p className="eyebrow">{t('heroEyebrow')}</p>
              <h1>{t('heroTitle')}</h1>
              <p className="lede">{t('heroDescription')}</p>
            </div>
            <div className="welcome-sticker" aria-hidden="true"><span>✦</span><strong>{t('readySetQuiz')}</strong><i>✳</i></div>
          </div>
          <div className="section-heading">
            <div><h2>{t('quizLibrary')}</h2><p>{t('chooseQuiz')}</p></div>
            <div className="button-row">
              <label className="button button-quiet file-button">↑ {t('importQuiz')}<input type="file" accept=".json,.zip,application/json,application/zip" onChange={importQuiz} /></label>
              <button className="button button-quiet" onClick={() => { setRoomCodeInput(''); setJoinError(null); setScreen('join'); }}>{t('joinWithCode')}</button>
              <button className="button button-primary" onClick={() => editQuiz({ id: crypto.randomUUID(), title: '', description: '', questions: [newQuestion()] })}>＋ {t('createQuiz')}</button>
            </div>
          </div>
          <div className="quiz-grid">
            {allQuizzes.map((quiz, index) => {
              const overridden = quiz.id === demoQuiz.id || quiz.id === demoQuizTwo.id
                ? customQuizzes.find((entry) => entry.id === quiz.id)
                : undefined;
              return (
                <article key={quiz.id} className={`quiz-card ${selectedQuizId === quiz.id ? 'selected' : ''} accent-${index % 4}`}>
                  <button className="quiz-select" onClick={() => setSelectedQuizId(quiz.id)} aria-label={t('selectQuiz', { name: quiz.title })}>
                    <span className="quiz-art" data-color={quizColorFor(quiz)}>
                      <QuizArtworkIcon icon={quizIconFor(quiz)} />
                    </span>
                    <span className="quiz-meta">{overridden ? t('editedDemo') : quiz.id.startsWith('demo-') ? t('tapquizOriginal') : t('yourQuiz')}<span>{formatQuestionCount(quiz.questions.length, locale)}</span></span>
                    <strong>{quiz.title || t('untitledQuiz')}</strong>
                    <span className="quiz-description">{quiz.description || t('customQuizReady')}</span>
                    {quiz.pendingMediaUploads?.length ? <span className="quiz-badge-warning">{t('missingFilesBadge', { count: quiz.pendingMediaUploads.length })}</span> : null}
                  </button>
                  <div className="quiz-card-footer">
                    <button className="text-button" onClick={() => editQuiz(quiz)}>{t('editQuiz')}</button>
                    <button className="icon-button" onClick={() => exportQuiz(quiz)} aria-label={t('exportQuiz', { name: quiz.title })}>↓</button>
                    <button className="text-button" onClick={() => void exportQuizWithMedia(quiz)}>{t('exportZip')}</button>
                    {quiz.id.startsWith('demo-') ? (
                      overridden && <button className="text-button muted" onClick={() => removeQuizEntry(quiz)}>{t('restoreFactory')}</button>
                    ) : (
                      <button className="text-button danger" onClick={() => removeQuizEntry(quiz)}>{t('deleteQuiz')}</button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          <div className="launch-banner">
            <div><span className="live-icon">↗</span><div><strong>{t('upNext')}: {selectedQuiz.title}</strong><p>{formatQuestionCount(selectedQuiz.questions.length, locale)} · {t('roomRules')}</p></div></div>
            <button className="button button-primary" onClick={() => setScreen('setup')}>{t('setUpRoom')} <span>→</span></button>
          </div>
          <footer className="page-foot"><span>{t('footerMade')}</span><span>{t('footerPrivacy')}</span></footer>
        </main>
      )}

      {screen === 'editor' && (
        <main className="page editor-page">
          <button className="back-link" onClick={leaveEditor}>{t('backToLibraryArrow')}</button>
          {confirmDiscard && <div className="discard-banner" role="alertdialog" aria-label={t('discardChangesTitle')}><strong>{t('discardChangesTitle')}</strong><span>{t('discardChangesBody')}</span><div><button type="button" className="button button-quiet" onClick={() => setConfirmDiscard(false)}>{t('keepEditing')}</button><button type="button" className="button button-primary" onClick={() => { setConfirmDiscard(false); setScreen('library'); }}>{t('discardChanges')}</button></div></div>}
          <div className="editor-heading"><p className="eyebrow">{t('quizStudio')}</p><h1>{t('buildQuiz')}</h1><p>{t('makeQuestionsCount')}</p></div>
          <form onSubmit={saveEditedQuiz} noValidate className="editor-form">
            <section className="panel quiz-details">
              <h2>{t('startWithBasics')}</h2>
              <label>{t('quizTitle')}<input value={editingQuiz.title} maxLength={70} onChange={(event) => setEditingQuiz({ ...editingQuiz, title: event.target.value })} placeholder={t('quizTitlePlaceholder')} required /><small className="char-counter">{editingQuiz.title.length} / 70</small>{editorIssues.some((issue) => issue.code === 'title') && <small className="form-error field-error" role="alert">{t('issue_title')}</small>}</label>
              <label>{t('shortDescription')}<textarea value={editingQuiz.description} maxLength={180} onChange={(event) => setEditingQuiz({ ...editingQuiz, description: event.target.value })} placeholder={t('descriptionPlaceholder')} rows={2} /></label>
              <div className="quiz-appearance">
                <h3>{t('quizAppearance')}</h3>
                <fieldset className="quiz-appearance-group">
                  <legend>{t('quizIcon')}</legend>
                  <div className="quiz-icon-options">
                    {QUIZ_ICON_IDS.map((icon) => (
                      <button key={icon} type="button" className="quiz-icon-option"
                        aria-label={t(QUIZ_ICON_LABELS[icon])}
                        aria-pressed={editingQuizIcon === icon}
                        onClick={() => setEditingQuiz((current) => ({ ...current, icon }))}>
                        <span className="quiz-art" data-color={editingQuizColor}><QuizArtworkIcon icon={icon} /></span>
                        <span>{t(QUIZ_ICON_LABELS[icon])}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="quiz-appearance-group">
                  <legend>{t('quizColor')}</legend>
                  <div className="quiz-color-options">
                    {QUIZ_COLOR_IDS.map((color) => (
                      <button key={color} type="button" className="quiz-color-option"
                        aria-label={t(QUIZ_COLOR_LABELS[color])}
                        aria-pressed={editingQuizColor === color}
                        onClick={() => setEditingQuiz((current) => ({ ...current, color }))}>
                        <span className="quiz-color-swatch" data-color={color} />
                        <span>{t(QUIZ_COLOR_LABELS[color])}</span>
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>
            </section>
            <div className="section-heading question-editor-title"><div><h2>{t('yourQuestions')} <span className="count-badge">{editingQuiz.questions.length}</span></h2><p>{t('questionInstructions')}</p></div>
              <button type="button" className="button button-quiet" onClick={() => setEditingQuiz({ ...editingQuiz, questions: [...editingQuiz.questions, newQuestion()] })}>{t('addQuestion')}</button>
            </div>
            {editingQuiz.pendingMediaUploads?.length ? <label className="button button-quiet file-button">{t('uploadMissingMedia')}<input type="file" multiple accept="audio/*,video/mp4,video/webm" onChange={uploadPendingMediaFiles} /></label> : null}
            {editingQuiz.questions.map((question, questionIndex) => (
              <QuestionEditor
                key={`${editingQuiz.id}-${questionIndex}`}
                question={question}
                questionIndex={questionIndex}
                locale={locale}
                canDelete={editingQuiz.questions.length > 1}
                issues={editorIssues.filter((issue) => issue.questionIndex === questionIndex).map((issue) => t(`issue_${issue.code}` as TranslationKey))}
                onMove={(direction) => {
                  const target = questionIndex + direction;
                  if (target < 0 || target >= editingQuiz.questions.length) return;
                  const questions = [...editingQuiz.questions];
                  [questions[questionIndex], questions[target]] = [questions[target]!, questions[questionIndex]!];
                  setEditingQuiz({ ...editingQuiz, questions });
                  setEditorIssues([]);
                }}
                isFirst={questionIndex === 0}
                isLast={questionIndex === editingQuiz.questions.length - 1}
                onChange={(next) => setEditingQuiz({
                  ...editingQuiz,
                  questions: editingQuiz.questions.map((item, index) => index === questionIndex ? next : item),
                })}
                onDelete={() => setEditingQuiz({ ...editingQuiz, questions: editingQuiz.questions.filter((_, index) => index !== questionIndex) })}
                pendingMedia={editingQuiz.pendingMediaUploads?.find((item) => item.questionId === question.id)}
                onFileUpload={(file) => {
                  void (async () => {
                    try {
                      const stored = await saveUploadedMedia(file);
                      setEditingQuiz((current) => ({
                        ...current,
                        questions: current.questions.map((item, index) => index === questionIndex ? {
                          ...item,
                          audioSourceType: 'upload',
                          audioUrl: undefined,
                          youtubeVideoId: undefined,
                          uploadedMediaId: stored.id,
                          uploadedMediaName: stored.fileName,
                          uploadedMediaMimeType: stored.mimeType,
                        } : item),
                        pendingMediaUploads: current.pendingMediaUploads?.filter((item) => item.questionId !== question.id),
                      }));
                      setNotice(`${stored.fileName} ${t('savedMedia')} ${locale === 'pl' ? 'w tej przeglądarce.' : 'to this browser.'}`);
                    } catch (error) {
                      setEditorError(error instanceof Error ? error.message : t('cannotSaveMedia'));
                    }
                  })();
                }}
              />
            ))}
            {editorError && <p className="form-error" role="alert">{editorError}</p>}
            {editorIssues.some((issue) => issue.questionIndex === undefined && issue.code !== 'title') && <ul className="form-error" role="alert">{editorIssues.filter((issue) => issue.questionIndex === undefined && issue.code !== 'title').map((issue, i) => <li key={i}>{t(`issue_${issue.code}` as TranslationKey)}</li>)}</ul>}
            <div className="form-actions"><span className={`schema-status ${editorLiveIssueCount ? 'invalid' : 'valid'}`} role="status">{editorLiveIssueCount ? t('schemaIssues', { count: editorLiveIssueCount }) : t('schemaValid')}</span><button type="button" className="button button-quiet" onClick={leaveEditor}>{t('cancel')}</button><button type="submit" className="button button-quiet">{t('saveQuiz')}</button><button type="button" className="button button-primary" onClick={(event) => saveEditedQuiz(event as unknown as FormEvent, true)}>{t('saveAndUseInRoom')} <span>→</span></button></div>
          </form>
        </main>
      )}

      {screen === 'setup' && (
        <main className="page setup-page">
          <button className="back-link" onClick={() => setScreen('library')}>← {t('backToLibrary')}</button>
          {savedHostSession && <div className="resume-banner">{savedRoomInfo}</div>}
          <div className="setup-layout">
            <section className="setup-copy">
              <p className="eyebrow">{t('roomSetup')}</p>
              <h1>{t('setupHeadline')}</h1>
              <p className="lede">{t('setupDescription')}</p>
              <div className="setup-quiz-card"><span className="quiz-art" data-color={quizColorFor(selectedQuiz)}><QuizArtworkIcon icon={quizIconFor(selectedQuiz)} /></span><div><small>{t('selectedQuiz')}</small><strong>{selectedQuiz.title}</strong><span>{formatQuestionCount(selectedQuiz.questions.length, locale)} · {t('aboutMinutes')} {new Intl.NumberFormat(locale).format(Math.ceil(selectedQuiz.questions.reduce((sum, item) => sum + item.timeLimit, 0) / 60))} {t('minutesUnit')}</span></div><button className="text-button" onClick={() => setScreen('library')}>{t('change')}</button></div>
            </section>
            <section className="panel setup-options">
              <div><p className="eyebrow">{t('playMode')}</p><h2>{t('chooseGameMode')}</h2></div>
              <button className={`mode-option ${!teamMode ? 'active' : ''}`} onClick={() => setTeamMode(false)}><span className="mode-icon">♙</span><span><strong>{t('soloMode')}</strong><small>{t('soloSubtitle')}</small></span><i>{!teamMode ? '●' : '○'}</i></button>
              <button className={`mode-option ${teamMode ? 'active' : ''}`} onClick={() => setTeamMode(true)}><span className="mode-icon teams" aria-hidden="true"><span>♟</span><span>♟</span></span><span><strong>{t('teamMode')}</strong><small>{t('teamSubtitle')}</small></span><i>{teamMode ? '●' : '○'}</i></button>
              {teamMode && <label className="field-label">{t('numberOfTeams')}<select value={teamCount} onChange={(event) => setTeamCount(Number(event.target.value))}>{[2, 3, 4, 5, 6].map((number) => <option key={number} value={number}>{formatTeamCount(number, locale)}</option>)}</select></label>}
              {teamMode && <label className="field-label">{t('teamAssignment')}<select value={teamAssignment} onChange={(event) => setTeamAssignment(event.target.value === 'MANUAL' ? 'MANUAL' : 'AUTO')}><option value="AUTO">{t('autoBalance')}</option><option value="MANUAL">{t('manualTeams')}</option></select></label>}
              <label className="field-label">{t('scoringMode')}<select value={scoringMode} onChange={(event) => setScoringMode(event.target.value === 'FIXED' ? 'FIXED' : 'DYNAMIC')}><option value="DYNAMIC">{t('dynamicMode')}</option><option value="FIXED">{t('fixedMode')}</option></select></label>
              <div className="privacy-note"><span>▣</span><p><strong>{t('privacyHeadline')}</strong> {t('privacyDescription')}</p></div>
              {peerError && !savedHostSession && <p className="form-error" role="alert">{peerErrorMessage}</p>}
              {savedHostSession ? (
                <div className="setup-room-actions">
                  <button className="button button-primary button-wide" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom(savedHostSession)}>
                    {hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : t(peerError ? 'retryHosting' : otherTabActive ? 'takeOverControl' : 'resumeRoom')}
                  </button>
                  <button className="button button-quiet" disabled={hostBusy} onClick={closeSavedHostRoom}>{t('closeRoom')}</button>
                </div>
              ) : (
                <button className="button button-primary button-wide" disabled={hostBusy || isPeerRateLimited} onClick={() => void beginHostRoom()}>{hostBusy ? <><span className="spinner" /> {t('startingRoom')}</> : peerError ? <>{t('retryHosting')} <span>↻</span></> : <>{t('createRoom')} <span>→</span></>}</button>
              )}
              <p className="small-note">{t('roomLinkReady')}</p>
            </section>
          </div>
        </main>
      )}

      {(screen === 'lobby' || screen === 'question' || screen === 'summary') && snapshot && !('self' in snapshot) && (
        <main className="page host-room-page">
          <div className="room-heading">
            <div><p className="eyebrow">{snapshot.phase === 'LOBBY' ? t('roomOpen') : `${t('questionOf')} ${snapshot.questionIndex + 1} / ${snapshot.quiz.questions.length}`}</p><h1>{snapshot.phase === 'LOBBY' ? t('bringPeopleIn') : snapshot.phase === 'QUESTION_ACTIVE' ? t('roomPlaying') : t('roundLanded')}</h1></div>
            <button className="button button-quiet" onClick={() => endHostRoom(true)}>{t('closeRoom')}</button>
          </div>
          {peerError && <div className="room-warning" role="alert"><div className="room-warning-copy"><span>{peerErrorMessage}</span><small>{t('retryHostingHint')}</small></div><button className="text-button" disabled={isPeerRateLimited} onClick={retryHosting}>{t('retryHosting')}</button></div>}
          {snapshot.players.filter((person) => person.connected).length > 20 &&
            <div className="room-warning" role="status">{t('moreThan20Players')}</div>}
          <div className={`room-layout ${snapshot.phase === 'LOBBY' ? '' : 'room-layout-playing'}`}>
            {snapshot.phase === 'LOBBY' && <section className="panel invite-panel">
              <div className="panel-title">
                <span className="secure-pill" data-status={peerStatus} role="status" title={t('peerSignalStatus')}
                  aria-label={`${t('peerSignalStatus')}: ${t(peerStatusKey)}`}>
                  <span className="secure-dot" /> {t(peerStatusKey)}
                </span>
                <span className="mono room-code">{t('roomId')} · {roomId.slice(0, 8).toUpperCase()}</span>
              </div>
              <h2>{t('scanToJoin')}</h2>
              <p>{t('cameraInstruction')}</p>
              <div className="qr-wrap">{roomUrl && <QRCodeSVG value={roomUrl} size={196} bgColor="transparent" fgColor="currentColor" level="H" includeMargin />}</div>
              <label className="share-link">{t('roomLink')}<input readOnly value={roomUrl} onFocus={(event) => event.target.select()} /></label>
              <button className="button button-primary button-wide" onClick={() => void copyRoomLink()}>{t(copyState === 'copy' ? 'copyLink' : copyState === 'copied' ? 'copied' : 'selectCopyLink')} <span>↗</span></button>
              <label className="share-link secure-room-code">{t('roomCode')}<input readOnly value={secureRoomCode} onFocus={(event) => event.target.select()} /></label>
              <button className="button button-quiet button-wide" onClick={() => void copyRoomCode()}>{t(roomCodeCopyState === 'copy' ? 'copyRoomCode' : roomCodeCopyState === 'copied' ? 'copied' : 'selectCopyRoomCode')} <span>↗</span></button>
              <p className="small-note">{t('roomCodeHint')}</p>
            </section>}
            <section className="panel roster-panel">
              {snapshot.phase === 'LOBBY' && <div className="roster-head"><div><p className="eyebrow">{snapshot.players.length ? t('yourLineup') : t('roomRoster')}</p><h2>{formatPlayerCount(snapshot.players.length, locale)}</h2></div><span className="player-count" data-has-connected={connectedPlayersCount > 0}
                aria-label={t('connectedPlayersCount', { count: connectedPlayersCount })}
                title={t('connectedPlayersCount', { count: connectedPlayersCount })} role="img">
                {connectedPlayersCount > 0 ? (
                  <svg className="player-count-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
                    <path d="M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8" />
                  </svg>
                ) : (
                  <svg className="player-count-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="9" cy="8" r="3" />
                    <path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8M4 4l16 16" />
                  </svg>
                )}
                <span>{connectedPlayersCount}</span>
              </span></div>}
              {snapshot.phase !== 'LOBBY' ? null : snapshot.players.length === 0 ? <div className="empty-roster"><span>♙</span><strong>{t('quietRoom')}</strong><p>{t('playersPopUp')}</p></div> : (
                <div className="player-list">{snapshot.players.map((person, index) => {
                  const team = snapshot.teams.find((candidate) => candidate.id === person.teamId);
                  return (
                    <div key={person.id} className="roster-player">
                      <span className={`avatar avatar-${index % 5}`} style={team ? { backgroundColor: team.color } : undefined}>
                        {person.nickname.slice(0, 1).toUpperCase()}
                      </span>
                      <strong>{person.nickname}</strong>
                      {snapshot.teamMode && snapshot.phase === 'LOBBY' && <TeamSelector
                        teams={snapshot.teams}
                        value={person.teamId}
                        label={t('movePlayerToTeam', { name: person.nickname })}
                        onChange={(teamId) => movePlayerToTeam(person.id, teamId)}
                      />}
                      <span className="connection-state">{person.connected ? `● ${t('here')}` : `○ ${t('away')}`}</span>
                      {snapshot.phase === 'LOBBY' && <button className="icon-button danger" aria-label={t('kickPlayer')} onClick={() => kickPlayer(person.id)}>×</button>}
                    </div>
                  );
                })}</div>
              )}
              {snapshot.phase === 'LOBBY' ? <div className="lobby-start">
                {snapshot.teamMode && snapshot.players.length > 0 && <div className="team-control-row"><button className="button button-quiet" onClick={() => balanceTeams(false)}>{t('balanceTeams')}</button><button className="button button-quiet" onClick={() => balanceTeams(true)}>{t('shuffleTeams')}</button></div>}
                {missingMediaQuestions.length > 0 && <div className="room-warning">{t(missingMediaQuestions.length === 1 ? 'missingUploadedMedia' : 'missingUploadedMediaPlural')} {missingMediaQuestions.join(', ')}.<button className="text-button" onClick={() => editQuiz(selectedQuiz)}>{t('fixInEditor')}</button></div>}
                {mediaPreloadQuestions.length > 0 && mediaPreload.key === mediaPreloadKey && mediaPreload.status === 'loading' &&
                  <p className="small-note">{t('preparingClips')}</p>}
                {mediaPreload.status === 'error' && mediaPreload.key === mediaPreloadKey &&
                  <div className="room-warning" role="status">{t('preloadFailed')} {mediaPreload.failedQuestion}.<button className="text-button" onClick={() => setMediaPreload((current) => ({ ...current, continueAnyway: true }))}>{t('continueDespiteError')}</button></div>}
                <p>{snapshot.players.length ? t('everyoneHere') : t('startReady')}</p>
                <button className="button button-primary button-wide" disabled={!snapshot.players.length || !canStartAfterPreload} onClick={() => startQuestion(missingMediaQuestions.length > 0)}>{t('startGame')}{missingMediaQuestions.length > 0 ? ` ${t('skipMissingMedia')}` : ''} <span>→</span></button>
              </div> : (
                <HostQuestionPanel snapshot={snapshot} countdown={countdown} autoPlay={!hostRuntime?.suppressAutoplay}
                  showIndividualStandings={showIndividualStandings} onToggleStandings={() => setShowIndividualStandings((value) => !value)}
                  onEnd={() => hostRef.current && finishRound(hostRef.current)} onAdvance={advanceHost} onKick={kickPlayer}
                  onMoveTeam={movePlayerToTeam} onBalanceTeams={balanceTeams} onClipStarted={markAudioClipStarted}
                  onClipEnded={endAudioClip} onSkipAudio={endAudioClip} locale={locale} />
              )}
            </section>
          </div>
        </main>
      )}

      {screen === 'podium' && snapshot && !('self' in snapshot) && (
        <main className="page podium-page">
          <div className="podium-heading"><p className="eyebrow">{t('thatIsAWrap')}</p><h1>{t('whatAFinish')}</h1><p>{snapshot.quiz.title} · {formatQuestionCount(snapshot.quiz.questions.length, locale)}</p></div>
          <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
            totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} />
          <div className="podium-actions"><button className="button button-quiet" onClick={() => exportQuiz(snapshot.quiz)}>{t('exportThisQuiz')}</button><button className="button button-primary" onClick={() => endHostRoom(false)}>{t('exitToLibrary')} <span>→</span></button></div>
        </main>
      )}

      {screen === 'join' && (
        <main className="player-page join-page">
          <button className="back-link join-back-link" disabled={playerBusy} onClick={() => {
            clearRoomAccessFromUrl();
            setJoinError(null);
            setScreen('library');
          }}>{t('backToLibraryArrow')}</button>
          <div className="join-card panel">
            <span className="player-illustration">✳</span>
            <p className="eyebrow">{t('invited')}</p>
            <h1>{t('joinTitle')}</h1>
            <p className="lede">{t('joinSubtitle')}</p>
            {(joinInfo.title || joinInfo.teamMode !== undefined) && <div className="join-room-info">
              {joinInfo.title && <strong>{joinInfo.title}</strong>}
              {joinInfo.teamMode !== undefined && <span>{t(joinInfo.teamMode ? 'teamMode' : 'soloMode')}</span>}
            </div>}
            {savedPlayerAtStart?.token && (!joinRoomId || savedPlayerAtStart.roomId === joinRoomId) && <div className="resume-banner player-resume">
                <div><strong>{t('savedGame')}</strong><small>{snapshot && 'self' in snapshot ? snapshot.quiz.title : savedPlayerAtStart.playerSnapshot?.quiz.title ?? t('reconnectRoomHint')}</small></div>
                <button className="button button-primary" disabled={playerBusy || isPeerRateLimited} onClick={() => { reconnectAttemptsRef.current = 0; void connectPlayer(); }}>{playerBusy ? t('reconnecting') : t('resumeGame')}</button>
                <button className="text-button danger" onClick={leaveRoom}>{t('leave')}</button>
            </div>}
            {playerError && <div className="inline-alert">{playerErrorMessage}</div>}
            <form onSubmit={submitJoin}>
              {showRoomCodeInput
                ? <label>{t('roomCodeOrLink')}<input autoCapitalize="off" autoComplete="url" spellCheck={false} value={roomCodeInput}
                    onChange={(event) => { setRoomCodeInput(event.target.value); setJoinError(null); }} placeholder={t('roomCodePlaceholder')} />
                    <small className="small-note">{t('roomCodeHelp')}</small>
                  </label>
                : <div className="invite-link-note"><span>{t('inviteLinkReady')}</span><button type="button" className="text-button" onClick={() => setShowRoomCodeInput(true)}>{t('enterRoomCode')}</button></div>}
              <label>{t('yourName')}<input autoComplete="nickname" autoFocus maxLength={20} value={nickname} onChange={(event) => setNickname(event.target.value)} placeholder={t('nicknamePlaceholder')} />
                <small className="small-note nickname-counter">{nickname.length} / 20</small></label>
              {joinTeams.length > 0 && <>
                <label>{t('chooseTeam')}<select required value={selectedTeamId} onChange={(event) => setSelectedTeamId(event.target.value)}>
                  <option value="" disabled>{t('chooseTeam')}</option>
                  {joinTeams.map((team) => {
                    const count = joinTeamCounts[team.id] ?? 0;
                    return <option key={team.id} value={team.id} disabled={count > minimumTeamSize}>{team.name} ({count})</option>;
                  })}
                </select></label>
                <small className="small-note">{t('chooseTeamPrompt')}</small>
              </>}
              {joinError && <p className="form-error" role="alert">{joinErrorMessage}</p>}
              <button className="button button-primary button-wide" disabled={playerBusy || isPeerRateLimited || (joinTeams.length > 0 && !selectedTeamId) || (!joinRoomId && !readSavedPlayer() && !roomCodeInput.trim())}>{playerBusy ? <><span className="spinner" /> {t('joining')}</> : <>{t('joinRoom')} <span>→</span></>}</button>
            </form>
            <p className="small-note">{t('noSignup')}</p>
          </div>
        </main>
      )}

      {screen === 'playerLobby' && snapshot && 'self' in snapshot && (
        <main className="player-page player-waiting">
          <div className="player-topline">
            <span>{t('roomLobbyTitle')}</span>
            <span className="player-connection-status" data-status={playerConnectionState} role="status"
              aria-label={t(playerConnectionStatusKey)} title={t(playerConnectionStatusKey)}>
              <i aria-hidden="true" /> {t(playerConnectionStatusKey)}
            </span>
          </div>
          <div className="waiting-content">
            <div className="waiting-spark">✳</div>
            <p className="eyebrow">{t('youreIn')}, {player?.nickname}</p>
            <h1>{t('keepEyes')}</h1>
            <p>{t('hostStarts')}</p>
            {playerConnectionState !== 'disconnected' && <div className="waiting-dots"><i /><i /><i /></div>}
            {playerConnectionState === 'disconnected' && (
              <div className="connection-recovery">
                {joinErrorMessage && <p role="alert">{joinErrorMessage}</p>}
                <button className="button button-primary" disabled={isPeerRateLimited} onClick={retryPlayerConnectionManually}>{t('retryRoomConnection')}</button>
              </div>
            )}
            <div className="waiting-score"><span>{t('playersInRoom')}</span><strong>{formatPlayerCount(connectedPlayersCount, locale)}</strong></div>
            {snapshot.teamMode && playerTeam && (
              <div className="player-team-change">
                <p>{t('changeTeamHint')}</p>
                <TeamSelector teams={snapshot.teams} value={playerTeam.id} label={t('chooseTeam')}
                  disabled={teamChangeBusy} onChange={changePlayerTeam} />
                {teamChangeError && <p className="player-team-error" role="alert">{teamChangeErrorMessage}</p>}
              </div>
            )}
            <div className="waiting-actions">
              <button className="button button-quiet" onClick={leaveRoom}>{t('leaveRoom')}</button>
            </div>
          </div>
        </main>
      )}

      {screen === 'answering' && snapshot && 'self' in snapshot && currentQuestion && (
        <main className="player-page answering-page">
          <div className="player-topline"><span><span className="brand-mark small">T</span> <b>{snapshot.questionIndex + 1} / {snapshot.quiz.questions.length}</b></span><span className={`player-clock ${countdown <= 5 && snapshot.endsAt !== undefined ? 'urgent' : ''}`}>{snapshot.audioClipActive ? '♪' : snapshot.endsAt === undefined ? '…' : `${countdown}s`}</span></div>
          <div className="player-progress"><span style={{ width: `${Math.max(0, Math.min(100, countdown / currentQuestion.timeLimit * 100))}%` }} /></div>
          <p className="eyebrow player-round-label">{snapshot.quiz.title}</p>
          <div className="answer-status">{snapshot.clipPending ? t('listenClip') : selectedOption === null ? t('tapAnswer') : `${String.fromCharCode(65 + selectedOption)} · ${t('answerSent')}`}</div>
          <div className={`answer-grid ${selectedOption !== null ? 'has-selection' : ''}`}>
            {currentQuestion.options.map((option, index) => (
              <button key={index} disabled={snapshot.clipPending || (snapshot.endsAt !== undefined && countdown <= 0 && !snapshot.audioClipActive)} className={`answer-tile ${OPTION_CLASSES[index]} ${selectedOption === index ? 'answer-selected' : ''}`} onClick={() => submitAnswer(index)}>
                <span>{OPTION_SYMBOLS[index]} <b>{String.fromCharCode(65 + index)}</b></span><strong>{option}</strong>{selectedOption === index && <i className="answer-check" aria-hidden="true">✓</i>}
              </button>
            ))}
          </div>
          <div className="player-score-line"><span>{player?.nickname}{player?.teamId ? ` · ${snapshot.teams.find((team) => team.id === player.teamId)?.name}` : ''}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
        </main>
      )}

      {screen === 'playerResult' && snapshot && 'self' in snapshot && currentQuestion && (
        <main className="player-page result-page">
          <div className="player-topline"><span><span className="brand-mark small">T</span> {t('roundLabel')} {snapshot.questionIndex + 1}</span><button className="text-button danger" onClick={leaveRoom}>{t('leaveRoom')}</button></div>
          <div className={`result-mark ${player?.lastCorrect ? 'correct' : 'incorrect'}`}>{player?.lastCorrect ? '✓' : '×'}</div>
          <p className="eyebrow">{player?.lastCorrect ? t('niceOne') : t('notThisTime')}</p>
          <h1>{player?.lastCorrect ? t('youGotIt') : t('answerWas')}</h1>
          <div className="result-answers">
            <div className="correct-answer">
              <span className="correct-label">{t('yourAnswer')}</span>
              <strong>{snapshot.self.lastAnswer === undefined
                ? t('noAnswerSubmitted')
                : currentQuestion.options[snapshot.self.lastAnswer] ?? t('noAnswerSubmitted')}</strong>
            </div>
            <div className="correct-answer">
              <span className="correct-label">{t('correctAnswer')}</span>
              <strong>{currentQuestion.options[snapshot.lastCorrectOption ?? 0]}</strong>
            </div>
          </div>
          {snapshot.lastRoundResult?.answerTimeMs !== undefined && <p className="result-timing">{t('answeredIn', { time: (snapshot.lastRoundResult.answerTimeMs / 1000).toFixed(1) })}{(snapshot.lastRoundResult.speedBonus ?? 0) > 0 && <> · {t('speedBonus', { points: snapshot.lastRoundResult.speedBonus ?? 0 })}</>}</p>}
          <div className="result-stats"><div><span>{t('roundPoints')}</span><strong>+{new Intl.NumberFormat(locale).format(player?.roundScore ?? 0)}</strong></div><div><span>{t('yourTotal')}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)}</strong></div>
            {player?.rank !== undefined && <div><span>{t('yourRank')}</span><strong>{t('rankOf', { rank: player.rank, total: snapshot.players.length })}</strong></div>}
            {snapshot.teamMode && playerTeam && snapshot.teamRank !== undefined && <div><span>{t('teamStanding')}</span><strong>{t('teamStandingValue', { rank: snapshot.teamRank, score: new Intl.NumberFormat(locale).format(snapshot.teamScore ?? 0) })}</strong><small>{playerTeam.name}</small></div>}
          </div>
          {snapshot.finalPodium
            ? <button className="button button-primary button-wide" onClick={() => {
              const finalSnapshot: PlayerRoomSnapshot = {
                ...snapshot,
                phase: 'FINAL_PODIUM',
                uiPhase: 'FINAL_PODIUM',
              };
              persistPlayerSnapshot(finalSnapshot, true);
              sessionStorage.removeItem('tapquiz_final_podium_snapshot');
              setSnapshot(finalSnapshot);
              setScreen('playerPodium');
            }}>{t('seePodium')} <span>→</span></button>
            : <div className="result-waiting"><span className="waiting-dots"><i /><i /><i /></span><span>{t('waitingForHost')}</span></div>}
        </main>
      )}

      {screen === 'playerPodium' && snapshot && 'self' in snapshot && (
        <main className="player-page player-podium">
          <div className="player-topline"><span className="brand-mark small">T</span><button className="text-button danger" onClick={leaveRoom}>{t('backToJoin')}</button></div>
          <div className="player-podium-intro"><span className="trophy">✦</span><p className="eyebrow">{t('finalPodium')}</p><h1>{t('podiumHeadline')}</h1><p>{snapshot.quiz.title}</p></div>
          <Podium players={orderedPlayers} teams={snapshot.teams} teamMode={snapshot.teamMode} locale={locale}
            totalQuestions={snapshot.quiz.questions.length} finalPodium={snapshot.finalPodium} />
          <div className="player-self-score"><span>{t('yourFinalScore')}</span><strong>{new Intl.NumberFormat(locale).format(player?.score ?? 0)} {t('pointsUnit')}</strong></div>
          <button className="button button-primary button-wide" onClick={leaveRoom}>{t('backToJoin')}</button>
        </main>
      )}
    </div>
  );
}

export default App;
