import { expect, test } from '@playwright/test';
import { TALL_PHONE, createRoom, joinPhone, openSetup, question } from './helpers/room';

// The tab's own copy of the Player session (PLAYER_SESSION_KEY in src/app/constants.ts).
const SESSION_KEY = 'tapquiz_player_session_v1';

test('a game decided before the last question sends the phone to the podium with its own button', async ({ context }) => {
  const host = await openSetup(context, [question('2 + 2?')]);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ann.locator('.answer-option').nth(1).click();
  await host.bringToFront();
  await host.getByRole('button', { name: /End question/ }).click();
  await ann.bringToFront();
  await ann.getByRole('button', { name: /podium/i }).click();
  await expect(ann.locator('.player-podium')).toBeVisible();
  // The Host still shows the last result, and the phone stays on the podium after it has rejoined. Only the rejoin writes the
  // Player's state back into the session emptied here, so waiting for it checks the screen after the Host's answer, not before.
  await ann.evaluate((key) => {
    const { playerSnapshot: _dropped, ...session } = JSON.parse(sessionStorage.getItem(key)!);
    sessionStorage.setItem(key, JSON.stringify(session));
  }, SESSION_KEY);
  await ann.reload();
  await expect.poll(() => ann.evaluate((key) => Boolean(JSON.parse(sessionStorage.getItem(key)!).playerSnapshot), SESSION_KEY)).toBe(true);
  await expect(ann.locator('.player-podium')).toBeVisible();
  await expect(ann.getByRole('button', { name: /See the podium/ })).toHaveCount(0);
});

test('a saved game in the library can be left without going back to the Room', async ({ context }) => {
  const host = await openSetup(context);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  // Leaving the page releases the saved game to other tabs. A game touched in the last two minutes is rejoined at once, so age it.
  await ann.goto('about:blank');
  await host.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('tapquiz_player_session_v2:')).forEach((key) => {
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), seenAt: Date.now() - 600_000 }));
  }));
  const again = await context.newPage();
  await again.goto('./');
  const card = again.locator('.player-resume-card');
  await expect(card).toContainText('Saved game');
  await card.getByRole('button', { name: 'Leave' }).click();
  await expect(card).toHaveCount(0);
  await again.reload();
  await expect(again.locator('.quiz-card').first()).toBeVisible();
  await expect(card).toHaveCount(0);
  // Nothing was connected, so the Host only sees the phone as offline; the same name can be taken again.
  await expect(host.locator('.roster-player')).toContainText('Offline');
  await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await expect(host.locator('.roster-player')).toHaveCount(1);
});

test('the Host shares the podium as a picture, or saves it when there is no share sheet', async ({ context }) => {
  await context.addInitScript(() => {
    Object.assign(window, { __shared: [] as string[] });
    navigator.canShare = () => (window as unknown as { __canShare?: boolean }).__canShare === true;
    navigator.share = async (data) => {
      if ((window as unknown as { __refuse?: boolean }).__refuse) throw new DOMException('No longer the tap', 'NotAllowedError');
      (window as unknown as { __shared: string[] }).__shared.push(...(data?.files ?? []).map((file) => `${file.name} ${file.type} ${file.size > 1000}`));
    };
  });
  const host = await openSetup(context);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ann.locator('.answer-option').nth(1).click();
  await host.bringToFront();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /podium/i }).click();

  const download = host.waitForEvent('download');
  await host.getByRole('button', { name: /picture|image/i }).click();
  expect((await download).suggestedFilename()).toMatch(/^room-quiz-podium-.*\.png$/);

  await host.evaluate(() => { (window as unknown as { __canShare: boolean }).__canShare = true; });
  await host.getByRole('button', { name: /picture|image/i }).click();
  await expect.poll(() => host.evaluate(() => (window as unknown as { __shared: string[] }).__shared)).toEqual([expect.stringMatching(/^room-quiz-podium-.*\.png image\/png true$/)]);

  // A share sheet the browser refuses still leaves the Host with the picture.
  await host.evaluate(() => { (window as unknown as { __refuse: boolean }).__refuse = true; });
  const saved = host.waitForEvent('download');
  await host.getByRole('button', { name: /picture|image/i }).click();
  expect((await saved).suggestedFilename()).toMatch(/^room-quiz-podium-.*\.png$/);
});

test('a quiz with a lost upload says which question, leads to the editor, and can start without it', async ({ context }) => {
  const host = await openSetup(context, [question('Hear this', { audioSourceType: 'upload' })]);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  await expect(host.locator('.room-warning')).toContainText('1');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ann.locator('.answer-option').first()).toBeEnabled();
  await expect(host.getByRole('button', { name: /End question/ })).toBeVisible();
});

test('"Fix in editor" opens the quiz with the lost upload', async ({ context }) => {
  const host = await openSetup(context, [question('Hear this', { audioSourceType: 'upload' })]);
  await createRoom(host);
  await host.getByRole('button', { name: 'Fix in quiz editor' }).click();
  await expect(host.getByLabel('Your question')).toHaveValue('Hear this');
});

test('a Player asked alone reads that the answer was sent, not that it is still their turn', async ({ context }) => {
  const host = await openSetup(context, [question('2 + 2?', { delivery: 'single' })]);
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ann.locator('.answer-status')).toHaveText('Your turn: answer now!');
  await ann.locator('.answer-option').nth(1).click();
  await expect(ann.locator('.answer-status')).toContainText('B · SENT');
});
