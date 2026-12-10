import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settle, VIEWPORTS, type Locale, type Theme } from './support';

/** Accessibility of the Host and phone screens for a question with a picture, before and after it ends. */
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const QUIZ = {
  storageId: 'media-a11y',
  quiz: {
    title: 'Media a11y quiz',
    description: '',
    questions: [{ id: 'q1', text: 'What does the picture show?', options: ['A pixel', 'A cat', 'A dog'], correctOptionIndex: 0, timeLimit: 120, imageUrl: PIXEL, imageAlt: 'A single red pixel' }],
  },
};

async function violations(page: Page) {
  await settle(page);
  const { violations: found } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const combo of [{ theme: 'light', locale: 'en' }, { theme: 'dark', locale: 'pl' }] as Array<{ theme: Theme; locale: Locale }>) {
  test(`a11y of a picture question on Host and phone (${combo.theme}, ${combo.locale})`, async ({ context }) => {
    await context.addInitScript(({ quiz, theme, locale }) => {
      if (localStorage.getItem('tapquiz_visual_seeded')) return;
      localStorage.setItem('tapquiz_visual_seeded', '1');
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale, theme, hapticsEnabled: false, soundEnabled: false }));
      localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([quiz]));
    }, { quiz: QUIZ, ...combo });
    const problems: string[] = [];
    const audit = async (page: Page, name: string) => problems.push(...(await violations(page)).map((item) => `${name}: ${item}`));

    const host = await context.newPage();
    await host.setViewportSize(VIEWPORTS.desktop);
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: QUIZ.quiz.title }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room|Skonfiguruj pokój|Ustaw pokój/ }).click();
    await host.getByRole('button', { name: /Create Room|Utwórz pokój/ }).click();
    const link = await host.getByRole('textbox', { name: /room link|link do pokoju/i }).inputValue();
    const phone = await context.newPage();
    await phone.setViewportSize(VIEWPORTS.phone);
    await phone.goto(link);
    await phone.getByLabel(/Your name|Twoje imię|Twój pseudonim/).fill('Ola');
    await phone.getByRole('button', { name: /Join|Dołącz/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    await host.getByRole('button', { name: /Start game|Rozpocznij grę/ }).first().click();
    await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
    await expect(host.locator('img').first()).toBeVisible();
    await audit(host, 'host picture question'); await audit(phone, 'phone picture question');
    await phone.locator('.answer-option').first().click();
    await host.getByRole('button', { name: /End question|Zakończ pytanie/ }).click();
    await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
    await audit(host, 'host picture results'); await audit(phone, 'phone picture result');
    expect(problems).toEqual([]);
  });
}
