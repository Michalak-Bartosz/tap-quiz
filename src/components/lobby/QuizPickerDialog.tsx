import { useRef, useState } from 'react';
import type { Quiz } from '../../domain';
import { quizColorFor, quizIconFor } from '../../app/quizVisuals';
import { formatQuestionCount, type Locale } from '../../i18n';
import { foldText } from '../../quiz/foldText';
import { Modal } from '../../ui/notify/Modal';
import { QuizArtworkIcon } from '../QuizArtworkIcon';
import type { RulesTranslate } from '../rules/types';

/** The library in short, over the lobby: picking a quiz must not leave the Room. */
export function QuizPickerDialog({ quizzes, currentId, onPick, onDismiss, locale, t }: {
  quizzes: Quiz[]; currentId: string; onPick: (quiz: Quiz) => void; onDismiss: () => void; locale: Locale; t: RulesTranslate;
}) {
  const current = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const needle = foldText(query.trim(), locale);
  const shown = needle ? quizzes.filter((quiz) => foldText(`${quiz.title}\n${quiz.description}`, locale).includes(needle)) : quizzes;
  return (
    <Modal labelledBy="pick-quiz-title" className="pick-quiz-dialog" initialFocus={quizzes.some((quiz) => quiz.id === currentId) ? current : cancel} onDismiss={onDismiss}>
      <h2 id="pick-quiz-title">{t('pickQuizTitle')}</h2>
      <input className="text-field" type="search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t('librarySearchLabel')} placeholder={t('librarySearchPlaceholder')} />
      <ul className="pick-quiz-list">
        {shown.map((quiz) => (
          <li key={quiz.id}>
            <button type="button" ref={quiz.id === currentId ? current : undefined} className="pick-quiz" aria-current={quiz.id === currentId || undefined} onClick={() => onPick(quiz)}>
              <span className="quiz-art" data-color={quizColorFor(quiz)}><QuizArtworkIcon icon={quizIconFor(quiz)} /></span>
              <span><strong>{quiz.title}</strong><small>{formatQuestionCount(quiz.questions.length, locale)}</small></span>
            </button>
          </li>
        ))}
      </ul>
      {!shown.length && <p role="status">{t('librarySearchEmpty')}</p>}
      <div className="dialog-actions"><button ref={cancel} type="button" className="button button-quiet" onClick={onDismiss}>{t('cancel')}</button></div>
    </Modal>
  );
}
