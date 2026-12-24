import { expect, test, type Page } from '@playwright/test';
import { cardAction, openMedia, savedHostSession, silentMp3, storedClips } from './fixtures';

/** The editor never changes or drops what the author typed, and its messages end with the edit they are about. */
const open = async (page: Page, locale: 'en' | 'pl') => {
  await page.addInitScript((language) => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: language, theme: 'light', hapticsEnabled: false })), locale);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz|Utwórz quiz/ }).click();
};
const kind = (page: Page, name: string) => page.getByRole('group', { name: 'Question type' }).getByRole('button', { name });
const addKind = async (page: Page, name: string) => {
  await page.getByRole('button', { name: 'More question types' }).click();
  await page.getByRole('menuitem', { name }).click();
};
const toast = (page: Page, text: string) => page.locator('.toast-item').filter({ hasText: text });

test('a decimal comma is a decimal comma', async ({ page }) => {
  await open(page, 'pl');
  const points = page.getByLabel('Mnożnik punktów', { exact: true }).and(page.getByRole('textbox'));
  await points.click();
  await points.press('Control+A');
  await points.pressSequentially('1,5');
  await expect(page.getByRole('group', { name: 'Mnożnik punktów' }).getByRole('button', { name: '×1,5' })).toHaveAttribute('aria-pressed', 'true');
  await points.press('Tab');
  await expect(points).toHaveValue('1,5');
  await points.press('ArrowUp');
  await expect(points).toHaveValue('2,5');
  await points.pressSequentially('x');
  await expect(points).toHaveValue('2,5');
});

test('looking at other question types costs no work', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Paris');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('Rome');
  await page.locator('.correct-picker').nth(1).click();
  for (const name of ['True / False', 'Spoken answer', 'Number slider', 'Short answer', 'Put in order']) {
    await kind(page, name).click();
    await expect(kind(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.field-error').filter({ hasText: /answer/i })).toHaveCount(0);
  }
  await kind(page, 'Multiple choice').click();
  await expect(page.getByRole('textbox', { name: 'Answer A' })).toHaveValue('Paris');
  await expect(page.getByRole('radio', { name: /correct: B/ })).toBeChecked();
  await expect(page.getByRole('group', { name: 'Who answers' }).getByRole('button', { name: 'Everyone' })).toHaveAttribute('aria-pressed', 'true');
});

test('a picture question starts with the picture card, an added row takes the focus', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('button', { name: /Add answer option/ }).click();
  await expect(page.getByRole('textbox', { name: 'Answer C' })).toBeFocused();
  await expect(page.locator('.field-error')).toHaveCount(0);
  await addKind(page, 'Picture question');
  await expect(page.getByText('Choose an image file')).toBeVisible();
  await addKind(page, 'Spoken answer');
  await page.getByRole('button', { name: 'Artist', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Correct answer 1' })).toBeFocused();
});

test('text in an ordering row can be selected with the mouse and the row can still be dragged', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1200 });
  await open(page, 'en');
  await addKind(page, 'Put in order');
  for (const [i, text] of ['Mercury', 'Venus', 'Earth'].entries()) await page.getByRole('textbox', { name: `Item ${i + 1}` }).fill(text);
  const first = page.getByRole('textbox', { name: 'Item 1' });
  await first.scrollIntoViewIfNeeded();
  const box = (await first.boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  expect(await first.evaluate((input: HTMLInputElement) => input.value.slice(input.selectionStart!, input.selectionEnd!))).toBe('Mercury');
  await page.locator('.order-grip').first().dragTo(page.locator('.order-row').nth(2));
  await expect(page.getByRole('textbox', { name: 'Item 3' })).toHaveValue('Mercury');
});

test('a field reached with the keyboard is never under the save bar', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('textbox', { name: 'Quiz title' }).focus();
  const hidden: string[] = [];
  for (let i = 0; i < 50; i += 1) {
    await page.keyboard.press('Tab');
    const covered = await page.evaluate(() => {
      const bar = document.querySelector('.studio-footer');
      const field = document.activeElement;
      if (!bar || !field || bar.contains(field)) return '';
      const box = field.getBoundingClientRect();
      return bar.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)) ? field.outerHTML.slice(0, 80) : '';
    });
    if (covered) hidden.push(covered);
  }
  expect(hidden).toEqual([]);
});

test('the offer to undo ends with the next edit and never reaches another quiz', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('First quiz');
  await addKind(page, 'True / False');
  const remove = page.locator('.question-actions').getByRole('button', { name: 'Delete question' });
  await remove.click();
  await expect(toast(page, 'Question deleted.')).toBeVisible();
  await page.locator('.question-editor textarea').first().fill('Another edit');
  await expect(toast(page, 'Question deleted.')).toHaveCount(0);
  await addKind(page, 'True / False');
  await remove.click();
  await expect(toast(page, 'Question deleted.')).toBeVisible();
  await page.getByRole('button', { name: 'Back to library' }).click();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('');
  await expect(toast(page, 'Question deleted.')).toHaveCount(0);
});

test('the list of problems goes away with the last of them', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(toast(page, 'to fix')).toBeVisible();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Quiz');
  await page.locator('.question-editor textarea').first().fill('Which one?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('This');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('That');
  await expect(toast(page, 'to fix')).toHaveCount(0);
});

test('an open Room leaves no settings that would not apply, and closing it applies the rules the quiz suggests', async ({ page }) => {
  await page.addInitScript((session) => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('tapquiz_host_session_v1', JSON.stringify(session)); }
  }, savedHostSession());
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Buzzer round' }).locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await expect(page.getByRole('heading', { name: 'Finish the last game first.' })).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close Room' }).click();
  await expect(page.getByRole('group', { name: 'Presets' }).getByRole('button', { name: 'Name that tune' })).toHaveAttribute('aria-pressed', 'true');
});

test('the links and the menu of a library card share one row at any width', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false })));
  await page.goto('/');
  const footer = page.locator('.quiz-card-footer').first();
  await expect(footer).toBeVisible();
  for (let width = 1400; width >= 320; width -= 40) {
    await page.setViewportSize({ width, height: 800 });
    const middles = await footer.getByRole('button').evaluateAll((buttons) => buttons.map((button) => { const box = button.getBoundingClientRect(); return box.top + box.height / 2; }));
    expect(Math.max(...middles) - Math.min(...middles), `at ${width}`).toBeLessThan(3);
  }
});

test('a pasted reply and a hand-edited prompt survive a tab switch and a closed helper; Back closes the helper, not the editor', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('button', { name: 'Generate with AI' }).first().click();
  const helper = page.getByRole('dialog', { name: 'Write questions with an AI' });
  await helper.locator('.ai-prompt-text').fill('my own prompt');
  await helper.getByRole('tab', { name: /Paste/ }).click();
  await helper.locator('.ai-paste').fill('{"title": "half');
  await helper.getByRole('tab', { name: /Build/ }).click();
  await expect(helper.locator('.ai-prompt-text')).toHaveValue('my own prompt');

  await page.goBack();
  await expect(helper).toHaveCount(0);
  await expect(page.locator('.editor-studio')).toBeVisible();
  await page.getByRole('button', { name: 'Generate with AI' }).first().click();
  await helper.getByRole('tab', { name: /Paste/ }).click();
  await expect(helper.locator('.ai-paste')).toHaveValue('{"title": "half');
});

test('Back on the offer to restore a draft keeps the draft', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Paris');
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((key) => key.startsWith('tapquiz_editor_draft')))).toBe(true);
  await page.reload();
  await page.getByRole('button', { name: 'Create quiz' }).click();
  const offer = page.getByRole('alertdialog');
  await expect(offer).toBeVisible();
  await page.goBack();
  await expect(offer).toBeVisible();
  await offer.getByRole('button', { name: /Restore/ }).click();
  await expect(page.getByRole('textbox', { name: 'Answer A' })).toHaveValue('Paris');
});

test('two copies of one quiz get two titles, and a typed count replaces the old one', async ({ page }) => {
  await page.goto('/');
  for (let copy = 0; copy < 2; copy += 1) {
    await page.getByRole('button', { name: 'More actions for Koala quiz', exact: true }).click();
    await page.getByRole('menuitem', { name: /Duplicate/ }).click();
    await expect(page.locator('.quiz-card')).toHaveCount(5 + copy);
  }
  await expect(page.locator('.quiz-card strong').filter({ hasText: 'Koala quiz (copy)' })).toHaveText(['Koala quiz (copy)', 'Koala quiz (copy) (2)']);

  await page.getByRole('button', { name: 'Generate with AI' }).first().click();
  await page.getByRole('button', { name: 'Set per type' }).click();
  const count = page.locator('.ai-counts input').first();
  await count.press('End');
  await count.press('Backspace');
  await count.pressSequentially('2');
  await expect(count).toHaveValue('2');
});

const uploadClip = async (page: Page, variant: number) => {
  const file = page.locator('input[type="file"][accept*=".mp3"]');
  if (!await file.count()) {
    if (await page.getByRole('button', { name: 'Add media' }).count()) await openMedia(page);
    await page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'File' }).click();
  }
  await file.setInputFiles({ name: `clip-${variant}.mp3`, mimeType: 'audio/mpeg', buffer: silentMp3(variant) });
  await expect(page.getByText(`Saved: clip-${variant}.mp3`)).toBeVisible();
};
/** The draft is written a moment after the last change. */
const draftSaved = (page: Page, id: string) => page.waitForFunction((name) => Object.entries(localStorage).some(([key, value]) => key.startsWith('tapquiz_editor_draft') && String(value).includes(name)), id);

test('a dropped draft takes the file uploaded only for it, the saved quiz keeps its own', async ({ page }) => {
  await open(page, 'en');
  await page.getByLabel('Quiz title').fill('Draft with a clip');
  await uploadClip(page, 0);
  await draftSaved(page, 'clip-0.mp3');
  await page.reload();
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByRole('button', { name: 'Discard draft' }).click();
  await expect.poll(() => storedClips(page)).toBe(0);

  await page.getByLabel('Quiz title').fill('Saved with a clip');
  await page.getByLabel('Your question').fill('Which sound?');
  await page.getByPlaceholder('Answer A').fill('A bell');
  await page.getByPlaceholder('Answer B').fill('A drum');
  await uploadClip(page, 1);
  await page.getByRole('button', { name: 'Save quiz' }).click();
  const card = page.locator('.quiz-card').filter({ hasText: 'Saved with a clip' });

  // A replaced file that was never saved: deleting the quiz drops its draft too.
  await card.getByRole('button', { name: 'Edit quiz' }).click();
  await uploadClip(page, 2);
  await draftSaved(page, 'clip-2.mp3');
  await page.reload();
  expect(await storedClips(page)).toBe(2);
  await cardAction(card, 'Delete');
  await page.getByRole('button', { name: 'Delete quiz', exact: true }).click();
  await expect.poll(() => storedClips(page)).toBe(0);
});

test('the TapQuiz logo leaves the editor the way "Back to library" does: it asks first', async ({ page }) => {
  await open(page, 'en');
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Typed a moment ago');
  await page.locator('.topbar .brand').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Typed a moment ago');
  await page.locator('.topbar .brand').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByRole('button', { name: /Create quiz/ })).toBeVisible();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});
