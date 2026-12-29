import { expect, test, type Locator } from '@playwright/test';
import { TALL_PHONE, createRoom, joinPhone, openPhone, openSetup, question } from './helpers/room';

const bottom = async (element: Locator) => { const box = (await element.boundingBox())!; return box.y + box.height; };
const top = async (element: Locator) => (await element.boundingBox())!.y;

test('a team lobby and the correct order fit a laptop screen', async ({ context }) => {
  const order = question('Order the planets', { kind: 'ORDERING', options: ['Mercury', 'Venus', 'Earth', 'Mars'], correctOptionIndex: 0 });
  const host = await openSetup(context, [order]);
  await host.setViewportSize({ width: 1366, height: 768 });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const name of ['Ada', 'Ben', 'Cleo', 'Dan', 'Eve', 'Finn']) await joinPhone(context, link, name, { viewport: TALL_PHONE, team: 0 });
  await expect(host.locator('.roster-player')).toHaveCount(6);

  // The teams scroll inside the roster: the pinned buttons start below them, not on top of them.
  await host.bringToFront();
  expect(await bottom(host.locator('.team-lobby'))).toBeLessThanOrEqual(await top(host.locator('.lobby-start .team-control-row')) + 1);

  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: /End question/ }).click();
  // The only question: the game is decided, so the teams can no longer be changed.
  await expect(host.getByRole('button', { name: 'Balance teams' })).toHaveCount(0);
  await expect(host.getByRole('button', { name: 'Shuffle teams' })).toHaveCount(0);
  await expect(host.getByText('Manage players and teams')).toBeVisible();
  // Beside the ranking every item stays a single line.
  const items = host.locator('.host-order-list li');
  await expect(items).toHaveCount(4);
  await expect.poll(() => items.evaluateAll((list) => Math.max(...list.map((item) => item.getBoundingClientRect().height)))).toBeLessThan(70);
});

test('joining a team game on a phone held sideways keeps the team picker clear of the Join button', async ({ context }) => {
  const host = await openSetup(context);
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  const phone = await openPhone(context, link, 'Ada', { viewport: { width: 844, height: 390 } });
  const picker = phone.getByRole('button', { name: /Choose your team/ });
  await expect(picker).toBeVisible();
  expect(await bottom(picker)).toBeLessThanOrEqual(await top(phone.getByRole('button', { name: /Join/ })));
});

// A spoken question adds the judge's link under Start game, and lives add a row of hearts to every Player's tile.
test('a team game with lives and a judge fits a 720p Host screen, in the lobby and while a long question is open', async ({ context }) => {
  test.setTimeout(150_000);
  const words = 'which of these towns lies furthest to the north of the equator '.repeat(3);
  const host = await openSetup(context, [
    question(words.slice(0, 150), { options: ['A', 'B', 'C', 'D'].map((letter) => `${letter} ${words}`.slice(0, 60)) }),
    question('Say it aloud', { kind: 'ORAL', delivery: 'buzzer', options: [], correctOptionIndex: 0 }),
  ], { rules: { autoEndWhenAllAnswered: false, lives: 3 } });
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  for (const [index, name] of ['Ada', 'Ben', 'Cleo', 'Dan', 'Eve', 'Finn', 'Gina', 'Hugo'].entries()) await joinPhone(context, link, name, { viewport: TALL_PHONE, team: index % 2 });
  await host.bringToFront();
  await expect(host.locator('.judge-invite')).toBeVisible();
  const overflow = () => host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  await expect.poll(overflow).toBeLessThanOrEqual(1);
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li.has-lives')).toHaveCount(8);
  await expect.poll(overflow).toBeLessThanOrEqual(1);
});

// Ten long names with hearts took two lines each, and the text for screen readers in a team tile stretched the page.
test('ten Players with long names fit a team lobby and an open question, from a 1024x768 projector to 1080p', async ({ context }) => {
  test.setTimeout(150_000);
  const long = 'Which of these writers was given the Nobel Prize in Literature for a long epic novel about the peasants of one village?';
  const host = await openSetup(context, [
    question(long, { options: ['Wladyslaw Stanislaw Reymont of Lipce', 'Henryk Sienkiewicz of Quo Vadis fame', 'Stefan Zeromski of The Homeless', 'Boleslaw Prus of The Doll and Pharaoh'] }),
    question('Say it aloud', { kind: 'ORAL', delivery: 'buzzer', options: [], correctOptionIndex: 0 }),
  ], {
    // A title this long, with every rule spelled out under it, is what the lobby's heading has the least room for.
    title: 'The greatest hits of the eighties for the last night of the year',
    rules: { autoEndWhenAllAnswered: false, lives: 3 },
  });
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.getByRole('radio', { name: /Team up/ }).click();
  const link = await createRoom(host);
  const names = ['Aleksandra Wisniewsk', 'Bartlomiej Kowalski', 'Katarzyna Nowakowska', 'Maksymilian Zielinsk', 'Malgorzata Dabrowska', 'Krzysztof Wozniakows', 'Weronika Szymanska', 'Przemyslaw Mazurek', 'Gabriela Jankowska', 'Sebastian Kaminski'];
  for (const [index, name] of names.entries()) await joinPhone(context, link, name, { viewport: TALL_PHONE, team: index % 3 });
  await host.bringToFront();
  await expect(host.locator('.judge-invite')).toBeVisible();
  const overflow = () => host.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  const sizes = [[1024, 768], [1280, 720], [1920, 1080]] as const;
  const expectFits = async () => {
    for (const [width, height] of sizes) {
      await host.setViewportSize({ width, height });
      await expect.poll(overflow, { message: `${width}x${height}` }).toBeLessThanOrEqual(1);
    }
  };
  await expectFits();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.active-player-list > li.has-lives')).toHaveCount(10);
  await expectFits();
});
