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

test('automatically reconnects a saved Player session from the clean URL', async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem('tapquiz_player_session_v1', JSON.stringify({
      roomId: '550e8400-e29b-41d4-a716-446655440000',
      token: 'saved-player-token',
      sessionKey: 'A'.repeat(43),
      nickname: 'Ada',
      pendingJoin: false,
    }));
  });
  await page.reload();
  await expect(page.getByText('Saved game')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reconnecting' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Join the Room.' })).toBeVisible();

  await page.getByRole('button', { name: 'Leave' }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('tapquiz_player_session_v1'))).toBeNull();
});

test('keeps saved-session recovery visible when a Room link starts reconnecting automatically', async ({ page }) => {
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
  await expect(page.locator('.player-resume').getByRole('button').first()).toBeVisible();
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
