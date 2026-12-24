import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { askToRemove, createRoom, joinPhone, openPhone, openRoom, openSetup } from './helpers/room';

const SIDEWAYS = { width: 844, height: 390 };

function startRoom(context: BrowserContext, rules: Record<string, unknown>, questions: unknown[]) {
  return openRoom(context, questions, { title: 'Flow quiz', rules });
}

const join = (context: BrowserContext, link: string, name: string) => joinPhone(context, link, name, { viewport: { width: 390, height: 844 } });

const choice = (id: string) => ({ id, text: `Pick four ${id}?`, options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 });
const pageScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight);

test('one Player at a time: everybody is asked in turn, the others see who answers, and lives explain the order', async ({ context }) => {
  const { host, link } = await startRoom(context, { turn: 'single', lives: 2, buzzerFrom: 0, nominate: false }, ['a', 'b', 'c'].map(choice));
  const phones = { Ola: await join(context, link, 'Ola'), Kuba: await join(context, link, 'Kuba'), Ewa: await join(context, link, 'Ewa') };
  await host.getByRole('button', { name: /Start game/ }).click();
  const asked: string[] = [];
  for (let round = 0; round < 3; round += 1) {
    await expect(host.locator('.stage-progress')).toHaveText('Answered: 0 / 1');
    const name = (await host.locator('.active-player-list > li.is-asked .active-player-name').innerText()) as keyof typeof phones;
    asked.push(name);
    const watcher = phones[name === 'Ola' ? 'Kuba' : 'Ola'];
    await expect(watcher.locator('.watching-card')).toContainText(`${name} is answering`);
    // The first one misses and loses a life: they drop below the others, which must not cost anybody their turn.
    await phones[name].locator('.answer-option').nth(round === 0 ? 0 : 1).click();
    await expect(watcher.locator('.result-mark')).toHaveClass(/neutral/, { timeout: 10_000 });
    await expect(host.locator('.stage-scores .lives-compact')).toHaveCount(3);
    await host.getByRole('button', { name: /Next question|See final podium/ }).click();
  }
  expect([...asked].sort()).toEqual(['Ewa', 'Kuba', 'Ola']);
  await expect(host.locator('.final-standing-row').last()).toContainText(asked[0]);
  await expect(host.locator('.final-standing-row').first()).toContainText('1/1');
});

test('a phone held sideways joins, waits and orders without scrolling', async ({ context }) => {
  const { host, link } = await startRoom(context, {}, [{ id: 'o', text: 'Smallest to largest', kind: 'ORDERING', options: ['Ant', 'Cat', 'Horse', 'Whale'], correctOptionIndex: 0, timeLimit: 60 }]);
  const visitor = await context.newPage();
  await visitor.setViewportSize(SIDEWAYS);
  await visitor.goto(link);
  await expect(visitor.getByRole('button', { name: /Join/ })).toBeInViewport({ ratio: 1 });
  await visitor.close();
  const phone = await join(context, link, 'Ola');
  await phone.setViewportSize(SIDEWAYS);
  await expect.poll(() => pageScroll(phone)).toBeLessThanOrEqual(0);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-order-pool li')).toHaveCount(4);
  await expect(phone.locator('.order-pool button').last()).toBeInViewport({ ratio: 1 });
  await expect(phone.locator('.order-actions .button').last()).toBeInViewport({ ratio: 1 });
});

test('a phone held sideways has the buzz button on screen without scrolling', async ({ context }) => {
  const { host, link } = await startRoom(context, {}, [{ ...choice('a'), delivery: 'buzzer' }]);
  const phone = await join(context, link, 'Ola');
  await phone.setViewportSize(SIDEWAYS);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.buzzer-button')).toBeInViewport({ ratio: 1 });
  await expect(phone.locator('.answer-board .answer-option').last()).toBeInViewport({ ratio: 1 });
});

test('the longest question and answers stay on the Host screen together', async ({ context }) => {
  const long = (length: number) => 'A long sentence pasted by the author without any shortening. '.repeat(6).slice(0, length).trim();
  const { host, link } = await startRoom(context, {}, [{ ...choice('a'), text: long(300), options: [long(150), long(149), long(148), long(147)] }]);
  await host.setViewportSize({ width: 1440, height: 900 });
  await join(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.answer-board .answer-option').last()).toBeInViewport({ ratio: 1 });
});

test('a game that ends early keeps the number of the round on the phone', async ({ context }) => {
  const { host, link } = await startRoom(context, { lives: 1 }, ['a', 'b', 'c'].map(choice));
  const ola = await join(context, link, 'Ola');
  const kuba = await join(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(0).click();
  await expect(ola.getByRole('button', { name: /See the podium/ })).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.result-page .player-topline')).toContainText('Round 1');
  // A reload on the last result changes nothing: the phone still follows the Host to the podium.
  await ola.reload();
  await expect(ola.getByRole('button', { name: /See the podium/ })).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /See final podium/ }).click();
  await expect(ola.locator('.player-podium')).toBeVisible({ timeout: 10_000 });
});

test('removing the Player who is asked hands the question to the next one', async ({ context }) => {
  const { host, link } = await startRoom(context, { turn: 'single' }, ['a', 'b'].map(choice));
  const phones = { Ola: await join(context, link, 'Ola'), Kuba: await join(context, link, 'Kuba') };
  await host.getByRole('button', { name: /Start game/ }).click();
  const asked = host.locator('.active-player-list > li.is-asked .active-player-name');
  const first = (await asked.innerText()) as keyof typeof phones;
  const other = first === 'Ola' ? 'Kuba' : 'Ola';
  await askToRemove(host, first);
  await host.getByRole('alertdialog').getByRole('button', { name: 'Remove player' }).click();
  await expect(asked).toHaveText(other);
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 0 / 1');
  await phones[other].locator('.answer-option').nth(1).click();
  await expect(phones[other].locator('.result-mark')).toBeVisible({ timeout: 10_000 });
});

test('a Player who joins a game with lives during a question is not out of it before playing', async ({ context }) => {
  const { host, link } = await startRoom(context, { lives: 1, lockJoinAfterStart: false }, ['a', 'b'].map(choice));
  const ola = await join(context, link, 'Ola');
  const kuba = await join(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  const late = await openPhone(context, link, 'Ewa', { viewport: { width: 390, height: 844 } });
  await expect(late.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  // Ewa did not answer the question they walked into: they sat it out and play the next one with a life.
  await expect(late.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(host.locator('.stage-progress')).toHaveText(/0 (of|\/) ?3/);
  await late.locator('.answering-page .answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText(/1 (of|\/) ?3/);
});

test('removing somebody does not turn the open question into the buzzer finale', async ({ context }) => {
  const { host, link } = await startRoom(context, { turn: 'single', lives: 2, buzzerFrom: 2 }, ['a', 'b'].map(choice));
  const phones = { Ola: await join(context, link, 'Ola'), Kuba: await join(context, link, 'Kuba'), Ewa: await join(context, link, 'Ewa') };
  await host.getByRole('button', { name: /Start game/ }).click();
  const asked = (await host.locator('.active-player-list > li.is-asked .active-player-name').innerText()) as keyof typeof phones;
  // Two are left, which is where the finale starts, but this question was already handed to one of them.
  await askToRemove(host, asked === 'Ola' ? 'Kuba' : 'Ola');
  await host.getByRole('alertdialog').getByRole('button', { name: 'Remove player' }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(2);
  await expect(phones[asked].locator('.buzzer-button')).toHaveCount(0);
  await phones[asked].locator('.answer-option').nth(1).click();
  await expect(phones[asked].locator('.result-mark')).toBeVisible({ timeout: 10_000 });
});

test('somebody joining during the buzzer finale does not close the buzzer', async ({ context }) => {
  const { host, link } = await startRoom(context, { turn: 'single', lives: 2, buzzerFrom: 2, lockJoinAfterStart: false }, ['a', 'b'].map(choice));
  const ola = await join(context, link, 'Ola');
  await join(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.buzzer-button')).toBeEnabled();
  const late = await openPhone(context, link, 'Ewa', { viewport: { width: 390, height: 844 } });
  await expect(late.locator('.buzzer-button')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.buzzer-button').click();
  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.result-mark')).toBeVisible({ timeout: 10_000 });
});

test('a team out of lives stays out for whoever joins it later', async ({ context }) => {
  const seed = { title: 'Flow quiz', rules: { lives: 1, lockJoinAfterStart: false, autoEndWhenAllAnswered: false } };
  const host = await openSetup(context, ['a', 'b', 'c'].map(choice), seed);
  await host.locator('.radio-card').nth(1).click();
  await host.getByRole('button', { name: /Number of teams/ }).click();
  await host.getByRole('option', { name: /3/ }).click();
  const link = await createRoom(host);
  const phones = [];
  for (const [team, name] of ['Ola', 'Kuba', 'Ewa'].entries()) phones.push(await joinPhone(context, link, name, { team, viewport: { width: 390, height: 844 } }));
  await host.getByRole('button', { name: /Start game/ }).click();
  // The first team misses and is out; the other two go on.
  for (const [at, phone] of phones.entries()) await phone.locator('.answer-option').nth(at === 0 ? 0 : 1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(phones[1].locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  const late = await openPhone(context, link, 'Iga', { viewport: { width: 390, height: 844 } });
  await late.getByRole('button', { name: /Choose your team/ }).click();
  await late.getByRole('listbox').getByRole('option').nth(0).click();
  await late.getByRole('button', { name: /Join/ }).click();
  await expect(late.locator('.watching-card')).toBeVisible({ timeout: 10_000 });
  await expect(late.locator('.answer-option')).toHaveCount(0);
});

test('leaving and joining again under a new name gives no life back', async ({ context }) => {
  const { host, link } = await startRoom(context, { lives: 2, lockJoinAfterStart: false, autoEndWhenAllAnswered: false }, ['a', 'b', 'c'].map(choice));
  const ola = await join(context, link, 'Ola');
  const kuba = await join(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(0).click();
  await kuba.locator('.answer-option').nth(1).click();
  await expect(host.locator('.stage-progress')).toHaveText('Answered: 2 / 2');
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(ola.locator('.lives').first()).toHaveAttribute('data-lives', '1');
  const leave = ola.getByRole('button', { name: /Leave|Tap again/ });
  await leave.click();
  await leave.click();
  await expect(host.getByText('Ola left')).toBeVisible();
  // Between questions the newcomer reads the last round; the lives come with the next one.
  const back = await openPhone(context, link, 'Ula', { viewport: { width: 390, height: 844 } });
  await expect(host.getByText('Ula joined')).toBeVisible();
  await host.getByRole('button', { name: /Next question/ }).click();
  await back.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(1).click();
  await host.getByRole('button', { name: /End question/ }).click();
  await expect(back.locator('.lives').first()).toHaveAttribute('data-lives', '1');
  await expect(kuba.locator('.lives').first()).toHaveAttribute('data-lives', '2');
});
