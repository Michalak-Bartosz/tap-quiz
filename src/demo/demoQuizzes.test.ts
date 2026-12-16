import { describe, expect, it } from 'vitest';
import { DEMO_QUIZZES, collectQuizIssues, questionKindOf, quizLanguages, toQuizPackage, translationIsComplete, validateQuiz, type Question } from '../domain';
import { ROOM_PRESET_IDS } from '../game/rulePresetIds';
import { DEMO_MEDIA_CREDITS } from './demoMedia';
import { localizedDemoQuizzes } from './demoQuizzes';

const questions = DEMO_QUIZZES.flatMap((quiz) => quiz.questions);
const has = (predicate: (question: Question) => boolean) => questions.some(predicate);

describe('demo quizzes', () => {
  it.each(DEMO_QUIZZES.map((quiz) => [quiz.title, quiz] as const))('%s is valid and survives an export and import', (_title, quiz) => {
    expect(collectQuizIssues(quiz)).toEqual([]);
    const imported = validateQuiz(JSON.parse(JSON.stringify(toQuizPackage(quiz)))).quiz;
    expect(imported).toBeDefined();
    expect(imported?.questions).toEqual(quiz.questions);
    expect(imported?.translations).toEqual(quiz.translations);
  });

  it.each(['en', 'pl'] as const)('every demo is complete and valid in %s', (locale) => {
    for (const quiz of localizedDemoQuizzes(locale)) {
      expect(quiz.language).toBe(locale);
      expect(collectQuizIssues(quiz)).toEqual([]);
      expect(quizLanguages(quiz)).toContain(locale === 'en' ? 'pl' : 'en');
    }
    for (const quiz of DEMO_QUIZZES) {
      expect(translationIsComplete(quiz, 'pl')).toBe(true);
      // Parts of spoken answers are read by the Host in the Host's language too.
      const translation = quiz.translations?.pl;
      for (const question of quiz.questions.filter((entry) => entry.parts)) {
        for (const part of question.parts ?? []) {
          expect(translation?.questions[question.id]?.parts?.[part.id]?.label, `${question.id} ${part.id} label`).toBeTruthy();
          expect(translation?.questions[question.id]?.parts?.[part.id]?.value, `${question.id} ${part.id} value`).toBeTruthy();
        }
      }
    }
  });

  it('keeps ids, titles and visuals distinct, and answers identical across languages', () => {
    expect(new Set(DEMO_QUIZZES.map((quiz) => quiz.id)).size).toBe(DEMO_QUIZZES.length);
    expect(DEMO_QUIZZES.every((quiz) => quiz.id.startsWith('demo-'))).toBe(true);
    expect(new Set(DEMO_QUIZZES.map((quiz) => quiz.title)).size).toBe(DEMO_QUIZZES.length);
    expect(new Set(DEMO_QUIZZES.map((quiz) => `${quiz.icon}/${quiz.color}`)).size).toBe(DEMO_QUIZZES.length);
    expect(new Set(questions.map((question) => question.id)).size).toBe(questions.length);
    const en = localizedDemoQuizzes('en');
    const pl = localizedDemoQuizzes('pl');
    pl.forEach((quiz, index) => {
      expect(quiz.id).toBe(en[index].id);
      expect(quiz.title).not.toBe(en[index].title);
      expect(quiz.questions.map((question) => question.correctOptionIndex)).toEqual(en[index].questions.map((question) => question.correctOptionIndex));
      expect(quiz.questions.map((question) => question.text)).not.toEqual(en[index].questions.map((question) => question.text));
    });
  });

  it('together cover every question type, way of answering and rule preset', () => {
    expect(new Set(questions.map((question) => questionKindOf(question)))).toEqual(new Set(['CHOICE', 'TRUE_FALSE', 'ORDERING', 'SLIDER', 'TEXT', 'ORAL']));
    expect(new Set(questions.map((question) => question.delivery ?? 'all'))).toEqual(new Set(['all', 'buzzer', 'single']));
    expect(new Set(questions.flatMap((question) => question.single ? [question.single.pick] : []))).toEqual(new Set(['rotate', 'random']));
    expect(new Set(DEMO_QUIZZES.map((quiz) => quiz.suggestedRules))).toEqual(new Set(['LESSON', 'PARTY', 'MELODY', 'ELIMINATION']));
    expect(DEMO_QUIZZES.every((quiz) => quiz.suggestedRules && ROOM_PRESET_IDS.includes(quiz.suggestedRules))).toBe(true);
  });

  it('exercise each option of the question types', () => {
    const choiceCounts = questions.filter((question) => ['CHOICE', 'TRUE_FALSE'].includes(questionKindOf(question))).map((question) => question.options.length);
    expect(new Set(choiceCounts)).toEqual(new Set([2, 3, 4]));
    expect(new Set(questions.filter((question) => questionKindOf(question) === 'CHOICE').map((question) => question.correctOptionIndex)).size).toBeGreaterThanOrEqual(3);
    const sliders = questions.flatMap((question) => question.slider ? [question.slider] : []);
    expect(sliders.some((slider) => slider.tolerance === 0)).toBe(true);
    expect(sliders.some((slider) => slider.tolerance > 0)).toBe(true);
    expect(sliders.some((slider) => !Number.isInteger(slider.step))).toBe(true);
    expect(has((question) => (question.acceptedAnswers?.length ?? 0) > 1)).toBe(true);
    expect(new Set(questions.map((question) => question.timeLimit)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(questions.map((question) => question.pointsWeight)).size).toBeGreaterThanOrEqual(6);
  });

  it('use every buzzer, spoken-answer and media feature', () => {
    expect(has((question) => question.buzzer?.bid === true)).toBe(true);
    expect(has((question) => question.buzzer?.dropWrongTile === true)).toBe(true);
    expect(new Set(questions.flatMap((question) => question.buzzer?.afterWrong ? [question.buzzer.afterWrong] : []))).toEqual(new Set(['restart', 'resume']));
    expect(has((question) => (question.buzzer?.wrongPenalty ?? 0) > 0)).toBe(true);
    expect(has((question) => question.answerFromClipStart === true)).toBe(true);
    expect(has((question) => (question.parts?.length ?? 0) > 1)).toBe(true);
    expect(new Set(questions.flatMap((question) => (question.parts ?? []).map((part) => part.visibility)))).toEqual(new Set(['hidden', 'hint', 'shown']));
    expect(has((question) => question.parts?.some((part) => part.weight !== undefined) ?? false)).toBe(true);
    expect(new Set(questions.flatMap((question) => question.youtubeMode ? [question.youtubeMode] : []))).toEqual(new Set(['both', 'audio', 'video']));
    expect(has((question) => question.audioSourceType === 'url' && /\.webm$/.test(question.audioUrl ?? ''))).toBe(true);
    expect(has((question) => question.imageZoom !== undefined && question.imageFocus !== undefined)).toBe(true);
    expect(has((question) => Boolean(question.imageUrl) && questionKindOf(question) === 'ORDERING')).toBe(true);
  });

  it('only link to media that is credited, over HTTPS, with a description for pictures', () => {
    const credited = new Set(DEMO_MEDIA_CREDITS.map((credit) => credit.source));
    const used = new Set<string>();
    for (const question of questions) {
      for (const link of [question.imageUrl, question.audioSourceType === 'url' ? question.audioUrl : undefined]) {
        if (!link) continue;
        expect(link.startsWith('https://upload.wikimedia.org/')).toBe(true);
        used.add(link);
      }
      if (question.youtubeVideoId) used.add(question.youtubeVideoId);
      if (question.imageUrl) expect(question.imageAlt, `${question.id} needs imageAlt`).toBeTruthy();
      expect(question.audioSourceType === 'base64' || question.audioSourceType === 'upload').toBe(false);
    }
    expect(used).toEqual(credited);
    for (const credit of DEMO_MEDIA_CREDITS) expect(credit.page).toMatch(/^https:\/\//);
  });
});
