import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function openSetup(context: BrowserContext) {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const question = (text: string) => ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'options-quiz',
      quiz: { title: 'Options quiz', description: '', questions: [question('2 + 2?'), question('3 + 1?')] },
    }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Options quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  return host;
}

async function createRoom(host: Page) {
  await host.getByRole('button', { name: /Create Room/ }).click();
  return host.getByRole('textbox', { name: 'Your room link' }).inputValue();
}

async function phoneAt(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  return phone;
}

test('manual approval holds a Player until the Host accepts them', async ({ context }) => {
  const host = await openSetup(context);
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Approve each Player manually').check();
  const link = await createRoom(host);

  const ola = await phoneAt(context, link, 'Ola');
  await expect(ola.getByText('Waiting for the Host to accept you…')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.pending-join')).toContainText('Ola', { timeout: 10_000 });
  await expect(host.locator('.roster-player')).toHaveCount(0);

  await host.locator('.pending-join').getByRole('button', { name: 'Accept' }).click();
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  await expect(host.locator('.roster-player')).toHaveCount(1);

  const bob = await phoneAt(context, link, 'Bob');
  await expect(host.locator('.pending-join')).toContainText('Bob', { timeout: 10_000 });
  await host.locator('.pending-join').getByRole('button', { name: 'Decline' }).click();
  await expect(bob.getByText('The Host did not accept your request to join.')).toBeVisible({ timeout: 10_000 });
});

test('somebody asking to join during a question does not push the answers off the Host screen', async ({ context }) => {
  const host = await openSetup(context);
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Approve each Player manually').check();
  await host.getByLabel('Lock joining after the game starts').uncheck();
  const link = await createRoom(host);
  await phoneAt(context, link, 'Ola');
  await host.locator('.pending-join').getByRole('button', { name: 'Accept' }).click();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.answer-board .answer-option')).toHaveCount(4);

  await phoneAt(context, link, 'Bob');
  await phoneAt(context, link, 'Cela');
  await expect(host.locator('.room-heading .pending-joins')).toContainText('Waiting for approval (2)', { timeout: 10_000 });
  await host.bringToFront();
  await expect(host.locator('.stage-footer .button-primary')).toBeInViewport({ ratio: 1 });
  await expect(host.locator('.answer-board .answer-option').last()).toBeInViewport({ ratio: 1 });
  await host.locator('.room-heading').getByRole('button', { name: 'Accept all' }).click();
  await expect(host.locator('.active-player-list > li')).toHaveCount(3);
});

test('player limit, nickname filter and late joining follow the Host rules, and settings are remembered', async ({ context }) => {
  const host = await openSetup(context);
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Filter offensive names').check();
  await host.getByLabel('Lock joining after the game starts').uncheck();
  await host.getByRole('button', { name: /Player limit/ }).click();
  await host.getByRole('option', { name: 'Up to 10 players' }).click();
  const link = await createRoom(host);

  const rude = await phoneAt(context, link, 'Kurwa123');
  await expect(rude.getByText('Please choose a different name.')).toBeVisible({ timeout: 10_000 });
  const ola = await phoneAt(context, link, 'Ola');
  await expect(ola.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });

  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  const late = await phoneAt(context, link, 'Latecomer');
  await expect(late.locator('.answering-page')).toBeVisible({ timeout: 10_000 });

  // The next game starts from the last settings.
  // A real second visit happens after the first tab is gone; a live Host tab would keep re-claiming the Room.
  await host.close();
  const next = await context.newPage();
  await next.goto('/');
  await next.getByRole('button', { name: 'Close Room' }).click();
  await next.locator('.quiz-card').filter({ hasText: 'Options quiz' }).locator('.quiz-select').click();
  await next.getByRole('button', { name: /Set up a Room/ }).click();
  await next.locator('.room-advanced > summary').click();
  await expect(next.getByLabel('Filter offensive names')).toBeChecked();
  await expect(next.getByLabel('Lock joining after the game starts')).not.toBeChecked();
});

test('presets apply a bundle of rules', async ({ context }) => {
  const host = await openSetup(context);
  await host.getByRole('button', { name: 'Party' }).click();
  await host.locator('.room-advanced > summary').click();
  await expect(host.getByLabel('Shuffle question order')).toBeChecked();
  await expect(host.getByLabel('Lock joining after the game starts')).not.toBeChecked();
  await host.getByRole('button', { name: 'Lesson' }).click();
  await expect(host.getByLabel('Shuffle question order')).not.toBeChecked();
  await expect(host.getByLabel('Filter offensive names')).toBeChecked();
});

test('the elimination preset sets one Player at a time with lives and says so', async ({ context }) => {
  const host = await openSetup(context);
  await host.getByRole('button', { name: 'Elimination' }).click();
  await expect(host.locator('.rules-summary')).toContainText('One Player at a time; 3 lives each');
  await host.locator('.room-advanced > summary').click();
  await expect(host.getByLabel('Who answers')).toContainText('One Player at a time');
  await host.getByRole('button', { name: 'Name that tune' }).click();
  await expect(host.locator('.rules-summary')).toContainText('first to buzz in');
});

test('rules the Host tuned can be saved under a name, chosen again and deleted', async ({ context }) => {
  const host = await openSetup(context);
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
