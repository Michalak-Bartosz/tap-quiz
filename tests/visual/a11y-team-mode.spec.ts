import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settle, VIEWPORTS, type Locale, type Theme } from './support';

/** Accessibility of team mode: team picker on the phone, Host lobby with teams, round summary and final podium with teams. */
const QUIZ = {
  storageId: 'team-a11y',
  quiz: {
    title: 'Team a11y quiz',
    description: '',
    questions: [{ id: 'q1', text: 'What is two plus two?', options: ['Three', 'Four', 'Five', 'Six'], correctOptionIndex: 1, timeLimit: 120 }],
  },
};

async function violations(page: Page) {
  await settle(page);
  // The open listbox is a transient popup portalled to <body>, outside every landmark by design.
  const { violations: found } = await new AxeBuilder({ page }).exclude('.select-menu').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const combo of [{ theme: 'light', locale: 'en' }, { theme: 'dark', locale: 'pl' }] as Array<{ theme: Theme; locale: Locale }>) {
  test(`a11y of team mode screens (${combo.theme}, ${combo.locale})`, async ({ context }) => {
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
    await host.locator('.mode-option').nth(1).click();
    await audit(host, 'host team setup');
    await host.getByRole('button', { name: /Create Room|Utwórz pokój/ }).click();
    const link = await host.getByRole('textbox', { name: /room link|link do pokoju/i }).inputValue();

    const join = async (name: string, team: number) => {
      const phone = await context.newPage();
      await phone.setViewportSize(VIEWPORTS.phone);
      await phone.goto(link);
      await phone.getByLabel(/Your name|Twoje imię|Twój pseudonim/).fill(name);
      await phone.getByRole('button', { name: /Join|Dołącz/ }).click();
      await phone.getByRole('button', { name: /Choose your team|Wybierz drużynę/ }).click();
      if (team === 0) await audit(phone, 'phone team picker open');
      await phone.getByRole('listbox').getByRole('option').nth(team).click();
      if (team === 0) await audit(phone, 'phone team chosen');
      await phone.getByRole('button', { name: /Join|Dołącz/ }).click();
      await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
      return phone;
    };
    const ola = await join('Ola', 0);
    const kuba = await join('Kuba', 1);
    await expect(host.locator('.roster-player')).toHaveCount(2);
    await audit(host, 'host team lobby'); await audit(ola, 'phone team lobby');

    await host.getByRole('button', { name: /Start game|Rozpocznij grę/ }).first().click();
    await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
    await ola.locator('.answer-option').nth(1).click();
    await kuba.locator('.answer-option').nth(0).click();
    await expect(host.locator('.stage-progress')).toContainText('2 / 2', { timeout: 10_000 });
    await host.getByRole('button', { name: /End question|Zakończ pytanie/ }).click();
    await expect(host.locator('.team-standings > div')).toHaveCount(3);
    await audit(host, 'host team results'); await audit(ola, 'phone team result');
    await host.getByRole('button', { name: /podium/i }).click();
    await expect(host.locator('.podium-card').first()).toBeVisible({ timeout: 10_000 });
    await audit(host, 'host team podium');

    expect(problems).toEqual([]);
  });
}
