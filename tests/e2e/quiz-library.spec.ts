import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
  });
  await page.goto('/');
});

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
  await page.getByRole('button', { name: 'Book' }).click();
  await page.getByRole('button', { name: 'Blue' }).click();
  await page.getByRole('button', { name: /Save quiz/ }).click();

  const updatedCard = page.locator('.quiz-card').filter({ hasText: 'Koala quiz' });
  await expect(updatedCard.locator('.quiz-art svg[data-icon="book"]')).toBeVisible();
  await expect(updatedCard.locator('.quiz-art[data-color="blue"]')).toBeVisible();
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
  const backButton = page.getByRole('button', { name: '← Back to library' });
  await expect(backButton).toBeVisible();
  await backButton.click();

  await expect(page.getByRole('button', { name: 'Set up a Room' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  expect(new URL(page.url()).hash).toBe('');
});

test('shows a localized PeerJS rate-limit timer and blocks Host and Player retries', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('tapquiz_peer_rate_limit_until_v1', String(Date.now() + 6_000));
  });
  await page.reload();

  const banner = page.locator('.peer-rate-limit-banner');
  await expect(banner).toContainText('Estimated retry time');
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await expect(page.getByRole('button', { name: /Create Room/ })).toBeDisabled();

  await page.goto('/?join=550e8400-e29b-41d4-a716-446655440000#key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.getByRole('button', { name: /Join Room/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Polski' }).click();
  await expect(banner).toContainText('Szacowany czas do ponownej próby');

  await expect(banner).toBeHidden({ timeout: 8_000 });
  await expect(page.getByRole('button', { name: /Dołącz do pokoju/ })).toBeEnabled();
});

test('offers a retry action when initial PeerJS signaling fails', async ({ page }) => {
  await page.route('https://0.peerjs.com/peerjs/id**', (route) => route.fulfill({
    status: 200,
    headers: { 'access-control-allow-origin': '*' },
    body: '',
  }));
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = class extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (String(url).startsWith('wss://0.peerjs.com')) {
          const error = new Error('Simulated PeerJS signaling failure.');
          Object.assign(error, { type: 'network' });
          throw error;
        }
        super(url, protocols);
      }
    };
  });
  await page.reload();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();

  await expect(page.getByRole('alert')).toContainText('Could not connect to the PeerJS signaling server');
  await page.getByRole('button', { name: 'Polski' }).click();
  await expect(page.getByRole('alert')).toContainText('Nie udało się połączyć z serwerem sygnalizacyjnym PeerJS');
  const retryButton = page.getByRole('button', { name: /Spróbuj ponownie uruchomić pokój/ });
  await expect(retryButton).toBeEnabled();
  await retryButton.click();
  await expect(page.getByRole('alert')).toContainText('Nie udało się połączyć z serwerem sygnalizacyjnym PeerJS');
  await expect(page.getByRole('button', { name: /Spróbuj ponownie uruchomić pokój/ })).toBeEnabled();
});

test('detects an HTTP 429 from PeerJS and disables retries until Retry-After', async ({ page }) => {
  let rateLimitChecks = 0;
  await page.route('https://0.peerjs.com/peerjs/id**', (route) => {
    rateLimitChecks += 1;
    return route.fulfill({
      status: 429,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Retry-After',
        'retry-after': '10',
      },
      body: '',
    });
  });
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = class extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (String(url).startsWith('wss://0.peerjs.com')) {
          const error = new Error('Simulated PeerJS rate limit.');
          throw error;
        }
        super(url, protocols);
      }
    };
  });
  await page.reload();
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.getByRole('button', { name: /Create Room/ }).click();

  const banner = page.locator('.peer-rate-limit-banner');
  await expect(banner).toContainText('Estimated retry time: 10 sec');
  await expect(page.locator('.setup-options .button-primary.button-wide')).toBeDisabled();
  expect(rateLimitChecks).toBe(1);
  await page.getByRole('button', { name: 'Polski' }).click();
  await expect(banner).toContainText('Szacowany czas do ponownej próby');
  await expect(banner).toContainText('10 sekund');
});

test('detects PeerJS rate limits while a Player is joining', async ({ page }) => {
  let rateLimitChecks = 0;
  await page.route('https://0.peerjs.com/peerjs/id**', (route) => {
    rateLimitChecks += 1;
    return route.fulfill({
      status: 429,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Retry-After',
        'retry-after': '15',
      },
      body: '',
    });
  });
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = class extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (String(url).startsWith('wss://0.peerjs.com')) {
          const error = new Error('Simulated PeerJS rate limit.');
          throw error;
        }
        super(url, protocols);
      }
    };
  });
  await page.goto('/?join=550e8400-e29b-41d4-a716-446655440000#key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  await page.locator('input[autocomplete="nickname"]').fill('Ada');
  await page.getByRole('button', { name: /Join Room/ }).click();

  const banner = page.locator('.peer-rate-limit-banner');
  await expect(banner).toContainText('Estimated retry time: 15 sec');
  await expect(page.getByRole('button', { name: /Join Room/ })).toBeDisabled();
  expect(rateLimitChecks).toBe(2);
});

test('checks PeerJS cooldown before retrying a timed-out Player handshake', async ({ page }) => {
  let idRequests = 0;
  await page.route('https://0.peerjs.com/peerjs/id**', (route) => {
    idRequests += 1;
    if (idRequests === 1) return route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*' },
      body: 'test-player-peer',
    });
    return route.fulfill({
      status: 429,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-expose-headers': 'Retry-After',
        'retry-after': '20',
      },
      body: '',
    });
  });
  page.routeWebSocket('wss://0.peerjs.com/peerjs?**', (socket) => {
    socket.send(JSON.stringify({ type: 'OPEN' }));
  });
  await page.goto('/?join=550e8400-e29b-41d4-a716-446655440000#key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA');
  await page.locator('input[autocomplete="nickname"]').fill('Ada');
  await page.getByRole('button', { name: /Join Room/ }).click();

  await expect(page.locator('.peer-rate-limit-banner')).toContainText('Estimated retry time: 20 sec', {
    timeout: 10_000,
  });
  await expect(page.getByRole('button', { name: /Join Room/ })).toBeDisabled();
  expect(idRequests).toBe(2);
});

test('preserves a saved Host room and retries transient PeerJS errors on resume', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  await page.evaluate((savedRoomId) => {
    localStorage.setItem('tapquiz_host_session_v1', JSON.stringify({
      roomId: savedRoomId,
      roomKey: 'A'.repeat(43),
      lastActiveTimestamp: Date.now(),
      snapshot: {
        phase: 'LOBBY',
        quiz: {
          id: 'saved-room-quiz',
          title: 'Saved Room Quiz',
          description: '',
          questions: [{
            id: 'saved-question',
            text: 'Which answer is saved?',
            options: ['First', 'Second'],
            correctOptionIndex: 0,
            timeLimit: 20,
            pointsWeight: 1,
          }],
        },
        questionIndex: 0,
        players: [],
        teams: [],
        teamMode: false,
        teamAssignment: 'AUTO',
        scoringMode: 'DYNAMIC',
        roundAnswers: 0,
      },
    }));
  }, roomId);
  await page.route('https://0.peerjs.com/peerjs/id**', (route) => route.fulfill({
    status: 200,
    headers: { 'access-control-allow-origin': '*' },
    body: '',
  }));
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = class extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (String(url).startsWith('wss://0.peerjs.com')) {
          const attempts = Number(sessionStorage.getItem('peerjs-test-attempts') ?? '0') + 1;
          sessionStorage.setItem('peerjs-test-attempts', String(attempts));
          const error = new Error('Simulated PeerJS signaling failure.');
          Object.assign(error, { type: 'network' });
          throw error;
        }
        super(url, protocols);
      }
    };
  });
  await page.reload();

  await expect(page.getByText('You have a Room in progress')).toBeVisible();
  await page.getByRole('button', { name: 'Set up a Room' }).click();
  await expect(page.locator('.resume-banner')).toContainText('Saved Room Quiz');
  const setupRoomActions = page.locator('.setup-room-actions');
  await expect(setupRoomActions.getByRole('button', { name: 'Resume Room' })).toBeEnabled();
  await expect(setupRoomActions.getByRole('button', { name: 'Close Room' })).toBeEnabled();
  await setupRoomActions.getByRole('button', { name: 'Resume Room' }).click();
  await expect(page.getByRole('alert')).toContainText('Could not connect to the PeerJS signaling server');
  await expect.poll(() => page.evaluate(() => Number(sessionStorage.getItem('peerjs-test-attempts')))).toBe(3);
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
  await page.getByLabel('Audio/video source').selectOption('upload');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'clip.mp3',
    mimeType: 'audio/mpeg',
    buffer: Buffer.from([0x49, 0x44, 0x33, 0x04, 0x00]),
  });
  await expect(page.getByText('Saved: clip.mp3')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz' }).click();

  const card = page.locator('.quiz-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await page.reload();
  const persistedCard = page.locator('.quiz-card').filter({ hasText: title });
  await expect(persistedCard).toBeVisible();

  const jsonDownloadPromise = page.waitForEvent('download');
  await persistedCard.getByRole('button', { name: `Export ${title}` }).click();
  const jsonDownload = await jsonDownloadPromise;
  expect(jsonDownload.suggestedFilename()).toMatch(/\.json$/);
  const jsonPath = testInfo.outputPath('portable-quiz.json');
  await jsonDownload.saveAs(jsonPath);
  const exportedQuiz = JSON.parse(await readFile(jsonPath, 'utf8'));
  expect(exportedQuiz.questions[0].audioSourceType).toBe('upload');
  expect(exportedQuiz.questions[0]).not.toHaveProperty('uploadedMediaId');

  const zipDownloadPromise = page.waitForEvent('download');
  await persistedCard.getByRole('button', { name: 'Export ZIP' }).click();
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
  expect(Array.from(archive['media/q1-clip.mp3'])).toEqual([0x49, 0x44, 0x33, 0x04, 0x00]);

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
    buffer: Buffer.from([0x49, 0x44, 0x33, 0x04, 0x01]),
  });
  await expect(page.locator('.inline-alert')).toHaveCount(0);
  await expect(page.getByText('Saved: q1-restored.mp3')).toBeVisible();
  await page.getByRole('button', { name: 'Save quiz' }).click();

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
  await expect(page.getByRole('status')).toContainText('correct answer');
  await expect(page.locator('.quiz-card').filter({ hasText: 'Invalid imported quiz' })).toHaveCount(0);
});

test('uses a secure invitation link without asking for the same code again', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  await page.goto(`/?join=${roomId}#key=${'A'.repeat(43)}`);

  await expect(page.locator('.player-shell .topbar')).toBeVisible();
  await expect(page.locator('.mobile-preferences')).toHaveCount(0);
  await expect(page.getByLabel('Room code or invitation link')).toHaveCount(0);
  await expect(page.getByText('Invitation link detected. You do not need to enter the security code separately.')).toBeVisible();

  await page.getByRole('button', { name: 'Enter a different Room code' }).click();
  await expect(page.getByLabel('Room code or invitation link')).toBeVisible();
});

test('defaults team rooms to player-selected teams', async ({ page }) => {
  await page.getByRole('button', { name: /Set up a Room/ }).click();
  await page.locator('.mode-option').nth(1).click();

  await expect(page.getByLabel('Team assignment')).toHaveValue('MANUAL');
  await expect(page.getByLabel('Team assignment')).toContainText('Players choose when joining');
});

test('rejects uploaded media larger than 10 MiB with a visible validation error', async ({ page }) => {
  await page.getByRole('button', { name: 'Create quiz' }).click();
  await page.getByLabel('Audio/video source').selectOption('upload');
  await page.locator('input[type="file"]').setInputFiles({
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
  await page.getByLabel('Audio/video source').selectOption('youtube');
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

test('joins through a pasted full secure Room code', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  const key = 'A'.repeat(43);
  await page.goto('/?join=550e8400-e29b-41d4-a716-446655440001');
  await page.getByLabel('Room code or invitation link').fill(`${roomId}.${key}`);
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();

  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(sessionStorage.getItem('tapquiz_player_session_v1') ?? 'null');
    return saved?.sessionKey ?? null;
  })).toBe(key);
  await expect.poll(() => page.evaluate(() => ({ search: location.search, hash: location.hash })))
    .toEqual({ search: '', hash: '' });
});

test('rejects the short display Room ID as a join code', async ({ page }) => {
  await page.getByRole('button', { name: 'Join with a room code' }).click();
  await page.getByLabel('Room code or invitation link').fill('550e8400');
  await page.getByLabel('Your name').fill('Alex');
  await page.getByRole('button', { name: 'Join Room' }).click();

  await expect(page.getByRole('alert')).toHaveText('That Room code or link is invalid. Ask the Host for a fresh one.');
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('deletes a saved quiz immediately and keeps it deleted after reload', async ({ page }) => {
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
  await persistedCard.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: title })).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.quiz-card').filter({ hasText: title })).toHaveCount(0);
});

test('migrates a valid legacy Host session and clears it after its 24-hour TTL', async ({ page }) => {
  const timestamp = Date.now();
  const legacySession = {
    roomId: '550e8400-e29b-41d4-a716-446655440000',
    roomKey: 'A'.repeat(43),
    lastActiveTimestamp: timestamp,
    snapshot: {
      phase: 'LOBBY',
      quiz: {
        id: 'legacy-session-quiz',
        title: 'Saved Room Quiz',
        description: '',
        questions: [{
          id: 'saved-question',
          text: 'Which answer is saved?',
          options: ['First', 'Second'],
          correctOptionIndex: 0,
          timeLimit: 20,
          pointsWeight: 1,
        }],
      },
      questionIndex: 0,
      players: [],
      teams: [],
      teamMode: false,
      teamAssignment: 'AUTO',
      scoringMode: 'DYNAMIC',
      roundAnswers: 0,
    },
  };
  await page.evaluate((session) => {
    localStorage.setItem('tapquiz_host_session_v1', JSON.stringify(session));
  }, legacySession);
  await page.reload();
  await expect(page.getByText('You have a Room in progress')).toBeVisible();
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem('tapquiz_host_session_v1') ?? 'null'));
  expect(migrated).toMatchObject({
    roomId: legacySession.roomId,
    hostState: { status: 'LOBBY', quizData: { title: 'Saved Room Quiz' } },
  });
  expect(migrated).not.toHaveProperty('snapshot');

  await page.evaluate((session) => {
    localStorage.setItem('tapquiz_host_session_v1', JSON.stringify({
      ...session,
      lastActiveTimestamp: Date.now() - 24 * 60 * 60 * 1000 - 1,
    }));
  }, legacySession);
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

test('requires explicit resume after refreshing a saved Player session', async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: '550e8400-e29b-41d4-a716-446655440000',
      token: 'saved-player-token',
      sessionKey: 'A'.repeat(43),
      nickname: 'Ada',
      pendingJoin: false,
    }));
  });
  await page.route('https://0.peerjs.com/peerjs/id**', (route) => route.fulfill({
    status: 200,
    headers: { 'access-control-allow-origin': '*' },
    body: '',
  }));
  await page.addInitScript(() => {
    const NativeWebSocket = window.WebSocket;
    window.WebSocket = class extends NativeWebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        if (String(url).startsWith('wss://0.peerjs.com')) {
          const error = new Error('Simulated PeerJS signaling failure.');
          Object.assign(error, { type: 'network' });
          throw error;
        }
        super(url, protocols);
      }
    };
  });
  await page.reload();
  await expect(page.getByText('Saved game')).toBeVisible();
  const resumeButton = page.getByRole('button', { name: 'Resume game' });
  await expect(resumeButton).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'Join the Room.' })).toBeVisible();
  await resumeButton.click();
  await expect(page.getByRole('button', { name: 'Reconnecting' })).toBeVisible();

  await page.getByRole('button', { name: 'Leave' }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('reports and clears a saved Player session when PeerJS says the Room is unavailable', async ({ page }) => {
  const roomId = '550e8400-e29b-41d4-a716-446655440000';
  let signalingConnections = 0;
  await page.evaluate((savedRoomId) => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: savedRoomId,
      token: 'saved-player-token',
      sessionKey: 'A'.repeat(43),
      nickname: 'Ada',
      pendingJoin: false,
    }));
  }, roomId);
  await page.route('https://0.peerjs.com/peerjs/id**', (route) =>
    route.fulfill({ status: 200, body: 'test-player-peer' }));
  page.routeWebSocket('wss://0.peerjs.com/peerjs?**', (socket) => {
    signalingConnections += 1;
    socket.send(JSON.stringify({ type: 'OPEN' }));
    setTimeout(() => socket.send(JSON.stringify({ type: 'EXPIRE', src: roomId })), 250);
  });
  await page.reload();

  await page.getByRole('button', { name: 'Resume game' }).click();
  await expect(page.getByRole('alert')).toHaveText('This Room is no longer available.');
  await expect(page.locator('.player-resume')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
  await page.waitForTimeout(1100);
  expect(signalingConnections).toBe(1);
  await expect(page.getByRole('alert')).toHaveText('This Room is no longer available.');
});

test('keeps explicit resume available when a saved session opens from a Room link', async ({ page }) => {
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
  await expect(page.locator('.player-resume').getByRole('button', { name: 'Resume game' })).toBeEnabled();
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
  await page.getByRole('button', { name: /Add question/ }).click();
  await page.getByRole('textbox', { name: 'Your question' }).nth(1).fill('Second question?');
  await page.getByRole('textbox', { name: 'Answer A' }).nth(1).fill('Yes');
  await page.getByRole('textbox', { name: 'Answer B' }).nth(1).fill('No');
  await page.locator('.question-editor').nth(1).locator('input[type="number"]').first().fill('500');
  await page.getByRole('button', { name: /Save quiz/ }).click();
  await expect(page.locator('.question-editor').nth(1).locator('.question-issues')).toBeVisible();
  await expect(page.locator('.question-editor').nth(0).locator('.question-issues')).toHaveCount(0);

  await page.getByRole('button', { name: 'Move question up 2' }).click();
  await expect(page.getByRole('textbox', { name: 'Your question' }).first()).toHaveValue('Second question?');
});

test('saves a new quiz and goes straight to Room setup', async ({ page }) => {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await expect(page.locator('.schema-status')).toContainText('issues');
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Quick Start');
  await page.getByRole('textbox', { name: 'Your question' }).fill('2 + 2?');
  await page.getByRole('textbox', { name: 'Answer A' }).fill('4');
  await page.getByRole('textbox', { name: 'Answer B' }).fill('5');
  await expect(page.locator('.schema-status')).toContainText('Quiz is valid');
  await page.getByRole('button', { name: /Save & use in Room/ }).click();
  await expect(page.locator('.setup-quiz-card')).toContainText('Quick Start');
});

test('asks before discarding unsaved editor changes', async ({ page }) => {
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.quiz-card').first()).toBeVisible();
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('textbox', { name: 'Quiz title' }).fill('Draft');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('textbox', { name: 'Quiz title' })).toHaveValue('Draft');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Draft' })).toHaveCount(0);
});

test('shows Polish demo quizzes when the interface is Polish', async ({ page }) => {
  await page.locator('.language-toggle').first().getByRole('button', { name: 'Polski' }).click();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Quiz o koalach' })).toBeVisible();
  await expect(page.locator('.quiz-card').filter({ hasText: 'Quiz o bobrach' })).toBeVisible();
});
