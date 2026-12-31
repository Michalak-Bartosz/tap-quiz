import { expect, test, type Page } from '@playwright/test';
import { choose, useEnglish } from './helpers/app';

const prompt = (page: Page) => page.getByRole('textbox', { name: 'Your prompt' });
const chips = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const pick = (page: Page, group: string, name: string) => chips(page, group).getByRole('button', { name, exact: true }).click();
const open = (page: Page, section: string) => page.locator('.ai-fold > summary').filter({ hasText: section }).click();

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await useEnglish(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Generate with AI' }).click();
});

test('every option of the builder reaches the prompt, and can be reset', async ({ page }) => {
  await page.getByLabel('Audience (optional)').fill('retired sailors');
  await choose(page, /^Also translate to/, 'Polski');
  await page.getByLabel('Easy first, getting harder').check();
  await pick(page, 'Answers in multiple choice', '3');
  await pick(page, 'Time per question', 'One for all');
  await page.getByRole('button', { name: '45 s', exact: true }).click();
  const text = prompt(page);
  for (const part of [/Audience: retired sailors\./, /"pl"/, /easiest to the hardest/, /exactly 3 options/, /"timeLimit":45 /]) await expect(text).toHaveValue(part);

  await pick(page, 'Time per question', 'Per question type');
  // Every type starts with a time of its own: a list whose value is not among its options stands empty.
  await expect(page.locator('.ai-counts .select-trigger')).toHaveText(['15 s', '30 s', '10 s', '45 s', '30 s', '30 s']);
  await choose(page.locator('.ai-counts'), /Multiple choice/, '60 s');
  await expect(text).toHaveValue(/CHOICE[^\n]*60/);

  await pick(page, 'Who answers', 'A mix');
  await pick(page, 'Share of such questions', '50%');
  await expect(text).toHaveValue(/About 50% of the questions should be "delivery":"buzzer"/);

  await open(page, 'Pictures, films and music');
  await page.getByRole('button', { name: 'Add a link' }).click();
  await page.getByRole('textbox', { name: 'Link 1', exact: true }).fill('https://pictures.test/map.png');
  await page.getByRole('textbox', { name: 'Note for link 1' }).fill('the map question');
  await page.getByRole('button', { name: 'Add a link' }).click();
  await page.getByRole('textbox', { name: 'Link 2', exact: true }).fill('http://insecure.test/x.png');
  await expect(page.locator('.ai-link-error')).toContainText('left out');
  await expect(text).toHaveValue(/1\. https:\/\/pictures\.test\/map\.png \(the map question\)/);
  await expect(text).not.toHaveValue(/insecure\.test/);
  await page.getByRole('button', { name: 'Remove link 2' }).click();
  await expect(page.locator('.ai-link-row')).toHaveCount(1);

  await open(page, 'Style and details');
  await pick(page, 'Tone', 'Playful');
  await page.getByLabel('Title (optional)').fill('Old salts');
  await page.getByLabel('Avoid (optional)').fill('politics');
  await page.getByLabel('Extra notes (optional)').fill('Mention lighthouses.');
  await page.getByLabel('Let the assistant choose the icon and colour').uncheck();
  for (const part of [/playful and fun/, /quiz title: "Old salts"/, /Avoid: politics/, /Mention lighthouses\./, /"icon":"sparkle"/]) await expect(text).toHaveValue(part);

  await open(page, 'The prompt itself');
  await pick(page, 'Prompt language', 'Polski');
  await expect(text).toHaveValue(/Odbiorcy: retired sailors/);

  // The options are remembered, until they are all reset.
  await page.reload();
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await expect(page.getByLabel('Audience (optional)')).toHaveValue('retired sailors');
  await open(page, 'The prompt itself');
  await page.getByRole('button', { name: 'Reset all options' }).click();
  await expect(page.getByLabel('Audience (optional)')).toHaveValue('');
  await expect(text).not.toHaveValue(/retired sailors|lighthouses/);
});

test('a prompt edited by hand stays until it is taken back', async ({ page }) => {
  const text = prompt(page);
  const generated = await text.inputValue();
  await text.fill('My own words');
  await page.getByLabel('Topic').fill('Volcanoes');
  await expect(text).toHaveValue('My own words');
  await page.getByRole('button', { name: 'Copy prompt' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('My own words');
  await page.getByRole('button', { name: 'Back to generated' }).click();
  await expect(text).not.toHaveValue('My own words');
  await expect(text).toHaveValue(/Volcanoes/);
  expect(generated).not.toContain('Volcanoes');
});

test('set per type with every count at zero says what the prompt will ask for', async ({ page }) => {
  await pick(page, 'Question mix', 'Set per type');
  const counts = page.locator('.ai-counts input');
  for (let index = 0; index < await counts.count(); index += 1) if (await counts.nth(index).isEnabled()) await counts.nth(index).fill('0');
  await expect(page.locator('.ai-count-total')).toContainText('the prompt asks for 10 questions');
  await counts.first().fill('3');
  await expect(page.locator('.ai-count-total')).toHaveText('Total: 3');
  await expect(prompt(page)).toHaveValue(/3 × CHOICE/);
});

test('the reply can be pasted from the clipboard', async ({ page }) => {
  const reply = JSON.stringify({ title: 'From the clipboard', description: '', questions: [{ id: 'q1', text: 'Is it so?', options: ['Yes', 'No'], correctOptionIndex: 0, timeLimit: 20 }] });
  await page.evaluate((value) => navigator.clipboard.writeText(value), reply);
  await page.getByRole('button', { name: 'I have the answer' }).first().click();
  await page.getByRole('button', { name: 'Paste from clipboard' }).click();
  await expect(page.locator('.ai-ready')).toContainText('From the clipboard');
});

test('the documentation link follows the language of the app', async ({ page }) => {
  const link = page.locator('.ai-prompt-head a');
  await expect(link).toHaveAttribute('href', /\/docs\/ai\/$/);
  await page.getByRole('button', { name: 'Close' }).first().click();
  await page.getByRole('button', { name: 'PL – Polski' }).click();
  await page.getByRole('button', { name: 'Generuj z AI' }).first().click();
  await expect(link).toHaveAttribute('href', /\/docs\/pl\/ai\/$/);
});
