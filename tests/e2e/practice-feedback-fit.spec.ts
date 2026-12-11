import { expect, test } from '@playwright/test';

const SHAPES = [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1599, height: 899 },
  { width: 844, height: 390 },
];

// The result of a practice question (wrong answer, the tallest variant) is one screen: "Next question" is never below the fold.
for (const shape of SHAPES) {
  test(`Practice feedback fits without scrolling (${shape.width}x${shape.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: shape });
    await context.addInitScript(() => {
      if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false }));
      const questions = [0, 1].map((i) => ({ id: `a${i}`, text: 'Co głównie jedzą koale w naturalnym środowisku?', options: ['Liście eukaliptusa', 'Pędy bambusa', 'Kora drzew', 'Kwiaty akacji'], correctOptionIndex: 0, timeLimit: 60 }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'k', quiz: { title: 'Koala quiz', description: '', questions } }]));
    });
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: /Ćwicz/ }).first().click();
    await page.getByRole('button', { name: /Start|Rozpocznij|Zacznij/ }).first().click();
    await page.locator('.answer-board .answer-option').nth(1).click();
    await expect(page.locator('.practice-feedback')).toBeVisible();
    const next = page.locator('.practice-feedback .button-primary');
    const box = (await next.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await context.close();
  });
}
