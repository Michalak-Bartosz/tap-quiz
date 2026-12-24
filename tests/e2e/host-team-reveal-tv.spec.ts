import { expect, test, type Page } from '@playwright/test';
import { animationsDone } from './helpers/settle';
import { createRoom, halfMinute, joinPhone, openQuiz, seedQuiz } from './helpers/room';

/** TV and projector sizes the team results screen has to fit without scrolling, for 2 to 6 teams. */
const SIZES = [[1280, 720], [1366, 768], [1600, 900], [1920, 1080], [3840, 2160]] as const;

for (const [width, height] of SIZES) {
  for (const teams of [2, 3, 6]) {
    test(`team round summary with ${teams} teams fits ${width}x${height} without scrolling`, async ({ context }) => {
      await seedQuiz(context, halfMinute('2 + 2?'), { title: 'Team quiz' });
      const host = await openQuiz(context, 'Team quiz', (page) => page.setViewportSize({ width, height }));
      await host.locator('.radio-card').nth(1).click();
      if (teams !== 3) {
        await host.getByRole('button', { name: /teams/i }).first().click();
        await host.getByRole('listbox').getByRole('option', { name: new RegExp(`^${teams}\\b`) }).click();
      }
      const link = await createRoom(host);
      // One Player in every team: a team nobody joined has no row.
      const phones: Page[] = [];
      for (let team = 0; team < teams; team += 1) phones.push(await joinPhone(context, link, team === 0 ? 'Ola' : `Player ${team + 1}`, { team }));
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
