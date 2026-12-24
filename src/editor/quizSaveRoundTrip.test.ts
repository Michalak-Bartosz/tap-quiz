/**
 * Random editing sessions through the functions the editor itself uses. Whatever the order of the edits, the quiz must stay
 * saveable once its visible fields are filled, translations must stay on the texts they translate, and what is saved must
 * come back unchanged from a copy, an export and an AI paste.
 */
import { describe, expect, it } from 'vitest';
import { newQuestion, pruneTranslations, questionKindOf, toQuizPackage, validateQuiz, collectQuizIssues, type Quiz, type Question, type QuizLanguage, type QuizTranslations } from '../domain';
import { emptyTranslation, localizeQuiz, quizLanguages } from '../quiz/translations';
import { ORDERING_MAX_ITEMS } from '../quiz/questionTypes';
import { buildQuizCopy } from '../app/library/quizDuplicate';
import { portableQuiz } from '../app/library/quizExport';
import { clampQuizText, normalizeAiQuiz } from '../ai/normalizeAiQuiz';
import { appendGenerated, replaceWithGenerated } from './ai/applyGenerated';
import { TRUE_FALSE_LABELS, createQuestion, duplicateQuestion, moveInList, orderAfterRemoval, removeOption, withBaseLanguage, withCopyAfter, withDelivery, type NewQuestionPreset } from './questionOps';
import { EMPTY_KIND_MEMORY, switchKind, type KindMemory } from './kindMemory';
import { translationsAfterEdit, type OptionTranslationMemory } from './translationMemory';
import { withClipSource, withImage, withYouTube } from './mediaPatch';

const PRESETS: NewQuestionPreset[] = ['CHOICE', 'MULTI', 'TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT', 'ORAL', 'IMAGE', 'MEDIA'];
const KINDS = ['CHOICE', 'MULTI', 'TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT', 'ORAL'] as const;

function randomness(seed: number) {
  let state = seed;
  const next = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
  const int = (count: number) => Math.floor(next() * count);
  return { int, pick: <T>(list: readonly T[]) => list[int(list.length)]!, chance: (share: number) => next() < share };
}

function session(seed: number) {
  const random = randomness(seed);
  const kinds = new Map<string, KindMemory>();
  const translated: OptionTranslationMemory = new Map();
  let serial = 0;
  const word = () => `w${seed}-${++serial}`;
  let quiz: Quiz = { id: 'quiz', title: 'Quiz', description: '', language: 'en', questions: [newQuestion()] };
  const log: string[] = [];

  const patch = (id: string, next: Question, order?: number[]) => {
    const before = quiz.questions.find((question) => question.id === id);
    const translations = translationsAfterEdit(quiz.translations, before, next, order, translated);
    quiz = { ...quiz, questions: quiz.questions.map((question) => question.id === id ? next : question), ...(translations ? { translations } : {}) };
  };

  /** Writes into every field the question form shows as empty, the way an author finishing it would. */
  const fill = (question: Question): Question => {
    const kind = questionKindOf(question);
    let next: Question = { ...question, text: question.text || `Question ${word()}` };
    if (next.audioSourceType === 'url') next = { ...next, audioUrl: next.audioUrl || 'https://example.com/a.mp3' };
    if (kind !== 'TRUE_FALSE') next = { ...next, options: next.options.map((option) => option || word()) };
    if (next.acceptedAnswers) next = { ...next, acceptedAnswers: next.acceptedAnswers.map((answer) => answer || word()) };
    if (next.parts) next = { ...next, parts: next.parts.map((part) => ({ ...part, label: part.label || word(), value: part.value || word() })) };
    if (kind === 'MULTI' && (next.correctOptionIndexes?.length ?? 0) < 2) next = { ...next, correctOptionIndexes: [0, 1] };
    return next;
  };

  /** Translates what is still blank, marking each text with what it translates. */
  const translate = (language: QuizLanguage) => {
    const current = quiz.translations?.[language];
    if (!current) return;
    const of = (text: string) => text ? `${language}:${text}`.slice(0, 60) : '';
    const questions = { ...current.questions };
    for (const question of quiz.questions) {
      const entry = questions[question.id] ?? { text: '', options: [] };
      questions[question.id] = {
        ...entry,
        text: entry.text || of(question.text),
        // The two fixed answers of a true/false question have one right translation.
        options: question.options.map((option, index) => entry.options[index] || (questionKindOf(question) === 'TRUE_FALSE' ? Object.values(TRUE_FALSE_LABELS[language])[index]! : of(option))),
        ...(question.parts ? { parts: Object.fromEntries(question.parts.map((part) => [part.id, entry.parts?.[part.id]?.label ? entry.parts[part.id]! : { label: of(part.label), value: of(part.value) }])) } : {}),
      };
    }
    quiz = { ...quiz, translations: { ...quiz.translations, [language]: { ...current, title: current.title || of(quiz.title), questions } } };
  };

  const step = () => {
    const question = random.pick(quiz.questions);
    const kind = questionKindOf(question);
    const other: QuizLanguage = (quiz.language ?? 'en') === 'en' ? 'pl' : 'en';
    const moves: Array<[string, () => void]> = [
      ['add', () => { if (quiz.questions.length < 6) quiz = { ...quiz, questions: [...quiz.questions, createQuestion(random.pick(PRESETS), TRUE_FALSE_LABELS[quiz.language ?? 'en'])] }; }],
      ['delete', () => { if (quiz.questions.length > 1) quiz = { ...quiz, questions: quiz.questions.filter((item) => item.id !== question.id) }; }],
      ['reorder', () => { quiz = { ...quiz, questions: moveInList(quiz.questions, random.int(quiz.questions.length), random.int(quiz.questions.length)) }; }],
      ['duplicate', () => { if (quiz.questions.length < 6) quiz = withCopyAfter(quiz, question.id, duplicateQuestion(question)); }],
      ['kind', () => {
        const switched = switchKind(question, random.pick(KINDS), TRUE_FALSE_LABELS[quiz.language ?? 'en'], kinds.get(question.id) ?? EMPTY_KIND_MEMORY);
        kinds.set(question.id, switched.memory);
        patch(question.id, switched.question);
      }],
      ['fill', () => patch(question.id, fill(question))],
      ['delivery', () => {
        const delivery = kind === 'ORAL' ? 'buzzer' : random.pick(kind === 'ORDERING' || kind === 'SLIDER' ? ['all', 'single'] as const : ['all', 'buzzer', 'single'] as const);
        patch(question.id, withDelivery(question, delivery));
      }],
      ['buzzer', () => {
        if (question.delivery !== 'buzzer') return;
        patch(question.id, { ...question, buzzer: { answerSec: 5, wrongPenalty: 0.5, ...(kind === 'CHOICE' && random.chance(0.5) ? { dropWrongTile: true } : {}) } });
      }],
      ['add answer', () => {
        if ((kind === 'CHOICE' || kind === 'MULTI' || kind === 'ORDERING') && question.options.length < ORDERING_MAX_ITEMS) patch(question.id, { ...question, options: [...question.options, ''] });
        else if (kind === 'TEXT' && (question.acceptedAnswers?.length ?? 0) < 4) patch(question.id, { ...question, acceptedAnswers: [...question.acceptedAnswers ?? [], ''] });
        else if (kind === 'ORAL' && (question.parts?.length ?? 0) < 3) {
          const free = ['artist', 'title', `part-${word()}`].find((id) => !question.parts?.some((part) => part.id === id))!;
          patch(question.id, { ...question, parts: [...question.parts ?? [], { id: free, label: '', value: '' }] });
        }
      }],
      ['remove answer', () => {
        if ((kind === 'CHOICE' || kind === 'MULTI' || kind === 'ORDERING') && question.options.length > 2) {
          const at = random.int(question.options.length);
          patch(question.id, removeOption(question, at), orderAfterRemoval(question.options.length, at));
        } else if (kind === 'ORAL' && question.parts?.length) patch(question.id, { ...question, parts: question.parts.slice(1) });
      }],
      ['move answer', () => {
        if (kind !== 'ORDERING') return;
        const from = random.int(question.options.length);
        const to = random.int(question.options.length);
        patch(question.id, { ...question, options: moveInList(question.options, from, to) }, moveInList(question.options.map((_, index) => index), from, to));
      }],
      ['media', () => patch(question.id, random.pick([
        () => withImage(question, 'https://example.com/a.png'),
        () => withImage(question, undefined),
        () => ({ ...withClipSource(question, 'url'), audioUrl: 'https://example.com/a.mp3' }),
        () => withYouTube(question, 'https://youtu.be/dQw4w9WgXcQ?t=30'),
        () => withClipSource(question, undefined),
      ])())],
      ['add translation', () => { if (!quiz.translations?.[other]) quiz = { ...quiz, translations: { ...quiz.translations, [other]: emptyTranslation(quiz) } }; }],
      ['translate', () => translate(other)],
      ['base language', () => { quiz = withBaseLanguage(quiz, other); }],
      ['ai add', () => { if (quiz.questions.length < 5) quiz = appendGenerated(quiz, { id: 'ai', title: 'AI', description: '', language: quiz.language, questions: [fill(createQuestion(random.pick(PRESETS), TRUE_FALSE_LABELS[quiz.language ?? 'en']))] }); }],
      ['copy', () => { quiz = buildQuizCopy(quiz, (key) => key); kinds.clear(); translated.clear(); }],
    ];
    const [name, move] = random.pick(moves);
    log.push(name);
    move();
  };

  return { step, fill, log, get quiz() { return quiz; }, set quiz(next: Quiz) { quiz = next; } };
}

/** Every translated answer and part still says what it translates (blank is fine). */
function misplaced(quiz: Quiz): string[] {
  const out: string[] = [];
  for (const [language, translation] of Object.entries(quiz.translations ?? {} as QuizTranslations)) {
    const fits = (translated: string | undefined, text: string) => !translated || translated === text || translated === `${language}:${text}`.slice(0, 60) || text === `${quiz.language}:${translated}`.slice(0, 60);
    for (const question of quiz.questions) {
      const entry = translation?.questions[question.id];
      if (!entry || questionKindOf(question) === 'TRUE_FALSE') continue;
      question.options.forEach((option, index) => { if (!fits(entry.options[index], option)) out.push(`${language} answer "${entry.options[index]}" sits on "${option}"`); });
      for (const part of question.parts ?? []) if (!fits(entry.parts?.[part.id]?.label, part.label)) out.push(`${language} part "${entry.parts?.[part.id]?.label}" sits on "${part.label}"`);
    }
  }
  return out;
}

const saved = (quiz: Quiz) => validateQuiz(pruneTranslations(quiz));
const content = (quiz: Quiz) => JSON.parse(JSON.stringify({ ...toQuizPackage(quiz), icon: undefined, color: undefined, questions: quiz.questions.map(({ id: _id, ...question }) => question), translations: Object.values(quiz.translations ?? {}).map((entry) => ({ ...entry, questions: quiz.questions.map((question) => entry.questions[question.id]) })) }));

describe('random editing sessions', () => {
  it('keep the quiz saveable, translated in place and unchanged by copy, export and AI paste', () => {
    const problems = new Map<string, string>();
    const report = (problem: string, seed: number, log: string[]) => { if (!problems.has(problem)) problems.set(problem, `seed ${seed}: ${log.join(', ')}`); };
    for (let seed = 1; seed <= 1500; seed += 1) {
      const run = session(seed);
      for (let step = 0; step < 40; step += 1) {
        run.step();
        for (const problem of misplaced(run.quiz)) report(problem.replace(/w\d+-\d+/g, 'w'), seed, run.log);
        for (const question of run.quiz.questions) {
          if (questionKindOf(question) === 'TRUE_FALSE' && question.options.join() !== Object.values(TRUE_FALSE_LABELS[run.quiz.language ?? 'en']).join()) report(`true/false in ${run.quiz.language} reads ${question.options.join('/')}`, seed, run.log);
        }
        if (step % 8 !== 7) continue;
        const finished: Quiz = { ...run.quiz, questions: run.quiz.questions.map(run.fill) };
        // Bidding without its clip is shown next to a tick box the author can clear.
        const codes = collectQuizIssues(pruneTranslations(finished)).map((issue) => issue.code).filter((code) => code !== 'bidNeedsClip');
        const result = saved(finished);
        if (codes.length) report(`cannot be saved: ${codes.join()}`, seed, run.log);
        if (!result.quiz) continue;
        const stored = result.quiz;
        const reopened = validateQuiz(clampQuizText(JSON.parse(JSON.stringify(portableQuiz(stored))))).quiz;
        if (!reopened || JSON.stringify(content(reopened)) !== JSON.stringify(content(stored))) report('export and import changes the quiz', seed, run.log);
        const pasted = validateQuiz(normalizeAiQuiz(JSON.parse(JSON.stringify(portableQuiz(stored))))).quiz;
        if (!pasted || JSON.stringify(content(pasted)) !== JSON.stringify(content(stored))) report('an AI paste changes the quiz', seed, run.log);
        const copy = buildQuizCopy(stored, (key) => key);
        if (JSON.stringify({ ...content(copy), title: stored.title }) !== JSON.stringify({ ...content(stored), title: stored.title })) report('a copy differs', seed, run.log);
        const replaced = replaceWithGenerated(stored, stored);
        if (!saved(replaced).quiz) report('replacing with the same quiz cannot be saved', seed, run.log);
        for (const language of quizLanguages(stored)) {
          if (!saved(localizeQuiz(stored, language)).quiz) report('a quiz read in another language cannot be saved', seed, run.log);
        }
      }
    }
    expect(Object.fromEntries(problems)).toEqual({});
  }, 60_000);
});
