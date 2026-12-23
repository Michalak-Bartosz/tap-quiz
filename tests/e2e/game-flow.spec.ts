import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { askToRemove } from './helpers/room';

const SIDEWAYS = { width: 844, height: 390 };

async function openRoom(context: BrowserContext, options: Record<string, unknown>, questions: unknown[]): Promise<{ host: Page; link: string }> {
  await context.addInitScript(([roomOptions, list]) => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify(roomOptions));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'flow', quiz: { title: 'Flow quiz', description: '', questions: list } }]));
  }, [options, questions] as const);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Flow quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  return { host, link: await host.getByRole('textbox', { name: 'Your room link' }).inputValue() };
}

async function join(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

const choice = (id: string) => ({ id, text: `Pick four ${id}?`, options: ['3', '4'], correctOptionIndex: 1, timeLimit: 30 });
const pageScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollHeight - innerHeight);

test('one Player at a time: everybody is asked in turn, the others see who answers, and lives explain the order', async ({ context }) => {
  const { host, link } = await openRoom(context, { turn: 'single', lives: 2, buzzerFrom: 0, nominate: false }, ['a', 'b', 'c'].map(choice));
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
  const { host, link } = await openRoom(context, {}, [{ id: 'o', text: 'Smallest to largest', kind: 'ORDERING', options: ['Ant', 'Cat', 'Horse', 'Whale'], correctOptionIndex: 0, timeLimit: 60 }]);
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
  const { host, link } = await openRoom(context, {}, [{ ...choice('a'), delivery: 'buzzer' }]);
  const phone = await join(context, link, 'Ola');
  await phone.setViewportSize(SIDEWAYS);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phone.locator('.buzzer-button')).toBeInViewport({ ratio: 1 });
  await expect(phone.locator('.answer-board .answer-option').last()).toBeInViewport({ ratio: 1 });
});

test('the longest question and answers stay on the Host screen together', async ({ context }) => {
  const long = (length: number) => 'A long sentence pasted by the author without any shortening. '.repeat(6).slice(0, length).trim();
  const { host, link } = await openRoom(context, {}, [{ ...choice('a'), text: long(300), options: [long(150), long(149), long(148), long(147)] }]);
  await host.setViewportSize({ width: 1440, height: 900 });
  await join(context, link, 'Ola');
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.answer-board .answer-option').last()).toBeInViewport({ ratio: 1 });
});

test('a game that ends early keeps the number of the round on the phone', async ({ context }) => {
  const { host, link } = await openRoom(context, { lives: 1 }, ['a', 'b', 'c'].map(choice));
  const ola = await join(context, link, 'Ola');
  const kuba = await join(context, link, 'Kuba');
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.locator('.answer-option').nth(1).click();
  await kuba.locator('.answer-option').nth(0).click();
  await expect(ola.getByRole('button', { name: /See the podium/ })).toBeVisible({ timeout: 10_000 });
  await expect(ola.locator('.result-page .player-topline')).toContainText('Round 1');
});

test('removing the Player who is asked hands the question to the next one', async ({ context }) => {
  const { host, link } = await openRoom(context, { turn: 'single' }, ['a', 'b'].map(choice));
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
