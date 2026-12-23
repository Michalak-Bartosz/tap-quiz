import { expect, type BrowserContext, type Page } from '@playwright/test';

/** A short question with four tiles; `extra` adds or replaces any field of it. */
export const question = (text: string, extra: Record<string, unknown> = {}) =>
  ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60, ...extra });

/**
 * Seeds one quiz called "Room quiz" (English, no auto-end) and takes the Host to its Setup screen. Every page opened in the
 * context afterwards shares the storage, so it can join as a Player.
 */
export async function openSetup(context: BrowserContext, questions: unknown[] = [question('2 + 2?')]): Promise<Page> {
  await context.addInitScript((list) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'room-quiz', quiz: { title: 'Room quiz', description: '', questions: list } }]));
  }, questions);
  const host = await context.newPage();
  await host.goto('./');
  await host.locator('.quiz-card').filter({ hasText: 'Room quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  return host;
}

/** Creates the Room from the Setup screen and returns its invitation link. */
export async function createRoom(host: Page): Promise<string> {
  await host.getByRole('button', { name: /Create Room/ }).click();
  return host.getByRole('textbox', { name: 'Your room link' }).inputValue();
}

/** A phone-sized tab that joins by the link; in team mode it takes the first team. */
export async function joinPhone(context: BrowserContext, link: string, name: string, teams = false): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 740 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  if (teams) {
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').first().click();
    await phone.getByRole('button', { name: /Join/ }).click();
  }
  await expect(phone.locator('.player-waiting')).toBeVisible();
  return phone;
}

/** During a game a Player is removed from the menu of their tile; this opens it and picks the item, leaving the confirmation. */
export async function askToRemove(host: Page, name: string): Promise<void> {
  await host.getByRole('button', { name: `${name}: player options` }).click();
  await host.getByRole('menuitem', { name: 'Remove player' }).click();
}
