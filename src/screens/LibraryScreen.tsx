import { prefersStillness } from '../ui/motion';
import { EmptyState } from '../ui/Skeleton';
import { foldText } from '../quiz/foldText';
import { useEffect, useRef, useState } from 'react';
import { formatQuestionCount } from '../i18n';
import { isDemoQuizId, newQuestion, type Quiz } from '../domain';
import { quizIconFor, quizColorFor } from '../app/quizVisuals';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { SavedRoomBanner } from '../components/SavedRoomBanner';
import { PlayerResumeCard } from '../components/PlayerResumeCard';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';
import { findOrphanDraftId, openDraftIds } from '../editor/draftStorage';
import { ActionMenu } from '../ui/ActionMenu';
import { ConfirmDialog } from '../ui/notify';

const SEARCH_FROM = 6;

export function LibraryScreen({ app }: { app: AppModel }) {
  const { allQuizzes, customQuizzes, duplicateQuiz, editQuiz, exportQuiz, exportQuizWithMedia, importQuiz, locale, setEditorAi, removeQuizEntry, selectedQuizId, setJoinError, setRoomCodeInput, setPlayerError, setPracticeQuiz, setScreen, setSelectedQuizId, setShowRoomCodeInput, t } = app;
  const practice = (quiz: Quiz) => { setPracticeQuiz(quiz); setScreen('practice'); };
  const setUpRoom = (quiz: Quiz) => { setSelectedQuizId(quiz.id); setScreen('setup'); };
  // What an earlier game left on the Join screen (a closed Room, a refused name) is no business of the next one.
  const joinGame = () => { setRoomCodeInput(''); setShowRoomCodeInput(false); setJoinError(null); setPlayerError(null); setScreen('join'); };
  /** A new quiz in the editor; with `ai` the AI helper is already open on that tab. */
  const createQuiz = async (ai?: 'build' | 'paste') => {
    // A new quiz still being written in another tab is not an abandoned draft.
    const taken = [...allQuizzes.map((quiz) => quiz.id), ...await openDraftIds()];
    setEditorAi(ai ?? null);
    editQuiz({ id: findOrphanDraftId(taken) ?? crypto.randomUUID(), title: '', description: '', language: locale, questions: [newQuestion()] });
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const [pendingRemoval, setPendingRemoval] = useState<Quiz | null>(null);
  const [query, setQuery] = useState('');
  // The search box only exists for longer libraries; a leftover query must not keep filtering once it is gone.
  const searchShown = allQuizzes.length > SEARCH_FROM;
  const needle = searchShown ? foldText(query.trim(), locale) : '';
  const visibleQuizzes = needle
    ? allQuizzes.filter((quiz) => foldText(`${quiz.title}\n${quiz.description}`, locale).includes(needle))
    : allQuizzes;
  const gridRef = useRef<HTMLDivElement>(null);
  const focusCardAt = useRef<{ index: number; count: number } | null>(null);
  // A deleted card takes its menu button with it; keep keyboard focus in the list instead of dropping it on <body>.
  useEffect(() => {
    const pending = focusCardAt.current;
    if (!pending) return;
    focusCardAt.current = null;
    if (allQuizzes.length >= pending.count) return;
    const { index } = pending;
    const cards = gridRef.current?.querySelectorAll<HTMLElement>('.quiz-select');
    cards?.[Math.min(index, cards.length - 1)]?.focus();
  }, [allQuizzes]);
  // A quiz that was just imported or duplicated is selected but may sit far down a long list: bring it into view.
  const shownSelection = useRef(selectedQuizId);
  useEffect(() => {
    if (shownSelection.current === selectedQuizId) return;
    const card = gridRef.current?.querySelector<HTMLElement>('.quiz-card.selected');
    // The search hides the new selection (an imported quiz with another title): end the search, then show the card.
    if (!card && needle) { setQuery(''); return; }
    shownSelection.current = selectedQuizId;
    card?.scrollIntoView({ block: 'nearest', behavior: prefersStillness() ? 'auto' : 'smooth' });
  }, [selectedQuizId, needle]);
  const restoring = pendingRemoval !== null && isDemoQuizId(pendingRemoval.id);
  return (
    <main className="page library-page">
      <SavedRoomBanner app={app} />
      <PlayerResumeCard app={app} />
      {pendingRemoval && (
        <ConfirmDialog
          tone={restoring ? 'default' : 'danger'}
          title={t(restoring ? 'confirmRestoreTitle' : 'confirmDeleteTitle', { name: pendingRemoval.title })}
          body={t(restoring ? 'confirmRestoreBody' : 'confirmDeleteBody')}
          cancelLabel={t('keepQuiz')}
          confirmLabel={t(restoring ? 'confirmRestoreAction' : 'confirmDeleteAction')}
          onCancel={() => setPendingRemoval(null)}
          onConfirm={() => { if (!restoring) focusCardAt.current = { index: visibleQuizzes.findIndex((quiz) => quiz.id === pendingRemoval.id), count: allQuizzes.length }; removeQuizEntry(pendingRemoval); setPendingRemoval(null); }}
        />
      )}
      {customQuizzes.length === 0 && (
        <div className="welcome-row">
          <div>
            <p className="eyebrow">{t('heroEyebrow')}</p>
            <h1>{t('heroTitle')}</h1>
            <p className="lede">{t('heroDescription')}</p>
          </div>
          <div className="welcome-sticker" aria-hidden="true"><span><Icon name="sparkle" /></span><strong>{t('readySetQuiz')}</strong><i><Icon name="star" /></i></div>
        </div>
      )}
      <div className="section-heading">
        <div>{customQuizzes.length === 0 ? <h2>{t('quizLibrary')}</h2> : <h1>{t('quizLibrary')}</h1>}<p>{t('chooseQuiz')}</p></div>
        <div className="button-row library-actions">
          <input ref={fileInput} className="visually-hidden-input" type="file" accept=".json,.zip,application/json,application/zip" onChange={importQuiz} tabIndex={-1} aria-hidden="true" />
          <ActionMenu label={t('moreWaysToAdd')} items={[
            { label: t('importQuiz'), icon: 'upload', onSelect: () => fileInput.current?.click() },
            { label: t('aiPasteButton'), icon: 'contentCopy', onSelect: () => void createQuiz('paste') },
          ]} />
          <button className="button button-quiet library-join" onClick={joinGame}><Icon name="qr" /> {t('joinGame')}</button>
          <button className="button button-quiet" onClick={() => void createQuiz('build')}><Icon name="sparkle" /> {t('aiGenerate')}</button>
          <button className="button button-primary" onClick={() => void createQuiz()}><Icon name="add" /> {t('createQuiz')}</button>
        </div>
      </div>
      {searchShown && (
        <div className="library-search">
          <input className="text-field" type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t('librarySearchLabel')} placeholder={t('librarySearchPlaceholder')} />
          <span className="library-search-count" role="status">{needle ? t('librarySearchCount', { shown: visibleQuizzes.length, total: allQuizzes.length }) : ''}</span>
        </div>
      )}
      {needle && !visibleQuizzes.length && <EmptyState className="library-empty" icon="info" title={t('librarySearchEmpty')} hint={t('librarySearchEmptyHint')} />}
      <div className="quiz-grid" ref={gridRef}>
        {visibleQuizzes.map((quiz) => {
          const overridden = isDemoQuizId(quiz.id)
            ? customQuizzes.find((entry) => entry.id === quiz.id)
            : undefined;
          return (
            <article key={quiz.id} className={`quiz-card ${selectedQuizId === quiz.id ? 'selected' : ''}`}>
              <button className="quiz-select" onClick={() => setSelectedQuizId(quiz.id)} aria-pressed={selectedQuizId === quiz.id}>
                <span className="quiz-art" data-color={quizColorFor(quiz)}>
                  <QuizArtworkIcon icon={quizIconFor(quiz)} />
                </span>
                <span className="quiz-meta">{overridden ? t('editedDemo') : isDemoQuizId(quiz.id) ? t('tapquizOriginal') : t('yourQuiz')}<span>{formatQuestionCount(quiz.questions.length, locale)}</span></span>
                <strong>{quiz.title || t('untitledQuiz')}</strong>
                <span className="quiz-description">{quiz.description || t('customQuizReady')}</span>
                {quiz.pendingMediaUploads?.length ? <span className="quiz-badge-warning">{t('missingFilesBadge', { count: quiz.pendingMediaUploads.length })}</span> : null}
              </button>
              <button className={`button ${selectedQuizId === quiz.id ? 'button-primary' : 'button-quiet'} quiz-launch`} onClick={() => setUpRoom(quiz)} aria-label={t('setUpRoomLabel', { name: quiz.title || t('untitledQuiz') })}>{t('setUpRoom')} <Icon name="arrowForward" /></button>
              <div className="quiz-card-footer">
                <button className="text-button" onClick={() => practice(quiz)} aria-label={t('practiceSoloLabel', { name: quiz.title })}>{t('practiceSolo')}</button>
                <button className="text-button" onClick={() => editQuiz(quiz)} aria-label={t('editQuizLabel', { name: quiz.title })}>{t('editQuiz')}</button>
                <ActionMenu className="quiz-more" label={t('moreActionsLabel', { name: quiz.title })} items={[
                  { label: t('duplicateQuiz'), icon: 'copy', ariaLabel: t('duplicateQuizLabel', { name: quiz.title }), onSelect: () => duplicateQuiz(quiz) },
                  { label: t('exportJson'), icon: 'download', ariaLabel: t('exportQuiz', { name: quiz.title }), onSelect: () => exportQuiz(quiz) },
                  { label: t('exportZip'), icon: 'download', ariaLabel: t('exportZipLabel', { name: quiz.title }), onSelect: () => void exportQuizWithMedia(quiz) },
                  ...(isDemoQuizId(quiz.id)
                    ? (overridden ? [{ label: t('restoreFactory'), icon: 'refresh' as const, ariaLabel: t('restoreFactoryLabel', { name: quiz.title }), onSelect: () => setPendingRemoval(quiz) }] : [])
                    : [{ label: t('deleteQuiz'), icon: 'delete' as const, danger: true, ariaLabel: t('deleteQuizLabel', { name: quiz.title }), onSelect: () => setPendingRemoval(quiz) }]),
                ]} />
              </div>
            </article>
          );
        })}
      </div>
      <footer className="page-foot"><span>{t('footerMade')}</span><span>{t('footerPrivacy')}</span></footer>
    </main>
  );
}
