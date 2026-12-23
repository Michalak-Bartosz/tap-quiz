import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fakeSerial, type FakeMaster } from './helpers/serial';

// Physical buttons in the Host's lobby, against a fake Master on `navigator.serial`.
type MasterWindow = { __master: FakeMaster };

async function openRoom(context: BrowserContext, fakeClock = false): Promise<{ host: Page; link: string }> {
  await context.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const plain = { id: 'plain', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'q', quiz: { title: 'Fruit quiz', description: '', questions: [plain] } }]));
  });
  await context.addInitScript(fakeSerial);
  const host = await context.newPage();
  if (fakeClock) await host.clock.install();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Fruit quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

const press = (host: Page, number: number) => host.evaluate((n) => (window as unknown as MasterWindow).__master.press(n), number);
const commands = (host: Page) => host.evaluate(() => (window as unknown as MasterWindow).__master.commands);
const names = (host: Page) => host.locator('.roster-player strong');

async function joinPhone(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

test('buttons join as Players, can be named and removed, and hand over to a phone Player', async ({ context }) => {
  const { host, link } = await openRoom(context);
  await host.getByRole('button', { name: 'Connect buttons' }).click();
  await expect(host.locator('.lobby-buttons')).toContainText('Buttons connected');

  await host.getByRole('button', { name: 'Add players by button' }).click();
  await expect(host.locator('.lobby-buttons')).toContainText('Press a button to join.');
  await press(host, 1);
  await press(host, 1);
  await press(host, 2);
  await expect(names(host)).toHaveText(['Button 1', 'Button 2']);
  await host.getByRole('button', { name: 'Done adding' }).click();
  await expect(host.locator('.lobby-buttons')).toContainText('Players without a phone answer out loud.');
  await expect.poll(() => commands(host)).toContainEqual({ cmd: 'set_name', player: 1, name: 'Button 1' });

  // Renaming: Escape keeps the old name, Enter saves and reaches the button.
  const rename = async (value: string, key: string) => {
    await host.getByRole('button', { name: 'Button 1: player options' }).click();
    await host.getByRole('menuitem', { name: 'Rename player' }).click();
    await host.getByRole('textbox', { name: 'Rename player' }).fill(value);
    await host.getByRole('textbox', { name: 'Rename player' }).press(key);
  };
  await rename('Nobody', 'Escape');
  await expect(names(host)).toHaveText(['Button 1', 'Button 2']);
  // The name itself opens the field too.
  await host.getByRole('button', { name: /^Button 2/ }).first().click();
  await expect(host.getByRole('textbox', { name: 'Rename player' })).toHaveValue('Button 2');
  await host.getByRole('textbox', { name: 'Rename player' }).press('Escape');
  await rename('Babcia', 'Enter');
  await expect(names(host)).toHaveText(['Babcia', 'Button 2']);
  await expect.poll(() => commands(host)).toContainEqual({ cmd: 'set_name', player: 1, name: 'Babcia' });

  // A removed Player's button leaves the Master.
  await host.getByRole('button', { name: 'Button 2: player options' }).click();
  await host.getByRole('menuitem', { name: 'Remove player' }).click();
  await expect.poll(() => commands(host)).toContainEqual({ cmd: 'unassign', player: 2 });

  // The button of a button-only Player moves to a phone Player, who stays the only one of the two.
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: 'Ola: player options' }).click();
  await host.getByRole('menuitem', { name: 'Assign a button' }).click();
  await expect(host.locator('.lobby-buttons')).toContainText('Press the button for Ola.');
  await press(host, 1);
  await expect(names(host)).toHaveText(['Ola']);
  // The button shows itself on demand.
  await host.getByRole('button', { name: 'Blink the button: Ola' }).click();
  await expect.poll(() => commands(host)).toContainEqual({ cmd: 'identify', mac: 'AA:BB:CC:00:00:01' });
  await expect(host.locator('.lobby-buttons')).toContainText('Buttons connected');
  await expect.poll(() => commands(host)).toContainEqual({ cmd: 'set_name', player: 1, name: 'Ola' });

  await host.getByRole('button', { name: 'Ola: player options' }).click();
  await host.getByRole('menuitem', { name: 'Remove button' }).click();
  await expect(host.locator('.roster-identify')).toHaveCount(0);
  await expect.poll(async () => (await commands(host)).filter((command) => command.cmd === 'unassign' && command.player === 1).length).toBe(1);
});

test('a lost cable marks button Players away, and a reloaded Host gets them back', async ({ context }) => {
  const { host } = await openRoom(context);
  await host.getByRole('button', { name: 'Connect buttons' }).click();
  await host.getByRole('button', { name: 'Add players by button' }).click();
  await press(host, 1);
  await expect(names(host)).toHaveText(['Button 1']);
  await host.getByRole('button', { name: 'Done adding' }).click();

  await host.evaluate(() => (window as unknown as MasterWindow).__master.unplug());
  await expect(host.locator('.lobby-buttons')).toContainText('Buttons disconnected.');
  await expect(host.locator('.roster-player .connection-state')).toContainText('Offline');
  await host.evaluate(() => (window as unknown as MasterWindow).__master.plug());
  await expect(host.locator('.lobby-buttons')).toContainText('Buttons connected');
  await expect(host.locator('.roster-player .connection-state')).toContainText('Here');

  // The fake forgets its roster and its port permission with the page: the button is written back by its MAC.
  await host.reload();
  await host.getByRole('button', { name: /Resume Room/ }).click();
  await host.getByRole('button', { name: 'Connect buttons' }).click();
  await expect(host.locator('.roster-player .connection-state')).toContainText('Here');
  await expect(names(host)).toHaveText(['Button 1']);
  await expect.poll(() => commands(host)).toContainEqual({ cmd: 'assign', mac: 'AA:BB:CC:00:00:01', player: 1, name: 'Button 1' });
});

test('the lobby says which button is low on battery or stopped answering', async ({ context }) => {
  const { host } = await openRoom(context, true);
  await host.getByRole('button', { name: 'Connect buttons' }).click();
  await host.getByRole('button', { name: 'Add players by button' }).click();
  await press(host, 1);
  await press(host, 2);
  await host.getByRole('button', { name: 'Done adding' }).click();
  await expect(names(host)).toHaveText(['Button 1', 'Button 2']);
  const beat = (number: number, mv: number) => host.evaluate(([n, v]) => (window as unknown as MasterWindow).__master.heartbeat(n!, v!), [number, mv] as const);
  const trouble = host.locator('.lobby-buttons-trouble');
  await expect(trouble).toHaveCount(0);

  await beat(2, 3500);
  await expect(trouble).toHaveText('Low button battery: Button 2.');
  await expect(host.locator('.roster-identify.is-troubled')).toHaveCount(1);
  await beat(2, 4000);
  await expect(trouble).toHaveCount(0);

  // The first button keeps reporting, the second one falls silent.
  for (let round = 0; round < 3; round += 1) {
    await host.clock.fastForward(30_000);
    await beat(1, 3900);
  }
  await host.clock.fastForward(5_000);
  await expect(trouble).toHaveText('No answer from the button of: Button 2. Is it switched on?');
  await expect(host.locator('.roster-player').filter({ hasText: 'Button 2' }).locator('.connection-state')).toContainText('Offline');
  await expect(host.locator('.roster-player').filter({ hasText: 'Button 1' }).locator('.connection-state')).toContainText('Here');

  await press(host, 2);
  await expect(trouble).toHaveCount(0);
  await expect(host.locator('.roster-player').filter({ hasText: 'Button 2' }).locator('.connection-state')).toContainText('Here');
});
