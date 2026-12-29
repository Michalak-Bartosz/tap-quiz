import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { png } from './helpers/media';
import { TALL_PHONE, createRoom, joinPhone, openPhone, openSetup, question } from './helpers/room';

/** Nicknames at their longest (20 characters), the last one without a place to break. */
const NAMES = ['Aleksandra Wisniewsk', 'Bartlomiej Kowalski', 'Katarzyna Nowakowska', 'Maksymilian Zielinsk', 'Malgorzata Dabrowska', 'Krzysztof Wozniakows', 'Weronika Szymanska', 'Przemyslaw Mazurek', 'Gabriela Jankowska', 'Sebastian Kaminski', 'Joanna Piotrowska', 'WWWWWWWWWWWWWWWWWWWW'];
const SMALL_PHONE = { width: 320, height: 568 };
const HOSTS = [[1280, 720], [1024, 768], [1920, 1080]] as const;

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** The narrowest of the nicknames on screen: a column squeezed by its neighbours shows one or two letters a line. */
const narrowest = (page: Page, selector: string) => page.locator(selector).evaluateAll((names) => Math.min(...names.map((name) => name.getBoundingClientRect().width)));

async function fitsHost(host: Page, state: string) {
  for (const [width, height] of HOSTS) {
    await host.setViewportSize({ width, height });
    await expect.poll(() => overflow(host), { message: `${state} ${width}x${height}` }).toBeLessThanOrEqual(1);
  }
}

async function join(context: BrowserContext, link: string, names: string[]) {
  const phones: Page[] = [];
  for (const name of names) phones.push(await joinPhone(context, link, name, { viewport: TALL_PHONE }));
  return phones;
}

// A picture that glides out on the results used to leave the ranking a column a few letters wide.
for (const count of [2, 12]) {
  test(`a picture's results keep the names of ${count} Players readable beside it`, async ({ context }) => {
    test.setTimeout(180_000);
    const host = await openSetup(context, [question('2 + 2?', { imageUrl: png(600, 400), imageZoom: 2 }), question('3 + 3?')], { rules: { autoEndWhenAllAnswered: false, lives: 3 } });
    await host.setViewportSize({ width: 1280, height: 720 });
    const link = await createRoom(host);
    await join(context, link, NAMES.slice(-count));
    await host.bringToFront();
    await host.getByRole('button', { name: /Start game/ }).click();
    await host.getByRole('button', { name: /End question/ }).click();
    await expect(host.locator('.stage-scores > div')).toHaveCount(count);
    await expect(host.locator('.reveal-image')).toBeVisible();
    await fitsHost(host, 'results');
    for (const [width, height] of HOSTS) {
      await host.setViewportSize({ width, height });
      await expect.poll(() => narrowest(host, '.stage-scores > div > strong'), { message: `${width}x${height}` }).toBeGreaterThan(110);
    }
  });
}

test('a queue of Players waiting for approval leaves the Host lobby on the screen', async ({ context }) => {
  test.setTimeout(180_000);
  const host = await openSetup(context, undefined, { rules: { manualApproval: true } });
  await host.setViewportSize({ width: 1280, height: 720 });
  const link = await createRoom(host);
  for (const name of NAMES.slice(0, 6)) await openPhone(context, link, name, { viewport: TALL_PHONE });
  await host.bringToFront();
  await expect(host.locator('.pending-join')).toHaveCount(6);
  await fitsHost(host, 'queue alone');

  // The same with a roster under the queue.
  await host.getByRole('button', { name: 'Accept all' }).click();
  await expect(host.locator('.roster-player')).toHaveCount(6);
  for (const name of NAMES.slice(6)) await openPhone(context, link, name, { viewport: TALL_PHONE });
  await host.bringToFront();
  await expect(host.locator('.pending-join')).toHaveCount(6);
  await fitsHost(host, 'queue above the roster');

  // On a phone the buttons go under the name.
  await host.setViewportSize(SMALL_PHONE);
  await expect.poll(() => narrowest(host, '.pending-join > strong')).toBeGreaterThan(150);
});

test('six teams with their results end above the buttons in projector mode', async ({ context }) => {
  test.setTimeout(180_000);
  const host = await openSetup(context, [question('2 + 2?'), question('3 + 3?')], { rules: { autoEndWhenAllAnswered: false, lives: 3 } });
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.getByRole('radio', { name: /Team up/ }).click();
  await host.locator('[aria-labelledby^="setup-teams-label"]').click();
  await host.getByRole('option', { name: /^6/ }).click();
  const link = await createRoom(host);
  for (const [team, name] of NAMES.slice(0, 6).entries()) await joinPhone(context, link, name, { viewport: TALL_PHONE, team });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(host.locator('.team-standings > div')).toHaveCount(6);
  await host.getByRole('button', { name: 'Projector mode' }).click();
  await expect.poll(() => overflow(host)).toBeLessThanOrEqual(1);
});

test('long names stay inside a small phone: the choice of who answers next, the score line and the team podium', async ({ context }) => {
  test.setTimeout(180_000);
  const host = await openSetup(context, [question('2 + 2?'), question('3 + 3?')], { rules: { autoEndWhenAllAnswered: false, turn: 'single', nominate: true, lives: 3 } });
  const link = await createRoom(host);
  const phones = await join(context, link, ['Aleksandra Wisniewsk', 'WWWWWWWWWWWWWWWWWWWW']);
  for (const phone of phones) await phone.setViewportSize(SMALL_PHONE);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.single-target')).toBeVisible();
  const first = (await host.locator('.single-target').innerText()).includes('Aleksandra') ? 0 : 1;
  const [asked, watching] = [phones[first]!, phones[1 - first]!];

  await expect(watching.locator('.watching-card')).toBeVisible();
  const points = watching.locator('.player-score-line strong');
  await expect.poll(async () => (await points.boundingBox())!.height).toBeLessThan(30);

  await asked.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(asked.locator('.nominate .chip')).toHaveCount(1);
  await expect.poll(() => sideways(asked)).toBeLessThanOrEqual(0);
});

test('a long name leaves the team MVP label whole on a small phone', async ({ context }) => {
  test.setTimeout(150_000);
  const host = await openSetup(context);
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  const phone = await joinPhone(context, link, 'WWWWWWWWWWWWWWWWWWWW', { viewport: SMALL_PHONE, team: 0 });
  await joinPhone(context, link, 'Ola', { viewport: TALL_PHONE, team: 1 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /See final podium/ }).click();
  const label = phone.locator('.mvp-callout strong');
  await expect(label).toBeVisible();
  await expect.poll(async () => (await label.boundingBox())!.height).toBeLessThan(24);
  await expect.poll(() => sideways(phone)).toBeLessThanOrEqual(0);
});

test("the Oceniający's phone keeps the list of those out of the round inside its width", async ({ context }) => {
  test.setTimeout(150_000);
  const host = await openSetup(context, [question('Say it aloud', { kind: 'ORAL', delivery: 'buzzer', options: [], correctOptionIndex: 0 })]);
  const link = await createRoom(host);
  const judge = await context.newPage();
  await judge.setViewportSize(SMALL_PHONE);
  await judge.goto(await host.getByRole('textbox', { name: 'Judge on a phone' }).inputValue());
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live');
  const [phone] = await join(context, link, ['WWWWWWWWWWWWWWWWWWWW', 'Ola']);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await phone!.locator('.buzzer-button').click();
  await judge.locator('.judge-verdicts .button-danger').click();
  await expect(judge.getByText(/Out this round/)).toBeVisible();
  await expect.poll(() => sideways(judge)).toBeLessThanOrEqual(0);
});
