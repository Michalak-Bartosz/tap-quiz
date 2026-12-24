import { emptyTranslation, questionKindOf, type Question, type Quiz, type QuizLanguage, type QuizTranslation, type TranslatedQuestion } from '../domain';
import { PART_LABEL_MAX_LENGTH, PART_VALUE_MAX_LENGTH, TEXT_MAX_ACCEPTED, TEXT_MAX_LENGTH } from '../quiz/questionTypes';
import type { Locale } from '../i18n';
import { Icon } from '../ui/Icon';
import type { EditorText } from './editorText';
import { QuestionPager } from './QuestionPager';
import { languageName, type TranslationText } from './translationText';

type Props = {
  quiz: Quiz;
  language: QuizLanguage;
  /** The question being translated, or null for the quiz title and description. */
  question: Question | null;
  index: number;
  locale: Locale;
  tl: TranslationText;
  tx: EditorText;
  onStep: (step: -1 | 1) => void;
  onChange: (translation: QuizTranslation) => void;
};

function Original({ text, tl, language, locale }: { text: string; tl: TranslationText; language: QuizLanguage; locale: Locale }) {
  return <span className="translation-original" title={tl('original', { language: languageName(language, locale) })}>{text.trim() || '—'}</span>;
}

/** Side-by-side translation entry: the original text is shown above every field. */
export function TranslationForm({ quiz, language, question, index, locale, tl, tx, onStep, onChange }: Props) {
  const base = quiz.language ?? 'en';
  const translation = quiz.translations?.[language] ?? emptyTranslation(quiz);
  const originalOf = (text: string) => <Original text={text} tl={tl} language={base} locale={locale} />;

  if (!question) {
    return (
      <div className="question-editor translation-form">
        <header className="editor-head"><div><p className="eyebrow">{tl('translating', { language: languageName(language, locale) })}</p><h2>{quiz.title.trim() || tl('titleField')}</h2></div></header>
        <section className="editor-card">
          <label>{tl('titleField')}{originalOf(quiz.title)}
            <input value={translation.title} maxLength={70} onChange={(event) => onChange({ ...translation, title: event.target.value })} />
          </label>
          <label>{tl('descriptionField')}{originalOf(quiz.description)}
            <textarea rows={3} value={translation.description} maxLength={180} onChange={(event) => onChange({ ...translation, description: event.target.value })} />
          </label>
          <small className="field-hint">{tl('untranslatedHint')}</small>
        </section>
      </div>
    );
  }

  const kind = questionKindOf(question);
  const entry: TranslatedQuestion = translation.questions[question.id] ?? { text: '', options: question.options.map(() => '') };
  const patch = (next: Partial<TranslatedQuestion>) => onChange({
    ...translation,
    questions: { ...translation.questions, [question.id]: { ...entry, options: question.options.map((_o, i) => entry.options[i] ?? ''), ...next } },
  });
  const accepted = entry.acceptedAnswers ?? [];
  const patchPart = (id: string, next: { label?: string; value?: string }) =>
    patch({ parts: { ...entry.parts, [id]: { label: '', value: '', ...entry.parts?.[id], ...next } } });

  return (
    <div className="question-editor translation-form">
      <header className="editor-head">
        <div><p className="eyebrow">{tl('translating', { language: languageName(language, locale) })} · {index + 1} / {quiz.questions.length}</p><h2>{question.text.trim() || tl('questionField')}</h2></div>
        <div className="question-actions"><QuestionPager index={index} total={quiz.questions.length} tx={tx} onStep={onStep} /></div>
      </header>
      <section className="editor-card">
        <label>{tl('questionField')}{originalOf(question.text)}
          <textarea rows={3} maxLength={300} value={entry.text} onChange={(event) => patch({ text: event.target.value })} />
        </label>
      </section>
      {kind === 'TEXT' ? (
        <section className="editor-card">
          <h3>{tl('acceptedField')}</h3>
          {(question.acceptedAnswers ?? []).length > 0 && <div className="translation-original-list">{(question.acceptedAnswers ?? []).map((answer, i) => <span key={i}>{answer}</span>)}</div>}
          {accepted.map((answer, i) => (
            <div className="translation-row" key={i}>
              <input value={answer} maxLength={TEXT_MAX_LENGTH} placeholder={tl('acceptedPlaceholder')} aria-label={`${tl('acceptedPlaceholder')} ${i + 1}`}
                onChange={(event) => patch({ acceptedAnswers: accepted.map((item, j) => j === i ? event.target.value : item) })} />
              <button type="button" className="icon-button" aria-label={tl('acceptedRemove')} onClick={() => patch({ acceptedAnswers: accepted.filter((_item, j) => j !== i) })}><Icon name="delete" /></button>
            </div>
          ))}
          {accepted.length < TEXT_MAX_ACCEPTED && <button type="button" className="button button-quiet" onClick={() => patch({ acceptedAnswers: [...accepted, ''] })}><Icon name="add" size="1em" /> {tl('acceptedAdd')}</button>}
        </section>
      ) : kind === 'ORAL' && question.parts?.length ? (
        <section className="editor-card">
          {question.parts.map((part, i) => (
            <div className="translation-part" key={part.id}>
              <label>{tl('partLabelField', { n: i + 1 })}{originalOf(part.label)}
                <input value={entry.parts?.[part.id]?.label ?? ''} maxLength={PART_LABEL_MAX_LENGTH} onChange={(event) => patchPart(part.id, { label: event.target.value })} />
              </label>
              <label>{tl('partValueField', { n: i + 1 })}{originalOf(part.value)}
                <input value={entry.parts?.[part.id]?.value ?? ''} maxLength={PART_VALUE_MAX_LENGTH} onChange={(event) => patchPart(part.id, { value: event.target.value })} />
              </label>
            </div>
          ))}
        </section>
      ) : kind === 'SLIDER' ? (
        <small className="field-hint">{tl('sliderNote')}</small>
      ) : (
        <section className="editor-card">
          {question.options.length === 0 && <h3>{tl('noTranslatable')}</h3>}
          {question.options.map((option, i) => (
            <label key={i}>{tl('answerField', { letter: String.fromCharCode(65 + i) })}{originalOf(option)}
              <input value={entry.options[i] ?? ''} maxLength={150} onChange={(event) => patch({ options: question.options.map((_o, j) => j === i ? event.target.value : entry.options[j] ?? '') })} />
            </label>
          ))}
        </section>
      )}
      <small className="field-hint">{tl('untranslatedHint')}</small>
    </div>
  );
}
