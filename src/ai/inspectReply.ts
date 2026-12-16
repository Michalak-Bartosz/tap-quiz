/**
 * The whole path from text copied out of an AI chat to quizzes ready to save, without saving anything:
 * find the JSON, tidy it, validate it, and describe what is wrong in a way the person and the assistant can act on.
 * The paste screen uses it for the live preview, the import for the real thing.
 */
import { validateQuiz, type Quiz, type QuestionKind } from '../domain';
import type { TranslationKey } from '../i18n';
import { extractQuizJson } from './extractQuizJson';
import { normalizeAiQuiz } from './normalizeAiQuiz';
import { fixRequestText, quizProblems, type QuizProblem } from './quizIssues';

type Translate = (key: TranslationKey, values?: Record<string, string | number>) => string;

export type ReplySummary = { title: string; questions: number; kinds: QuestionKind[] };

export type ReplyInspection =
  | { state: 'empty' }
  | { state: 'broken'; kind: 'noJson' | 'syntax' | 'truncated'; detail?: string; fixRequest: string }
  | { state: 'invalid'; problems: QuizProblem[]; fixRequest: string; salvage?: { quizzes: Quiz[]; dropped: number[]; summary: ReplySummary[] } }
  | { state: 'ready'; quizzes: Quiz[]; summary: ReplySummary[] };

const summarize = (quiz: Quiz): ReplySummary => ({
  title: quiz.title,
  questions: quiz.questions.length,
  kinds: [...new Set(quiz.questions.map((question) => question.kind ?? 'CHOICE'))] as QuestionKind[],
});

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** The quiz without the questions that have problems (and their translations), when what is left is a valid quiz. */
function withoutBrokenQuestions(candidate: unknown, problems: QuizProblem[]): { quiz: Quiz; dropped: number[] } | undefined {
  if (!isRecord(candidate) || !Array.isArray(candidate.questions)) return undefined;
  if (problems.some((problem) => problem.question === undefined)) return undefined;
  const dropped = [...new Set(problems.map((problem) => problem.question as number))].sort((a, b) => a - b);
  const kept = candidate.questions.filter((_, index) => !dropped.includes(index + 1));
  if (!kept.length) return undefined;
  const ids = new Set(kept.map((question) => (isRecord(question) ? question.id : undefined)));
  const translations = isRecord(candidate.translations)
    ? Object.fromEntries(Object.entries(candidate.translations).map(([language, entry]) => [
      language,
      isRecord(entry) && isRecord(entry.questions)
        ? { ...entry, questions: Object.fromEntries(Object.entries(entry.questions).filter(([id]) => ids.has(id))) }
        : entry,
    ]))
    : undefined;
  const result = validateQuiz({ ...candidate, questions: kept, ...(translations ? { translations } : {}) });
  return result.quiz ? { quiz: result.quiz, dropped } : undefined;
}

export function inspectReply(text: string, t: Translate, docsBase: string): ReplyInspection {
  if (!text.trim()) return { state: 'empty' };
  const extracted = extractQuizJson(text);
  if (!extracted.ok) {
    if (extracted.reason === 'empty') return { state: 'empty' };
    const fixRequest = extracted.reason === 'syntax'
      ? fixRequestText([], docsBase, extracted.detail)
      : extracted.reason === 'truncated'
        ? `Your reply was cut off before the JSON ended. Send the complete quiz again as one JSON object in a single \`\`\`json code block, with fewer questions if needed, as described at ${docsBase}format/`
        : `I could not find a JSON quiz in your reply. Reply with the quiz as one JSON object in a single \`\`\`json code block, as described at ${docsBase}format/`;
    return { state: 'broken', kind: extracted.reason, detail: extracted.detail, fixRequest };
  }
  const normalized = normalizeAiQuiz(extracted.value);
  const candidates = Array.isArray(normalized) ? normalized : [normalized];
  const valid: Quiz[] = [];
  const problems: QuizProblem[] = [];
  candidates.forEach((candidate, index) => {
    const result = validateQuiz(candidate);
    if (result.quiz) { valid.push(result.quiz); return; }
    const found = quizProblems(candidate, t);
    problems.push(...(candidates.length > 1 ? found.map((problem) => ({ ...problem, path: `[${index}].${problem.path}` })) : found));
  });
  if (!problems.length && valid.length) return { state: 'ready', quizzes: valid, summary: valid.map(summarize) };
  const list = problems.length ? problems : [{ path: 'quiz', message: t('importErrNoQuizzes'), raw: 'No quiz found.' }];
  // Only a single quiz with bad questions can be rescued; the person decides whether that is good enough.
  const salvaged = candidates.length === 1 && !valid.length ? withoutBrokenQuestions(candidates[0], quizProblems(candidates[0], t, 1000)) : undefined;
  return {
    state: 'invalid', problems: list, fixRequest: fixRequestText(list, docsBase),
    ...(salvaged ? { salvage: { quizzes: [salvaged.quiz], dropped: salvaged.dropped, summary: [summarize(salvaged.quiz)] } } : {}),
  };
}
