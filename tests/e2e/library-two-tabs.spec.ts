import { expect, test, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { cardAction, openMedia, silentMp3, storedClips } from './fixtures';

// The library and its clips are shared by every tab of the browser: what one tab deletes, another may still be editing.

const title = 'Two tabs quiz';

const card = (page: Page) => page.locator('.quiz-card').filter({ hasText: title });

/** Saves a quiz with a clip in one tab, opens it in that tab's editor and deletes it in a second tab. */
async function deleteWhileEdited(editing: Page): Promise<Page> {
  await editing.goto('/');
  await editing.getByRole('button', { name: 'Create quiz' }).click();
  await editing.getByLabel('Quiz title').fill(title);
  await editing.getByLabel('Your question').fill('Which sound is attached?');
  await editing.getByPlaceholder('Answer A').fill('A bell');
  await editing.getByPlaceholder('Answer B').fill('A drum');
  await openMedia(editing);
  await editing.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'File' }).click();
  await editing.locator('input[type="file"][accept*=".mp3"]').setInputFiles({ name: 'clip.mp3', mimeType: 'audio/mpeg', buffer: silentMp3(0) });
  await expect(editing.getByText('Saved: clip.mp3')).toBeVisible();
  await editing.getByRole('button', { name: 'Save quiz' }).click();
  await card(editing).getByRole('button', { name: 'Edit quiz' }).click();
  await expect(editing.getByText('Saved: clip.mp3')).toBeVisible();

  const other = await editing.context().newPage();
  await other.goto('/');
  await cardAction(card(other), 'Delete');
  await other.getByRole('button', { name: 'Delete quiz', exact: true }).click();
  await expect(card(other)).toHaveCount(0);
  await expect(other.locator('.toast-item').filter({ hasText: 'Quiz deleted' })).toBeVisible();
  return other;
}

test.beforeEach(async ({ context }) => { await useEnglish(context); });

test('keeps the clip of a quiz deleted in another tab while this one still edits it', async ({ page }) => {
  const other = await deleteWhileEdited(page);
  await page.getByLabel('Quiz title').fill(`${title} again`);
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(card(page)).toBeVisible();
  await expect(card(other)).toBeVisible();

  await other.reload();
  await card(other).getByRole('button', { name: 'Edit quiz' }).click();
  await expect(other.getByText('Saved: clip.mp3')).toBeVisible();
  expect(await storedClips(other)).toBe(1);
});

test('deletes the clip once the tab that was editing the deleted quiz leaves the editor', async ({ page }) => {
  const other = await deleteWhileEdited(page);
  expect(await storedClips(other)).toBe(1);
  await page.getByRole('button', { name: 'Back to library' }).click();
  await expect(page.getByRole('button', { name: 'Create quiz' })).toBeVisible();
  await expect.poll(() => storedClips(other)).toBe(0);
});

test('a second tab does not take over the new quiz the first one is still writing', async ({ page }) => {
  const write = async (tab: Page, name: string) => {
    await tab.getByLabel('Quiz title').fill(name);
    await tab.getByLabel('Your question').fill(`${name}?`);
    await tab.getByPlaceholder('Answer A').fill('A bell');
    await tab.getByPlaceholder('Answer B').fill('A drum');
  };
  const save = async (tab: Page) => {
    await tab.getByRole('button', { name: 'Save quiz' }).click();
    await expect(tab.getByRole('button', { name: 'Create quiz' })).toBeVisible();
  };
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await write(page, 'From the first tab');
  await expect(page.locator('.schema-status')).toContainText('Draft saved');

  const other = await page.context().newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Create quiz' }).click();
  // A blank quiz of its own, not the draft of the other tab.
  await expect(other.getByLabel('Quiz title')).toHaveValue('');
  await expect(other.getByRole('alertdialog')).toHaveCount(0);
  await write(other, 'From the second tab');
  await save(other);
  await save(page);

  for (const name of ['From the first tab', 'From the second tab']) {
    await expect(page.locator('.quiz-card').filter({ hasText: name })).toBeVisible();
  }
});

test('a choice made in one tab is not taken back by another one changing something else', async ({ page, context }) => {
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Switch to dark mode' }).click();
  await page.getByRole('button', { name: 'Sound', exact: true }).click();
  await other.reload();
  await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(other.getByRole('button', { name: 'Sound', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

test('setting up a Room for a quiz that another tab deletes goes back to the library', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which?');
  await page.getByPlaceholder('Answer A').fill('This');
  await page.getByPlaceholder('Answer B').fill('That');
  await page.getByRole('button', { name: 'Save & use in Room' }).click();
  await expect(page.locator('.setup-quiz-card')).toContainText(title);

  const other = await context.newPage();
  await other.goto('/');
  await cardAction(card(other), 'Delete');
  await other.getByRole('button', { name: 'Delete quiz', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Quiz library' })).toBeVisible();
});

/** A saved quiz open in the editors of two tabs; the second tab saves its change first. */
async function savedElsewhere(page: Page): Promise<Page> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which one?');
  await page.getByPlaceholder('Answer A').fill('This');
  await page.getByPlaceholder('Answer B').fill('That');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await card(page).getByRole('button', { name: 'Edit quiz' }).click();

  const other = await page.context().newPage();
  await other.goto('/');
  await card(other).getByRole('button', { name: 'Edit quiz' }).click();
  await other.getByLabel('Your question').fill('Written in the second tab?');
  await other.getByRole('button', { name: 'Save quiz' }).click();
  await expect(other.getByRole('button', { name: 'Create quiz' })).toBeVisible();
  return other;
}

const asked = async (page: Page, name: string) => {
  await page.locator('.quiz-card').filter({ has: page.getByText(name, { exact: true }) }).getByRole('button', { name: 'Edit quiz' }).click();
  return page.getByLabel('Your question');
};

test('saving over a change made in another tab is asked about, and a copy keeps both', async ({ page }) => {
  const other = await savedElsewhere(page);
  await page.getByLabel('Your question').fill('Written in the first tab?');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  const question = page.getByRole('alertdialog', { name: 'This quiz has changed meanwhile' });
  await question.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel('Your question')).toHaveValue('Written in the first tab?');

  await page.keyboard.press('Control+s');
  await question.getByRole('button', { name: 'Save as a copy' }).click();
  await expect(page.locator('.quiz-card').getByText(`${title} (copy)`, { exact: true })).toBeVisible();

  await other.reload();
  await expect(await asked(other, title)).toHaveValue('Written in the second tab?');
  await other.getByRole('button', { name: 'Back to library' }).click();
  await expect(await asked(other, `${title} (copy)`)).toHaveValue('Written in the first tab?');
});

test('the change made in another tab is overwritten only when the author says so', async ({ page }) => {
  const other = await savedElsewhere(page);
  await page.getByLabel('Your question').fill('Written in the first tab?');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await page.getByRole('button', { name: 'Overwrite' }).click();
  await expect(page.getByRole('button', { name: 'Create quiz' })).toBeVisible();

  await other.reload();
  await expect(await asked(other, title)).toHaveValue('Written in the first tab?');
});

test('saving an editor nothing was changed in keeps the newer version from another tab', async ({ page }) => {
  await savedElsewhere(page);
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.getByRole('button', { name: 'Create quiz' })).toBeVisible();
  await expect(await asked(page, title)).toHaveValue('Written in the second tab?');
});
