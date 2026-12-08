import { useState } from 'react';
import { formatQuestionCount } from '../i18n';
import { demoQuiz, demoQuizTwo, newQuestion, type Quiz } from '../domain';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { SavedRoomBanner } from '../components/SavedRoomBanner';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';
import { ConfirmDialog } from '../ui/notify';

export function LibraryScreen({ app }: { app: AppModel }) {
  const { allQuizzes, customQuizzes, duplicateQuiz, editQuiz, exportQuiz, exportQuizWithMedia, importQuiz, locale, setAiTab, removeQuizEntry, selectedQuiz, selectedQuizId, setJoinError, setRoomCodeInput, setPracticeQuiz, setScreen, setSelectedQuizId, t } = app;
  const practice = (quiz: Quiz) => { setPracticeQuiz(quiz); setScreen('practice'); };
  const [pendingRemoval, setPendingRemoval] = useState<Quiz | null>(null);
  const restoring = pendingRemoval?.id.startsWith('demo-') ?? false;
  return (
    <main className="page library-page">
      <SavedRoomBanner app={app} />
      {pendingRemoval && (
        <ConfirmDialog
          tone={restoring ? 'default' : 'danger'}
          title={t(restoring ? 'confirmRestoreTitle' : 'confirmDeleteTitle', { name: pendingRemoval.title })}
          body={t(restoring ? 'confirmRestoreBody' : 'confirmDeleteBody')}
          cancelLabel={t('keepQuiz')}
          confirmLabel={t(restoring ? 'confirmRestoreAction' : 'confirmDeleteAction')}
          onCancel={() => setPendingRemoval(null)}
          onConfirm={() => { removeQuizEntry(pendingRemoval); setPendingRemoval(null); }}
        />
      )}
      <div className="welcome-row">
        <div>
          <p className="eyebrow">{t('heroEyebrow')}</p>
          <h1>{t('heroTitle')}</h1>
          <p className="lede">{t('heroDescription')}</p>
        </div>
        <div className="welcome-sticker" aria-hidden="true"><span><Icon name="sparkle" /></span><strong>{t('readySetQuiz')}</strong><i><Icon name="star" /></i></div>
      </div>
      <div className="section-heading">
        <div><h2>{t('quizLibrary')}</h2><p>{t('chooseQuiz')}</p></div>
        <div className="button-row">
          <label className="button button-quiet file-button"><Icon name="upload" /> {t('importQuiz')}<input type="file" accept=".json,.zip,application/json,application/zip" onChange={importQuiz} /></label>
          <button className="button button-quiet" onClick={() => { setAiTab('build'); setScreen('aiQuiz'); }}><Icon name="sparkle" /> {t('aiGenerate')}</button>
          <button className="button button-quiet" onClick={() => { setAiTab('paste'); setScreen('aiQuiz'); }}><Icon name="contentCopy" /> {t('aiPasteButton')}</button>
          <button className="button button-quiet" onClick={() => { setRoomCodeInput(''); setJoinError(null); setScreen('join'); }}><Icon name="qr" /> {t('joinWithCode')}</button>
          <button className="button button-primary" onClick={() => editQuiz({ id: crypto.randomUUID(), title: '', description: '', language: locale, questions: [newQuestion()] })}><Icon name="add" /> {t('createQuiz')}</button>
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
                <button className="text-button" onClick={() => practice(quiz)} aria-label={t('practiceSoloLabel', { name: quiz.title })}>{t('practiceSolo')}</button>
                <button className="text-button" onClick={() => editQuiz(quiz)} aria-label={t('editQuizLabel', { name: quiz.title })}>{t('editQuiz')}</button>
                <button className="text-button" onClick={() => duplicateQuiz(quiz)} aria-label={t('duplicateQuizLabel', { name: quiz.title })}>{t('duplicateQuiz')}</button>
                <button className="icon-button" onClick={() => exportQuiz(quiz)} aria-label={t('exportQuiz', { name: quiz.title })}><Icon name="arrowDown" /></button>
                <button className="text-button" onClick={() => void exportQuizWithMedia(quiz)} aria-label={t('exportZipLabel', { name: quiz.title })}>{t('exportZip')}</button>
                {quiz.id.startsWith('demo-') ? (
                  overridden && <button className="text-button muted" onClick={() => setPendingRemoval(quiz)} aria-label={t('restoreFactoryLabel', { name: quiz.title })}>{t('restoreFactory')}</button>
                ) : (
                  <button className="text-button danger" onClick={() => setPendingRemoval(quiz)} aria-label={t('deleteQuizLabel', { name: quiz.title })}>{t('deleteQuiz')}</button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <div className="launch-banner">
        <div><span className="live-icon"><Icon name="arrowOutward" /></span><div><strong>{t('upNext')}: {selectedQuiz.title}</strong><p>{formatQuestionCount(selectedQuiz.questions.length, locale)} · {t('roomRules')}</p></div></div>
        <div className="launch-actions">
          <button className="button button-quiet" onClick={() => practice(selectedQuiz)}><Icon name="playArrow" /> {t('practiceSolo')}</button>
          <button className="button button-primary" onClick={() => setScreen('setup')}>{t('setUpRoom')} <Icon name="arrowForward" /></button>
        </div>
      </div>
      <footer className="page-foot"><span>{t('footerMade')}</span><span>{t('footerPrivacy')}</span></footer>
    </main>
  );
}
