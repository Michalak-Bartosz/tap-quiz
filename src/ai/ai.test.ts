import { describe, expect, it } from 'vitest';
import { QUESTION_KINDS, QUIZ_COLOR_IDS, QUIZ_ICON_IDS, QUIZ_LANGUAGES, validateQuiz } from '../domain';
import { copy } from '../i18n';
import { buildPrompt } from './buildPrompt';
import { extractQuizJson, repairJson } from './extractQuizJson';
import { clampQuizText, normalizeAiQuiz } from './normalizeAiQuiz';
import { QUIZ_FORMAT_TEXT } from './quizFormat';
import { fixRequestText, quizProblems } from './quizIssues';

const files = import.meta.glob(['../../docs/**/*.{md,json,txt}', '../../public/llms.txt'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = (path: string): string => {
  const text = files[`../../${path}`];
  if (text === undefined) throw new Error(`Missing ${path}`);
  return text;
};
const example = JSON.parse(read('docs/en/ai/example-quiz.json')) as Record<string, unknown>;
const t = (key: Parameters<typeof copy>[1]) => copy('en', key);

describe('extractQuizJson comments before closing brackets', () => {
  it('removes a trailing comma followed by a comment', () => {
    expect(extractQuizJson('{"title":"x","questions":[1,2, // c\n],}')).toEqual({ ok: true, value: { title: 'x', questions: [1, 2] } });
    expect(extractQuizJson('{"questions":[1, /* c */ ]}')).toEqual({ ok: true, value: { questions: [1] } });
  });
});

describe('extractQuizJson', () => {
  const quiz = { title: 'Q', questions: [{ id: 'q1', text: 'abc', options: ['a', 'b'], correctOptionIndex: 0 }] };
  it('reads bare JSON', () => expect(extractQuizJson(JSON.stringify(quiz))).toEqual({ ok: true, value: quiz }));
  it('reads a fenced block surrounded by prose', () => {
    const text = `Sure! Here is your quiz:\n\n\`\`\`json\n${JSON.stringify(quiz, null, 2)}\n\`\`\`\n\nHave fun {with} it.`;
    expect(extractQuizJson(text)).toEqual({ ok: true, value: quiz });
  });
  it('reads JSON without a fence inside prose', () => {
    expect(extractQuizJson(`Here you go: ${JSON.stringify(quiz)} Enjoy [!]`)).toEqual({ ok: true, value: quiz });
  });
  it('tolerates comments and trailing commas but not inside strings', () => {
    const text = '{"title": "A // not a comment", // note\n "questions": [{"id":"q1","text":"x, ]","options":["a","b",],"correctOptionIndex":0,},],}';
    const result = extractQuizJson(text);
    expect(result.ok).toBe(true);
    if (result.ok) expect((result.value as { title: string }).title).toBe('A // not a comment');
  });
  it('unwraps { quiz } and picks the quiz over other JSON in the text', () => {
    const text = `Settings: {"a":1}\n\`\`\`json\n${JSON.stringify({ quiz })}\n\`\`\``;
    expect(extractQuizJson(text)).toEqual({ ok: true, value: quiz });
  });
  it('accepts an array of quizzes', () => expect(extractQuizJson(JSON.stringify([quiz, quiz]))).toEqual({ ok: true, value: [quiz, quiz] }));
  it('reports empty, missing and broken JSON', () => {
    expect(extractQuizJson('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(extractQuizJson('I could not do that.')).toEqual({ ok: false, reason: 'noJson' });
    const broken = extractQuizJson('{"title": "x", "questions": [');
    expect(broken.ok).toBe(false);
  });
  it('reports a syntax error with detail', () => {
    const result = extractQuizJson('```json\n{"title": "x" "questions": []}\n```');
    expect(result).toMatchObject({ ok: false, reason: 'syntax' });
  });
  it('recognises a reply that was cut off instead of importing a fragment', () => {
    const cut = JSON.stringify({ title: 'Space', questions: [{ text: 'Q?', options: ['a', 'b'], correctOptionIndex: 0 }] }).slice(0, 60);
    expect(extractQuizJson(cut)).toEqual({ ok: false, reason: 'truncated' });
    expect(extractQuizJson('Here it is:\n```json\n' + cut)).toEqual({ ok: false, reason: 'truncated' });
  });
  it('accepts typographic quotes', () => expect(extractQuizJson('{\u201Ctitle\u201D: \u201CX\u201D, \u201Cquestions\u201D: []}')).toEqual({ ok: true, value: { title: 'X', questions: [] } }));
  it('repairs only outside strings', () => expect(repairJson('{"a": "x,}"}')).toBe('{"a": "x,}"}'));
});

describe('normalizeAiQuiz', () => {
  it('fills ids, kinds and defaults and drops nulls and wrong translations', () => {
    const normalized = normalizeAiQuiz({
      title: 'T', language: 'en', description: null,
      translations: { en: { title: 'dup' }, pl: { title: 'Tytuł', description: '', questions: {} } },
      questions: [
        { text: 'Pick one', kind: 'multiple choice', options: ['a', 'b'], correctOptionIndex: '1', timeLimit: '200', imageUrl: '' },
        { text: 'Roughly?', slider: { min: 0, max: 10, step: 1, correct: '5', tolerance: null } },
        { text: 'Name it', acceptedAnswers: ['x'] },
        { id: 7, text: 'Order', kind: 'ordering', options: ['1', '2'] },
      ],
    }) as { questions: Array<Record<string, unknown>>; translations: Record<string, unknown>; description?: unknown };
    expect(normalized.description).toBeUndefined();
    expect(Object.keys(normalized.translations)).toEqual(['pl']);
    expect(normalized.questions[0]).toMatchObject({ id: 'q1', kind: 'CHOICE', correctOptionIndex: 1, timeLimit: 120 });
    expect(normalized.questions[0]).not.toHaveProperty('imageUrl');
    expect(normalized.questions[1]).toMatchObject({ id: 'q2', kind: 'SLIDER', options: [], correctOptionIndex: 0 });
    expect(normalized.questions[2]).toMatchObject({ kind: 'TEXT', options: [], correctOptionIndex: 0 });
    expect(normalized.questions[3]).toMatchObject({ id: '7', correctOptionIndex: 0 });
    expect(validateQuiz(normalized).quiz).toBeDefined();
  });
});

describe('quiz problems', () => {
  it('lists precise, localised problems and builds an English fix request', () => {
    const bad = { title: 'T', questions: [{ id: 'q1', text: 'ok?', options: ['only'], correctOptionIndex: 0 }] };
    const problems = quizProblems(bad, t);
    expect(problems[0]).toMatchObject({ path: 'questions[0].options', question: 1, message: copy('en', 'issue_answerCount') });
    expect(fixRequestText(problems, 'https://x/docs/ai/')).toContain('- questions[0].options:');
    expect(fixRequestText([], 'https://x/docs/ai/', 'Unexpected token')).toContain('not valid JSON');
  });
});

describe('buildPrompt', () => {
  const base = {
    topic: 'Volcanoes', language: 'en' as const, extraLanguages: [], count: 8, difficulty: 'hard' as const, kinds: ['CHOICE' as const, 'SLIDER' as const],
    notes: '', includeFormat: true, docsUrl: 'https://example.com/tap-quiz/docs/ai/', formatText: QUIZ_FORMAT_TEXT, locale: 'en' as const,
  };
  it('includes the topic, link and embedded format', () => {
    const prompt = buildPrompt(base);
    expect(prompt).toContain('Volcanoes');
    expect(prompt).toContain('https://example.com/tap-quiz/docs/ai/quiz-format.txt');
    expect(prompt).toContain('Number of questions: 8');
    expect(prompt).toContain('CHOICE, SLIDER');
    expect(prompt).toContain(QUIZ_FORMAT_TEXT);
  });
  it('is short without the embedded format and localised in Polish', () => {
    const short = buildPrompt({ ...base, includeFormat: false, locale: 'pl', extraLanguages: ['pl'], language: 'en' });
    expect(short).not.toContain(QUIZ_FORMAT_TEXT);
    expect(short).toContain('Liczba pytań: 8');
    expect(short).toContain('tłumaczenia');
  });
});

describe('every question type and option from the prompt imports', () => {
  const importText = (value: unknown) => validateQuiz(normalizeAiQuiz(value));
  const kindExamples = QUIZ_FORMAT_TEXT.split('\n').filter((line) => line.startsWith('  {"id"')).map((line) => JSON.parse(line) as Record<string, unknown>);
  it('the format text has an example for each kind and each one is valid', () => {
    expect(kindExamples.map((entry) => entry.kind)).toEqual([...QUESTION_KINDS]);
    for (const entry of kindExamples) {
      const result = importText({ title: 'T', language: 'en', questions: [entry] });
      expect(result.error, String(entry.kind)).toBeUndefined();
    }
    expect(importText({ title: 'T', language: 'en', questions: kindExamples }).quiz?.questions).toHaveLength(QUESTION_KINDS.length);
  });
  it('the prompt describes every selected kind and asks to mix them', () => {
    const prompt = buildPrompt({ topic: 'x', language: 'en', extraLanguages: [], count: 10, difficulty: 'mixed', kinds: [...QUESTION_KINDS],
      notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' });
    for (const kind of QUESTION_KINDS) expect(prompt).toContain(`- ${kind}:`);
    expect(prompt).toContain('at least once');
    const only = buildPrompt({ topic: 'x', language: 'pl', extraLanguages: [], count: 5, difficulty: 'easy', kinds: ['TEXT'],
      notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'pl' });
    expect(only).toContain('- TEXT:');
    expect(only).not.toContain('- SLIDER:');
    expect(only).not.toContain('co najmniej raz');
  });
  it('mentions media only when requested', () => {
    const options = { topic: 'x', language: 'en' as const, extraLanguages: [], count: 5, difficulty: 'easy' as const, kinds: ['CHOICE' as const],
      notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' as const };
    expect(buildPrompt(options)).not.toContain('Media:');
    expect(buildPrompt({ ...options, useMedia: true })).toContain('ONLY links I supplied');
  });
  it('accepts media on any kind, with sloppy source types', () => {
    const base = { text: 'What do you see?', options: ['a', 'b'], correctOptionIndex: 0 };
    const result = importText({ title: 'T', language: 'en', questions: [
      { id: 'q1', ...base, imageUrl: 'https://example.com/a.png' },
      { id: 'q2', ...base, audioUrl: 'https://example.com/a.mp3', audioStartSec: 2, audioEndSec: 8 },
      { id: 'q3', ...base, youtubeVideoId: 'https://youtu.be/dQw4w9WgXcQ', audioStartSec: '5', audioDurationSec: '6' },
      { id: 'q4', ...base, audioUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      { id: 'q5', kind: 'TEXT', text: 'Name it', acceptedAnswers: ['x'], audioSourceType: 'URL', audioUrl: 'https://example.com/b.ogg', imageUrl: 'https://example.com/b.jpg' },
    ] });
    expect(result.error).toBeUndefined();
    const questions = result.quiz?.questions ?? [];
    expect(questions[2]).toMatchObject({ audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioDurationSec: 6 });
    expect(questions[3]).toMatchObject({ audioSourceType: 'youtube' });
    expect(questions[4]).toMatchObject({ audioSourceType: 'url' });
  });
  it('drops uploads the assistant cannot provide and accepts boolean true/false answers', () => {
    const result = importText({ title: 'T', language: 'en', questions: [
      { id: 'q1', kind: 'TRUE_FALSE', text: 'Water is wet', options: ['True', 'False'], correctOptionIndex: false, audioSourceType: 'upload', uploadedMediaId: 'x' },
    ] });
    expect(result.error).toBeUndefined();
    expect(result.quiz?.questions[0]).toMatchObject({ correctOptionIndex: 1 });
  });
});

describe('published AI documentation', () => {
  it('example quiz is valid and covers every question kind', () => {
    const result = validateQuiz(example);
    expect(result.error).toBeUndefined();
    expect(new Set(result.quiz?.questions.map((question) => question.kind))).toEqual(new Set(QUESTION_KINDS));
  });
  it('lists the real enums in the format text and the JSON Schema', () => {
    const schema = JSON.parse(read('docs/en/ai/quiz-schema.json')) as { properties: { icon: { enum: string[] }; color: { enum: string[] }; language: { enum: string[] } } };
    expect(schema.properties.icon.enum).toEqual([...QUIZ_ICON_IDS]);
    expect(schema.properties.color.enum).toEqual([...QUIZ_COLOR_IDS]);
    expect(schema.properties.language.enum).toEqual([...QUIZ_LANGUAGES]);
    for (const id of [...QUIZ_ICON_IDS, ...QUIZ_COLOR_IDS, ...QUESTION_KINDS]) expect(QUIZ_FORMAT_TEXT).toContain(id);
    for (const page of ['docs/en/ai/format.md', 'docs/pl/ai/format.md']) {
      const text = read(page);
      for (const id of [...QUIZ_ICON_IDS, ...QUIZ_COLOR_IDS, ...QUESTION_KINDS]) expect(text).toContain(id);
    }
  });
  it('embeds the example verbatim in both example pages', () => {
    const json = read('docs/en/ai/example-quiz.json').trim();
    expect(read('docs/en/ai/examples.md')).toContain(json);
    expect(read('docs/pl/ai/examples.md')).toContain(json);
  });
  it('serves the same llms.txt from the app root and the docs', () => {
    expect(read('public/llms.txt')).toBe(read('docs/llms.txt'));
  });
});

describe('clampQuizText', () => {
  it('cuts titles to 70 and descriptions to 180 characters, in translations too', () => {
    const quiz = clampQuizText({ title: 'T'.repeat(100), description: 'd'.repeat(200), translations: { pl: { title: 'x'.repeat(90), questions: {} } } }) as {
      title: string; description: string; translations: { pl: { title: string; description?: string } };
    };
    expect(quiz.title).toHaveLength(70);
    expect(quiz.description).toHaveLength(180);
    expect(quiz.translations.pl.title).toHaveLength(70);
    expect(quiz.translations.pl).not.toHaveProperty('description');
  });
});
