import { expect, test, type Locator } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { openMedia } from './fixtures';
import { openPhone, openRoom, question, TALL_PHONE } from './helpers/room';
import { pasteLink, removeClip } from './helpers/media';

// Windows High Contrast replaces every colour of the app, so whatever was told by a colour alone is gone.
test.use({ contextOptions: { forcedColors: 'active' } });

/**
 * The colour painted just inside the left edge of an element. It is read off a picture, because computed styles still name the
 * app's own colours while the screen shows the system's.
 */
async function edgeColor(locator: Locator, inset: number): Promise<string> {
  const png = (await locator.screenshot()).toString('base64');
  return locator.page().evaluate(async ({ png, inset }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const paint = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    paint.drawImage(image, 0, 0);
    return paint.getImageData(inset, Math.round(image.height / 2), 1, 1).data.join();
  }, { png, inset });
}

/** The middle of the radio dot, which sits at the right end of a card. */
async function dotColor(card: Locator): Promise<string> {
  const { width } = (await card.boundingBox())!;
  const right = await card.evaluate((element) => {
    const style = getComputedStyle(element);
    return parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth) + parseFloat(getComputedStyle(element, '::after').width) / 2;
  });
  return edgeColor(card, Math.round(width - right));
}

async function expectChosenToStandOut(chosen: Locator, other: Locator, inset = 8) {
  await expect.poll(async () => await edgeColor(chosen, inset) === await edgeColor(other, inset)).toBe(false);
}

test('the chosen option of a toggle, a tab and a list stands out in high contrast', async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
  // Nothing is focused or hovered: the difference has to come from the state itself.
  const kinds = page.getByRole('group', { name: 'Question type' });
  await expectChosenToStandOut(kinds.getByRole('button', { name: 'Multiple choice' }), kinds.getByRole('button', { name: 'Short answer' }));
  await expectChosenToStandOut(page.locator('.correct-picker:has(input:checked)'), page.locator('.correct-picker:has(input:not(:checked))').first());
  await openMedia(page);
  await pasteLink(page, 'https://youtu.be/dQw4w9WgXcQ');
  const modes = page.getByRole('group', { name: 'What the players get' });
  await expectChosenToStandOut(modes.getByRole('button', { name: 'Picture and sound' }), modes.getByRole('button', { name: 'Picture only' }));
  await removeClip(page);
  await page.getByRole('button', { name: 'Generate with AI' }).first().click();
  await expectChosenToStandOut(page.getByRole('tab', { name: /Build the prompt/ }), page.getByRole('tab', { name: /Paste the answer/ }));
  await page.getByRole('combobox', { name: 'Quiz language' }).or(page.getByRole('button', { name: /Quiz language/ })).first().press('ArrowDown');
  const rows = page.getByRole('listbox').getByRole('option');
  await expectChosenToStandOut(rows.and(page.locator('.is-active')), rows.and(page.locator(':not(.is-active)')).first(), 1);
});

test('the chosen game mode has its dot in high contrast', async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.locator('.quiz-card .quiz-select').first().click();
  await page.getByRole('button', { name: 'Set up a Room' }).click();
  const dot = (checked: boolean) => page.locator(`.radio-card[aria-checked="${checked}"]`).first();
  await expect.poll(async () => await dotColor(dot(true)) === await dotColor(dot(false))).toBe(false);
});

test('a pinned row of the phone hides what scrolls under it in high contrast', async ({ context }) => {
  const { host, link } = await openRoom(context);
  const phone = await openPhone(context, link, 'Ola', { viewport: TALL_PHONE, before: (page) => page.emulateMedia({ forcedColors: 'active' }) });
  await expect(phone.locator('.player-waiting')).toBeVisible();
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.answer-option').first().click();
  await host.getByRole('button', { name: /End question/ }).click();
  const row = phone.locator('.result-page > .reaction-bar');
  await expect(row).toHaveCSS('position', 'sticky');
  // The app's gradient is see-through at the top, and high contrast leaves nothing of it.
  await expect(row).toHaveCSS('background-image', 'none');
});

// High contrast paints a plate behind every line of text; the countdown's number is so large that its plate reached over the
// tails of the letters above it ("Get readu").
test('the plate behind the countdown number does not cut the title above it', async ({ context }) => {
  const { host, link } = await openRoom(context, undefined, { rules: { getReady: true, autoEndWhenAllAnswered: false } });
  await openPhone(context, link, 'Ola');
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.locator('.lobby-start .button-primary').click();
  const title = host.locator('.get-ready-title');
  await expect(title).toBeVisible();
  const whole = await title.screenshot({ animations: 'disabled' });
  await host.addStyleTag({ content: '.get-ready-count { visibility: hidden }' });
  expect(whole.equals(await title.screenshot({ animations: 'disabled' }))).toBe(true);
});

test('the plate behind the seconds does not bite into the ring around them', async ({ context }) => {
  const { host, link } = await openRoom(context, [question('2 + 2?', { timeLimit: 120 })]);
  await openPhone(context, link, 'Ola');
  await host.setViewportSize({ width: 1280, height: 800 });
  await host.locator('.lobby-start .button-primary').click();
  const orb = host.locator('.host-stage .timer-orb').first();
  await expect(orb).toContainText(/1[12]\d/);
  // Where the ring runs closest to the corners of the number: 36 of the drawing's 80 units from its middle, diagonally.
  const png = (await orb.screenshot()).toString('base64');
  const painted = await host.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const paint = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    paint.drawImage(image, 0, 0);
    const reach = 36 / 80 * Math.SQRT1_2;
    return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => paint.getImageData(Math.round(image.width * (0.5 + x! * reach)), Math.round(image.height * (0.5 + y! * reach)), 1, 1).data.slice(0, 3).join());
  }, png);
  expect(painted).not.toContain('255,255,255');
});

test('the time bar of the phone is still drawn in high contrast', async ({ context }) => {
  const { host, link } = await openRoom(context);
  const phone = await openPhone(context, link, 'Ola', { viewport: TALL_PHONE });
  await host.locator('.lobby-start .button-primary').click();
  const bar = phone.locator('.player-progress span');
  await expect(bar).toBeVisible();
  await expect.poll(async () => await edgeColor(bar, 4)).not.toBe('255,255,255,255');
});

/** Whether an element shows something clearly against its own fill: white words on a near-white pill do not. */
async function readable(locator: Locator): Promise<boolean> {
  const png = (await locator.screenshot()).toString('base64');
  return locator.page().evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const paint = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    paint.drawImage(image, 0, 0);
    // The middle of the badge, clear of its rounded corners and of what surrounds it.
    const { data } = paint.getImageData(Math.floor(image.width / 4), Math.floor(image.height / 4), Math.ceil(image.width / 2), Math.ceil(image.height / 2));
    let dark = 255;
    let light = 0;
    for (let at = 0; at < data.length; at += 4) {
      const grey = (data[at]! + data[at + 1]! + data[at + 2]!) / 3;
      dark = Math.min(dark, grey);
      light = Math.max(light, grey);
    }
    return light - dark > 100;
  }, png);
}

test('the badge on the chosen language tab can still be read in high contrast', async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
  const badge = page.locator('.language-tab[aria-pressed="true"] .language-badge');
  await expect.poll(() => readable(badge)).toBe(true);
});
