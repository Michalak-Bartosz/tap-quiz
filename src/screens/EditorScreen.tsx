import { type FormEvent } from 'react';
import { type TranslationKey } from '../i18n';
import { QUIZ_COLOR_IDS, QUIZ_ICON_IDS, newQuestion } from '../domain';
import { saveUploadedMedia } from '../media';
import { QUIZ_ICON_LABELS, QUIZ_COLOR_LABELS } from '../app/constants';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import { QuestionEditor } from '../components/QuestionEditor';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

export function EditorScreen({ app }: { app: AppModel }) {
  const { confirmDiscard, editingQuiz, editingQuizColor, editingQuizIcon, editorError, editorIssues, editorLiveIssueCount, leaveEditor, locale, saveEditedQuiz, setConfirmDiscard, setEditingQuiz, setEditorError, setEditorIssues, setNotice, setScreen, t, uploadPendingMediaFiles } = app;
  return (
    <main className="page editor-page">
      <button className="back-link" onClick={leaveEditor}><Icon name="arrowBack" /> {t('backToLibraryArrow')}</button>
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
        <div className="form-actions"><span className={`schema-status ${editorLiveIssueCount ? 'invalid' : 'valid'}`} role="status">{editorLiveIssueCount ? t('schemaIssues', { count: editorLiveIssueCount }) : t('schemaValid')}</span><button type="button" className="button button-quiet" onClick={leaveEditor}>{t('cancel')}</button><button type="submit" className="button button-quiet">{t('saveQuiz')}</button><button type="button" className="button button-primary" onClick={(event) => saveEditedQuiz(event as unknown as FormEvent, true)}>{t('saveAndUseInRoom')} <Icon name="arrowForward" /></button></div>
      </form>
    </main>
  );
}
