import { expect, test } from '@playwright/test';
import { createRoom, openPhone, openQuiz, seedQuiz } from './helpers/room';
import { animationsDone } from './helpers/settle';

// Regression: when nobody scored, every Player tied for first and the Host crowned them all with confetti.
test('the podium does not crown champions when nobody scored', async ({ browser }) => {
  const context = await browser.newContext();
  await seedQuiz(context, [{ id: 'q', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }], { title: 'Zero quiz', rules: null });
  const host = await openQuiz(context, 'Zero quiz');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Ola');
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await expect(host.locator('h1:focus')).toHaveText(/What a finish/);
  await expect(host.locator('.podium-card')).toHaveCount(0);
  await expect(host.locator('.podium-nobody')).toContainText('Nobody scored');
  await expect(host.locator('.final-standing-row .rank-number')).toHaveText('–');
  await expect(phone.getByText('Nobody scored, everyone is tied')).toBeVisible();
  await expect(host.locator('.champion-ribbon')).toHaveCount(0);
  await expect(host.locator('.podium-stage .confetti')).toHaveCount(0);
  await context.close();
});

// Regression: a nickname was cut to "Bartłom…" on a wide Host screen, and a lone winner's card stretched across the whole page.
test('a small Room shows whole nicknames and a lone winner keeps the width of one podium place', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await seedQuiz(context, [{ id: 'q', text: '2 + 2?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 }], { title: 'Names quiz', rules: { autoEndWhenAllAnswered: false } });
  const host = await openQuiz(context, 'Names quiz');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Bartłomiej Żółć');
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.answer-option').nth(1).click();
  await expect(host.locator('.active-player-list > li.answered')).toHaveCount(1);
  expect(await host.locator('.active-player-name').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await expect(host.locator('.podium-card')).toHaveCount(1);
  expect(await host.locator('.podium-card').evaluate((el) => (el as HTMLElement).offsetWidth)).toBeLessThanOrEqual(272);
  await context.close();
});

// Regression: the standings wrote "9,950" while the statistics table of the same screen wrote "9950".
test('the statistics table writes points like the standings do', async ({ context }) => {
  await seedQuiz(context, [{ id: 'q', text: '2 + 2?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 60, pointsWeight: 10 }], { title: 'Big points', rules: { autoEndWhenAllAnswered: false } });
  const host = await openQuiz(context, 'Big points');
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Ola');
  await expect(host.locator('.roster-player')).toHaveCount(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.answer-option').nth(1).click();
  await expect(host.locator('.active-player-list > li.answered')).toHaveCount(1);
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await host.locator('.stats-section > summary').filter({ hasText: 'Players and teams' }).click();
  await expect(host.locator('.player-stats-table tbody tr td').last()).toHaveText(/^(10|9),\d{3}$/);
});

// Regression: six survivors tied for first stood in one row on a phone, their ribbons and figures on top of each other.
test('six tied champions do not overlap on a phone', async ({ context }) => {
  await seedQuiz(context, [{ id: 'q', text: '2 + 2?', options: ['3', '4'], correctOptionIndex: 1, timeLimit: 60 }], { title: 'Tie quiz', rules: { lives: 3, turn: 'single', autoEndWhenAllAnswered: false, getReady: false } });
  const host = await openQuiz(context, 'Tie quiz');
  const link = await createRoom(host);
  const names = ['Ala', 'Bob', 'Cyd', 'Dan', 'Ewa', 'Fil', 'Gus'];
  const phones = [];
  for (const name of names) phones.push(await openPhone(context, link, name));
  await expect(host.locator('.roster-player')).toHaveCount(names.length);
  await host.getByRole('button', { name: /Start game/ }).click();
  // Only the Player who was asked loses a life, so the other six share the first place.
  await host.getByRole('button', { name: /End question/ }).click();
  await host.setViewportSize({ width: 390, height: 844 });
  await host.getByRole('button', { name: /podium|finish|results/i }).first().click();
  await expect(host.locator('.champion-ribbon')).toHaveCount(6);
  await animationsDone(host);
  await expect.poll(() => host.locator('.champion-ribbon').evaluateAll((ribbons) => {
    const boxes = ribbons.map((ribbon) => ribbon.getBoundingClientRect());
    return boxes.every((a, i) => a.left >= 0 && a.right <= innerWidth && boxes.every((b, j) => i === j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
  })).toBe(true);
});
