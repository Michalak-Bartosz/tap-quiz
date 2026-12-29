import { expect, type Page } from '@playwright/test';
import type { Stage, Walk } from '../stage';

/** A narrow window shows one pane at a time, behind tabs. */
async function pane(page: Page, index: 0 | 1 | 2) {
  const tab = page.locator('.studio-tabs > button').nth(index);
  if (await tab.isVisible()) await tab.click();
}

async function addKind(stage: Stage, page: Page, kind: 'kindMulti' | 'kindTrueFalse' | 'kindOrdering' | 'kindSlider' | 'kindText' | 'kindOral') {
  await pane(page, 0);
  await page.locator('.add-split [aria-haspopup="menu"]').click();
  await page.getByRole('menuitem').filter({ hasText: stage.t(kind) }).first().click();
  await pane(page, 1);
}

/** Two seconds of silence, long enough to have something to trim. */
function silence(): Buffer {
  const samples = 16_000;
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0); buffer.writeUInt32LE(36 + samples * 2, 4); buffer.write('WAVEfmt ', 8); buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22); buffer.writeUInt32LE(8000, 24); buffer.writeUInt32LE(16000, 28);
  buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34); buffer.write('data', 36); buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}

/** The quiz editor: every question kind, its panels and its dialogs. */
export const editor: Walk = async (stage) => {
  await stage.seed([]);
  const page = await stage.open('host');
  await stage.button(page, 'createQuiz').click();
  await stage.visit(page, 'editor-new');

  await page.locator('.studio-title input').fill(stage.text('Mój nowy quiz'));
  await page.locator('#prompt-0, .question-editor textarea').first().fill(stage.text('Jakie jest największe jezioro w Polsce?'));
  const answers = page.locator('.question-editor .editor-option input:not([type="radio"]):not([type="checkbox"])');
  for (const [index, text] of ['Śniardwy', 'Mamry', 'Łebsko', 'Hańcza'].entries()) if (await answers.nth(index).isVisible()) await answers.nth(index).fill(stage.text(text));
  await stage.visit(page, 'editor-choice');

  if (!stage.profile.touch) {
    await page.locator('.studio-tools button').last().click();
    await stage.visit(page, 'editor-shortcuts');
    await page.keyboard.press('Escape');
  }

  await page.getByRole('button', { name: stage.tx('mediaAdd') }).click();
  await page.locator('.image-drop input[type="file"]').setInputFiles(await stage.picture(page));
  await stage.visit(page, 'editor-media');
  await page.locator('.image-actions').getByRole('button', { name: stage.tx('imageCrop') }).click();
  await stage.visit(page, 'editor-crop');
  await page.keyboard.press('Escape');

  await page.route('https://prod-1.storage.jamendo.com/**', (route) => route.fulfill({ body: silence(), contentType: 'audio/wav' }));
  const link = async (url: string) => {
    await page.locator('.quick-link input').fill(url);
    await page.locator('.quick-link input').press('Enter');
  };
  await link('https://www.jamendo.com/track/1884527/sunny-morning');
  await stage.visit(page, 'editor-link');
  await page.locator('.clip-source .danger').click();
  // The pointer stays where the button was, which may now be a tooltip's "i".
  await page.mouse.move(0, 0);
  await link('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT');
  await stage.visit(page, 'editor-link-refused');
  await page.locator('.quick-link input').fill('');

  await page.locator('.clip-file input[type="file"]').setInputFiles({ name: 'sound.wav', mimeType: 'audio/wav', buffer: silence() });
  await stage.visit(page, 'editor-clip');

  await pane(page, 2);
  await stage.visit(page, 'editor-preview');
  await pane(page, 0);
  await stage.visit(page, 'editor-list');

  await addKind(stage, page, 'kindMulti');
  await stage.visit(page, 'editor-multi');
  await addKind(stage, page, 'kindTrueFalse');
  await stage.visit(page, 'editor-true-false');
  await addKind(stage, page, 'kindOrdering');
  await stage.visit(page, 'editor-ordering');
  await addKind(stage, page, 'kindSlider');
  await stage.visit(page, 'editor-slider');
  await addKind(stage, page, 'kindText');
  await stage.visit(page, 'editor-text');
  await addKind(stage, page, 'kindOral');
  await stage.visit(page, 'editor-oral');

  // The new questions are empty, so saving lists what is missing.
  await page.locator('.studio-footer .button-primary').last().click();
  await stage.visit(page, 'editor-issues');

  await pane(page, 0);
  await page.locator('.sidebar-details').click();
  await pane(page, 1);
  await stage.visit(page, 'editor-details');

  await page.locator('.language-add').first().click();
  await stage.visit(page, 'editor-translation');

  // Leaving asks first; reloading instead offers the draft back.
  await page.locator('.studio-bar .back-link').click();
  await stage.visit(page, 'editor-discard');
  await page.getByRole('alertdialog').getByRole('button', { name: stage.exact('keepEditing') }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.reload();
  await page.locator('.library-page').waitFor();
  await stage.button(page, 'createQuiz').click();
  await stage.visit(page, 'editor-draft');

  // A second tab saves the quiz this one is editing: saving here asks what to do.
  const edit = async (tab: Page, title: string) => {
    await tab.locator('.library-page').waitFor();
    await tab.locator('.quiz-card').first().locator('.quiz-card-footer .text-button').nth(1).click();
    await tab.locator('.studio-title input').fill(stage.text(title));
  };
  const save = (tab: Page) => tab.locator('.studio-footer .button-quiet').click();
  await page.reload();
  await edit(page, 'Tytuł z tej karty');
  const other = await stage.open('host');
  await edit(other, 'Tytuł z drugiej karty');
  await save(other);
  await other.locator('.library-page').waitFor();
  await other.close();
  await save(page);
  await stage.visit(page, 'editor-conflict');
};
