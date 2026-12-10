import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settle, seed, VIEWPORTS, VISUAL_QUIZ, type Locale, type Theme } from './support';

/** Accessibility of Practice after the last question: results, review of answers. */
async function violations(page: Page) {
  await settle(page);
  const { violations: found } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const combo of [{ theme: 'light', locale: 'en' }, { theme: 'dark', locale: 'pl' }] as Array<{ theme: Theme; locale: Locale }>) {
  test(`a11y of Practice results (${combo.theme}, ${combo.locale})`, async ({ context, page }) => {
    await seed(context, combo);
    await page.setViewportSize(VIEWPORTS.phone);
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: VISUAL_QUIZ.quiz.title }).getByRole('button', { name: /Practice|Ćwicz|Trening/ }).first().click();
    await page.getByRole('button', { name: /Start practice|Zacznij|Rozpocznij/ }).click();
    for (let i = 0; i < VISUAL_QUIZ.quiz.questions.length; i += 1) {
      await page.locator('.answer-option').first().click();
      await page.getByRole('button', { name: /^(Next question|See results|Następne pytanie|Zobacz wyniki)$/ }).first().click();
    }
    expect(await violations(page)).toEqual([]);
  });
}
