/** Team results must fit a television with any number of teams, and the pinned next button must not cover the last row. */
import { expect, test } from '@playwright/test';
import { layoutProblems } from './checks';
import { STATES } from './registry';
import { Stage, settle, type Profile } from './stage';
import { basicQuiz } from './walks/quizzes';

const TELEVISIONS = [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }, { width: 3840, height: 2160 }];
const PROFILE: Profile = { id: 'tv', locale: 'en', theme: 'light', touch: false, scale: 1, host: TELEVISIONS, player: [{ width: 390, height: 844 }] };

for (const teams of [2, 3, 6]) {
  test(`team results with ${teams} teams fit a television`, async ({ context }) => {
    test.setTimeout(90_000);
    const stage = new Stage(context, PROFILE, async () => {});
    const quiz = basicQuiz(stage);
    await stage.seed([quiz]);
    const host = await stage.openSetup(quiz);
    await host.locator('.setup-options .radio-card').nth(1).click();
    if (teams !== 3) {
      await host.getByRole('button', { name: /teams/i }).first().click();
      await host.getByRole('listbox').getByRole('option', { name: new RegExp(`^${teams}\\b`) }).click();
    }
    const link = await stage.createRoom(host);
    // One Player in every team: a team nobody joined has no row.
    const phones = [];
    for (let team = 0; team < teams; team += 1) phones.push(await stage.join(link, `Player ${team + 1}`, team));
    await expect(host.locator('.roster-player')).toHaveCount(teams);
    await host.locator('.lobby-start .button-primary').click();
    for (const [index, phone] of phones.entries()) {
      await phone.locator('.answering-page .answer-option').nth(index === 0 ? 1 : 0).click();
    }
    await host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
    await expect(host.locator('.team-standings > div')).toHaveCount(teams, { timeout: 15_000 });

    for (const size of TELEVISIONS) {
      await host.setViewportSize(size);
      await settle(host);
      const where = `${size.width}x${size.height}`;
      expect.soft(await layoutProblems(host, size, false, { ...STATES['host-team-results'], tv: true }), where).toEqual([]);
      const [lastRow, next] = await host.evaluate(() => {
        const rows = document.querySelectorAll('.team-standings > div');
        const button = document.querySelector('.host-stage .button-wide')!;
        return [rows[rows.length - 1]!.getBoundingClientRect().bottom, button.getBoundingClientRect().top];
      });
      expect.soft(lastRow, `${where}: the pinned next button does not cover the last team`).toBeLessThanOrEqual(next + 1);
    }
  });
}
