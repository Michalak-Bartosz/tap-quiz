import type { QuizIssue } from '../domain';
import type { TranslationKey } from '../i18n';
import type { EditorText } from './editorText';

type Props = {
  issues: readonly QuizIssue[];
  t: (key: TranslationKey) => string;
  tx: EditorText;
  /** Jump to the field that has the problem (a question index, or undefined for the quiz title). */
  onGo: (questionIndex: number | undefined) => void;
};

/** After a failed save: every problem in one list, each item takes the author to where it can be fixed. */
export function IssueSummary({ issues, t, tx, onGo }: Props) {
  if (!issues.length) return null;
  return (
    <section className="issue-summary" aria-labelledby="issue-summary-title">
      <h2 id="issue-summary-title">{tx('summaryTitle')}</h2>
      <ul>
        {issues.map((issue, i) => (
          <li key={i}>
            <button type="button" className="issue-summary-link" onClick={() => onGo(issue.questionIndex)}>
              {issue.questionIndex !== undefined ? `${tx('summaryQuestion', { n: issue.questionIndex + 1 })}: ` : ''}{t(`issue_${issue.code}` as TranslationKey)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
