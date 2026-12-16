import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
});

test('builds a prompt for an AI assistant with the topic, link and format', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByLabel('Topic').fill('Volcanoes of Iceland');
  await page.getByText('More options').click();
  await page.getByRole('button', { name: 'Hard' }).click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await expect(prompt).toHaveValue(/Volcanoes of Iceland/);
  await expect(prompt).toHaveValue(/Difficulty: hard/);
  await expect(prompt).toHaveValue(/docs\/ai\/quiz-format\.txt/);
  await expect(prompt).toHaveValue(/--- TapQuiz format ---/);
  await page.getByLabel('Include the format in the prompt').uncheck();
  await expect(prompt).not.toHaveValue(/--- TapQuiz format ---/);
  await page.getByRole('button', { name: 'Copy prompt' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Volcanoes of Iceland');
});

test('the prompt follows the rules, who-answers and music options and the music example imports', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByText('More options').click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await expect(prompt).toHaveValue(/set "suggestedRules" to the preset that fits/);
  await page.getByRole('button', { name: 'Spoken answer' }).click();
  await page.getByRole('button', { name: 'Some buzzer questions' }).click();
  await page.getByLabel('Name that tune with YouTube clips').check();
  await page.getByRole('button', { name: 'Room rules to suggest' }).click();
  await page.getByRole('option', { name: 'Name that tune' }).click();
  await expect(prompt).toHaveValue(/- ORAL:/);
  await expect(prompt).toHaveValue(/"delivery":"buzzer"/);
  await expect(prompt).toHaveValue(/"suggestedRules":"MELODY"/);
  await expect(prompt).toHaveValue(/"answerFromClipStart":true/);
  await expect(prompt).toHaveValue(/ONLY links I supplied/);

  const example = await readFile('docs/en/ai/example-music-quiz.json', 'utf8');
  await page.getByRole('tab', { name: '2. Paste the answer' }).click();
  await page.getByLabel('Paste the assistant’s reply').fill(example);
  await page.getByRole('button', { name: 'Import quiz' }).click();
  await expect(page.getByRole('heading', { name: 'Imported “Name That Tune”.' })).toBeVisible();
});

test('imports a quiz pasted from a chat reply, including prose and a code fence', async ({ page }) => {
  const example = await readFile('docs/en/ai/example-quiz.json', 'utf8');
  await openFromMenu(page, 'Paste from AI');
  await page.getByLabel('Paste the assistant’s reply').fill(`Here is your quiz!\n\n\`\`\`json\n${example}\n\`\`\`\nEnjoy.`);
  await page.getByRole('button', { name: 'Import quiz' }).click();
  await expect(page.getByRole('heading', { name: 'Imported “Solar System Basics”.' })).toBeVisible();
  await page.getByRole('button', { name: 'Open the library' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Solar System Basics' })).toBeVisible();
});

test('explains what is wrong and offers a fix request for the assistant', async ({ page }) => {
  const broken = JSON.stringify({ title: 'Broken', questions: [{ id: 'q1', text: 'Pick one', options: ['only one'], correctOptionIndex: 0 }] });
  await openFromMenu(page, 'Paste from AI');
  await page.getByLabel('Paste the assistant’s reply').fill(broken);
  await page.getByRole('button', { name: 'Import quiz' }).click();
  const problems = page.locator('.ai-problems');
  await expect(problems).toContainText('This reply cannot be imported yet');
  await expect(problems).toContainText('questions[0].options');
  await expect(problems).toContainText('Use between 2 and 4 answers.');
  await problems.getByRole('button', { name: 'Copy fix request' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('- questions[0].options:');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Broken' })).toHaveCount(0);
});

test('shows Polish copy', async ({ page }) => {
  await page.locator('.language-toggle').first().getByRole('button', { name: 'Polski' }).click();
  await page.getByRole('button', { name: 'Generuj z AI' }).click();
  await expect(page.getByRole('heading', { name: 'Niech AI napisze Twój quiz' })).toBeVisible();
  await page.getByLabel('Temat').fill('Wulkany');
  await expect(page.getByRole('textbox', { name: 'Twój prompt' })).toHaveValue(/Stwórz quiz dla aplikacji TapQuiz na temat: Wulkany/);
});

async function openFromMenu(page: Page, name: string) {
  await page.getByRole('button', { name: 'More ways to add a quiz' }).click();
  await page.getByRole('menuitem', { name }).click();
}

test('the question count can be typed digit by digit and tabs follow the arrow keys', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  const count = page.getByLabel('Number of questions');
  await count.fill('');
  await count.pressSequentially('25');
  await expect(count).toHaveValue('25');
  await expect(page.getByRole('textbox', { name: 'Your prompt' })).toHaveValue(/Number of questions: 25/);
  await count.fill('99');
  await count.blur();
  await expect(count).toHaveValue('30');
  const build = page.getByRole('tab', { name: /Build the prompt/ });
  await build.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /Paste the answer/ })).toBeFocused();
  await expect(page.getByRole('tab', { name: /Paste the answer/ })).toHaveAttribute('aria-selected', 'true');
});
