import { formatQuestionCount } from '../i18n';
import { demoQuiz, demoQuizTwo, newQuestion } from '../domain';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { SavedRoomBanner } from '../components/SavedRoomBanner';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

export function LibraryScreen({ app }: { app: AppModel }) {
  const { allQuizzes, customQuizzes, editQuiz, exportQuiz, exportQuizWithMedia, importQuiz, locale, removeQuizEntry, selectedQuiz, selectedQuizId, setJoinError, setRoomCodeInput, setScreen, setSelectedQuizId, t } = app;
  return (
    <main className="page library-page">
      <SavedRoomBanner app={app} />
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
          <label className="button button-quiet file-button"><Icon name="upload" /> {t('importQuiz')}<input type="file" accept=".json,.zip,application/json,application/zip" onChange={importQuiz} /></label>
          <button className="button button-quiet" onClick={() => { setRoomCodeInput(''); setJoinError(null); setScreen('join'); }}>{t('joinWithCode')}</button>
          <button className="button button-primary" onClick={() => editQuiz({ id: crypto.randomUUID(), title: '', description: '', questions: [newQuestion()] })}><Icon name="add" /> {t('createQuiz')}</button>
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
                <button className="icon-button" onClick={() => exportQuiz(quiz)} aria-label={t('exportQuiz', { name: quiz.title })}><Icon name="arrowDown" /></button>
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
        <button className="button button-primary" onClick={() => setScreen('setup')}>{t('setUpRoom')} <Icon name="arrowForward" /></button>
      </div>
      <footer className="page-foot"><span>{t('footerMade')}</span><span>{t('footerPrivacy')}</span></footer>
    </main>
  );
}
