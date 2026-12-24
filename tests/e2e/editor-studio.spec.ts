import { expect, test, type Page } from '@playwright/test';
import { openMedia, storedLibrary } from './fixtures';
import { useEnglish } from './helpers/app';

// 8x4 solid PNG so the crop dialog has something real to work with.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAECAYAAACzzX7wAAAAFElEQVR42mP8z8Dwn4EIwDiqkL4KAcT9GO0U4BxoAAAAAElFTkSuQmCC', 'base64');

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Create quiz/ }).click();
});

const prompt = (page: Page) => page.getByRole('textbox', { name: 'Your question' });

async function fillQuestion(page: Page, text: string) {
  await prompt(page).fill(text);
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Yes');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('No');
}

test('adds, duplicates and deletes questions, and undo brings a deleted one back', async ({ page }) => {
  await fillQuestion(page, 'First question?');
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await expect(prompt(page)).toBeFocused();
  await fillQuestion(page, 'Second question?');
  await expect(page.locator('.sidebar-item')).toHaveCount(2);

  await page.getByRole('button', { name: 'Duplicate question 2' }).click();
  await expect(page.locator('.sidebar-item')).toHaveCount(3);
  await expect(prompt(page)).toHaveValue('Second question?');

  await page.getByRole('button', { name: 'Delete question 3' }).click();
  await expect(page.locator('.sidebar-item')).toHaveCount(2);
  await page.locator('.toast-item').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.sidebar-item')).toHaveCount(3);
});

test('adds typed questions from the menu and switches kinds', async ({ page }) => {
  await page.getByRole('button', { name: 'More question types' }).click();
  await page.getByRole('menuitem', { name: /True \/ False/ }).click();
  await expect(page.locator('.tf-choice')).toHaveCount(2);
  await page.locator('.tf-choice').nth(1).click();
  await expect(page.locator('.tf-choice').nth(1).getByRole('radio')).toBeChecked();
  await page.getByRole('button', { name: 'More question types' }).click();
  await page.getByRole('menuitem', { name: /Put in order/ }).click();
  await expect(page.locator('.order-row')).toHaveCount(3);
  await page.getByRole('button', { name: 'More question types' }).click();
  await page.getByRole('menuitem', { name: /Audio \/ video question/ }).click();
  await expect(page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'Link' })).toHaveAttribute('aria-pressed', 'true');
});

test('a click lands even when leaving an empty field shows its error', async ({ page }) => {
  const kinds = page.getByRole('group', { name: 'Question type' });
  await kinds.getByRole('button', { name: 'True / False' }).click();
  for (const [field, row, message] of [[prompt(page), 1, '3–\u2060300'], [page.getByRole('textbox', { name: 'Quiz title' }), 0, '']] as const) {
    await field.focus();
    await page.locator('.tf-choice').nth(row).click();
    await expect(page.locator('.tf-choice').nth(row).getByRole('radio')).toBeChecked();
    if (message) await expect(page.locator('.question-editor .field-error')).toContainText(message);
    else await expect(page.locator('#title-error')).toBeVisible();
  }
});

test('reorders with the keyboard and keeps the list in sync with the editor', async ({ page }) => {
  await fillQuestion(page, 'Alpha?');
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await fillQuestion(page, 'Beta?');
  await page.locator('.sidebar-select').nth(1).focus();
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await expect(page.locator('.sidebar-select').first()).toContainText('Beta?');
  await expect(page.locator('.sidebar-select').nth(1)).toContainText('Alpha?');
});

test('shows a live preview for the Host screen and the Player phone', async ({ page }) => {
  await fillQuestion(page, 'What is shown?');
  const preview = page.locator('.studio-preview');
  await expect(preview.locator('.host-stage')).toContainText('What is shown?');
  await expect(preview.locator('.answer-option').first()).toContainText('Yes');
  await preview.getByRole('button', { name: 'Player phone' }).click();
  await expect(preview.locator('.answer-option').first()).toContainText('Yes');
});

test('sets timer and points with presets', async ({ page }) => {
  await fillQuestion(page, 'Quick one?');
  await page.getByRole('group', { name: 'Time limit' }).getByRole('button', { name: '45s' }).click();
  await page.getByRole('group', { name: 'Points multiplier' }).getByRole('button', { name: '×2' }).click();
  await expect(page.locator('.sidebar-select').first()).toContainText('45s');
  await expect(page.locator('.sidebar-select').first()).toContainText('×2');
});

test('shows validation hints only for fields the author touched', async ({ page }) => {
  await expect(page.locator('.question-editor .field-error')).toHaveCount(0);
  await prompt(page).fill('Hi');
  await expect(page.locator('.question-editor .field-error')).toContainText('3–\u2060300');
});

test('undo and redo walk through edits', async ({ page }) => {
  await fillQuestion(page, 'Undo me?');
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await expect(page.locator('.sidebar-item')).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.sidebar-item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.locator('.sidebar-item')).toHaveCount(2);
});

test('restores an autosaved draft after a reload', async ({ page }) => {
  await page.getByRole('button', { name: /Back to library/ }).click();
  const koala = () => page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).getByRole('button', { name: 'Edit quiz' });
  await koala().click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Koala draft title');
  await expect(page.locator('.schema-status')).toContainText('Draft saved');
  await page.reload();
  await koala().click();
  await expect(page.getByRole('alertdialog')).toContainText('unsaved draft');
  await page.getByRole('button', { name: 'Restore draft' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Koala draft title');
});

test('crops an embedded picture', async ({ page }) => {
  await fillQuestion(page, 'Which picture?');
  await openMedia(page);
  await page.locator('input[type="file"][accept^="image/"]').first().setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.editor-image-preview')).toBeVisible();
  await page.getByRole('button', { name: 'Crop & resize' }).click();
  const dialog = page.getByRole('dialog', { name: 'Crop picture' });
  await dialog.getByRole('button', { name: '1:1' }).click();
  await dialog.getByRole('button', { name: 'Apply' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('.editor-image-preview')).toHaveAttribute('src', /^data:image\/(webp|png)/); // the sample picture has transparency, which a crop must keep
});

test('opens the shortcuts help and saves with Ctrl+S', async ({ page }) => {
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Shortcut quiz');
  await fillQuestion(page, 'Saved by keyboard?');
  await page.keyboard.press('Control+S');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Shortcut quiz' })).toBeVisible();
  await page.locator('.quiz-card').filter({ hasText: 'Shortcut quiz' }).getByRole('button', { name: 'Edit quiz' }).click();
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toContainText('Ctrl+S');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Ctrl+D on the quiz details is not left to the browser, which would offer a bookmark', async ({ page }) => {
  await page.locator('.sidebar-details').click();
  await page.evaluate(() => window.addEventListener('keydown', (event) => { if (event.key === 'd') (window as { kept?: boolean }).kept = event.defaultPrevented; }));
  await page.keyboard.press('Control+d');
  expect(await page.evaluate(() => (window as { kept?: boolean }).kept)).toBe(true);
  await expect(page.locator('.sidebar-item')).toHaveCount(1);
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('the keyboard shortcuts button is not offered', async ({ page }) => {
    await expect(page.getByRole('textbox', { name: 'Quiz title' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Keyboard shortcuts' })).toHaveCount(0);
  });
});

test.describe('switching and reordering questions on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } });

  test('the arrows above a question open its neighbours, the list moves it', async ({ page }) => {
    const texts = ['First question?', 'Second question?', 'Third question?'];
    await fillQuestion(page, texts[0]);
    await page.getByRole('button', { name: 'Questions', exact: true }).tap();
    for (const text of texts.slice(1)) {
      await page.getByRole('button', { name: 'Add question', exact: true }).tap();
      await fillQuestion(page, text);
      await page.getByRole('button', { name: 'Questions', exact: true }).tap();
    }
    await page.locator('.sidebar-select').last().tap();

    // Two taps in a row are two steps, not one press repeated by mistake.
    const previous = page.getByRole('button', { name: 'Previous question' });
    await previous.tap();
    await previous.tap();
    await expect(prompt(page)).toHaveValue(texts[0]);
    await expect(previous).toBeDisabled();
    const next = page.getByRole('button', { name: 'Next question' });
    await next.tap();
    await next.tap();
    await expect(prompt(page)).toHaveValue(texts[2]);
    await expect(next).toBeDisabled();

    await page.getByRole('button', { name: 'Questions', exact: true }).tap();
    await page.getByRole('button', { name: 'Move question up 3' }).tap();
    await expect(page.locator('.sidebar-select').nth(1)).toContainText(texts[2]);
    await expect(page.locator('.sidebar-select').nth(2)).toContainText(texts[1]);
  });
});

test('a row moved with the keyboard keeps the focus', async ({ page }) => {
  await fillQuestion(page, 'First question?');
  for (const text of ['Second question?', 'Third question?']) {
    await page.getByRole('button', { name: 'Add question', exact: true }).click();
    await fillQuestion(page, text);
  }
  await page.locator('.sidebar-select').first().click();
  await page.getByRole('button', { name: 'Move question down 1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Move question down 2' })).toBeFocused();
});

test('keyboard shortcuts do nothing behind an open dialog', async ({ page }) => {
  await fillQuestion(page, 'Only question?');
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await page.keyboard.press('Control+Enter');
  await page.keyboard.press('Control+D');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.sidebar-item')).toHaveCount(1);
});

test('works on a phone-sized screen with tabs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fillQuestion(page, 'Phone question?');
  await page.getByRole('button', { name: 'Questions', exact: true }).click();
  await expect(page.locator('.studio-sidebar')).toBeVisible();
  await page.locator('.sidebar-select').first().click();
  await expect(prompt(page)).toBeVisible();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.locator('.studio-preview')).toBeVisible();
});

test('slider problems name the field that is wrong', async ({ page }) => {
  await page.getByRole('button', { name: 'Number slider' }).click();
  await prompt(page).fill('How many?');
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await field('Maximum').fill('100');
  await field('Step').fill('5');
  await field('Correct value').fill('42');
  await expect(page.locator('.question-editor .field-error')).toContainText('on a step');
  await field('Correct value').fill('40');
  await expect(page.locator('.question-editor .field-error')).toHaveCount(0);
  await field('Tolerance (±)').fill('250');
  await expect(page.locator('.question-editor .field-error')).toContainText('Tolerance cannot be wider');
});

test('the phone preview of a slider that is still being set up shows no NaN', async ({ page }) => {
  await page.getByRole('button', { name: 'Number slider' }).click();
  // The "0" of "0,5" on its way to the field.
  await page.getByLabel('Step', { exact: true }).fill('0');
  const preview = page.locator('.studio-preview');
  await preview.getByRole('button', { name: 'Player phone' }).click();
  await expect(preview.locator('.slider-value')).toHaveText('–');
  await page.getByLabel('Step', { exact: true }).fill('1');
  await expect(preview.locator('.slider-value')).toHaveText('50');
});

test('the more-question-types menu closes with Escape and on an outside click', async ({ page }) => {
  const more = page.getByRole('button', { name: 'More question types' });
  await more.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(more).toBeFocused();
  await more.click();
  await page.getByRole('heading', { name: 'Untitled question' }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('authors a spoken-answer buzzer question with parts and stores it', async ({ page }) => {
  await page.getByLabel('Quiz title').fill('Name that tune');
  await prompt(page).fill('Which song is this?');
  await page.getByRole('group', { name: 'Question type' }).getByRole('button', { name: /Spoken answer/ }).click();
  await expect(page.getByRole('textbox', { name: 'Answer A' })).toHaveCount(0);
  // A spoken answer cannot be collected from everybody at once.
  await expect(page.getByRole('button', { name: /Everyone/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Artist', exact: true }).click();
  await page.getByRole('textbox', { name: 'Correct answer 1' }).fill('The Beatles');
  await page.getByRole('button', { name: 'Title', exact: true }).click();
  await page.getByRole('textbox', { name: 'Correct answer 2' }).fill('Yesterday');
  await page.getByRole('button', { name: 'Save quiz' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Name that tune' })).toBeVisible();
  const [entry] = await storedLibrary(page);
  const question = entry.quiz.questions[0] as Record<string, unknown>;
  expect(question).toMatchObject({ kind: 'ORAL', delivery: 'buzzer', options: [] });
  expect((question.parts as Array<{ value: string }>).map((part) => part.value)).toEqual(['The Beatles', 'Yesterday']);
});

test('the details page suggests Room rules, summarises the quiz and the buzzer options stay usable', async ({ page }) => {
  await page.getByRole('button', { name: /Quiz details/ }).click();
  const rules = page.getByRole('group', { name: 'Suggested room rules' });
  await rules.getByRole('button', { name: 'Name that tune' }).click();
  await expect(page.locator('.rules-summary')).toContainText('first to buzz in');
  await expect(page.locator('.quiz-overview')).toContainText('Multiple choice');
  await page.locator('.sidebar-select').first().click();
  await page.getByRole('group', { name: 'Who answers' }).getByRole('button', { name: /First to buzz in/ }).click();
  // The "wrong tile disappears" row is a real checkbox with its text beside it, not a stretched input.
  const row = page.locator('.check-row').filter({ hasText: /wrong tile/i });
  const box = await row.locator('input').boundingBox();
  expect(box?.width).toBeLessThan(40);
  await expect(page.locator('.sidebar-item').first().locator('svg').last()).toBeVisible();
});

test('every screen with a way back uses the same link', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Back to library' })).toHaveClass(/back-link/);
});

test('lists the auction before the clip and says what is missing until it can be used', async ({ page }) => {
  const bid = page.getByRole('checkbox', { name: 'Auction before the clip' });
  const panel = page.locator('.delivery-panel');
  // A fresh question: the option is there, switched off, and says to pick the buzzer first.
  await expect(bid).toBeDisabled();
  await expect(panel).toContainText('set “Who answers” to “First to buzz in”');
  await panel.getByRole('button', { name: /First to buzz in/ }).click();
  await expect(panel).toContainText('add a clip');
  // The Buzzer demo's bidding question has everything it needs.
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Buzzer round' }).getByRole('button', { name: 'Edit quiz' }).click();
  await page.locator('.sidebar-item').filter({ hasText: 'thunderous bellow' }).click();
  await expect(bid).toBeEnabled();
  await expect(bid).toBeChecked();
  await expect(panel).not.toContainText('Not available yet');
});

test('required fields complain the same way everywhere: after leaving them, and in one summary on save', async ({ page }) => {
  // Nothing is flagged on a blank form.
  await expect(page.locator('.field-error')).toHaveCount(0);
  await expect(page.getByText('* required field')).toBeVisible();

  // Leaving the question section with no text names what is missing there, and only there.
  await prompt(page).focus();
  await page.getByRole('textbox', { name: 'Answer A' }).focus();
  await expect(page.locator('[id^="prompt-errors"]')).toContainText('Question text');
  await expect(prompt(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(prompt(page)).toHaveAttribute('aria-describedby', /prompt-errors/);

  // Saving shows every problem in one list.
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const summary = page.getByRole('region', { name: 'Fix these before saving' });
  await expect(summary).toBeVisible();
  await expect(summary.getByRole('button')).not.toHaveCount(0);
});

test('on a phone the failed-save toast sits above the save bar and the title star stays on its line', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  const toast = page.locator('.toast-item').first();
  await expect(toast).toBeVisible();
  const [toastBox, barBox] = await Promise.all([toast.boundingBox(), page.locator('.studio-footer').boundingBox()]);
  expect(toastBox!.y + toastBox!.height).toBeLessThanOrEqual(barBox!.y);

  const [inputBox, starBox] = await Promise.all([page.locator('.studio-title-field input').boundingBox(), page.locator('.studio-title-field .required-mark').boundingBox()]);
  expect(starBox!.y).toBeLessThan(inputBox!.y + inputBox!.height);
  expect(starBox!.x).toBeGreaterThanOrEqual(inputBox!.x + inputBox!.width - 1);
});

test('the question list follows the arrows above the question without scrolling the page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 760 });
  await expect(prompt(page)).toBeVisible();
  for (let i = 0; i < 9; i++) await page.keyboard.press('Control+Enter');
  await expect(page.locator('.sidebar-item')).toHaveCount(10);
  const active = page.locator('.sidebar-item.active');
  // The tenth question, just added, is in view although the list is far longer than the window.
  await expect(active).toBeInViewport({ ratio: 1 });
  await page.locator('.sidebar-details').click();
  await page.locator('.sidebar-select').first().click();
  // Scrolled far enough for the list to stick to the top, with the arrows still on the screen.
  await page.evaluate(() => window.scrollTo(0, 260));
  const next = page.getByRole('button', { name: 'Next question' });
  for (let i = 0; i < 9; i++) await next.click();
  await expect(active).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => window.scrollY)).toBe(260);
});
