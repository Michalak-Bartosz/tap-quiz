import { it, expect } from 'vitest';
import { DEFAULT_DEMO_QUIZ, validateQuiz, collectQuizIssues, toQuizPackage, pruneTranslations, localizeQuiz } from '../domain';
import { normalizeAiQuiz, clampQuizText } from '../ai/normalizeAiQuiz';
import { quizProblems } from '../ai/quizIssues';
import { extractQuizJson } from '../ai/extractQuizJson';

let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const junk = () => [null, undefined, 0, -1, 1e999, NaN, '', ' ', 'x'.repeat(500), [], {}, [null], { a: 1 }, true, '🙂', '__proto__', 1.5][Math.floor(rnd() * 17)];
function mutate(value: any, depth = 0): any {
  if (rnd() < 0.08) return junk();
  if (Array.isArray(value)) return value.map((v) => mutate(v, depth + 1)).filter(() => rnd() > 0.05);
  if (value && typeof value === 'object') {
    const out: any = {};
    for (const [k, v] of Object.entries(value)) { if (rnd() < 0.05) continue; out[rnd() < 0.03 ? k + 'x' : k] = mutate(v, depth + 1); }
    if (rnd() < 0.05) out['__proto__'] = junk();
    if (rnd() < 0.05) out.constructor = junk();
    return out;
  }
  return value;
}
it('never throws on mutated quizzes', () => {
  const base = JSON.parse(JSON.stringify(toQuizPackage(DEFAULT_DEMO_QUIZ)));
  const failures: string[] = [];
  for (let i = 0; i < 3000; i += 1) {
    const input = mutate(base);
    const t = (k: any) => String(k);
    try {
      const norm = normalizeAiQuiz(clampQuizText(input));
      for (const candidate of [input, norm]) {
        const r = validateQuiz(candidate);
        collectQuizIssues(candidate as any);
        quizProblems(candidate, t as any);
        if (r.quiz) { pruneTranslations(r.quiz); localizeQuiz(r.quiz, 'pl'); localizeQuiz(r.quiz, 'en'); }
      }
      extractQuizJson(JSON.stringify(input) ?? 'x');
    } catch (error) {
      failures.push(`${i}: ${(error as Error).message.slice(0, 100)} :: ${JSON.stringify(input)?.slice(0, 120)}`);
      if (failures.length > 5) break;
    }
  }
  expect(failures).toEqual([]);
}, 30_000); // ~3 s alone, but CI runs it next to dozens of other workers
