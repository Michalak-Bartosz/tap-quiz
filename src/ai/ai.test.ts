import { describe, expect, it } from 'vitest';
import { ALL_QUESTION_KINDS, QUESTION_KINDS, QUIZ_COLOR_IDS, QUIZ_ICON_IDS, QUIZ_LANGUAGES, validateQuiz } from '../domain';
import { copy } from '../i18n';
import { ROOM_PRESET_IDS } from '../game/rulePresetIds';
import { portableQuiz } from '../app/library/quizExport';
import { DEMO_QUIZZES } from '../demo/demoQuizzes';
import { buildPrompt } from './buildPrompt';
import { inspectReply } from './inspectReply';
import { allowedKinds, defaultSettings, sanitizeSettings, settingsToOptions } from './promptSettings';
import { PROMPT_SCENARIOS, matchingScenario } from './scenarios';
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
  it('takes a comment written right after a typographic closing quote', () => {
    const reply = '{\u201Ctitle\u201D: \u201CX\u201D /* the title */, \u201Cquestions\u201D: [\u201CA\u201D // the last one\n]}';
    expect(extractQuizJson(reply)).toEqual({ ok: true, value: { title: 'X', questions: ['A'] } });
  });
  it('keeps the quoted words inside a text when the JSON itself has typographic quotes', () => {
    const texts = ['Kto śpiewa „Hej”?', 'Po „Hej”, co dalej?', '„Hej”: czyje to?', 'Znasz „Hej”', 'He said "no", didn’t he?'];
    const reply = `{\u201Ctitle\u201D: \u201EX\u201D, \u201Cquestions\u201D: [${texts.map((text) => `\u201C${text}\u201D`).join(', ')}],}`;
    expect(extractQuizJson(reply)).toEqual({ ok: true, value: { title: 'X', questions: texts } });
  });
  it('repairs only outside strings', () => expect(repairJson('{"a": "x,}"}')).toBe('{"a": "x,}"}'));
});

describe('normalizeAiQuiz', () => {
  it('takes the file behind a Jamendo or Wikimedia page', () => {
    const made = normalizeAiQuiz({ questions: [
      { audioSourceType: 'url', audioUrl: 'https://www.jamendo.com/track/168/j-m-en-fous' },
      { audioUrl: 'https://commons.wikimedia.org/wiki/File:Church_bell.ogg', imageUrl: 'https://pl.wikipedia.org/wiki/Plik:Wawel zamek.jpg' },
      { audioSourceType: 'url', audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=168&format=mp31', imageUrl: 'https://commons.wikimedia.org/wiki/Special:FilePath/Wawel.jpg?width=1280' },
    ] }) as { questions: Array<Record<string, unknown>> };
    expect(made.questions.map((question) => [question.audioSourceType, question.audioUrl, question.imageUrl])).toEqual([
      ['url', 'https://prod-1.storage.jamendo.com/?trackid=168&format=mp32', undefined],
      ['url', 'https://commons.wikimedia.org/wiki/Special:FilePath/Church_bell.ogg', 'https://pl.wikipedia.org/wiki/Special:FilePath/Wawel%20zamek.jpg'],
      ['url', 'https://prod-1.storage.jamendo.com/?trackid=168&format=mp31', 'https://commons.wikimedia.org/wiki/Special:FilePath/Wawel.jpg?width=1280'],
    ]);
  });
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

describe('a YouTube link given as a plain link', () => {
  it('becomes a YouTube clip', () => {
    const made = normalizeAiQuiz({ questions: [{ audioSourceType: 'URL', audioUrl: 'https://youtu.be/dQw4w9WgXcQ' }, { audioSourceType: 'url', audioUrl: 'https://example.com/youtube-intro.mp3' }] }) as { questions: Array<Record<string, unknown>> };
    expect(made.questions[0]).toMatchObject({ audioSourceType: 'youtube', youtubeVideoId: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(made.questions[0].audioUrl).toBeUndefined();
    expect(made.questions[1]).toMatchObject({ audioSourceType: 'url', audioUrl: 'https://example.com/youtube-intro.mp3' });
  });
});

describe('a SoundCloud link given as a plain link', () => {
  it('becomes a SoundCloud clip when it is the link of one track', () => {
    const made = normalizeAiQuiz({ questions: ['https://m.soundcloud.com/a/b?si=1', 'https://soundcloud.com/a/sets/b', 'https://soundcloud.com/a'].map((audioUrl) => ({ audioSourceType: 'url', audioUrl })) }) as { questions: Array<Record<string, unknown>> };
    expect(made.questions.map((question) => question.audioSourceType)).toEqual(['soundcloud', 'url', 'url']);
    expect(made.questions[0].audioUrl).toBe('https://soundcloud.com/a/b');
  });

  it('keeps the key of a private track and writes a named SoundCloud clip the same way', () => {
    const made = normalizeAiQuiz({ questions: [
      { audioSourceType: 'url', audioUrl: 'https://soundcloud.com/a/b/s-Xyz12?si=1' },
      { audioSourceType: 'soundcloud', audioUrl: 'www.soundcloud.com/a/b?utm_source=x' },
    ] }) as { questions: Array<Record<string, unknown>> };
    expect(made.questions.map((question) => question.audioUrl)).toEqual(['https://soundcloud.com/a/b/s-Xyz12', 'https://soundcloud.com/a/b']);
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

describe('quiz problems for delivery, buzzer and parts', () => {
  const base = { id: 'q1', text: 'Name it', options: ['a', 'b'], correctOptionIndex: 0 };
  const codes = (question: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    quizProblems({ title: 'T', questions: [{ ...base, ...question }], ...extra }, t).map((problem) => problem.message);
  it('translates every rule of the new question fields', () => {
    const msg = (key: Parameters<typeof copy>[1]) => copy('en', key);
    expect(codes({ buzzer: { bid: true } })).toContain(msg('issue_buzzerSettings'));
    expect(codes({ single: { pick: 'random' } })).toContain(msg('issue_singleSettings'));
    expect(codes({ options: [], kind: 'ORAL', parts: [{ id: 'p1', label: 'x', value: 'y' }] })).toContain(msg('issue_oralNeedsBuzzer'));
    expect(codes({ delivery: 'buzzer', parts: [{ id: 'p1', label: 'x', value: 'y' }] })).toContain(msg('issue_partsKind'));
    expect(codes({ delivery: 'buzzer', buzzer: { dropWrongTile: true }, kind: 'TRUE_FALSE', options: ['t', 'f'] })).toContain(msg('issue_dropTileKind'));
    expect(codes({ delivery: 'buzzer', buzzer: { bid: true } })).toContain(msg('issue_bidNeedsClip'));
  });
  it('translates translation problems', () => {
    const translations = { en: { title: 'x', questions: {} } };
    expect(quizProblems({ title: 'T', language: 'en', questions: [base], translations }, t).map((problem) => problem.message)).toContain(copy('en', 'issue_translationBase'));
  });
  it('never leaves an English schema message in the Polish list', () => {
    const pl = (key: Parameters<typeof copy>[1]) => copy('pl', key);
    for (const key of ['issue_oralNeedsBuzzer', 'issue_buzzerKind', 'issue_translationOptions'] as const) expect(pl(key)).not.toBe(copy('en', key));
  });
});

describe('buildPrompt', () => {
  const base = {
    topic: 'Volcanoes', language: 'en' as const, extraLanguages: [], count: 8, difficulty: 'hard' as const, kinds: ['CHOICE' as const, 'SLIDER' as const],
    notes: '', includeFormat: true, docsUrl: 'https://example.com/tap-quiz/docs/ai/', formatText: QUIZ_FORMAT_TEXT, locale: 'en' as const,
  };
  it('asks for new questions only when adding to a quiz, without rules or appearance, and lists what exists', () => {
    const prompt = buildPrompt({ ...base, includeFormat: false, count: 2, rules: 'PARTY', icon: 'sparkle', addTo: { title: 'Volcano quiz', questions: ['Where is Etna?', 'What is magma?'] } });
    expect(prompt).toContain('Write 2 new questions to add to an existing TapQuiz quiz titled "Volcano quiz"');
    expect(prompt).toContain('1. Where is Etna?');
    expect(prompt).toContain('2. What is magma?');
    expect(prompt).toContain('ONLY the 2 new questions');
    expect(prompt).not.toContain('suggestedRules');
    expect(prompt).not.toContain('"icon"');
    const polish = buildPrompt({ ...base, locale: 'pl', count: 1, addTo: { title: 'Wulkany', questions: [] } });
    expect(polish).toContain('Napisz 1 nowe pytanie');
  });
  it('asks for a title when questions are added to a quiz that has none, instead of naming a placeholder', () => {
    for (const locale of ['en', 'pl'] as const) {
      const prompt = buildPrompt({ ...base, locale, addTo: { title: '  ', questions: ['Where is Etna?'] } });
      expect(prompt).not.toMatch(/untitled|bez tytułu/);
      expect(prompt).toContain(locale === 'pl' ? '"title" ustaw na krótki tytuł pasujący do pytań' : '"title" set to a short title that fits the questions');
    }
  });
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
    expect(kindExamples.map((entry) => entry.kind)).toEqual([...ALL_QUESTION_KINDS]);
    for (const entry of kindExamples) {
      const result = importText({ title: 'T', language: 'en', questions: [entry] });
      expect(result.error, String(entry.kind)).toBeUndefined();
    }
    expect(importText({ title: 'T', language: 'en', questions: kindExamples }).quiz?.questions).toHaveLength(ALL_QUESTION_KINDS.length);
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
  it('says where the media comes from', () => {
    const options = { topic: 'x', language: 'en' as const, extraLanguages: [], count: 5, difficulty: 'easy' as const, kinds: ['CHOICE' as const],
      notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' as const };
    expect(buildPrompt({ ...options, media: 'none' })).toContain('Text questions only');
    expect(buildPrompt({ ...options, media: 'mine' })).toContain('ONLY links I supplied');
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

describe('prompt options for rules, who answers and music', () => {
  const base = { topic: 'x', language: 'en' as const, extraLanguages: [], count: 10, difficulty: 'mixed' as const, kinds: ['CHOICE' as const],
    notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' as const };
  it('lets the assistant choose the rules by default and names every preset it may use', () => {
    const prompt = buildPrompt(base);
    for (const id of ROOM_PRESET_IDS) expect(prompt).toContain(id);
    expect(prompt).toContain('"icon"');
  });
  it('asks for a chosen preset, none, or buzzer and picked-player questions', () => {
    for (const id of ROOM_PRESET_IDS) expect(buildPrompt({ ...base, rules: id })).toContain(`"suggestedRules":"${id}"`);
    expect(buildPrompt({ ...base, rules: 'none' })).toContain('Do not set "suggestedRules"');
    const mixed = buildPrompt({ ...base, deliveries: ['buzzer', 'single'], kinds: ['CHOICE', 'ORAL'] });
    expect(mixed).toContain('"delivery":"buzzer"');
    expect(mixed).toContain('"delivery":"single"');
    expect(mixed).toContain('- ORAL:');
    expect(buildPrompt({ ...base, locale: 'pl', rules: 'MELODY' })).toContain('"suggestedRules":"MELODY"');
  });
  it('music mode implies media and asks for audio-only clips counted from their start', () => {
    const prompt = buildPrompt({ ...base, media: 'mine', musicClips: true });
    expect(prompt).toContain('ONLY links I supplied');
    expect(prompt).toContain('"answerFromClipStart":true');
    expect(prompt).toContain('"youtubeMode":"audio"');
    expect(buildPrompt({ ...base, media: 'mine' })).not.toContain('answerFromClipStart');
    expect(buildPrompt({ ...base, media: 'none', musicClips: true })).toContain('Search the web');
  });
});

describe('AI slips in rules, delivery and spoken answers are repaired', () => {
  const importText = (value: unknown) => validateQuiz(normalizeAiQuiz(value));
  it('reads rule names loosely and drops unknown ones', () => {
    const quiz = (suggestedRules: string) => ({ title: 'T', language: 'en', suggestedRules, questions: [{ id: 'q1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] });
    expect(importText(quiz('melody')).quiz?.suggestedRules).toBe('MELODY');
    expect(importText(quiz('Name that tune')).quiz?.suggestedRules).toBe('MELODY');
    expect(importText(quiz('one-of-ten')).quiz?.suggestedRules).toBe('ELIMINATION');
    expect(importText(quiz('Chaos')).error).toBeUndefined();
    expect(importText(quiz('Chaos')).quiz?.suggestedRules).toBeUndefined();
  });
  it('infers the delivery and cleans up the buzzer settings and parts', () => {
    const result = importText({ title: 'T', language: 'en', questions: [
      { id: 'q1', kind: 'ORAL', text: 'Which band?', buzzer: { answerSec: '15', wrongPenalty: 25, bid: 'false', afterWrong: 'Restart' },
        parts: [{ label: 'Artist', value: 'Queen', visibility: 'Shown' }, { id: 2, label: 'Title', value: 'Radio Ga Ga' }] },
      { id: 'q2', text: 'Pick one?', options: ['a', 'b'], correctOptionIndex: 0, buzzer: { dropWrongTile: 'true' } },
      { id: 'q3', kind: 'TEXT', text: 'Who is next?', acceptedAnswers: ['x'], single: { pick: 'Random' } },
      { id: 'q4', text: 'Everyone?', options: ['a', 'b'], correctOptionIndex: 0, delivery: 'all' },
    ] });
    expect(result.error).toBeUndefined();
    const [oral, choice, text, all] = result.quiz?.questions ?? [];
    expect(oral).toMatchObject({ delivery: 'buzzer', buzzer: { answerSec: 15, wrongPenalty: 0.25, bid: false, afterWrong: 'restart' } });
    expect(oral.parts?.map((part) => [part.id, Object.keys(part).includes('visibility')])).toEqual([['p1', false], ['2', false]]);
    expect(choice).toMatchObject({ delivery: 'buzzer', buzzer: { dropWrongTile: true } });
    expect(text).toMatchObject({ delivery: 'single', single: { pick: 'random' } });
    expect(all.delivery).toBeUndefined();
  });
});

describe('published AI documentation', () => {
  it('the name-that-tune example is valid and uses rules, buzzer, single and spoken answers', () => {
    const result = validateQuiz(JSON.parse(read('docs/en/ai/example-music-quiz.json')));
    expect(result.error).toBeUndefined();
    expect(result.quiz?.suggestedRules).toBe('MELODY');
    expect(new Set(result.quiz?.questions.map((question) => question.delivery))).toEqual(new Set(['buzzer', 'single', undefined]));
    expect(result.quiz?.questions.some((question) => question.kind === 'ORAL' && question.answerFromClipStart)).toBe(true);
    const json = read('docs/en/ai/example-music-quiz.json').trim();
    expect(read('docs/en/ai/examples.md')).toContain(json);
    expect(read('docs/pl/ai/examples.md')).toContain(json);
  });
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

describe('prompt structure', () => {
  const base = {
    topic: 'Volcanoes', language: 'en' as const, extraLanguages: ['pl' as const], count: 8, difficulty: 'hard' as const, kinds: ['CHOICE' as const],
    notes: '', includeFormat: true, docsUrl: 'https://example.com/docs/ai/', formatText: QUIZ_FORMAT_TEXT, locale: 'en' as const,
  };
  it('ends with the checklist and the output rule, after the embedded format', () => {
    const prompt = buildPrompt(base);
    expect(prompt.indexOf('--- end of format ---')).toBeLessThan(prompt.indexOf('Before you reply'));
    // Searching on its own, the assistant has one reason not to return JSON, said right after the output rule.
    expect(prompt.trimEnd().endsWith('turn on web search.')).toBe(true);
    expect(buildPrompt({ ...base, media: 'mine' }).trimEnd().endsWith('instead of cutting the JSON off.')).toBe(true);
    expect(prompt).toContain('Exactly 8 questions');
    expect(prompt).toContain('same question ids and exactly');
    expect(buildPrompt({ ...base, extraLanguages: [] })).not.toContain('same question ids and exactly');
    expect(buildPrompt({ ...base, locale: 'pl' })).toContain('Dokładnie 8 pytań');
  });
});

describe('inspectReply', () => {
  it('takes back every built-in quiz exactly as the library exports it', () => {
    for (const demo of DEMO_QUIZZES) {
      const exported = JSON.stringify(portableQuiz(demo));
      const result = inspectReply(exported, t, 'x');
      expect(result.state === 'ready' && portableQuiz(result.quizzes[0]!), demo.title).toEqual(JSON.parse(exported));
    }
  });
  it('keeps the weights of spoken-answer parts as numbers, also quoted ones', () => {
    const parts = [{ id: 'p1', label: 'Year', value: 1975, weight: 2 }, { id: 'p2', label: 'Band', value: 'Queen', weight: '0.5' }];
    const result = inspectReply(JSON.stringify({ title: 'T', questions: [{ id: 'q1', kind: 'ORAL', text: 'Which song?', options: [], delivery: 'buzzer', parts }] }), t, 'x');
    expect(result.state === 'ready' && result.quizzes[0]!.questions[0]!.parts).toMatchObject([{ value: '1975', weight: 2 }, { value: 'Queen', weight: 0.5 }]);
  });
  const good = (id: string) => ({ id, text: 'Which one?', options: ['a', 'b'], correctOptionIndex: 0 });
  const quiz = { title: 'T', questions: [good('q1'), { ...good('q2'), options: ['only'] }, good('q3')], translations: { pl: { title: 'T', questions: { q1: { text: 'x', options: ['a', 'b'] }, q2: { text: 'x', options: ['a'] } } } } };
  it('describes a good reply without saving anything', () => {
    const result = inspectReply(`Here you go:\n\`\`\`json\n${JSON.stringify({ title: 'T', questions: [good('q1')] })}\n\`\`\``, t, 'https://x/docs/ai/');
    expect(result).toMatchObject({ state: 'ready', summary: [{ title: 'T', questions: 1, kinds: ['CHOICE'] }] });
    expect(inspectReply('  ', t, 'x')).toEqual({ state: 'empty' });
  });
  it('reports broken text and quotes the offending value and question id in the fix request', () => {
    expect(inspectReply('no quiz here', t, 'https://x/docs/ai/')).toMatchObject({ state: 'broken', kind: 'noJson' });
    const result = inspectReply(JSON.stringify(quiz), t, 'https://x/docs/ai/');
    expect(result.state).toBe('invalid');
    if (result.state !== 'invalid') return;
    expect(result.fixRequest).toContain('- questions[1].options:');
    expect(result.fixRequest).toContain('question q2; currently ["only"]');
    expect(result.fixRequest).toContain('check the other questions');
  });
  it('offers the valid questions when only some questions are broken, and drops their translations', () => {
    const result = inspectReply(JSON.stringify(quiz), t, 'x');
    if (result.state !== 'invalid') throw new Error('expected invalid');
    expect(result.salvage?.dropped).toEqual([2]);
    const saved = result.salvage?.quizzes[0];
    expect(saved?.questions.map((question) => question.id)).toEqual(['q1', 'q3']);
    expect(Object.keys(saved?.translations?.pl?.questions ?? {})).toEqual(['q1']);
  });
  it('does not salvage a quiz whose title is broken', () => {
    const result = inspectReply(JSON.stringify({ ...quiz, title: '' }), t, 'x');
    expect(result.state === 'invalid' && result.salvage).toBeFalsy();
  });
});

describe('scenarios', () => {
  it('match their own settings, and stop matching after a tweak', () => {
    for (const scenario of PROMPT_SCENARIOS) expect(matchingScenario(scenario)?.id).toBe(scenario.id);
    expect(matchingScenario({ ...PROMPT_SCENARIOS[0], kinds: ['CHOICE'] })).toBeUndefined();
  });
  it('every scenario builds a prompt that names its preset', () => {
    for (const scenario of PROMPT_SCENARIOS) {
      const prompt = buildPrompt({ topic: 'x', language: 'en', extraLanguages: [], count: scenario.count, difficulty: 'mixed', kinds: scenario.kinds, rules: scenario.rules,
        deliveries: scenario.deliveries, musicClips: scenario.musicClips, notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' });
      expect(prompt).toContain(`"suggestedRules":"${scenario.id}"`);
    }
  });
});

describe('prompt controls', () => {
  const base = { topic: 'x', language: 'en' as const, extraLanguages: [], count: 10, difficulty: 'mixed' as const, kinds: ['CHOICE' as const],
    notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' as const };
  it('uses exact counts instead of the total, and every extra control', () => {
    const prompt = buildPrompt({ ...base, media: 'mine', kindCounts: { CHOICE: 3, TEXT: 2, ORAL: 0 }, audience: 'kids', tone: 'playful', ramp: true, choiceOptions: 3, timeLimit: 20,
      title: 'My quiz', icon: 'bolt', color: 'teal', avoid: 'dates', deliveries: ['buzzer'], deliveryShare: 50, links: [{ url: 'https://a.b/c.mp3', note: 'song' }, { url: ' ', note: 'x' }] });
    expect(prompt).toContain('Number of questions: 5');
    expect(prompt).toContain('3 × CHOICE, 2 × TEXT');
    expect(prompt).toContain('Audience: kids');
    expect(prompt).toContain('Tone: playful');
    expect(prompt).toContain('exactly 3 options');
    expect(prompt).toContain('"timeLimit":20');
    expect(prompt).toContain('exactly this quiz title: "My quiz"');
    expect(prompt).toContain('"icon":"bolt". Set "color":"teal".');
    expect(prompt).toContain('Avoid: dates');
    expect(prompt).toContain('About 50% of the questions');
    expect(prompt).toContain('1. https://a.b/c.mp3 (song)');
    expect(prompt).not.toContain('2. ');
    expect(prompt).toContain('ONLY links I supplied');
  });
  it('keeps the settings valid whatever was stored', () => {
    const settings = sanitizeSettings({ countText: '999', tone: 'rude', kinds: ['XX'], links: [{ url: 5 }], promptLanguage: 'en', rules: 'MELODY' });
    expect(settings).toMatchObject({ countText: '40', tone: 'neutral', promptLanguage: 'en', rules: 'MELODY', language: '' });
    expect(settings.kinds.length).toBeGreaterThan(0);
    expect(settings.links).toEqual([{ url: '', note: '' }]);
    expect(sanitizeSettings('junk').topic).toBe('');
  });
});

describe('who answers and time per type', () => {
  const base = { topic: 'x', language: 'en' as const, extraLanguages: [], count: 10, difficulty: 'mixed' as const, kinds: ['CHOICE' as const, 'TEXT' as const],
    notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' as const };
  it('states the default outright, or limits every question to the buzzer or one picked player', () => {
    expect(buildPrompt({ ...base, deliveryOnly: 'everyone' })).toContain('Everybody answers every question at once');
    expect(buildPrompt({ ...base, deliveryOnly: 'buzzer' })).toContain('EVERY question must have "delivery":"buzzer"');
    expect(buildPrompt({ ...base, deliveryOnly: 'single', locale: 'pl' })).toContain('KAŻDE pytanie musi mieć "delivery":"single"');
  });
  it('lists the time limit of each kind in use, and only those', () => {
    const prompt = buildPrompt({ ...base, timeLimits: { CHOICE: 15, TEXT: 30, SLIDER: 25 } });
    expect(prompt).toContain('CHOICE 15 s, TEXT 30 s');
    expect(prompt).not.toContain('SLIDER 25 s');
  });
  it('only buzzer-capable kinds are allowed for a buzzer-only quiz, no spoken answers for a picked player', () => {
    expect(allowedKinds('buzzer')).toEqual(['CHOICE', 'MULTI', 'TRUE_FALSE', 'TEXT', 'ORAL']);
    expect(allowedKinds('single')).not.toContain('ORAL');
    expect(allowedKinds('everyone')).toContain('ORDERING');
    expect(sanitizeSettings({ deliveries: ['buzzer'] }).answering).toBe('mix');
  });
});

describe('the language of the quiz to generate', () => {
  const source = { docsUrl: 'https://x/', formatText: '', icons: [], colors: [] };
  it('follows the app until it is chosen', () => {
    const stored = sanitizeSettings(JSON.parse(JSON.stringify(defaultSettings())));
    expect(settingsToOptions(stored, 'en', source).language).toBe('en');
    expect(settingsToOptions(stored, 'pl', source).language).toBe('pl');
    expect(settingsToOptions({ ...stored, language: 'en' }, 'pl', source).language).toBe('en');
  });
  it('never asks for a translation into itself', () => {
    const settings = { ...defaultSettings(), translateTo: 'pl' as const };
    expect(settingsToOptions(settings, 'en', source).extraLanguages).toEqual(['pl']);
    expect(settingsToOptions(settings, 'pl', source).extraLanguages).toEqual([]);
  });
});

describe('saved prompt settings with an unknown icon or colour', () => {
  it('fall back to the defaults instead of breaking the picker', () => {
    const settings = sanitizeSettings({ customLook: true, icon: 'removed-icon', color: 'mauve' });
    expect(settings.icon).toBe('sparkle');
    expect(settings.color).toBe('teal');
    expect(sanitizeSettings({ icon: 'trophy', color: 'coral' })).toMatchObject({ icon: 'trophy', color: 'coral' });
  });
});

describe('clampQuizText', () => {
  it('never leaves half an emoji at the end of a shortened title', () => {
    expect(clampQuizText({ title: `${'a'.repeat(69)}🎉 party` })).toEqual({ title: 'a'.repeat(69) });
    expect(clampQuizText({ title: `${'a'.repeat(68)}🎉 party` })).toEqual({ title: `${'a'.repeat(68)}🎉` });
  });
});

describe('pictures, films and music the assistant finds itself', () => {
  const base = { topic: 'x', language: 'en' as const, extraLanguages: [], count: 10, difficulty: 'mixed' as const, kinds: ['CHOICE' as const],
    notes: '', includeFormat: false, docsUrl: 'https://x/', formatText: '', locale: 'en' as const };
  it('is what a fresh builder asks for, in both languages, with no links given', () => {
    for (const locale of ['en', 'pl'] as const) {
      const options = settingsToOptions(defaultSettings(), locale, { docsUrl: 'https://x/', formatText: '', icons: [], colors: [] });
      const prompt = buildPrompt(options);
      expect(prompt).toContain(locale === 'en' ? 'Search the web for the pictures' : 'Wyszukaj w sieci zdjęcia');
      expect(prompt).toContain(locale === 'en' ? 'Never quote lyrics instead of a clip' : 'Nigdy nie cytuj tekstu piosenki');
      expect(prompt).toContain(locale === 'en' ? 'Make it a polished quiz' : 'Zrób dopracowany quiz');
      expect(prompt).toContain('Special:FilePath');
      expect(prompt).not.toContain(locale === 'en' ? 'ONLY links I supplied' : 'WYŁĄCZNIE linków podanych');
    }
  });
  it('uses the given links and still searches for the rest', () => {
    const prompt = buildPrompt({ ...base, links: [{ url: 'https://youtu.be/dQw4w9WgXcQ', note: 'song 1' }] });
    expect(prompt).toContain('https://youtu.be/dQw4w9WgXcQ (song 1)');
    expect(prompt).toContain('Search the web');
    expect(prompt).not.toContain('ONLY links');
  });
  it('switched off asks for text only, or only for the links that were given', () => {
    const off = buildPrompt({ ...base, media: 'none', links: [{ url: 'https://a.b/c.mp3', note: '' }] });
    expect(off).toContain('Text questions only');
    expect(off).not.toContain('https://a.b/c.mp3');
    const own = buildPrompt({ ...base, media: 'mine', links: [{ url: 'https://a.b/c.mp3', note: '' }] });
    expect(own).toContain('ONLY links I supplied');
    expect(own).toContain('https://a.b/c.mp3');
  });
  it('is remembered, and on for settings from before it existed', () => {
    expect(sanitizeSettings({}).media).toBe('find');
    expect(sanitizeSettings({ media: 'none' }).media).toBe('none');
  });
  it('keeps a year in a spoken answer as text, however it was written', () => {
    const result = validateQuiz(normalizeAiQuiz({ title: 'T', language: 'en', questions: [{ id: 'q1', kind: 'ORAL', text: 'Which song?', parts: [
      { id: 1, label: 'Year', value: '1978' }, { id: 'p2', label: 'Number', value: 7 }] }] }));
    expect(result.quiz?.questions[0].parts?.map((part) => [part.id, part.value])).toEqual([['1', '1978'], ['p2', '7']]);
  });
  it('reads answers written as bare numbers', () => {
    const result = validateQuiz(normalizeAiQuiz({ title: 'T', language: 'en', questions: [
      { id: 'q1', text: 'Which year?', options: [1989, 1990], correctOptionIndex: 0 },
      { id: 'q2', kind: 'TEXT', text: 'How many?', acceptedAnswers: [7] }] }));
    expect(result.quiz?.questions.map((question) => [question.options, question.acceptedAnswers])).toEqual([[['1989', '1990'], undefined], [[], ['7']]]);
  });
  it('reads bare numbers and nulls in translations too', () => {
    const result = validateQuiz(normalizeAiQuiz({ title: 'T', language: 'pl', questions: [
      { id: 'q1', text: 'Który rok?', options: [1989, 1990], correctOptionIndex: 0 },
      { id: 'q2', kind: 'TEXT', text: 'Ile to?', acceptedAnswers: [7] },
      { id: 'q3', kind: 'ORAL', text: 'Która piosenka?', parts: [{ id: 'p1', label: 'Rok', value: 1978 }] },
    ], translations: { en: { title: 'T', description: null, questions: {
      q1: { text: 'Which year?', options: [1989, 1990] },
      q2: { text: 'How many?', options: null, acceptedAnswers: [7] },
      q3: { text: 'Which song?', parts: { p1: { label: 'Year', value: 1978 } } },
    } } } }));
    expect(result.error).toBeUndefined();
    const translated = result.quiz?.translations?.en?.questions;
    expect([translated?.q1.options, translated?.q2.acceptedAnswers, translated?.q3.parts?.p1.value]).toEqual([['1989', '1990'], ['7'], '1978']);
  });
  it('accepts the empty lists of the documented translation shape on a choice question', () => {
    const result = validateQuiz(normalizeAiQuiz({ title: 'T', language: 'pl', questions: [
      { id: 'q1', text: 'Który rok?', options: ['1989', '1990'], correctOptionIndex: 0 },
    ], translations: { en: { title: 'T', questions: { q1: { text: 'Which year?', options: ['1989', '1990'], acceptedAnswers: [] } } } } }));
    expect(result.error).toBeUndefined();
  });
  it('reads links the chat wrapped in Markdown or angle brackets', () => {
    const question = { text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 };
    const result = validateQuiz(normalizeAiQuiz({ title: 'T', language: 'en', questions: [
      { id: 'q1', ...question, imageUrl: '[a map](https://example.com/a.png)' },
      { id: 'q2', ...question, youtubeVideoId: '<https://youtu.be/dQw4w9WgXcQ>' },
    ] }));
    expect(result.quiz?.questions[0].imageUrl).toBe('https://example.com/a.png');
    expect(result.quiz?.questions[1].youtubeVideoId).toBe('dQw4w9WgXcQ');
  });
});
