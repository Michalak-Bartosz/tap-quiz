import { expect, test, type Page } from '@playwright/test';
import { DEMO_QUIZZES } from '../../src/domain';
import { cardAction, openMedia, silentMp3 } from './fixtures';
import { readFile, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { savedHostSession } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
});

// Trystero signals over public Nostr relays (WebSockets); make every relay unreachable.
async function blockSignaling(page: Page) {
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = class extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (String(url).startsWith('wss://')) throw new Error('Simulated signaling failure.');
        super(url, protocols);
      }
    };
  });
}

test('switches languages with the branded segmented control', async ({ page }) => {
  const languageToggle = page.locator('.language-toggle').first();
  const english = languageToggle.getByRole('button', { name: 'English' });
  const polish = languageToggle.getByRole('button', { name: 'Polski' });

  await expect(english).toHaveAttribute('aria-pressed', 'true');
  await polish.click();
  await expect(polish).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Wybierz quiz. Stwórz wspomnienia.' })).toBeVisible();
  await english.click();
  await expect(english).toHaveAttribute('aria-pressed', 'true');
});

test('shows koala and beaver artwork on their quiz cards and setup summary', async ({ page }) => {
  const koalaCard = page.locator('.quiz-card').filter({ hasText: 'Koala quiz' });
  const beaverCard = page.locator('.quiz-card').filter({ hasText: 'Beaver quiz' });
  await expect(koalaCard.locator('.quiz-art svg[data-species="koala"]')).toBeVisible();
  await expect(beaverCard.locator('.quiz-art svg[data-species="beaver"]')).toBeVisible();

  await beaverCard.locator('.quiz-select').click();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await expect(page.locator('.setup-quiz-card .quiz-art svg[data-species="beaver"]')).toBeVisible();
});

test('saves a quiz icon and color selection across reloads', async ({ page }) => {
  const koalaCard = page.locator('.quiz-card').filter({ hasText: 'Koala quiz' });
  await koalaCard.getByRole('button', { name: 'Edit quiz' }).click();
  await page.getByRole('button', { name: /Description, icon and color/ }).click();
  await page.getByRole('button', { name: 'Book' }).click();
  await page.getByRole('button', { name: 'Blue' }).click();
  const bg = (loc: import('@playwright/test').Locator) => loc.evaluate((el) => getComputedStyle(el).backgroundImage);
  const pickerBg = await bg(page.locator('.quiz-appearance-preview .quiz-art'));
  await page.getByRole('button', { name: /Save quiz/ }).click();

  const updatedCard = page.locator('.quiz-card').filter({ hasText: 'Koala quiz' });
  await expect(updatedCard.locator('.quiz-art svg[data-icon="book"]')).toBeVisible();
  await expect(updatedCard.locator('.quiz-art[data-color="blue"]')).toBeVisible();
  // Regression: the library tile must render exactly the colour chosen in the editor.
  expect(await bg(updatedCard.locator('.quiz-art'))).toBe(pickerBg);
  await page.reload();
  const restoredCard = page.locator('.quiz-card').filter({ hasText: 'Koala quiz' });
  await expect(restoredCard.locator('.quiz-art svg[data-icon="book"]')).toBeVisible();
  await expect(restoredCard.locator('.quiz-art[data-color="blue"]')).toBeVisible();
});

test('assigns an icon and color while creating a quiz', async ({ page }) => {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Board Game Night');
  await page.getByRole('textbox', { name: 'Your question' }).fill('Which color is on the board?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Blue');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('Green');
  await page.getByRole('button', { name: /Description, icon and color/ }).click();
  await page.getByRole('button', { name: 'Globe' }).click();
  await page.getByRole('button', { name: 'Rose' }).click();
  await page.getByRole('button', { name: /Save quiz/ }).click();

  const createdCard = page.locator('.quiz-card').filter({ hasText: 'Board Game Night' });
  await expect(createdCard.locator('.quiz-art svg[data-icon="globe"]')).toBeVisible();
  await expect(createdCard.locator('.quiz-art[data-color="rose"]')).toBeVisible();
});

test('returns from the Player join screen to the library and clears the invite URL', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  await page.goto(`/?join=${roomId}#key=${'A'.repeat(43)}`);
  const backButton = page.getByRole('button', { name: 'Back to library' });
  await expect(backButton).toBeVisible();
  await backButton.click();

  await expect(page.getByRole('button', { name: 'Set up a Room' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  expect(new URL(page.url()).hash).toBe('');
});

test('offers a retry action when initial signaling fails', async ({ page }) => {
  await blockSignaling(page);
  await page.reload();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();

  await expect(page.getByRole('alert')).toContainText('Could not reach the signaling relays', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Polski' }).click();
  await expect(page.getByRole('alert')).toContainText('Nie udało się połączyć z przekaźnikami sygnalizacyjnymi');
  const retryButton = page.getByRole('button', { name: /Uruchom pokój ponownie/ });
  await expect(retryButton).toBeEnabled();
  await retryButton.click();
  await expect(page.getByRole('alert')).toContainText('Nie udało się połączyć z przekaźnikami sygnalizacyjnymi');
  await expect(page.getByRole('button', { name: /Uruchom pokój ponownie/ })).toBeEnabled();
});

test('preserves a saved Host room and retries transient signaling errors on resume', async ({ page }) => {
  await page.evaluate((session) => {
    localStorage.setItem('tapquiz_host_session_v1', JSON.stringify(session));
  }, savedHostSession());
  await blockSignaling(page);
  await page.reload();

  await expect(page.getByText('You have a Room in progress')).toBeVisible();
  await page.getByRole('button', { name: 'Set up a Room' }).click();
  await expect(page.locator('.resume-banner')).toContainText('Saved Room Quiz');
  const setupRoomActions = page.locator('.setup-room-actions');
  await expect(setupRoomActions.getByRole('button', { name: 'Resume Room' })).toBeEnabled();
  await expect(setupRoomActions.getByRole('button', { name: 'Close Room' })).toBeEnabled();
  await setupRoomActions.getByRole('button', { name: 'Resume Room' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not reach the signaling relays', { timeout: 20_000 });
  await expect(setupRoomActions.getByRole('button', { name: 'Retry hosting' })).toBeEnabled();
  await expect(page.locator('.resume-banner')).toContainText('Saved Room Quiz');
  await setupRoomActions.getByRole('button', { name: 'Close Room' }).click();
  await expect(page.locator('.resume-banner')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).toBeNull();
  await expect(page.getByRole('button', { name: 'Create Room' })).toBeEnabled();
});

test('uploaded media survives reload and round-trips through JSON and ZIP exports', async ({ page }, testInfo) => {
  const title = `Portable quiz ${Date.now()}`;
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which sound is attached?');
  await page.getByPlaceholder('Answer A').fill('A bell');
  await page.getByPlaceholder('Answer B').fill('A drum');
  await openMedia(page);
  await page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'File' }).click();
  await page.locator('input[type="file"][accept*=".mp3"]').setInputFiles({
    name: 'clip.mp3',
    mimeType: 'audio/mpeg',
    buffer: silentMp3(0),
  });
  await expect(page.getByText('Saved: clip.mp3')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz' }).click();

  const card = page.locator('.quiz-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await page.reload();
  const persistedCard = page.locator('.quiz-card').filter({ hasText: title });
  await expect(persistedCard).toBeVisible();

  const jsonDownloadPromise = page.waitForEvent('download');
  await cardAction(persistedCard, `Export file (JSON): ${title}`);
  const jsonDownload = await jsonDownloadPromise;
  expect(jsonDownload.suggestedFilename()).toMatch(/\.json$/);
  const jsonPath = testInfo.outputPath('portable-quiz.json');
  await jsonDownload.saveAs(jsonPath);
  const exportedQuiz = JSON.parse(await readFile(jsonPath, 'utf8'));
  expect(exportedQuiz.questions[0].audioSourceType).toBe('upload');
  expect(exportedQuiz.questions[0]).not.toHaveProperty('uploadedMediaId');
  await expect(page.locator('.toast-item').filter({ hasText: 'JSON does not include uploaded audio or video files' })).toBeVisible();

  const zipDownloadPromise = page.waitForEvent('download');
  await cardAction(persistedCard, 'Export ZIP');
  const zipDownload = await zipDownloadPromise;
  expect(zipDownload.suggestedFilename()).toMatch(/\.zip$/);
  const zipPath = testInfo.outputPath('portable-quiz.zip');
  await zipDownload.saveAs(zipPath);
  const archive = unzipSync(new Uint8Array(await readFile(zipPath)));
  const manifest = JSON.parse(strFromU8(archive['manifest.json']));
  expect(manifest.media).toEqual([expect.objectContaining({
    questionIndex: 0,
    fileName: 'clip.mp3',
    path: 'media/q1-clip.mp3',
    mimeType: 'audio/mpeg',
  })]);
  expect(Buffer.from(archive['media/q1-clip.mp3']).equals(silentMp3(0))).toBe(true);

  await page.locator('input[type="file"][accept*=".zip"]').setInputFiles({
    name: 'portable-quiz.zip',
    mimeType: 'application/zip',
    buffer: await readFile(zipPath),
  });
  const importedCards = page.locator('.quiz-card').filter({ hasText: title });
  await expect(importedCards).toHaveCount(2);
  await page.reload();
  const refreshedImportedCards = page.locator('.quiz-card').filter({ hasText: title });
  await expect(refreshedImportedCards).toHaveCount(2);
  await refreshedImportedCards.last().getByRole('button', { name: 'Edit quiz' }).click();
  await expect(page.getByText('Saved: clip.mp3')).toBeVisible();
});

test('missing uploaded media stays targeted and can be restored by question filename', async ({ page }) => {
  const title = `Missing media quiz ${Date.now()}`;
  const packageData = {
    title,
    description: '',
    questions: [{
      id: 'missing-audio',
      text: 'Which sound is missing?',
      options: ['A bell', 'A drum'],
      correctOptionIndex: 0,
      timeLimit: 20,
      pointsWeight: 1,
      audioSourceType: 'upload',
      uploadedMediaName: 'q1-missing.mp3',
      uploadedMediaMimeType: 'audio/mpeg',
    }],
  };
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: 'missing-media.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(packageData)),
  });
  const card = page.locator('.quiz-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await expect(card.locator('.quiz-badge-warning')).toContainText('Missing files: 1');
  await card.getByRole('button', { name: 'Edit quiz' }).click();
  await expect(page.locator('.inline-alert')).toContainText('q1-missing.mp3');
  await page.locator('input[type="file"][multiple]').setInputFiles({
    name: 'q1-restored.mp3',
    mimeType: 'audio/mpeg',
    buffer: silentMp3(1),
  });
  await expect(page.locator('.inline-alert')).toHaveCount(0);
  await expect(page.getByText('Saved: q1-restored.mp3')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz' }).click();
  // Saving is asynchronous (IndexedDB) and the library appears only once it is written: reloading earlier loses it.
  await expect(card).toBeVisible();
  await expect(card.locator('.quiz-badge-warning')).toHaveCount(0);

  await page.reload();
  const restoredCard = page.locator('.quiz-card').filter({ hasText: title });
  await restoredCard.getByRole('button', { name: 'Edit quiz' }).click();
  await expect(page.getByText('Saved: q1-restored.mp3')).toBeVisible();
});

test('rejects invalid quiz packages without adding them to the library', async ({ page }) => {
  const packageData = {
    title: 'Invalid imported quiz',
    description: '',
    questions: [{
      id: 'invalid-answer',
      text: 'Which answer is correct?',
      options: ['First', 'Second'],
      correctOptionIndex: 2,
      timeLimit: 20,
      pointsWeight: 1,
    }],
  };
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({
    name: 'invalid-quiz.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(packageData)),
  });
  await expect(page.getByRole('alert')).toContainText('correct answer');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Invalid imported quiz' })).toHaveCount(0);
});

test('uses a secure invitation link without asking for the same code again', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  await page.goto(`/?join=${roomId}#key=${'A'.repeat(43)}`);

  await expect(page.locator('.player-shell .topbar')).toBeVisible();
  await expect(page.locator('.mobile-preferences')).toHaveCount(0);
  await expect(page.getByLabel('Invitation link')).toHaveCount(0);
  await expect(page.getByText('Invitation link detected. Just enter your name.')).toBeVisible();

  await page.getByRole('button', { name: 'Paste a different link' }).click();
  await expect(page.getByLabel('Invitation link')).toBeVisible();
});

test('defaults team rooms to player-selected teams', async ({ page }) => {
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.locator('.radio-card').nth(1).click();

  await expect(page.getByRole('button', { name: /Team assignment/ })).toContainText('Players choose when joining');
});

test('the custom select is keyboard accessible and styled', async ({ page }) => {
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  const scoring = page.getByRole('button', { name: /Scoring mode/ });
  await expect(scoring).toContainText('Dynamic');
  await scoring.focus();
  await page.keyboard.press('ArrowDown');
  const list = page.getByRole('listbox', { name: 'Scoring mode' });
  await expect(list).toBeVisible();
  await expect(list.getByRole('option')).toHaveCount(2);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(list).toHaveCount(0);
  await expect(scoring).toContainText('Fixed');
  await expect(scoring).toBeFocused();
  await scoring.click();
  await page.keyboard.press('Escape');
  await expect(list).toHaveCount(0);
});

test('rejects uploaded media larger than 10 MiB with a visible validation error', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await openMedia(page);
  await page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'File' }).click();
  await page.locator('input[type="file"][accept*=".mp3"]').setInputFiles({
    name: 'oversized.mp3',
    mimeType: 'audio/mpeg',
    buffer: Buffer.alloc(10 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole('alert')).toHaveText('Audio and video uploads must be 10 MiB or smaller.');
});

test('normalizes YouTube URLs in the editor and validates video IDs', async ({ page }) => {
  const title = `YouTube URL quiz ${Date.now()}`;
  const videoId = 'abcDEF123_-';
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which clip is attached?');
  await page.getByPlaceholder('Answer A').fill('First');
  await page.getByPlaceholder('Answer B').fill('Second');
  await openMedia(page);
  await page.getByRole('group', { name: 'Audio/video source' }).getByRole('button', { name: 'YouTube' }).click();
  const videoInput = page.getByLabel('YouTube video ID or URL');
  await videoInput.fill(`https://www.youtube.com/watch?v=${videoId}&t=15`);
  await expect(videoInput).toHaveValue(videoId);
  await page.getByRole('button', { name: 'Save quiz' }).click();

  const card = page.locator('.quiz-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Edit quiz' }).click();
  const savedVideoInput = page.getByLabel('YouTube video ID or URL');
  await expect(savedVideoInput).toHaveValue(videoId);
  await savedVideoInput.fill('RB1tu5nGkkIi');
  await expect(page.getByText('Enter a valid YouTube video ID (11 characters) or video URL.')).toBeVisible();
});

test('requires a valid key before attempting to join a production Room', async ({ page }) => {
  await page.goto('/?join=550e8400-e29b-41d4-a716-446655440000');
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();
  await expect(page.getByRole('alert')).toContainText('missing a valid security key');
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();

  await page.goto('/?join=550e8400-e29b-41d4-a716-446655440000#key=AQ');
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();
  await expect(page.getByRole('alert')).toContainText('missing a valid security key');
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();

  await page.goto('/?join=not-a-room#key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();
  await expect(page.getByRole('alert')).toContainText('Room link is invalid');
});

test('stores invitation credentials in session storage and clears them from the URL', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  const key = 'A'.repeat(43);
  await page.goto(`/?join=${roomId}#key=${key}`);
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();

  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem('tapquiz_player_session_v1') ?? 'null');
    return {
      roomId: saved?.roomId ?? null,
      sessionKey: saved?.sessionKey ?? null,
      search: location.search,
      hash: location.hash,
    };
  })).toEqual({ roomId, sessionKey: key, search: '', hash: '' });
});

test('joins through an invitation link pasted with surrounding text', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  const key = 'A'.repeat(43);
  await page.goto('/?join=550e8400-e29b-41d4-a716-446655440001');
  await page.getByLabel('Invitation link').fill(`Join my quiz: http://localhost/?join=${roomId}#key=${key} See you!`);
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();

  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem('tapquiz_player_session_v1') ?? 'null');
    return saved?.sessionKey ?? null;
  })).toBe(key);
  await expect.poll(() => page.evaluate(() => ({ search: location.search, hash: location.hash })))
    .toEqual({ search: '', hash: '' });
});

test('rejects the short display Room ID as an invitation', async ({ page }) => {
  await page.getByRole('button', { name: 'More ways to add a quiz' }).click();
  await page.getByRole('menuitem', { name: 'Join with an invitation link' }).click();
  await page.getByLabel('Invitation link').fill('550e8400');
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();

  await expect(page.getByRole('alert')).toHaveText('That invitation link is invalid. Paste the whole link or ask the Host for a fresh one.');
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('deletes a saved quiz after confirmation and keeps it deleted after reload', async ({ page }) => {
  const title = `Disposable quiz ${Date.now()}`;
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Quiz title').fill(title);
  await page.getByLabel('Your question').fill('Which answer is correct?');
  await page.getByPlaceholder('Answer A').fill('First');
  await page.getByPlaceholder('Answer B').fill('Second');
  await page.getByRole('button', { name: 'Save quiz' }).click();

  const card = page.locator('.quiz-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await page.reload();
  const persistedCard = page.locator('.quiz-card').filter({ hasText: title });
  await expect(persistedCard).toBeVisible();
  await cardAction(persistedCard, 'Delete');
  await expect(page.getByRole('alertdialog')).toContainText(title);
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: title })).toHaveCount(1);
  await cardAction(persistedCard, 'Delete');
  await page.getByRole('button', { name: 'Delete quiz', exact: true }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: title })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.quiz-card').filter({ hasText: title })).toHaveCount(0);
});

test('restores a saved Host session and clears it after its 24-hour TTL', async ({ page }) => {
  await page.evaluate((session) => {
    localStorage.setItem('tapquiz_host_session_v1', JSON.stringify(session));
  }, savedHostSession());
  await page.reload();
  await expect(page.getByText('You have a Room in progress')).toBeVisible();

  await page.evaluate((session) => {
    localStorage.setItem('tapquiz_host_session_v1', JSON.stringify(session));
  }, savedHostSession(Date.now() - 24 * 60 * 60 * 1000 - 1));
  await page.reload();
  await expect(page.getByText('You have a Room in progress')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tapquiz_host_session_v1'))).toBeNull();
});

test('keeps a completed Player podium across reload until the Player leaves', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  const player = {
    id: 'player-one',
    nickname: 'Ada',
    score: 1000,
    rank: 1,
    connected: false,
    correctAnswers: 1,
    reactionMs: 0,
  };
  const snapshot = {
    phase: 'FINAL_PODIUM',
    uiPhase: 'FINAL_PODIUM',
    quiz: {
      id: 'completed-quiz',
      title: 'Completed Room',
      description: '',
      questions: [{ id: 'final-question', text: 'Question?', options: ['A', 'B'], timeLimit: 20 }],
    },
    questionIndex: 0,
    players: [player],
    self: player,
    teams: [],
    teamMode: false,
    roundAnswers: 1,
    finalPodium: {
      finalStandings: [{
        playerId: player.id,
        nickname: player.nickname,
        score: player.score,
        rank: player.rank,
        correctAnswersCount: player.correctAnswers,
        totalQuestions: 1,
      }],
      mvp: null,
    },
  };
  await page.evaluate(({ savedRoomId, savedSnapshot }) => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: savedRoomId,
      token: 'player-token',
      sessionKey: null,
      nickname: 'Ada',
      pendingJoin: false,
      playerSnapshot: savedSnapshot,
      finalPodiumSnapshot: savedSnapshot,
    }));
  }, { savedRoomId: roomId, savedSnapshot: snapshot });
  await page.reload();
  await expect(page.getByText('Completed Room')).toBeVisible();
  await expect(page.getByText('FINAL PODIUM')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Completed Room')).toBeVisible();
  await page.getByRole('button', { name: 'Back to join screen' }).last().click();
  await expect(page.getByRole('heading', { name: 'Join the Room.' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('shows the Player answer separately from the correct answer', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  const player = {
    id: 'player-one',
    nickname: 'Ada',
    score: 0,
    connected: false,
    correctAnswers: 0,
    reactionMs: 0,
    lastAnswer: 1,
    lastCorrect: false,
    roundScore: 0,
  };
  const snapshot = {
    phase: 'ROUND_SUMMARY',
    uiPhase: 'ROUND_RESULT',
    quiz: {
      id: 'answer-review-quiz',
      title: 'Answer review',
      description: '',
      questions: [{ id: 'review-question', text: 'Question?', options: ['First choice', 'Second choice'], timeLimit: 20 }],
    },
    questionIndex: 0,
    players: [player],
    self: player,
    teams: [],
    teamMode: false,
    roundAnswers: 1,
    lastCorrectOption: 0,
    finalPodium: {
      finalStandings: [{
        playerId: player.id,
        nickname: player.nickname,
        score: player.score,
        rank: 1,
        correctAnswersCount: player.correctAnswers,
        totalQuestions: 1,
      }],
      mvp: null,
    },
  };
  await page.evaluate(({ savedRoomId, savedSnapshot }) => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: savedRoomId,
      token: 'player-token',
      sessionKey: null,
      nickname: 'Ada',
      pendingJoin: false,
      playerSnapshot: savedSnapshot,
      finalPodiumSnapshot: savedSnapshot,
    }));
  }, { savedRoomId: roomId, savedSnapshot: snapshot });
  await page.reload();

  await expect(page.getByText('YOUR ANSWER')).toBeVisible();
  await expect(page.getByText('Second choice', { exact: true })).toBeVisible();
  await expect(page.getByText('CORRECT ANSWER')).toBeVisible();
  await expect(page.getByText('First choice', { exact: true })).toBeVisible();

  const unansweredPlayer = { ...player, lastAnswer: undefined };
  const unansweredSnapshot = {
    ...snapshot,
    players: [unansweredPlayer],
    self: unansweredPlayer,
    roundAnswers: 0,
  };
  await page.evaluate((savedSnapshot) => {
    const saved = JSON.parse(sessionStorage.getItem('tapquiz_player_session_v1') ?? 'null');
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      ...saved,
      playerSnapshot: savedSnapshot,
      finalPodiumSnapshot: savedSnapshot,
    }));
  }, unansweredSnapshot);
  await page.reload();

  await expect(page.getByText('No answer submitted')).toBeVisible();
  await expect(page.getByText('First choice', { exact: true })).toBeVisible();
});

test('offers a saved Player session after a refresh, resumes it on tap and Leave still clears it', async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: '550e8400-e29b-41d4-a716-446655440000',
      token: 'saved-player-token',
      sessionKey: 'A'.repeat(43),
      nickname: 'Ada',
      pendingJoin: false,
    }));
  });
  await blockSignaling(page);
  await page.reload();
  await expect(page.getByText('Saved game')).toBeVisible();
  await page.getByRole('button', { name: /Return to Room/ }).click();
  await expect(page.getByRole('heading', { name: 'Join the Room.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reconnecting' })).toBeVisible();
  // Only the saved game is at work: the form's button does not claim to be joining as well.
  await expect(page.getByRole('button', { name: 'Join Room' })).toBeDisabled();
  await expect(page.getByText('Joining…')).toHaveCount(0);

  await page.getByRole('button', { name: 'Leave' }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('shows the saved game banner when a saved session opens from a Room link', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  await page.evaluate((savedRoomId) => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: savedRoomId,
      token: 'saved-player-token',
      sessionKey: 'A'.repeat(43),
      nickname: 'Ada',
      pendingJoin: false,
    }));
  }, roomId);
  await page.goto(`/?join=${roomId}`);

  await expect(page.locator('.player-resume')).toBeVisible();
  await expect(page.locator('.player-resume')).toContainText('Saved game');
  await expect(page.locator('.player-resume').getByRole('button', { name: /Resume game|Reconnecting/ })).toBeVisible();
});

test('contains host question images within the media preview', async ({ page }) => {
  const dimensions = await page.evaluate(async () => {
    const preview = document.createElement('div');
    preview.className = 'host-media-player';
    preview.style.cssText = 'position:fixed;left:0;top:0;width:360px;visibility:hidden';
    const image = document.createElement('img');
    image.className = 'host-question-image';
    image.src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="2400"></svg>')}`;
    preview.append(image);
    document.body.append(preview);
    await image.decode();
    const imageRect = image.getBoundingClientRect();
    const previewWidth = preview.clientWidth;
    const imageStyle = getComputedStyle(image);
    const result = {
      imageWidth: imageRect.width,
      imageHeight: imageRect.height,
      previewWidth,
      maxHeight: Math.min(window.innerHeight * 0.34, 360),
      objectFit: imageStyle.objectFit,
    };
    preview.remove();
    return result;
  });

  expect(dimensions.imageWidth).toBeLessThanOrEqual(dimensions.previewWidth);
  expect(dimensions.imageHeight).toBeLessThanOrEqual(dimensions.maxHeight + 1);
  expect(dimensions.objectFit).toBe('contain');
});

test('shows quiz name and game mode from an invite link on the join screen', async ({ page }) => {
  const key = 'A'.repeat(43);
  await page.goto(`/?join=0b8f6c1e-3a5d-4c2b-9e7a-1d2f3a4b5c6d#key=${key}&title=Beaver%20Builders&mode=teams`);
  const info = page.locator('.join-room-info');
  await expect(info).toContainText('Beaver Builders');
  await expect(info).toContainText('Team up');
});

test('shows validation errors next to the failing question and reorders questions', async ({ page }) => {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Validation Quiz');
  await page.getByRole('textbox', { name: 'Your question' }).fill('First question?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Yes');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('No');
  await page.getByRole('button', { name: 'Add question', exact: true }).click();
  await page.getByRole('textbox', { name: 'Your question' }).fill('Second question?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('Yes');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('No');
  await page.locator('.question-editor .settings-grid input').first().fill('500');
  await page.getByRole('button', { name: /Save quiz/ }).click();
  await expect(page.locator('.question-editor .field-error')).toBeVisible();
  await expect(page.locator('.sidebar-item.invalid')).toHaveCount(1);
  await page.locator('.sidebar-select').first().click();
  await expect(page.locator('.question-editor .field-error')).toHaveCount(0);
  await page.locator('.sidebar-select').nth(1).click();

  await page.getByRole('button', { name: 'Move question up 2' }).click();
  await expect(page.getByRole('textbox', { name: 'Your question' })).toHaveValue('Second question?');
  await expect(page.locator('.sidebar-select').first()).toContainText('Second question?');
});

test('saves a new quiz and goes straight to Room setup', async ({ page }) => {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await expect(page.locator('.schema-status')).toHaveText('New quiz'); // a blank quiz is not an error list yet
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Quick Start');
  await expect(page.locator('.schema-status')).toContainText('to fix');
  await page.getByRole('textbox', { name: 'Your question' }).fill('2 + 2?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('4');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('5');
  await expect(page.locator('.schema-status')).not.toHaveClass(/invalid/);
  await page.getByRole('button', { name: /Save & use in Room/ }).click();
  await expect(page.locator('.setup-quiz-card')).toContainText('Quick Start');
});

test('asks before discarding unsaved editor changes', async ({ page }) => {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('button', { name: /Back to library/ }).click();
  await expect(page.locator('.quiz-card').first()).toBeVisible();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Draft');
  await page.getByRole('button', { name: /Back to library/ }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Draft');
  await page.getByRole('button', { name: /Back to library/ }).click();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Draft' })).toHaveCount(0);
});

test('shows Polish demo quizzes when the interface is Polish', async ({ page }) => {
  await page.locator('.language-toggle').first().getByRole('button', { name: 'Polski' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Quiz o koalach' })).toBeVisible();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Quiz o bobrach' })).toBeVisible();
});

test('imports a JSON file with a byte-order mark and a package whose name is not .zip', async ({ page }) => {
  const quiz = { title: 'Windows quiz', language: 'en', questions: [{ id: 'w1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] };
  const bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(JSON.stringify(quiz))]);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'windows.json', mimeType: 'application/json', buffer: bom });
  await expect(page.locator('.quiz-card', { hasText: 'Windows quiz' })).toHaveCount(1);
  const { zipSync, strToU8 } = await import('fflate');
  const renamed = Buffer.from(zipSync({ 'pack/quiz.json': strToU8(JSON.stringify({ ...quiz, title: 'Renamed package' })) }));
  await page.locator('input[type=file]').first().setInputFiles({ name: 'package.bin', mimeType: 'application/octet-stream', buffer: renamed });
  await expect(page.locator('.quiz-card', { hasText: 'Renamed package' })).toHaveCount(1);
});

test('import messages count correctly and reject non-quiz JSON plainly', async ({ page }) => {
  const input = page.locator('input[type="file"][accept*=".json"]');
  const quiz = { title: 'One', language: 'en', questions: [{ id: 'o1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] };
  await input.setInputFiles({ name: 'one.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await expect(page.locator('.toast-item')).toContainText('1 quiz imported.');
  await input.setInputFiles({ name: 'null.json', mimeType: 'application/json', buffer: Buffer.from('null') });
  await expect(page.locator('.toast-item').filter({ hasText: 'No quizzes were found in this file.' })).toBeVisible();
});

test('searches a large library by title and description', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify(Array.from({ length: 30 }, (_, i) => ({
      storageId: `bulk-${i}`, createdAt: 1000 + i, updatedAt: 1000 + i,
      quiz: { title: `Bulk quiz ${i}`, description: i === 7 ? 'about Żółwie' : 'filler', language: 'en', questions: [{ id: `b${i}`, text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] },
    }))));
  });
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Search quizzes' });
  await search.fill('bulk quiz 2');
  await expect(page.locator('.quiz-card')).toHaveCount(11);
  await expect(page.getByRole('status').filter({ hasText: 'Showing 11 of' })).toBeVisible();
  await search.fill('żółwie');
  await expect(page.locator('.quiz-card')).toHaveCount(1);
  await search.fill('zzzz');
  await expect(page.getByText('No quiz matches this search.')).toBeVisible();
  await search.fill('');
  await expect(page.locator('.quiz-card')).toHaveCount(30 + DEMO_QUIZZES.length);
});

test('Host lobby has copy and share link buttons and no manual room code', async ({ page }) => {
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    (window as unknown as { __shared: unknown[] }).__shared = shared;
    Object.defineProperty(navigator, 'share', { value: (data: unknown) => { shared.push(data); return Promise.resolve(); }, configurable: true });
  });
  await page.goto('./');
  await page.getByRole('button', { name: /Set up a Room/i }).first().click();
  await page.getByRole('button', { name: /Create Room/i }).first().click();
  await expect(page.getByRole('heading', { name: 'Bring your people in.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await expect(page.getByText('Secure room code')).toHaveCount(0);
  await page.getByRole('button', { name: 'Share link' }).click();
  const shared = await page.evaluate(() => (window as unknown as { __shared: { url: string }[] }).__shared);
  expect(shared[0].url).toContain('?join=');
});

test('importing the same quiz again numbers the title instead of adding an identical card', async ({ page }) => {
  const input = page.locator('input[type="file"][accept*=".json"]');
  const file = { name: 'twin.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ title: 'Twin quiz', language: 'en', questions: [{ id: 't1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] })) };
  await input.setInputFiles(file);
  await expect(page.locator('.quiz-card', { hasText: 'Twin quiz' })).toHaveCount(1);
  await expect(page.locator('.quiz-card.selected')).toContainText('Twin quiz'); // the imported quiz is the selected one
  await input.setInputFiles(file);
  await expect(page.locator('.quiz-card').filter({ has: page.getByText('Twin quiz (2)', { exact: true }) })).toHaveCount(1);
  await expect(page.locator('.quiz-card').filter({ has: page.getByText('Twin quiz', { exact: true }) })).toHaveCount(1);
});

test('remembers the selected quiz across a reload', async ({ page }) => {
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({ name: 'keep.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ title: 'Keep me', language: 'en', questions: [{ id: 'k1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] })) });
  await expect(page.locator('.quiz-card.selected')).toContainText('Keep me');
  await page.reload();
  await expect(page.locator('.quiz-card.selected')).toContainText('Keep me');
  await page.locator('.quiz-card').filter({ hasText: 'Koala quiz' }).locator('.quiz-select').click();
  await page.reload();
  await expect(page.locator('.quiz-card.selected')).toContainText('Koala quiz');
});

test('refuses a file over the import limit with a plain message', async ({ page }) => {
  const huge = join(tmpdir(), `tapquiz-huge-${process.pid}.json`);
  await truncate(huge, 201 * 1024 * 1024).catch(async () => { await writeFile(huge, ''); await truncate(huge, 201 * 1024 * 1024); }); // sparse file, no real 200 MB on disk
  try {
    await page.locator('input[type="file"][accept*=".json"]').setInputFiles(huge);
    await expect(page.locator('.toast-item')).toContainText('too large to import');
  } finally {
    await rm(huge, { force: true });
  }
});

test('very long unbroken titles and descriptions do not widen the library or the Practice start screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const long = (letter: string, length: number) => letter.repeat(length);
  const quiz = { title: long('W', 70), description: long('D', 180), language: 'en', questions: [{ id: 'l1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] };
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({ name: 'long.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await expect(page.locator('.quiz-card.selected')).toContainText(long('W', 70));
  const noHorizontalScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(await noHorizontalScroll()).toBe(true);
  await page.locator('.quiz-card.selected').getByRole('button', { name: /Practice solo/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(long('W', 70));
  expect(await noHorizontalScroll()).toBe(true);
});

test('a leftover search does not keep filtering after the search box is gone', async ({ page }) => {
  // The search box appears from seven quizzes on: the demos plus just enough of its own.
  await page.addInitScript((demos) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify(Array.from({ length: 7 - demos }, (_, i) => ({
      storageId: `few-${i}`, createdAt: 1000 + i, updatedAt: 1000 + i,
      quiz: { title: `Few quiz ${i}`, description: 'filler', language: 'en', questions: [{ id: `f${i}`, text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] },
    }))));
  }, DEMO_QUIZZES.length);
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Search quizzes' }).fill('Few quiz 2');
  await expect(page.locator('.quiz-card')).toHaveCount(1);
  await cardAction(page.locator('.quiz-card'), 'Delete');
  await page.getByRole('alertdialog').getByRole('button', { name: /^Delete/ }).click();
  await expect(page.getByRole('searchbox', { name: 'Search quizzes' })).toHaveCount(0);
  await expect(page.locator('.quiz-card')).toHaveCount(DEMO_QUIZZES.length + 2);
});

test('a partly valid file reports how many quizzes were skipped', async ({ page }) => {
  const good = { title: 'Good one', language: 'en', questions: [{ id: 'g', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] };
  const bad = { title: 'Bad one', language: 'en', questions: [{ id: 'b', kind: 'TRUE_FALSE', text: 'Question?', options: ['a', 'b', 'c'], correctOptionIndex: 0 }] };
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({ name: 'mixed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([good, bad, bad, bad])) });
  await expect(page.locator('.toast-item')).toContainText('1 quiz imported.');
  await expect(page.locator('.toast-item')).toContainText('exactly two answers');
  await expect(page.locator('.toast-item')).toContainText('Skipped 2 more.');
});

test('importing a quiz named like a built-in one numbers it in Polish too', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false })));
  await page.goto('/');
  const koala = await page.locator('.quiz-card').first().locator('strong').innerText();
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({ name: 'k.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ title: koala, language: 'pl', questions: [{ id: 'k', text: 'Pytanie?', options: ['a', 'b'], correctOptionIndex: 0 }] })) });
  await expect(page.locator('.quiz-card').filter({ has: page.getByText(`${koala} (2)`, { exact: true }) })).toHaveCount(1);
});
