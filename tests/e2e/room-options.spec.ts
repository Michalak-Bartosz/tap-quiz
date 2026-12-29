import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { createRoom, halfMinute, openPhone, openQuiz, openSetup } from './helpers/room';

const setUp = (context: BrowserContext) => openSetup(context, halfMinute('2 + 2?', '3 + 1?'), { title: 'Options quiz', rules: null });

test('manual approval holds a Player until the Host accepts them', async ({ context }) => {
  const host = await setUp(context);
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Approve each Player manually').check();
  const link = await createRoom(host);

  const ola = await openPhone(context, link, 'Ola');
  await expect(ola.getByText('Waiting for the Host to accept you…')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.pending-join')).toContainText('Ola', { timeout: 10_000 });
  await expect(host.locator('.roster-player')).toHaveCount(0);

  await host.locator('.pending-join').getByRole('button', { name: 'Accept' }).click();
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.roster-player')).toHaveCount(1);

  const bob = await openPhone(context, link, 'Bob');
  await expect(host.locator('.pending-join')).toContainText('Bob', { timeout: 10_000 });
  await host.locator('.pending-join').getByRole('button', { name: 'Decline' }).click();
  await expect(bob.getByText('The Host did not accept your request to join.')).toBeVisible({ timeout: 10_000 });
});

test('somebody asking to join during a question does not push the answers off the Host screen', async ({ context }) => {
  const host = await setUp(context);
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Approve each Player manually').check();
  await host.getByLabel('Lock joining after the game starts').uncheck();
  const link = await createRoom(host);
  await openPhone(context, link, 'Ola');
  await host.locator('.pending-join').getByRole('button', { name: 'Accept' }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.answer-board .answer-option')).toHaveCount(4);

  await openPhone(context, link, 'Bob');
  await openPhone(context, link, 'Cela');
  await expect(host.locator('.room-heading .pending-joins')).toContainText('Waiting for approval (2)', { timeout: 10_000 });
  await host.bringToFront();
  await expect(host.locator('.stage-footer .button-primary')).toBeInViewport({ ratio: 1 });
  await expect(host.locator('.answer-board .answer-option').last()).toBeInViewport({ ratio: 1 });
  await host.locator('.room-heading').getByRole('button', { name: 'Accept all' }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(3);
});

test('player limit, nickname filter and late joining follow the Host rules, and settings are remembered', async ({ context }) => {
  const host = await setUp(context);
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Filter offensive names').check();
  await host.getByLabel('Lock joining after the game starts').uncheck();
  await host.getByRole('button', { name: /Player limit/ }).click();
  await host.getByRole('option', { name: 'Up to 10 players' }).click();
  const link = await createRoom(host);

  const rude = await openPhone(context, link, 'Kurwa123');
  await expect(rude.getByText('Please choose a different name.')).toBeVisible({ timeout: 10_000 });
  const ola = await openPhone(context, link, 'Ola');
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  const late = await openPhone(context, link, 'Latecomer');
  await expect(late.locator('.answering-page')).toBeVisible({ timeout: 10_000 });

  // The next game starts from the last settings.
  // A real second visit happens after the first tab is gone; a live Host tab would keep re-claiming the Room.
  await host.close();
  const next = await context.newPage();
  await next.goto('/');
  await next.getByRole('button', { name: 'Close Room' }).click();
  await next.getByRole('alertdialog').getByRole('button', { name: 'Close Room' }).click();
  await next.locator('.quiz-card').filter({ hasText: 'Options quiz' }).locator('.quiz-select').click();
  await next.getByRole('button', { name: /Set up a Room/ }).click();
  await next.locator('.room-advanced > summary').click();
  await expect(next.getByLabel('Filter offensive names')).toBeChecked();
  await expect(next.getByLabel('Lock joining after the game starts')).not.toBeChecked();
});

test('presets apply a bundle of rules', async ({ context }) => {
  const host = await setUp(context);
  await host.getByRole('button', { name: 'Party' }).click();
  await host.locator('.room-advanced > summary').click();
  await expect(host.getByLabel('Shuffle question order')).toBeChecked();
  await expect(host.getByLabel('Lock joining after the game starts')).not.toBeChecked();
  await host.getByRole('button', { name: 'Lesson' }).click();
  await expect(host.getByLabel('Shuffle question order')).not.toBeChecked();
  await expect(host.getByLabel('Filter offensive names')).toBeChecked();
});

test('the elimination preset sets one Player at a time with lives and says so', async ({ context }) => {
  const host = await setUp(context);
  await host.getByRole('button', { name: 'Elimination' }).click();
  await expect(host.locator('.rules-summary')).toContainText('One Player at a time; lives: 3');
  await host.locator('.room-advanced > summary').click();
  await expect(host.getByLabel('Who answers')).toContainText('One Player at a time');
  await host.getByRole('button', { name: 'Name that tune' }).click();
  await expect(host.locator('.rules-summary')).toContainText('first to buzz in');
});

test('rules the Host tuned can be saved under a name, chosen again and deleted', async ({ context }) => {
  const host = await setUp(context);
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Lives per Player').click();
  await host.getByRole('option', { name: '2' }).click();
  await host.getByRole('button', { name: 'Save these rules' }).click();
  await host.locator('.save-rules-form input').fill('My rules');
  await host.getByRole('button', { name: 'Save', exact: true }).click();
  await host.getByRole('button', { name: 'Party' }).click();
  await expect(host.getByRole('button', { name: 'My rules', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await host.getByRole('button', { name: 'My rules', exact: true }).click();
  await expect(host.getByRole('button', { name: 'My rules', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await host.getByRole('button', { name: 'Delete saved rules My rules' }).click();
  await expect(host.getByRole('button', { name: 'My rules', exact: true })).toHaveCount(0);
});

test('a full list of saved rules loses its oldest set only after the Host agrees', async ({ context }) => {
  const host = await setUp(context);
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Lives per Player').click();
  await host.getByRole('option', { name: '2' }).click();
  const save = async (name: string) => {
    await host.getByRole('button', { name: 'Save these rules' }).click();
    await host.locator('.save-rules-form input').fill(name);
    await host.locator('.save-rules-form input').press('Enter');
  };
  const saved = host.getByRole('group', { name: 'Saved rules' }).locator('.chip');
  await host.evaluate(() => {
    const options = JSON.parse(localStorage.getItem('tapquiz_room_options_v1')!);
    const sets = Array.from({ length: 12 }, (_, index) => ({ id: `id${index + 1}`, name: `Set ${index + 1}`, options: { ...options, lives: 5 } }));
    localStorage.setItem('tapquiz_rule_presets_v1', JSON.stringify(sets));
  });

  await save('One more');
  const dialog = host.getByRole('alertdialog', { name: 'Delete the oldest saved rules?' });
  await expect(dialog).toContainText('Saving “One more” deletes the oldest one: “Set 1”.');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  // The typed name stays, and nothing was saved or deleted.
  await expect(host.locator('.save-rules-form input')).toHaveValue('One more');
  expect(await host.evaluate(() => localStorage.getItem('tapquiz_rule_presets_v1'))).not.toContain('One more');

  await host.getByRole('button', { name: 'Save', exact: true }).click();
  await dialog.getByRole('button', { name: 'Delete and save' }).click();
  await expect(saved).toHaveCount(12);
  await expect(saved.first()).toHaveText('Set 2');
  await expect(saved.last()).toHaveText('One more');

  // Saving under a name that is already there only replaces that set, without a question.
  // The current rules are a saved set by now, so they have to change before they can be saved again.
  await host.getByLabel('Lives per Player').click();
  await host.getByRole('option', { name: '3' }).click();
  await save('set 5');
  await expect(dialog).toHaveCount(0);
  await expect(saved).toHaveCount(12);
  await expect(saved.last()).toHaveText('set 5');
});

test('a set of rules saved in another tab survives saving and deleting in this one', async ({ context }) => {
  // Lives are not part of a ready-made set, so the Room's rules can be saved.
  const tune = async (tab: Page) => {
    await tab.locator('.room-advanced > summary').click();
    await tab.getByLabel('Lives per Player').click();
    await tab.getByRole('option', { name: '2' }).click();
  };
  const save = async (tab: Page, name: string) => {
    await tab.getByRole('button', { name: 'Save these rules' }).click();
    await tab.locator('.save-rules-form input').fill(name);
    await tab.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(tab.getByRole('button', { name, exact: true })).toBeVisible();
  };
  const first = await setUp(context);
  const second = await openQuiz(context, 'Options quiz');
  await tune(second);
  await tune(first);

  await save(first, 'From the first tab');
  await save(second, 'From the second tab');
  await expect(second.getByRole('button', { name: 'From the first tab', exact: true })).toBeVisible();
  await first.getByRole('button', { name: 'Delete saved rules From the first tab' }).click();
  await expect(first.getByRole('button', { name: 'From the second tab', exact: true })).toBeVisible();
});

test('Tab stays in a question asked over the rules dialog of the lobby', async ({ context }) => {
  const host = await setUp(context);
  await createRoom(host);
  await host.getByRole('button', { name: 'Change rules' }).click();
  const rules = host.getByRole('dialog', { name: 'Room rules' });
  await rules.locator('.room-advanced > summary').click();
  await rules.getByLabel('Lives per Player').click();
  await host.getByRole('option', { name: '2' }).click();
  await host.evaluate(() => {
    const options = { lives: 5 };
    localStorage.setItem('tapquiz_rule_presets_v1', JSON.stringify(Array.from({ length: 12 }, (_, index) => ({ id: `id${index}`, name: `Set ${index}`, options }))));
  });
  await rules.getByRole('button', { name: 'Save these rules' }).click();
  await rules.locator('.save-rules-form input').fill('One more');
  await rules.locator('.save-rules-form input').press('Enter');
  const question = host.getByRole('alertdialog');
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  for (const [key, name] of [['Tab', 'Delete and save'], ['Tab', 'Cancel'], ['Shift+Tab', 'Delete and save'], ['Shift+Tab', 'Cancel']]) {
    await host.keyboard.press(key);
    await expect(question.getByRole('button', { name })).toBeFocused();
  }
});

test('the rules dialog of the lobby fits a narrow phone', async ({ context }) => {
  const host = await setUp(context);
  await host.setViewportSize({ width: 320, height: 568 });
  await createRoom(host);
  await host.getByRole('button', { name: 'Change rules' }).click();
  const rules = host.getByRole('dialog', { name: 'Room rules' });
  await rules.locator('.room-advanced > summary').click();
  // A list's long closed label must not stretch the dialog: everything past its edge would be cut off.
  expect(await rules.evaluate((card) => card.scrollWidth - card.clientWidth)).toBe(0);
});
