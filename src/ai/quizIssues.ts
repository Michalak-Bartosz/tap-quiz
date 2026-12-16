/** Turns validation failures into messages the person can read (localised) and an English request the AI can act on. */
import { issueCodeFor, quizPackageSchema, withQuestionIds } from '../domain';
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
  /** The offending value, shortened, so the assistant can find it (absent when it is missing). */
  got?: string;
  /** The id the assistant gave the question. */
  questionId?: string;
};

const GOT_MAX = 60;

function valueAt(root: unknown, path: ReadonlyArray<PropertyKey>): unknown {
  let current = root;
  for (const part of path) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<PropertyKey, unknown>)[part];
  }
  return current;
}

function shorten(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const text = typeof value === 'string' ? JSON.stringify(value) : JSON.stringify(value) ?? String(value);
  return text.length > GOT_MAX ? `${text.slice(0, GOT_MAX - 1)}…` : text;
}

function formatPath(path: ReadonlyArray<PropertyKey>): string {
  return path.reduce<string>((text, part) => typeof part === 'number'
    ? `${text}[${part}]`
    : `${text}${text ? '.' : ''}${String(part)}`, '');
}

export function quizProblems(input: unknown, t: Translate, limit = 12): QuizProblem[] {
  const value = withQuestionIds(input);
  const parsed = quizPackageSchema.safeParse(value);
  if (parsed.success) return [];
  const seen = new Set<string>();
  const problems: QuizProblem[] = [];
  for (const issue of parsed.error.issues) {
    const path = formatPath(issue.path);
    const key = `${path}|${issue.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const code = issueCodeFor(issue.path, issue.message, issue.code);
    const [root, index] = issue.path;
    const question = root === 'questions' && typeof index === 'number' ? valueAt(value, ['questions', index]) : undefined;
    const questionId = question && typeof question === 'object' && typeof (question as { id?: unknown }).id === 'string' ? (question as { id: string }).id : undefined;
    const got = shorten(valueAt(value, issue.path));
    const known = code !== 'other' ? t(`issue_${code}` as TranslationKey) : undefined;
    problems.push({
      path: path || 'quiz',
      ...(root === 'questions' && typeof index === 'number' ? { question: index + 1 } : {}),
      message: known ?? issue.message,
      raw: issue.message,
      ...(got !== undefined && issue.path.length > 0 ? { got } : {}),
      ...(questionId ? { questionId } : {}),
    });
    if (problems.length >= limit) break;
  }
  return problems;
}

/** English text to paste back to the assistant. */
export function fixRequestText(problems: QuizProblem[], docsUrl: string, syntaxError?: string): string {
  const intro = 'The JSON you gave me could not be imported into TapQuiz. Please fix it and reply with the complete corrected quiz as one JSON object in a single ```json code block.';
  if (syntaxError) return `${intro}\n\nThe text is not valid JSON: ${syntaxError}\nUse double quotes, no comments, no trailing commas, and nothing but JSON inside the code block.`;
  const lines = problems.map((problem) => {
    const where = [problem.questionId ? `question ${problem.questionId}` : '', problem.got !== undefined ? `currently ${problem.got}` : ''].filter(Boolean).join('; ');
    return `- ${problem.path}: ${problem.raw}${where ? ` (${where})` : ''}`;
  });
  return `${intro}\n\nProblems:\n${lines.join('\n')}\n\nKeep everything that is already correct, and check the other questions for the same mistakes. The format is described at ${docsUrl}format/`;
}
