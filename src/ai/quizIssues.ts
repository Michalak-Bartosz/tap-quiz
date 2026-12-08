/** Turns validation failures into messages the person can read (localised) and an English request the AI can act on. */
import { issueCodeFor, quizPackageSchema } from '../domain';
import type { TranslationKey } from '../i18n';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

export type QuizProblem = {
  /** JSON path such as `questions[2].options`. */
  path: string;
  /** Question number (1-based) when the problem belongs to a question. */
  question?: number;
  message: string;
  /** The schema's own English message. */
  raw: string;
};

export function formatPath(path: ReadonlyArray<PropertyKey>): string {
  return path.reduce<string>((text, part) => typeof part === 'number'
    ? `${text}[${part}]`
    : `${text}${text ? '.' : ''}${String(part)}`, '');
}

export function quizProblems(value: unknown, t: Translate, limit = 12): QuizProblem[] {
  const parsed = quizPackageSchema.safeParse(value);
  if (parsed.success) return [];
  const seen = new Set<string>();
  const problems: QuizProblem[] = [];
  for (const issue of parsed.error.issues) {
    const path = formatPath(issue.path);
    const key = `${path}|${issue.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const code = issueCodeFor(issue.path, issue.message);
    const [root, index] = issue.path;
    const known = code !== 'other' ? t(`issue_${code}` as TranslationKey) : undefined;
    problems.push({
      path: path || 'quiz',
      ...(root === 'questions' && typeof index === 'number' ? { question: index + 1 } : {}),
      message: known ?? issue.message,
      raw: issue.message,
    });
    if (problems.length >= limit) break;
  }
  return problems;
}

/** English text to paste back to the assistant. */
export function fixRequestText(problems: QuizProblem[], docsUrl: string, syntaxError?: string): string {
  const intro = 'The JSON you gave me could not be imported into TapQuiz. Please fix it and reply with the complete corrected quiz as one JSON object in a single ```json code block.';
  if (syntaxError) return `${intro}\n\nThe text is not valid JSON: ${syntaxError}\nUse double quotes, no comments, no trailing commas, and nothing but JSON inside the code block.`;
  return `${intro}\n\nProblems:\n${problems.map((problem) => `- ${problem.path}: ${problem.raw}`).join('\n')}\n\nKeep everything that is already correct. The format is described at ${docsUrl}format/`;
}
