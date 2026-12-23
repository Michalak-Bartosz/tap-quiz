import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { animationsDone } from './helpers/settle';

async function joinPlayer(context: BrowserContext, link: string, name: string, team?: number): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  if (team !== undefined) {
    // The invitation note must survive the first click (the link leaves the address bar).
    await expect(phone.getByText('Invitation link detected')).toBeVisible();
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(team).click();
    await phone.getByRole('button', { name: /Join/ }).click();
  }
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

/** TV and projector sizes the team results screen has to fit without scrolling, for 2 to 6 teams. */
const SIZES = [[1280, 720], [1366, 768], [1600, 900], [1920, 1080], [3840, 2160]] as const;

for (const [width, height] of SIZES) {
  for (const teams of [2, 3, 6]) {
    test(`team round summary with ${teams} teams fits ${width}x${height} without scrolling`, async ({ context }) => {
      await context.addInitScript(() => {
        if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
        if (localStorage.getItem('tapquiz_settings_v1')) return;
        localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
        const q = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
        localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
          storageId: 'team-quiz', quiz: { title: 'Team quiz', description: '', questions: [q('2 + 2?')] },
        }]));
      });
      const host = await context.newPage();
      await host.setViewportSize({ width, height });
      await host.goto('/');
      await host.locator('.quiz-card').filter({ hasText: 'Team quiz' }).locator('.quiz-select').click();
      await host.getByRole('button', { name: /Set up a Room/ }).click();
      await host.locator('.radio-card').nth(1).click();
      if (teams !== 3) {
        await host.getByRole('button', { name: /teams/i }).first().click();
        await host.getByRole('listbox').getByRole('option', { name: new RegExp(`^${teams}\\b`) }).click();
      }
      await host.getByRole('button', { name: /Create Room/ }).click();
      const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
      // One Player in every team: a team nobody joined has no row.
      const phones: Page[] = [];
      for (let team = 0; team < teams; team += 1) phones.push(await joinPlayer(context, link, team === 0 ? 'Ola' : `Player ${team + 1}`, team));
      const ola = phones[0]!;
      await expect(host.getByRole('button', { name: /^Remove player/ })).toHaveCount(teams);
      await host.getByRole('button', { name: /Start game/ }).click();
      for (const [index, phone] of phones.entries()) {
        await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
        await phone.locator('.answer-option').nth(index === 0 ? 1 : 0).click();
      }
      await expect(host.locator('.stage-progress')).toContainText(`${teams} / ${teams}`, { timeout: 10_000 });
      await host.getByRole('button', { name: /End question/ }).click();
      await expect(host.locator('.team-standings > div')).toHaveCount(teams);
      await expect(host.locator('.team-standings > div').first().locator('.rank-number')).toHaveText('1');
      await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
      await expect(ola.locator('.result-page')).toContainText(/team/i);
      await expect(host.locator('.answer-distribution > div').first()).toBeVisible();
      await animationsDone(host); // the reveal animation settles
      const { height: scrollHeight, viewport } = await host.evaluate(() => ({ height: document.documentElement.scrollHeight, viewport: window.innerHeight }));
      expect(scrollHeight, 'the page does not scroll').toBeLessThanOrEqual(viewport);
      // The pinned next button must not cover the last team row.
      const [lastRow, next] = await host.evaluate(() => {
        const rows = document.querySelectorAll('.team-standings > div');
        const button = Array.from(document.querySelectorAll('button')).find((b) => /Next question|final podium/i.test(b.textContent ?? ''));
        return [rows[rows.length - 1].getBoundingClientRect().bottom, button!.getBoundingClientRect().top];
      });
      expect(lastRow, 'the next button does not cover the last team').toBeLessThanOrEqual(next + 1);
    });
  }
}
