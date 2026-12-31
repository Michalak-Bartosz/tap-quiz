import { expect, test, type Page } from '@playwright/test';
import { choose } from './helpers/app';
import { TALL_PHONE, createRoom, joinPhone, openSetup, question } from './helpers/room';
import { fakeSerial, type FakeMaster } from './helpers/serial';

const tile = (host: Page, index: number) => host.locator('.team-tile').nth(index);

test('the Host moves, evens out and mixes teams, and a phone changes its own team', async ({ context }) => {
  const host = await openSetup(context);
  await host.locator('.radio-card').nth(1).click();
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE, team: 0 });
  await joinPhone(context, link, 'Ben', { viewport: TALL_PHONE, team: 0 });
  await joinPhone(context, link, 'Cat', { viewport: TALL_PHONE, team: 0 });
  await expect(tile(host, 0).locator('.roster-player')).toHaveCount(3);

  await host.bringToFront();
  await host.getByRole('button', { name: 'Balance teams' }).click();
  // Three players over three teams: one each.
  for (const index of [0, 1, 2]) await expect(tile(host, index).locator('.roster-player')).toHaveCount(1);

  await host.getByRole('button', { name: 'Shuffle teams' }).click();
  await expect(host.locator('.team-tile .roster-player')).toHaveCount(3);
  for (const index of [0, 1, 2]) await expect(tile(host, index).locator('.roster-player')).toHaveCount(1);

  // The Host moves Ann to the other team; her phone follows.
  const annTile = () => host.locator('.team-tile').evaluateAll((tiles) => tiles.findIndex((element) => element.textContent?.includes('Ann')));
  const before = await annTile();
  const after = before === 0 ? 1 : 0;
  await tile(host, before).getByRole('button', { name: 'Move Ann to team' }).click();
  await host.getByRole('menuitem').first().click();
  await expect(tile(host, after).locator('.roster-player').filter({ hasText: 'Ann' })).toHaveCount(1);
  await expect(host.getByText(/Moved Ann to/)).toBeVisible();

  // And Ann moves back from the phone.
  await ann.bringToFront();
  await ann.locator('.player-team-change .team-picker button').click();
  await ann.getByRole('listbox').getByRole('option').nth(before).click();
  await host.bringToFront();
  await expect(tile(host, before).locator('.roster-player').filter({ hasText: 'Ann' })).toHaveCount(1);
  await ann.bringToFront();
  await expect(ann.locator('.player-team-change .team-picker button')).toBeEnabled();
  await expect(ann.getByRole('alert')).toHaveCount(0);

  // Without the Host a pick would be lost without a word, so there is nothing to pick.
  await ann.evaluate(() => (window as unknown as { __tapquizMockNet: Array<{ drop: () => void }> }).__tapquizMockNet.forEach((net) => net.drop()));
  await expect(ann.locator('.player-team-change .team-picker button')).toBeDisabled();
  await ann.evaluate(() => (window as unknown as { __tapquizMockNet: Array<{ restore: () => void }> }).__tapquizMockNet.forEach((net) => net.restore()));
  await expect(ann.locator('.player-team-change .team-picker button')).toBeEnabled({ timeout: 25_000 });
});

test('the Host copies the room link, and gets it selected when the clipboard is closed', async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const host = await openSetup(context);
  const link = await createRoom(host);
  await host.getByRole('button', { name: 'Copy link' }).click();
  await expect(host.getByRole('button', { name: 'Copied!' })).toBeVisible();
  expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await expect(host.getByRole('button', { name: 'Copy link' })).toBeVisible();

  await host.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); });
  await host.getByRole('button', { name: 'Copy link' }).click();
  const selected = () => host.evaluate(() => {
    const field = document.activeElement as HTMLInputElement | null;
    return field?.value?.slice(field.selectionStart ?? 0, field.selectionEnd ?? 0);
  });
  await expect.poll(selected).toBe(link);
});

test('Share link hands the room link to the system sheet, and copies it when sharing fails', async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await context.addInitScript(() => {
    const shared: unknown[] = [];
    Object.assign(window, { __shared: shared, __shareFails: false });
    navigator.share = (data) => (window as unknown as { __shareFails: boolean }).__shareFails
      ? Promise.reject(new Error('no target'))
      : Promise.resolve(void shared.push(data));
  });
  const host = await openSetup(context);
  const link = await createRoom(host);
  await host.getByRole('button', { name: 'Share link' }).click();
  await expect.poll(() => host.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)).toEqual([{ title: 'Room quiz', url: link }]);
  await host.evaluate(() => { (window as unknown as { __shareFails: boolean }).__shareFails = true; });
  await host.getByRole('button', { name: 'Share link' }).click();
  await expect(host.getByRole('button', { name: 'Copied!' })).toBeVisible();
});

test('between rounds the Host switches the standings between teams and people', async ({ context }) => {
  const host = await openSetup(context, [question('2 + 2?'), question('3 + 1?')]);
  await host.locator('.radio-card').nth(1).click();
  const link = await createRoom(host);
  const ann = await joinPhone(context, link, 'Ann', { viewport: TALL_PHONE, team: 0 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ann.locator('.answer-option').nth(1).click();
  await host.bringToFront();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.team-standings > div')).toHaveCount(1);
  await host.getByRole('button', { name: 'Show individual Top 5' }).click();
  await expect(host.locator('.team-standings')).toHaveCount(0);
  await host.getByRole('button', { name: /team/i }).and(host.locator('.text-button')).click();
  await expect(host.locator('.team-standings > div')).toHaveCount(1);
});

test('the header menu on a phone turns sound and vibration off and keeps them off', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./');
  const open = () => page.getByRole('button', { name: 'Sound and vibration' }).click();
  await open();
  const sound = page.getByRole('menuitemcheckbox', { name: 'Sound' });
  const haptics = page.getByRole('menuitemcheckbox', { name: 'Haptics' });
  await expect(sound).toBeChecked();
  await sound.click();
  await open();
  await expect(sound).not.toBeChecked();
  const before = await haptics.getAttribute('aria-checked');
  await haptics.click();
  await page.reload();
  await open();
  await expect(sound).not.toBeChecked();
  await expect(haptics).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
});

test('the header menu of a phone-sized Host switches projector mode', async ({ context }) => {
  const host = await openSetup(context);
  await createRoom(host);
  await host.setViewportSize({ width: 360, height: 740 });
  await host.getByRole('button', { name: 'Sound and vibration' }).click();
  await host.getByRole('menuitemcheckbox', { name: 'Projector mode' }).click();
  await expect(host.locator('html')).toHaveAttribute('data-projector', 'on');
});

test('the editor opened from the lobby closes back into the Room, which plays what was saved', async ({ context }) => {
  const host = await openSetup(context, [question('2 + 2?'), question('Music?', { audioSourceType: 'upload', audioFileName: 'song.mp3' })]);
  const ola = await joinPhone(context, await createRoom(host), 'Ola');

  // Left without a change: the lobby is back, with the phone still in it.
  await host.getByRole('button', { name: 'Fix in quiz editor' }).click();
  await expect(host.getByRole('button', { name: 'Save quiz' })).toHaveCount(0);
  await host.getByRole('button', { name: 'Back to the Room' }).click();
  await expect(host.getByText('Missing uploaded media')).toBeVisible();

  await host.getByRole('button', { name: 'Fix in quiz editor' }).click();
  await host.locator('.studio-sidebar').getByText('Music?').click();
  await host.getByRole('button', { name: 'Remove clip' }).click();
  await host.getByRole('button', { name: /use in Room/ }).click();

  await expect(host.getByRole('button', { name: /Start game/ })).toBeEnabled();
  await expect(host.getByText('Missing uploaded media')).toHaveCount(0);
  await expect(host.getByRole('button', { name: /Start game/ })).not.toContainText('skip');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
});

test('the team lobby takes the height left on the screen before it hides anybody', async ({ context }) => {
  const host = await openSetup(context);
  await host.locator('.radio-card').nth(1).click();
  const link = await createRoom(host);
  for (const name of ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay']) await joinPhone(context, link, name, { team: 0 });
  await host.bringToFront();
  await host.setViewportSize({ width: 1366, height: 768 });
  // More rows than fit: nothing but the page's own margin is left under the panels.
  await expect.poll(() => host.locator('.team-lobby').evaluate((list) => list.scrollHeight > list.clientHeight)).toBe(true);
  await expect.poll(() => host.locator('.room-layout').evaluate((layout) => window.innerHeight - layout.getBoundingClientRect().bottom)).toBeLessThan(40);
});

test('with hand-made teams and connected buttons a 720p lobby still needs no scrolling', async ({ context }) => {
  await context.addInitScript(fakeSerial);
  const host = await openSetup(context);
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.locator('.radio-card').nth(1).click();
  await choose(host, 'Number of teams', /^4 /);
  await choose(host, 'Team assignment', 'Players choose when joining');
  await createRoom(host);
  await host.getByRole('button', { name: 'Connect buttons' }).click();
  await host.getByRole('button', { name: 'Add players by button' }).click();
  for (const number of [1, 2]) await host.evaluate((pressed) => (window as unknown as { __master: FakeMaster }).__master.press(pressed), number);
  await host.getByRole('button', { name: 'Done adding' }).click();
  await expect(host.locator('.team-tile .roster-player')).toHaveCount(2);
  await expect.poll(() => host.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);

  // The summary of the rules is cut to two lines: aligned to the end, the dots of the cut need room inside its box.
  const summary = host.locator('.lobby-plan-text small');
  expect(await summary.evaluate((element) => parseFloat(getComputedStyle(element).paddingInlineEnd) >= parseFloat(getComputedStyle(element).fontSize))).toBe(true);
});

// A 720p projector or laptop with the browser's bars leaves about 610 px: the lobby of a quiz with spoken answers showed
// one and a half rows of six Players above empty space.
test('six Players and the judge link show whole in a short Host window, also in projector mode', async ({ context }) => {
  test.setTimeout(90_000);
  const host = await openSetup(context, [question('2 + 2?', { kind: 'ORAL', delivery: 'buzzer', options: [], correctOptionIndex: 0 })]);
  const link = await createRoom(host);
  for (const name of ['Aleksandra', 'Kacper', 'Zuzanna', 'Franciszek', 'Bartek', 'Ola']) await joinPhone(context, link, name, { viewport: TALL_PHONE });
  await host.bringToFront();
  await expect(host.locator('.judge-invite')).toBeVisible();
  for (const projector of [false, true]) {
    if (projector) await host.getByRole('button', { name: 'Projector mode' }).click();
    for (const [width, height] of [[1280, 610], [1024, 600]]) {
      await host.setViewportSize({ width, height });
      await expect.poll(() => host.evaluate(() => {
        const list = document.querySelector('.player-list')!;
        const panel = document.querySelector('.roster-panel')!.getBoundingClientRect();
        const button = document.querySelector('.judge-invite .button')!.getBoundingClientRect();
        return {
          cut: list.scrollHeight - list.clientHeight > 1,
          outside: button.right > panel.right,
          page: document.scrollingElement!.scrollHeight - window.innerHeight > 1,
        };
      }), { message: `${width}x${height}${projector ? ' projector' : ''}` }).toEqual({ cut: false, outside: false, page: false });
    }
  }
});
