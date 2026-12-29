import type { Locale } from '../i18n';
import { QUIZ_TEMPLATES, templateLabel, type QuizTemplate } from '../templates/quizTemplates';
import { QuizArtworkIcon } from '../components/QuizArtworkIcon';
import type { EditorText } from './editorText';

/**
 * Shown only while a new quiz is still blank: a few ready quizzes to start from, so nobody begins with an empty page.
 * One folded line, so the first question stays on screen for those who just start writing.
 */
export function TemplateStrip({ locale, tx, onPick }: { locale: Locale; tx: EditorText; onPick: (template: QuizTemplate) => void }) {
  return (
    <details className="template-strip">
      <summary className="disclosure"><h2>{tx('templateHeading')}</h2></summary>
      <p>{tx('templateHint')}</p>
      <ul>
        {QUIZ_TEMPLATES.map((template) => {
          const { title, description } = templateLabel(template, locale);
          return (
            <li key={template.id}>
              <button type="button" className="template-card" data-template={template.id} onClick={() => onPick(template)}>
                <span className="quiz-art" data-color={template.quiz.color} aria-hidden="true"><QuizArtworkIcon icon={template.quiz.icon ?? 'sparkle'} /></span>
                <span className="template-card-text"><strong>{title}</strong><small>{description}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
