import { describe, expect, it } from 'vitest';
import { validateQuiz } from '../domain';
import { collectQuizIssues } from '../quiz/quizSchema';
import { QUIZ_LANGUAGES } from '../quiz/translations';
import { QUIZ_TEMPLATES, instantiateTemplate, templateLabel } from './quizTemplates';

describe('quiz templates', () => {
  it('have unique ids', () => {
    expect(new Set(QUIZ_TEMPLATES.map((template) => template.id)).size).toBe(QUIZ_TEMPLATES.length);
  });
  for (const template of QUIZ_TEMPLATES) {
    for (const locale of QUIZ_LANGUAGES) {
      it(`${template.id} is a valid quiz in ${locale}`, () => {
        const quiz = instantiateTemplate(template, 'new-id', locale);
        expect(quiz.language).toBe(locale);
        expect(collectQuizIssues(quiz)).toEqual([]);
        const checked = validateQuiz(quiz);
        expect(checked.error).toBeUndefined();
        expect(templateLabel(template, locale).title).toBe(quiz.title);
      });
    }
    it(`${template.id} translates every question and suggests rules`, () => {
      const pl = template.quiz.translations?.pl;
      expect(pl?.title).toBeTruthy();
      expect(template.quiz.suggestedRules).toBeDefined();
      for (const question of template.quiz.questions) {
        expect(pl?.questions[question.id]?.text, question.id).toBeTruthy();
        expect(pl?.questions[question.id]?.options.length, question.id).toBe(question.options.length);
      }
    });
  }
  it('gives each new quiz its own copy', () => {
    const [template] = QUIZ_TEMPLATES;
    const quiz = instantiateTemplate(template, 'a', 'en');
    quiz.questions[0].text = 'changed';
    expect(template.quiz.questions[0].text).not.toBe('changed');
  });
});

describe('saving a template', () => {
  it('keeps the suggested rules in the stored package', async () => {
    const { toQuizPackage } = await import('../quiz/quizSchema');
    for (const template of QUIZ_TEMPLATES) {
      expect(toQuizPackage(instantiateTemplate(template, 'x', 'pl')).suggestedRules).toBe(template.quiz.suggestedRules);
    }
  });
});
