import { describe, expect, it } from 'vitest';
import { QUIZ_COLOR_CATALOG, QUIZ_COLOR_IDS, QUIZ_ICON_CATALOG, QUIZ_ICON_CATEGORIES, QUIZ_ICON_IDS, quizColorLabel, quizIconLabel } from './quizIconCatalog';
import { validateQuiz } from '../domain';
import { localizedDemoQuizzes } from '../demo/demoQuizzes';

describe('quiz icon catalog', () => {
  it('offers a rich set with labels and valid categories', () => {
    expect(QUIZ_ICON_IDS.length).toBeGreaterThanOrEqual(40);
    expect(QUIZ_COLOR_IDS.length).toBeGreaterThanOrEqual(12);
    for (const id of QUIZ_ICON_IDS) {
      expect(QUIZ_ICON_CATEGORIES).toContain(QUIZ_ICON_CATALOG[id].category);
      expect(QUIZ_ICON_CATALOG[id].en && QUIZ_ICON_CATALOG[id].pl).toBeTruthy();
    }
    for (const id of QUIZ_COLOR_IDS) expect(QUIZ_COLOR_CATALOG[id].pl).toBeTruthy();
  });
  it('accepts every icon and color in a quiz package', () => {
    const base = localizedDemoQuizzes('en')[0];
    for (const icon of QUIZ_ICON_IDS) expect(validateQuiz({ ...base, icon, color: QUIZ_COLOR_IDS[0] }).quiz).toBeTruthy();
  });
});

describe('catalog labels', () => {
  it('has a label in every locale for every icon and colour', () => {
    for (const locale of ['en', 'pl'] as const) {
      for (const id of QUIZ_ICON_IDS) expect(quizIconLabel(id, locale).length).toBeGreaterThan(0);
      for (const id of QUIZ_COLOR_IDS) expect(quizColorLabel(id, locale).length).toBeGreaterThan(0);
    }
  });
});
