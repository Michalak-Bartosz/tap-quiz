import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { wav } from './helpers/media';

test.beforeEach(async ({ page, context, browserName }) => {
  // Only Chromium knows these permissions; the other engines run everything that does not read the clipboard back.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
});

test('builds a prompt for an AI assistant with the topic, link and format', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByLabel('Topic').fill('Volcanoes of Iceland');
  await page.getByRole('button', { name: 'Hard' }).click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await expect(prompt).toHaveValue(/Volcanoes of Iceland/);
  await expect(prompt).toHaveValue(/Difficulty: hard/);
  await expect(prompt).toHaveValue(/docs\/ai\/quiz-format\.txt/);
  await expect(prompt).toHaveValue(/--- TapQuiz format ---/);
  await page.getByText('The prompt itself').click();
  await page.getByLabel('Include the format in the prompt').uncheck();
  await expect(prompt).not.toHaveValue(/--- TapQuiz format ---/);
  await page.getByRole('button', { name: 'Copy prompt' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Volcanoes of Iceland');
});

test('the prompt follows the rules, who-answers and music options and the music example imports', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByText('Pictures, films and music', { exact: true }).click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await expect(prompt).toHaveValue(/set "suggestedRules" to the preset that fits/);
  await page.getByRole('button', { name: 'Spoken answer' }).click();
  await page.getByRole('button', { name: 'A mix' }).click();
  await page.getByRole('button', { name: 'Some buzzer questions' }).click();
  await page.getByLabel('Name that tune with song clips').check();
  await page.getByRole('button', { name: 'Room rules to suggest' }).click();
  await page.getByRole('option', { name: 'Name that tune' }).click();
  await expect(prompt).toHaveValue(/- ORAL:/);
  await expect(prompt).toHaveValue(/"delivery":"buzzer"/);
  await expect(prompt).toHaveValue(/"suggestedRules":"MELODY"/);
  await expect(prompt).toHaveValue(/"answerFromClipStart":true/);
  await expect(prompt).toHaveValue(/Search the web for the pictures, videos and music/);
  await expect(prompt).toHaveValue(/Never quote lyrics instead of a clip/);
  await page.getByRole('button', { name: 'Only my links' }).click();
  await expect(prompt).toHaveValue(/ONLY links I supplied/);
  await expect(prompt).not.toHaveValue(/Search the web for the pictures/);

  await page.route('https://www.youtube.com/oembed**', (route) => route.abort());
  const example = await readFile('docs/en/ai/example-music-quiz.json', 'utf8');
  await page.getByRole('tab', { name: '2. Paste the answer' }).click();
  await page.getByLabel('Paste the assistant’s reply').fill(example);
  await page.getByRole('button', { name: 'Use in the editor' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Name That Tune');
});

test('imports a quiz pasted from a chat reply, including prose and a code fence', async ({ page }) => {
  const example = await readFile('docs/en/ai/example-quiz.json', 'utf8');
  await openFromMenu(page, 'Paste from AI');
  await page.getByLabel('Paste the assistant’s reply').fill(`Here is your quiz!\n\n\`\`\`json\n${example}\n\`\`\`\nEnjoy.`);
  await page.getByRole('button', { name: 'Use in the editor' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Solar System Basics');
  await page.getByRole('button', { name: 'Save quiz', exact: true }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Solar System Basics' })).toBeVisible();
});

test('a Wikimedia file page in the reply becomes the copy the wiki offers for playing', async ({ page }) => {
  const copy = 'https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a1/Film.ogv/Film.ogv.480p.vp9.webm';
  const info = { url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Film.ogv', mime: 'application/ogg', derivatives: [{ src: copy, type: 'video/webm; codecs="vp9"', height: 480 }] };
  await page.route('https://commons.wikimedia.org/w/api.php**', (route) => route.fulfill({ json: { query: { pages: [{ videoinfo: [info] }] } }, headers: { 'access-control-allow-origin': '*' } }));
  await page.route(copy, (route) => route.fulfill({ body: wav(1), contentType: 'audio/wav' }));
  const reply = { title: 'Films', questions: [{ id: 'q1', text: 'What happens?', options: ['a', 'b'], correctOptionIndex: 0, audioSourceType: 'url', audioUrl: 'https://commons.wikimedia.org/wiki/File:Film.ogv' }] };
  await openFromMenu(page, 'Paste from AI');
  await page.getByLabel('Paste the assistant’s reply').fill(JSON.stringify(reply));
  await page.getByRole('button', { name: 'Use in the editor' }).click();
  await expect(page.locator('.clip-trimmer video')).toHaveAttribute('src', copy);
});

test('explains what is wrong and offers a fix request for the assistant', async ({ page }) => {
  const broken = JSON.stringify({ title: 'Broken', questions: [{ id: 'q1', text: 'Pick one', options: ['only one'], correctOptionIndex: 0 }] });
  await openFromMenu(page, 'Paste from AI');
  await page.getByLabel('Paste the assistant’s reply').fill(broken);
  const problems = page.locator('.ai-problems');
  await expect(page.getByRole('button', { name: 'Use in the editor' })).toBeDisabled();
  await expect(problems).toContainText('This reply cannot be imported yet');
  await expect(problems).toContainText('questions[0].options');
  await expect(problems).toContainText('Use between 2 and 4 answers.');
  await problems.getByRole('button', { name: 'Copy fix request' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('- questions[0].options:');
  await page.getByRole('button', { name: 'Close the AI helper' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('');
});

test('shows Polish copy', async ({ page }) => {
  await page.locator('.language-toggle').first().getByRole('button', { name: 'Polski' }).click();
  await page.getByRole('button', { name: 'Generuj z AI' }).click();
  await expect(page.getByRole('heading', { name: 'Pisz pytania z AI' })).toBeVisible();
  await page.getByLabel('Temat').fill('Wulkany');
  await expect(page.getByRole('textbox', { name: 'Twój prompt' })).toHaveValue(/Stwórz quiz dla aplikacji TapQuiz na temat: Wulkany/);
});

test('checks the links of a pasted quiz and asks the assistant for working ones', async ({ page }) => {
  await page.route('https://www.youtube.com/oembed**', (route) => route.request().url().includes('dQw4w9WgXcQ')
    ? route.fulfill({ json: { title: 'Rick Astley - Never Gonna Give You Up' } })
    : route.fulfill({ status: 400, body: 'Bad Request' }));
  await page.route('https://pictures.test/**', (route) => route.fulfill({ status: 404, body: '' }));
  const question = (id: string, media: object) => ({ id, text: `Question ${id}?`, options: ['a', 'b'], correctOptionIndex: 0, ...media });
  await openFromMenu(page, 'Paste from AI');
  await page.getByLabel('Paste the assistant’s reply').fill(JSON.stringify({ title: 'Songs', questions: [
    question('q1', { audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ' }),
    question('q2', { audioSourceType: 'youtube', youtubeVideoId: 'aaaaaaaaaaa' }),
    question('q3', { imageUrl: 'https://pictures.test/gone.png' })] }));
  const report = page.locator('.ai-media');
  // A picture that fails is tried again before it is called broken.
  await expect(report).toContainText('Links that do not work: 2 of 3.', { timeout: 15_000 });
  await expect(report).toContainText('Question 1 Rick Astley - Never Gonna Give You Up');
  await expect(report).toContainText('Question 2 Video: does not exist or does not load');
  await expect(report).toContainText('Question 3 Picture: does not exist or does not load');
  await report.getByRole('button', { name: 'Copy fix request' }).click();
  const request = await page.evaluate(() => navigator.clipboard.readText());
  expect(request).toContain('question q2 ("Question q2?"): youtubeVideoId "aaaaaaaaaaa"');
  expect(request).not.toContain('dQw4w9WgXcQ');
  // The quiz can still be used: the editor marks the same clips.
  await expect(page.getByRole('button', { name: 'Use in the editor' })).toBeEnabled();
});

test('a reply with a broken question keeps the numbers of the reply and asks for everything in one request', async ({ page }) => {
  await page.route('https://www.youtube.com/oembed**', (route) => route.fulfill({ status: 404, body: '' }));
  await openFromMenu(page, 'Paste from AI');
  const question = (id: string, more: object = {}) => ({ id, text: `Question ${id}?`, options: ['a', 'b'], correctOptionIndex: 0, ...more });
  await page.getByLabel('Paste the assistant’s reply').fill(JSON.stringify({ title: 'Songs', suggestedRules: 'MELODY', questions: [
    question('q1', { options: ['only'] }),
    question('q2', { audioSourceType: 'youtube', youtubeVideoId: 'aaaaaaaaaaa' }),
    question('q3')] }));
  const report = page.locator('.ai-media');
  await expect(report).toContainText('Question 2 Video: does not exist or does not load');
  await expect(report).toContainText('some of its questions play nothing (1): 3');
  await expect(page.getByRole('button', { name: 'Copy fix request' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Copy fix request' }).click();
  const request = await page.evaluate(() => navigator.clipboard.readText());
  expect(request).toContain('questions[0].options');
  expect(request).toContain('youtubeVideoId "aaaaaaaaaaa"');
  expect(request).toContain('question q3 ("Question q3?"): no recording');
});

async function openFromMenu(page: Page, name: string) {
  await page.getByRole('button', { name: 'More ways to add a quiz' }).click();
  await page.getByRole('menuitem', { name }).click();
}

test('adds questions to the quiz being edited, tells the assistant what exists, and can be undone', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Rivers');
  await page.getByLabel('Your question').fill('Which river flows through Paris?');
  await page.getByRole('button', { name: 'Generate with AI' }).last().click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await expect(page.getByRole('button', { name: 'Add questions to this quiz' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Number of new questions').fill('2');
  await expect(prompt).toHaveValue(/Write 2 new questions to add to an existing TapQuiz quiz titled "Rivers"/);
  await expect(prompt).toHaveValue(/1\. Which river flows through Paris\?/);
  await expect(prompt).not.toHaveValue(/suggestedRules" to the preset/);
  await page.getByRole('tab', { name: '2. Paste the answer' }).click();
  const added = JSON.stringify({ title: 'Ignored', questions: [
    { id: 'q1', text: 'Longest river in Africa?', options: ['Nile', 'Congo'], correctOptionIndex: 0 },
    { id: 'q2', text: 'River through London?', options: ['Thames', 'Seine'], correctOptionIndex: 0 }] });
  await page.getByLabel('Paste the assistant’s reply').fill(added);
  await page.getByRole('button', { name: 'Add to the quiz' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Rivers');
  await expect(page.locator('.sidebar-list .sidebar-item')).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo', exact: true }).last().click();
  await expect(page.locator('.sidebar-list .sidebar-item')).toHaveCount(1);
});

test('the question count can be typed digit by digit and tabs follow the arrow keys', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  const count = page.getByLabel('Number of questions');
  await count.fill('');
  await count.pressSequentially('25');
  await expect(count).toHaveValue('25');
  await expect(page.getByRole('textbox', { name: 'Your prompt' })).toHaveValue(/Number of questions: 25/);
  await count.fill('99');
  await count.blur();
  await expect(count).toHaveValue('40');
  const build = page.getByRole('tab', { name: /Build the prompt/ });
  await build.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: /Paste the answer/ })).toBeFocused();
  await expect(page.getByRole('tab', { name: /Paste the answer/ })).toHaveAttribute('aria-selected', 'true');
});

test('a scenario sets types, rules and count, and a manual change turns it back to custom', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await page.getByRole('button', { name: 'Name that tune', exact: true }).click();
  await expect(prompt).toHaveValue(/"suggestedRules":"MELODY"/);
  await expect(prompt).toHaveValue(/Number of questions: 10/);
  await expect(prompt).toHaveValue(/- ORAL:/);
  await expect(prompt).toHaveValue(/"answerFromClipStart":true/);
  await expect(page.getByRole('button', { name: 'Name that tune', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByText('Pictures, films and music', { exact: true }).click();
  await page.getByLabel('Name that tune with song clips').uncheck();
  await expect(page.getByRole('button', { name: 'Custom' })).toHaveAttribute('aria-pressed', 'true');
  await expect(prompt).toHaveValue(/Before you reply, check your quiz/);
});

test('checks the reply while it is pasted and can import only the valid questions', async ({ page }) => {
  const good = (id: string) => ({ id, text: `Question ${id}?`, options: ['a', 'b'], correctOptionIndex: 0 });
  await openFromMenu(page, 'Paste from AI');
  const box = page.getByLabel('Paste the assistant’s reply');
  await box.fill(JSON.stringify({ title: 'Half good', questions: [good('q1'), { ...good('q2'), options: ['only'] }, good('q3')] }));
  const problems = page.locator('.ai-problems');
  await expect(problems).toContainText('Question 2');
  await box.fill(JSON.stringify({ title: 'All good', questions: [good('q1')] }));
  await expect(page.locator('.ai-ready')).toContainText('“All good”');
  await box.fill(JSON.stringify({ title: 'Half good', questions: [good('q1'), { ...good('q2'), options: ['only'] }, good('q3')] }));
  await page.locator('.ai-problems').getByRole('button', { name: 'Use the valid questions (2), skip 1' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Half good');
  await expect(page.locator('.sidebar-list .sidebar-item')).toHaveCount(2);
});

test('the builder gives full control: exact counts, links, tone, a hand-edited prompt, and remembers the choices', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await page.getByLabel('Topic').fill('Queen');
  await page.getByLabel('Audience (optional)').fill('students');
  await page.getByRole('button', { name: 'Set per type' }).click();
  await page.getByRole('group', { name: 'Set per type' }).getByLabel('Multiple choice').fill('6');
  await page.getByRole('group', { name: 'Set per type' }).getByLabel('Spoken answer').fill('2');
  await expect(prompt).toHaveValue(/Number of questions: 15/);
  await expect(prompt).toHaveValue(/6 × CHOICE, 1 × MULTI, 2 × TRUE_FALSE, 1 × ORDERING, 1 × SLIDER, 2 × TEXT, 2 × ORAL/);
  await expect(prompt).toHaveValue(/Audience: students/);
  await page.getByLabel('Easy first, getting harder').check();
  await expect(prompt).toHaveValue(/Order the questions from the easiest/);
  await page.getByText('Pictures, films and music', { exact: true }).click();
  await page.getByRole('button', { name: 'Add a link' }).click();
  await page.getByLabel('Link 1', { exact: true }).fill('https://example.com/a.mp3');
  await page.getByLabel('Note for link 1').fill('song 1');
  await expect(prompt).toHaveValue(/1\. https:\/\/example\.com\/a\.mp3 \(song 1\)/);
  await page.getByText('Style and details').click();
  await page.getByRole('button', { name: 'Playful' }).click();
  await expect(prompt).toHaveValue(/Tone: playful/);
  await prompt.fill('My own prompt');
  await expect(page.getByRole('status').filter({ hasText: 'Edited by hand' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to generated' }).click();
  await expect(prompt).toHaveValue(/Tone: playful/);
  await page.reload();
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await expect(page.getByLabel('Topic')).toHaveValue('Queen');
  await expect(prompt).toHaveValue(/Tone: playful/);
  await page.getByText('The prompt itself').click();
  await page.getByRole('button', { name: 'Reset all options' }).click();
  await expect(page.getByLabel('Topic')).toHaveValue('');
});

test('who answers is an explicit choice, time can differ per type and the look uses the editor picker', async ({ page }) => {
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  const prompt = page.getByRole('textbox', { name: 'Your prompt' });
  await expect(page.getByRole('button', { name: 'Everybody at once (default)' })).toHaveAttribute('aria-pressed', 'true');
  await expect(prompt).toHaveValue(/Everybody answers every question at once/);
  await page.getByRole('button', { name: 'Buzzer only' }).click();
  await expect(prompt).toHaveValue(/EVERY question must have "delivery":"buzzer"/);
  await expect(page.getByRole('button', { name: 'Put in order' })).toBeDisabled();
  await page.getByRole('button', { name: 'One picked Player only' }).click();
  await expect(prompt).toHaveValue(/"delivery":"single"/);
  await expect(page.getByRole('button', { name: 'Spoken answer' })).toBeDisabled();

  await page.getByRole('button', { name: 'Per question type' }).click();
  await expect(prompt).toHaveValue(/Time limit \("timeLimit"\) by question type: CHOICE 15 s/);

  await page.getByText('Style and details').click();
  await page.getByLabel('Let the assistant choose the icon and colour').uncheck();
  await page.getByRole('button', { name: 'Rocket' }).click();
  await expect(prompt).toHaveValue(/Set "icon":"rocket"/);
});

test('the icon and colour picker in the prompt builder is compact, selectable and fits a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByText('Style and details').click();
  await page.getByLabel('Let the assistant choose the icon and colour').uncheck();
  const picker = page.locator('.ai-section .quiz-appearance');
  await picker.scrollIntoViewIfNeeded();
  const box = await picker.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  const icons = page.locator('.ai-section .quiz-icon-options');
  expect((await icons.boundingBox())!.height).toBeLessThanOrEqual(14 * 16 + 2);
  await page.getByRole('button', { name: 'Trophy' }).click();
  await expect(page.getByRole('button', { name: 'Trophy' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Coral' }).click();
  await expect(page.getByRole('textbox', { name: 'Your prompt' })).toHaveValue(/"icon":"trophy"[\s\S]*"color":"coral"/);
});

test('a saved icon or colour that no longer exists does not break the page when the look is picked by hand', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tapquiz_ai_prompt_v2', JSON.stringify({ customLook: false, icon: 'removed-icon', color: 'mauve' })));
  await page.goto('/');
  await page.getByRole('button', { name: 'Generate with AI' }).click();
  await page.getByText('Style and details').click();
  await page.getByLabel('Let the assistant choose the icon and colour').uncheck();
  await expect(page.locator('.ai-section .quiz-appearance')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sparkle' })).toHaveAttribute('aria-pressed', 'true');
});

test('the check of the links stays as it is when something else changes in the app', async ({ page, context }) => {
  let requests = 0;
  await page.route('https://media.example.com/**', (route) => { requests += 1; return route.fulfill({ status: 404, body: '' }); });
  await openFromMenu(page, 'Paste from AI');
  await page.getByLabel('Paste the assistant’s reply').fill(JSON.stringify({ title: 'Songs', questions: [
    { id: 'q1', text: 'Which song is it?', options: ['a', 'b'], correctOptionIndex: 0, audioSourceType: 'url', audioUrl: 'https://media.example.com/gone.mp3' },
  ] }));
  const report = page.locator('.ai-media-summary');
  await expect(report).toHaveText('Links that do not work: 1 of 1.', { timeout: 15_000 });
  const tried = requests;

  // Another tab saves a quiz, so the app here renders again with the new library.
  const other = await context.newPage();
  await other.goto(page.url());
  await other.getByRole('button', { name: 'More actions for Koala quiz', exact: true }).click();
  await other.getByRole('menuitem', { name: /Duplicate/ }).click();
  await expect(other.getByText('Koala quiz (copy)')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(report).toHaveText('Links that do not work: 1 of 1.', { timeout: 1 });
  expect(requests).toBe(tried);
});

test('one long word of the reply’s title wraps on a phone, between Polish quotes in Polish', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole('button', { name: 'PL – Polski' }).click();
  await page.getByRole('button', { name: 'Generuj z AI' }).click();
  await page.getByRole('tab', { name: '2. Wklej odpowiedź' }).click();
  const title = 'Konstantynopolitańczykowianeczka'.repeat(2);
  await page.locator('.ai-paste').fill(JSON.stringify({ title, questions: [{ id: 'q1', text: 'Pytanie?', options: ['a', 'b'], correctOptionIndex: 0 }] }));
  const ready = page.locator('.ai-ready');
  await expect(ready).toContainText(`„${title}”`);
  await expect.poll(() => ready.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
});
