import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settle, VIEWPORTS, type Theme } from './support';

/**
 * Accessibility of the Host and Player screens for the question kinds the main walk does not play:
 * true/false, several correct answers, ordering, slider
 * and short text. Any axe violation fails (no baseline for these screens).
 */
const QUIZ = {
  storageId: 'kinds-a11y',
  quiz: {
    title: 'Kinds a11y quiz',
    description: '',
    questions: [
      { id: 'tf', text: 'The sky is blue?', kind: 'TRUE_FALSE', options: ['True', 'False'], correctOptionIndex: 0, timeLimit: 120 },
      { id: 'multi', text: 'Which are even?', kind: 'MULTI', options: ['Two', 'Three', 'Four'], correctOptionIndex: 0, correctOptionIndexes: [0, 2], timeLimit: 120 },
      { id: 'ord', text: 'Order the numbers', kind: 'ORDERING', options: ['One', 'Two', 'Three'], correctOptionIndex: 0, timeLimit: 120 },
      { id: 'sl', text: 'Pick the number nine', kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 120, slider: { min: 0, max: 10, step: 1, correct: 9, tolerance: 1 } },
      { id: 'tx', text: 'Capital of Poland?', kind: 'TEXT', options: [], correctOptionIndex: 0, timeLimit: 120, acceptedAnswers: ['Warsaw'] },
    ],
  },
};

async function violations(page: Page) {
  await settle(page);
  const { violations: found } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const theme of ['light', 'dark'] as Theme[]) {
  test(`a11y of true/false, several correct answers, ordering, slider and text questions (${theme})`, async ({ context }) => {
    test.setTimeout(90_000);
    await context.addInitScript(({ quiz, theme: chosen }) => {
      if (localStorage.getItem('tapquiz_visual_seeded')) return;
      localStorage.setItem('tapquiz_visual_seeded', '1');
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: chosen, hapticsEnabled: false, soundEnabled: false }));
      localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([quiz]));
    }, { quiz: QUIZ, theme });
    const host = await context.newPage();
    await host.setViewportSize(VIEWPORTS.desktop);
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: QUIZ.quiz.title }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    await host.getByRole('button', { name: /Create Room/ }).click();
    const link = await host.getByRole('textbox', { name: /room link/i }).inputValue();

    const phone = await context.newPage();
    await phone.setViewportSize(VIEWPORTS.phone);
    await phone.goto(link);
    await phone.getByLabel(/Your name/).fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    await host.getByRole('button', { name: /Start game/ }).first().click();

    const problems: string[] = [];
    const audit = async (page: Page, name: string) => problems.push(...(await violations(page)).map((item) => `${name}: ${item}`));
    const next = () => host.getByRole('button', { name: /Next question|podium/i }).first().click();

    await expect(phone.locator('.is-true-false .answer-option')).toHaveCount(2, { timeout: 10_000 });
    await audit(host, 'host true/false'); await audit(phone, 'phone true/false');
    await phone.locator('.answer-option').nth(0).click();
    await host.getByRole('button', { name: /End question|Finish question|Show results/i }).first().click().catch(() => undefined);
    await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
    await audit(host, 'host true/false results'); await audit(phone, 'phone true/false result');

    await next();
    await expect(phone.locator('.multi-answer')).toBeVisible({ timeout: 10_000 });
    await audit(host, 'host multiple answers'); await audit(phone, 'phone multiple answers');
    await phone.locator('.answer-option').nth(0).click();
    await audit(phone, 'phone multiple answers ticked');
    await phone.locator('.multi-send').click();
    await host.getByRole('button', { name: /End question|Finish question|Show results/i }).first().click().catch(() => undefined);
    await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
    await audit(host, 'host multiple answers results'); await audit(phone, 'phone multiple answers result');

    await next();
    await expect(phone.locator('.order-answer')).toBeVisible({ timeout: 10_000 });
    await audit(host, 'host ordering'); await audit(phone, 'phone ordering');
    for (const name of ['One', 'Two', 'Three']) await phone.locator('.order-pool button', { hasText: name }).click();
    await audit(phone, 'phone ordering filled');
    await phone.getByRole('button', { name: 'Send order' }).click();
    await host.getByRole('button', { name: /End question|Finish question|Show results/i }).first().click().catch(() => undefined);
    await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
    await audit(host, 'host ordering results');

    await next();
    await expect(phone.locator('.slider-input')).toBeVisible({ timeout: 10_000 });
    await audit(host, 'host slider'); await audit(phone, 'phone slider');
    await phone.locator('.slider-input').fill('8');
    await phone.getByRole('button', { name: 'Send value' }).click();
    await host.getByRole('button', { name: /End question|Finish question|Show results/i }).first().click().catch(() => undefined);
    await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
    await audit(host, 'host slider results'); await audit(phone, 'phone slider result');

    await next();
    await expect(phone.locator('.text-answer-input').first()).toBeVisible({ timeout: 10_000 });
    await audit(host, 'host text'); await audit(phone, 'phone text');
    await phone.locator('.text-answer-input').first().fill('Warsaw');
    await phone.getByRole('button', { name: 'Send answer' }).click();
    await audit(phone, 'phone text sent');

    expect(problems).toEqual([]);
  });
}
