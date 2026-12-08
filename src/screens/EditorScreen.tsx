import { type FormEvent } from 'react';
import { type TranslationKey } from '../i18n';
import { newQuestion, resolvePendingUploads } from '../domain';
import { QuizAppearancePicker } from '../components/QuizAppearancePicker';
import { QuestionEditor } from '../components/QuestionEditor';
import type { AppModel } from '../app/useAppModel';
import { Icon } from '../ui/Icon';

export function EditorScreen({ app }: { app: AppModel }) {
  const { confirmDiscard, discardEditor, editingQuiz, editingQuizColor, editingQuizIcon, editorError, editorIssues, editorLiveIssueCount, leaveEditor, locale, saveEditedQuiz, setConfirmDiscard, setEditingQuiz, setEditorIssues, t, uploadPendingMediaFiles, uploadQuestionMedia } = app;
  const pendingUploads = resolvePendingUploads(editingQuiz);
  return (
    <main className="page editor-page">
      <button className="back-link" onClick={leaveEditor}><Icon name="arrowBack" /> {t('backToLibraryArrow')}</button>
      {confirmDiscard && <div className="confirm-banner" role="alertdialog" aria-label={t('discardChangesTitle')}><strong>{t('discardChangesTitle')}</strong><span>{t('discardChangesBody')}</span><div><button type="button" className="button button-quiet" onClick={() => setConfirmDiscard(false)}>{t('keepEditing')}</button><button type="button" className="button button-primary" onClick={discardEditor}>{t('discardChanges')}</button></div></div>}
      <div className="editor-heading"><p className="eyebrow">{t('quizStudio')}</p><h1>{t('buildQuiz')}</h1><p>{t('makeQuestionsCount')}</p></div>
      <form onSubmit={saveEditedQuiz} noValidate className="editor-form">
        <section className="panel quiz-details">
          <h2>{t('startWithBasics')}</h2>
          <label>{t('quizTitle')}<input value={editingQuiz.title} maxLength={70} onChange={(event) => setEditingQuiz({ ...editingQuiz, title: event.target.value })} placeholder={t('quizTitlePlaceholder')} required /><small className="char-counter">{editingQuiz.title.length} / 70</small>{editorIssues.some((issue) => issue.code === 'title') && <small className="form-error field-error" role="alert">{t('issue_title')}</small>}</label>
          <label>{t('shortDescription')}<textarea value={editingQuiz.description} maxLength={180} onChange={(event) => setEditingQuiz({ ...editingQuiz, description: event.target.value })} placeholder={t('descriptionPlaceholder')} rows={2} /></label>
          <QuizAppearancePicker icon={editingQuizIcon} color={editingQuizColor} locale={locale} t={t} onIcon={(icon) => setEditingQuiz((current) => ({ ...current, icon }))} onColor={(color) => setEditingQuiz((current) => ({ ...current, color }))} />
        </section>
        <div className="section-heading question-editor-title"><div><h2>{t('yourQuestions')} <span className="count-badge">{editingQuiz.questions.length}</span></h2><p>{t('questionInstructions')}</p></div>
          <button type="button" className="button button-quiet" onClick={() => setEditingQuiz({ ...editingQuiz, questions: [...editingQuiz.questions, newQuestion()] })}>{t('addQuestion')}</button>
        </div>
        {pendingUploads.length ? <label className="button button-quiet file-button">{t('uploadMissingMedia')}<input type="file" multiple accept="audio/*,video/mp4,video/webm" onChange={uploadPendingMediaFiles} /></label> : null}
        {editingQuiz.questions.map((question, questionIndex) => (
          <QuestionEditor
            key={question.id}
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
            pendingMedia={pendingUploads.find((item) => item.questionId === question.id)}
            onFileUpload={(file) => void uploadQuestionMedia(question.id, file)}
          />
        ))}
        {editorError && <p className="form-error" role="alert">{editorError}</p>}
        {editorIssues.some((issue) => issue.questionIndex === undefined && issue.code !== 'title') && <ul className="form-error" role="alert">{editorIssues.filter((issue) => issue.questionIndex === undefined && issue.code !== 'title').map((issue, i) => <li key={i}>{t(`issue_${issue.code}` as TranslationKey)}</li>)}</ul>}
        <div className="form-actions"><span className={`schema-status ${editorLiveIssueCount ? 'invalid' : 'valid'}`} role="status">{editorLiveIssueCount ? t('schemaIssues', { count: editorLiveIssueCount }) : t('schemaValid')}</span><button type="button" className="button button-quiet" onClick={leaveEditor}>{t('cancel')}</button><button type="submit" className="button button-quiet">{t('saveQuiz')}</button><button type="button" className="button button-primary" onClick={(event) => saveEditedQuiz(event as unknown as FormEvent, true)}>{t('saveAndUseInRoom')} <Icon name="arrowForward" /></button></div>
      </form>
    </main>
  );
}
