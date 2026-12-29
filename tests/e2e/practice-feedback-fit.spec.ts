import { expect, test } from '@playwright/test';
import { seedQuiz } from './helpers/room';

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
    const questions = [0, 1].map((i) => ({ id: `a${i}`, text: 'Co głównie jedzą koale w naturalnym środowisku?', options: ['Liście eukaliptusa', 'Pędy bambusa', 'Kora drzew', 'Kwiaty akacji'], correctOptionIndex: 0, timeLimit: 60 }));
    await seedQuiz(context, questions, { title: 'Koala quiz', rules: null, locale: 'pl' });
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

// Four items of 60 characters each make the two answers of an ordering question long: they stand side by side.
for (const shape of [{ width: 1280, height: 720 }, { width: 1920, height: 1080 }]) {
  test(`Practice feedback of a long order fits without scrolling (${shape.width}x${shape.height})`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: shape });
    const words = 'which of these towns lies furthest to the north of the equator '.repeat(3);
    const order = { id: 'order', kind: 'ORDERING', text: words.slice(0, 150), options: ['1', '2', '3', '4'].map((item) => `${item} ${words}`.slice(0, 60)), correctOptionIndex: 0, timeLimit: 60 };
    await seedQuiz(context, [order], { title: 'Order quiz', rules: null, locale: 'en' });
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('.quiz-card').filter({ hasText: 'Order quiz' }).getByRole('button', { name: /Practice/ }).first().click();
    await page.getByRole('button', { name: /Start/ }).first().click();
    for (let item = 0; item < 4; item += 1) await page.locator('.order-pool button:not([disabled]):not([aria-disabled=true])').first().click();
    await page.getByRole('button', { name: 'Send order' }).click();
    await expect(page.locator('.practice-feedback')).toBeVisible();
    // Shuffled items may by chance be tapped in the right order: the single card is then as long.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await context.close();
  });
}
