import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, getAnswerSubmissionRejection, hostStateSchema, normalizeYouTubeVideoId, youtubeLinkSource, persistedHostSessionSchema, quizPackageSchema, playerRoomSnapshotSchema, rankPlayers, rankTeams, removePlayerFromPodium, sanitizeNickname, selectMvp, scoreAnswer, speedBonusFor, toQuizPackage, validateQuiz } from './domain';
import { applyFinalPodiumToPlayerSnapshot, countRoundAnswers, countConnectedPlayers, removeRoomPlayer, roomSnapshotFromHostState, toPersistedHostState, toPlayerSnapshot } from './game/roomSnapshots';
import type { FinalPodium, Player, Quiz } from './domain';
import {
  decodeMessage,
  encodeMessage,
  envelopeSchema,
  generateRoomKey,
  importRoomKey,
  isValidRoomId,
  sendSecure,
  wireMessageSchema,
} from './net/transport';
import { copy, errorCopy, formatPlayerCount, formatQuestionCount, formatTeamCount, getBrowserLocale, localizeError, peerErrorCopy, translate } from './i18n';

describe('quiz rules', () => {
  it('accepts a valid quiz and rejects a correct answer outside its options', () => {
    expect(validateQuiz(DEFAULT_DEMO_QUIZ).quiz).toEqual(DEFAULT_DEMO_QUIZ);
    const invalid = {
      ...DEFAULT_DEMO_QUIZ,
      questions: [{ ...DEFAULT_DEMO_QUIZ.questions[0], correctOptionIndex: 4 }],
    };
    expect(validateQuiz(invalid).quiz).toBeUndefined();
  });

  it('validates and exports the selected quiz icon and color', () => {
    const customized: Quiz = { ...DEFAULT_DEMO_QUIZ, icon: 'book', color: 'violet' };
    expect(validateQuiz(customized).quiz).toMatchObject({ icon: 'book', color: 'violet' });
    expect(toQuizPackage(customized)).toMatchObject({ icon: 'book', color: 'violet' });
    expect(validateQuiz({ ...customized, color: 'ultraviolet' }).quiz).toBeUndefined();
  });

  it('awards more points for faster correct answers and none for wrong answers', () => {
    expect(scoreAnswer(true, 0, 20)).toBe(1000);
    expect(scoreAnswer(true, 10_000, 20)).toBe(750);
    expect(scoreAnswer(true, 30_000, 20)).toBe(500);
    expect(scoreAnswer(false, 0, 20)).toBe(0);
  });

  it('applies fixed and weighted dynamic scoring, including answers during media clips', () => {
    expect(scoreAnswer(true, 19_000, 20, 'FIXED', 1.5)).toBe(1500);
    expect(scoreAnswer(true, 0, 20, 'DYNAMIC', 0.5)).toBe(500);
    expect(scoreAnswer(true, 19_000, 20, 'DYNAMIC', 1, true)).toBe(1000);
    expect(scoreAnswer(false, 0, 20, 'FIXED', 2)).toBe(0);
  });

  it('accepts only current-round answers within the host-authoritative window', () => {
    const active = {
      phase: 'QUESTION_ACTIVE' as const,
      questionIndex: 2,
      submittedQuestionIndex: 2,
      selectedOption: 1,
      optionCount: 2,
      now: 20_000,
      endsAt: 20_000,
    };
    expect(getAnswerSubmissionRejection(active)).toBeNull();
    expect(getAnswerSubmissionRejection({ ...active, now: 20_001 })).toBe('answer-window-closed');
    expect(getAnswerSubmissionRejection({ ...active, submittedQuestionIndex: 1 })).toBe('stale-question');
    expect(getAnswerSubmissionRejection({ ...active, phase: 'ROUND_SUMMARY' })).toBe('inactive-round');
    expect(getAnswerSubmissionRejection({ ...active, selectedOption: 2 })).toBe('invalid-option');
    expect(getAnswerSubmissionRejection({ ...active, selectedOption: 1.5 })).toBe('invalid-option');
  });

  it('allows answers during an active clip before the answer timer starts', () => {
    const activeClip = {
      phase: 'QUESTION_ACTIVE' as const,
      questionIndex: 0,
      submittedQuestionIndex: 0,
      selectedOption: 0,
      optionCount: 2,
      now: 10_000,
      audioClipActive: true,
    };
    expect(getAnswerSubmissionRejection(activeClip)).toBeNull();
    expect(getAnswerSubmissionRejection({ ...activeClip, audioClipActive: false })).toBe('answer-window-closed');
  });

  it('validates canonical question constraints, defaults, and mutually exclusive clip bounds', () => {
    const packageData = {
      title: 'Schema test',
      questions: [{
        id: 'q1',
        text: 'Which answer is correct?',
        options: ['First', 'Second'],
        correctOptionIndex: 1,
        pointsWeight: 0.75,
        audioStartSec: 1.25,
        audioDurationSec: 2.5,
      }],
    };
    const parsed = quizPackageSchema.parse(packageData);
    expect(parsed.description).toBe('');
    expect(parsed.questions[0].timeLimit).toBe(20);
    expect(parsed.questions[0].pointsWeight).toBe(0.75);
    expect(quizPackageSchema.safeParse({
      ...packageData,
      questions: [{ ...packageData.questions[0], audioEndSec: 4 }],
    }).success).toBe(false);
    expect(quizPackageSchema.safeParse({
      ...packageData,
      questions: [{ ...packageData.questions[0], correctOptionIndex: 1.5 }],
    }).success).toBe(false);
    expect(quizPackageSchema.safeParse({
      ...packageData,
      questions: [{ ...packageData.questions[0], audioStartSec: 4, audioEndSec: 4 }],
    }).success).toBe(false);
  });

  it('normalizes YouTube URLs to valid video IDs and rejects malformed IDs', () => {
    const videoId = 'abcDEF123_-';
    expect(normalizeYouTubeVideoId(`https://www.youtube.com/watch?v=${videoId}&t=20`)).toBe(videoId);
    expect(normalizeYouTubeVideoId(`https://youtu.be/${videoId}`)).toBe(videoId);
    expect(normalizeYouTubeVideoId(`https://youtube.com/shorts/${videoId}`)).toBe(videoId);
    expect(normalizeYouTubeVideoId('https://www.youtube.com/watch?v=RB1tu5nGkkIi')).toBeNull();
    expect(normalizeYouTubeVideoId('https://youtube.com.evil.example/watch?v=abcDEF123_-')).toBeNull();

    const packageData = {
      title: 'YouTube URL test',
      questions: [{
        id: 'youtube-question',
        text: 'Which clip is this?',
        options: ['First', 'Second'],
        correctOptionIndex: 0,
        audioSourceType: 'youtube',
        youtubeVideoId: `https://youtu.be/${videoId}`,
      }],
    };
    expect(quizPackageSchema.parse(packageData).questions[0].youtubeVideoId).toBe(videoId);
    expect(quizPackageSchema.safeParse({
      ...packageData,
      questions: [{ ...packageData.questions[0], youtubeVideoId: 'RB1tu5nGkkIi' }],
    }).success).toBe(false);
  });

  it('accepts 2 MiB embedded images and rejects embedded media over the limit', () => {
    const baseQuestion = {
      id: 'q1',
      text: 'Which answer is correct?',
      options: ['First', 'Second'],
      correctOptionIndex: 0,
    };
    const atLimit = `data:image/png;base64,${'A'.repeat(2_796_203)}=`;
    const overLimit = `data:image/png;base64,${'A'.repeat(2_796_204)}`;
    expect(quizPackageSchema.safeParse({
      title: 'Image limit',
      questions: [{ ...baseQuestion, imageUrl: atLimit }],
    }).success).toBe(true);
    expect(quizPackageSchema.safeParse({
      title: 'Image limit',
      questions: [{ ...baseQuestion, imageUrl: overLimit }],
    }).success).toBe(false);
  });

  it('uses competition ranks for tied players and teams', () => {
    const players = [
      { id: 'a', token: 'a', nickname: 'Zed', score: 100, connected: true, correctAnswers: 1, reactionMs: 200 },
      { id: 'b', token: 'b', nickname: 'Amy', score: 100, connected: true, correctAnswers: 1, reactionMs: 100 },
      { id: 'c', token: 'c', nickname: 'Lee', score: 50, connected: true, correctAnswers: 0, reactionMs: 0 },
    ];
    expect(rankPlayers(players).map(({ nickname, rank }) => [nickname, rank])).toEqual([
      ['Amy', 1], ['Zed', 1], ['Lee', 3],
    ]);
    expect(rankTeams([
      { id: 'red', name: 'Red', color: '#f00' },
      { id: 'blue', name: 'Blue', color: '#00f' },
      { id: 'green', name: 'Green', color: '#0f0' },
      { id: 'empty', name: 'Empty', color: '#000' },
    ], players.map((player, index) => ({
      ...player,
      teamId: ['red', 'blue', 'green'][index],
      teamPoints: player.score,
    }))).map(({ rank }) => rank)).toEqual([1, 1, 3, 4]);
  });

  it('breaks score ties by average time per correct answer, not by total time or name', () => {
    const base = { token: 't', connected: true, score: 300 };
    const players = [
      // Slow on average (900 ms) though total time is the smallest.
      { ...base, id: 'a', nickname: 'Amy', correctAnswers: 1, reactionMs: 900 },
      // Fast on average (400 ms) with a bigger total.
      { ...base, id: 'b', nickname: 'Zed', correctAnswers: 3, reactionMs: 1200 },
      // No correct answers sorts after anyone who has one.
      { ...base, id: 'c', nickname: 'Bob', correctAnswers: 0, reactionMs: 0 },
      // Same average as Zed: shares the rank, alphabetical order inside it.
      { ...base, id: 'd', nickname: 'Cleo', correctAnswers: 2, reactionMs: 800 },
    ];
    expect(rankPlayers(players).map(({ nickname, rank }) => [nickname, rank])).toEqual([
      ['Cleo', 1], ['Zed', 1], ['Amy', 1], ['Bob', 1],
    ]);
    expect(selectMvp(players)?.nickname).toBe('Cleo');
    expect(selectMvp(players.filter((player) => player.id !== 'd'))?.nickname).toBe('Zed');
  });

  it('counts valid answers from disconnected players until they leave or are kicked', () => {
    const players = [
      { id: 'a', token: 'token-a', nickname: 'Ada', score: 0, connected: false, correctAnswers: 0, reactionMs: 0 },
      { id: 'b', token: 'token-b', nickname: 'Bea', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 },
    ];
    const answers = {
      'token-a': { selectedOption: 0, timestamp: 100, answeredDuringAudioClip: false },
    };
    expect(countRoundAnswers(players, answers)).toBe(1);
    expect(countRoundAnswers(players, {})).toBe(0);
  });

  it('counts only connected players in the room roster', () => {
    expect(countConnectedPlayers([
      { connected: true },
      { connected: false },
      { connected: true },
    ])).toBe(2);
    expect(countConnectedPlayers([])).toBe(0);
  });

  it('selects a team MVP by score, correct-answer reaction time, then normalized nickname', () => {
    const players = [
      { id: 'slow', token: 'slow', nickname: 'Ada', score: 100, connected: true, correctAnswers: 1, reactionMs: 200 },
      { id: 'fast-z', token: 'fast-z', nickname: 'Zed', score: 100, connected: true, correctAnswers: 1, reactionMs: 100 },
      { id: 'fast-a', token: 'fast-a', nickname: 'amy', score: 100, connected: true, correctAnswers: 1, reactionMs: 100 },
      { id: 'zero', token: 'zero', nickname: 'Bea', score: 0, connected: true, correctAnswers: 0, reactionMs: 0 },
    ];
    expect(selectMvp(players)?.id).toBe('fast-a');
    expect(selectMvp(players.map((player) => ({ ...player, score: 0 })))).toBeNull();
  });

  it('ships only player-safe question and player data in snapshots', () => {
    const quiz = { ...DEFAULT_DEMO_QUIZ, questions: [DEFAULT_DEMO_QUIZ.questions[0]] };
    const snapshot = {
      phase: 'QUESTION_ACTIVE' as const,
      quiz,
      questionIndex: 0,
      players: [{
        id: 'player-id',
        token: 'private-token',
        nickname: 'Player',
        score: 0,
        connected: true,
        correctAnswers: 0,
        reactionMs: 0,
        teamId: 'team-1',
      }],
      teams: [
        { id: 'team-1', name: 'Jade', color: '#005445' },
        { id: 'team-2', name: 'Coral', color: '#d84d37' },
      ],
      teamMode: true,
      roundAnswers: 0,
      startTime: 1_000,
      answerWindowStartTime: 1_000,
      endsAt: 21_000,
    };
    const publicSnapshot = toPlayerSnapshot(snapshot, 'private-token');
    expect(publicSnapshot).not.toBeNull();
    const wireJson = JSON.stringify(publicSnapshot);
    expect(wireJson).not.toContain('correctOptionIndex');
    expect(wireJson).not.toContain('audioUrl');
    expect(wireJson).not.toContain('uploadedMediaId');
    expect(wireJson).not.toContain('private-token');
    expect(publicSnapshot?.players[0].teamId).toBe('team-1');
    expect(publicSnapshot?.quiz.questions[0].text).toBe(quiz.questions[0].text);
    expect(publicSnapshot?.uiPhase).toBe('ANSWERING');
    expect(publicSnapshot?.teamInfo).toMatchObject({
      teamId: 'team-1',
      teamName: 'Jade',
      teamScore: 0,
      teamRank: 1,
    });
    expect(publicSnapshot?.currentQuestion).toMatchObject({
      questionIndex: 0,
      startTime: 1_000,
      timeLimit: quiz.questions[0].timeLimit,
      optionsCount: quiz.questions[0].options.length,
      answerWindowStartTime: 1_000,
    });
    expect(playerRoomSnapshotSchema.safeParse(publicSnapshot).success).toBe(true);
  });

  it('preserves final podium phase and the last round result in player snapshots', () => {
    const quiz = { ...DEFAULT_DEMO_QUIZ, questions: [DEFAULT_DEMO_QUIZ.questions[0]] };
    const player = {
      id: 'player-id',
      token: 'private-token',
      nickname: 'Player',
      score: 100,
      connected: true,
      correctAnswers: 1,
      reactionMs: 200,
      teamId: 'team-1',
      lastCorrect: true,
      roundScore: 100,
    };
    const snapshot = toPlayerSnapshot({
      phase: 'FINAL_PODIUM',
      quiz,
      questionIndex: 0,
      players: [player],
      teams: [{ id: 'team-1', name: 'Jade', color: '#005445' }],
      teamMode: true,
      roundAnswers: 1,
      correctOptionIndex: 1,
    }, player.token);
    expect(snapshot?.phase).toBe('FINAL_PODIUM');
    expect(snapshot?.uiPhase).toBe('FINAL_PODIUM');
    expect(snapshot?.lastCorrectOption).toBe(1);
    expect(snapshot?.lastRoundResult).toMatchObject({
      isCorrect: true,
      currentScore: 100,
      currentRank: 1,
      totalQuestions: 1,
    });
    expect(playerRoomSnapshotSchema.safeParse(snapshot).success).toBe(true);

    const updatedSnapshot = applyFinalPodiumToPlayerSnapshot(snapshot!, {
      finalStandings: [{
        playerId: player.id,
        nickname: player.nickname,
        score: 100,
        rank: 1,
        correctAnswersCount: 1,
        totalQuestions: 1,
      }],
      mvp: null,
    });
    expect(updatedSnapshot.self).toMatchObject({
      lastCorrect: true,
      roundScore: 100,
      score: 100,
    });
    expect(updatedSnapshot.lastRoundResult?.scoreGained).toBe(100);
    expect(playerRoomSnapshotSchema.safeParse(updatedSnapshot).success).toBe(true);
  });

  it('keeps final standings when a player leaves, but releases players before final podium', () => {
    const player = {
      id: 'player-id',
      token: 'player-token',
      nickname: 'Player',
      score: 100,
      rank: 1,
      connected: true,
      correctAnswers: 1,
      reactionMs: 200,
      roundScore: 100,
      lastCorrect: true,
    };
    const snapshot = {
      phase: 'ROUND_SUMMARY' as const,
      quiz: DEFAULT_DEMO_QUIZ,
      questionIndex: DEFAULT_DEMO_QUIZ.questions.length - 1,
      players: [player],
      teams: [],
      teamMode: false,
      roundAnswers: 1,
      answers: {
        [player.token]: { selectedOption: 0, timestamp: 1_000, answeredDuringAudioClip: false },
      },
      finalPodium: {
        finalStandings: [{
          playerId: player.id,
          nickname: player.nickname,
          score: player.score,
          rank: player.rank,
          correctAnswersCount: player.correctAnswers,
          totalQuestions: DEFAULT_DEMO_QUIZ.questions.length,
        }],
        mvp: null,
      },
    };
    const afterFinalLeave = removeRoomPlayer(snapshot, player.id);
    expect(afterFinalLeave.players).toMatchObject([{ id: player.id, score: 100, connected: false }]);
    expect(afterFinalLeave.finalPodium).toEqual(snapshot.finalPodium);
    expect(afterFinalLeave.roundAnswers).toBe(1);

    const beforeFinal = removeRoomPlayer({ ...snapshot, finalPodium: undefined }, player.id);
    expect(beforeFinal.players).toHaveLength(0);
    expect(beforeFinal.answers).not.toHaveProperty(player.token);
  });

  it('round-trips authoritative RoomSnapshot data through the canonical HostState', () => {
    const token = 'session-token';
    const snapshot = {
      phase: 'QUESTION_ACTIVE' as const,
      quiz: DEFAULT_DEMO_QUIZ,
      questionIndex: 0,
      players: [{
        id: 'player-id',
        token,
        nickname: 'Player',
        score: 100,
        connected: true,
        correctAnswers: 1,
        reactionMs: 200,
        teamId: 'team-1',
      }],
      teams: [
        { id: 'team-1', name: 'Jade', color: '#005445' },
        { id: 'team-2', name: 'Coral', color: '#d84d37' },
      ],
      teamMode: true,
      teamAssignment: 'MANUAL' as const,
      scoringMode: 'DYNAMIC' as const,
      startTime: 1_000,
      answerWindowStartTime: 1_000,
      endsAt: 21_000,
      roundAnswers: 1,
      answers: {
        [token]: { selectedOption: 1, timestamp: 5_000, answeredDuringAudioClip: false },
      },
    };
    const persistedSession = {
      roomId: '550e8400-e29b-41d4-a716-446655440000',
      roomKey: 'room-key',
      ...toPersistedHostState(snapshot, 10_000),
    };
    expect(persistedHostSessionSchema.safeParse(persistedSession).success).toBe(true);
    expect(persistedSession.hostState).toMatchObject({
      status: 'QUESTION_ACTIVE',
      roomConfig: { gameMode: 'TEAMS', teamAssignment: 'MANUAL' },
      currentQuestionTiming: {
        startTime: 1_000,
        answerWindowStartTime: 1_000,
        timeLimit: DEFAULT_DEMO_QUIZ.questions[0].timeLimit,
      },
    });
    expect(hostStateSchema.safeParse({
      ...persistedSession.hostState,
      currentQuestionTiming: null,
    }).success).toBe(false);
    const restored = roomSnapshotFromHostState(persistedSession);
    expect(restored).toMatchObject({
      phase: 'QUESTION_ACTIVE',
      questionIndex: 0,
      endsAt: 21_000,
      teamMode: true,
      teamAssignment: 'MANUAL',
      answers: {
        [token]: { selectedOption: 1, timestamp: 5_000, answeredDuringAudioClip: false },
      },
    });
  });

  it('restores the end of the window of a question answered from the start of the clip', () => {
    const snapshot = {
      phase: 'QUESTION_ACTIVE' as const,
      quiz: DEFAULT_DEMO_QUIZ,
      questionIndex: 0,
      players: [],
      teams: [],
      teamMode: false,
      teamAssignment: 'AUTO' as const,
      scoringMode: 'DYNAMIC' as const,
      startTime: 1_000,
      // The clock started with a 30 s clip at 2 s and ends 30 s of clip + the time limit later.
      answerWindowStartTime: 2_000,
      endsAt: 2_000 + 30_000 + DEFAULT_DEMO_QUIZ.questions[0].timeLimit * 1000,
      roundAnswers: 0,
    };
    const persisted = { roomId: '550e8400-e29b-41d4-a716-446655440000', roomKey: 'k', ...toPersistedHostState(snapshot, 10_000) };
    expect(roomSnapshotFromHostState(JSON.parse(JSON.stringify(persisted)))?.endsAt).toBe(snapshot.endsAt);
  });

  it('provides persistent English and Polish UI copy', () => {
    expect(copy('en', 'resumeGame')).toBe('Resume game');
    expect(copy('pl', 'resumeGame')).toBe('Wznów grę');
    expect(copy('en', 'kickPlayer')).toBe('Remove player');
    expect(copy('pl', 'kickPlayer')).toBe('Usuń gracza');
    expect(peerErrorCopy('pl', 'network')).toContain('Nie udało się połączyć');
    expect(peerErrorCopy('en', 'network')).not.toBe(peerErrorCopy('en', 'unknown-peer-error'));
    expect(peerErrorCopy('pl', 'unknown-peer-error')).toContain('Wystąpił błąd połączenia');
    expect(localizeError('pl', { kind: 'copy', key: 'resumeGame' })).toBe('Wznów grę');
    expect(localizeError('en', { kind: 'retry', delayMs: 1_000 })).toContain('Retrying in 1 second');
    expect(getBrowserLocale('pl-PL')).toBe('pl');
    expect(getBrowserLocale('en-US')).toBe('en');
    expect(errorCopy('pl', 'NICK_DUPLICATE')).toContain('zajęte');
    expect(formatQuestionCount(1, 'pl')).toBe('1 pytanie');
    expect(formatQuestionCount(5, 'pl')).toBe('5 pytań');
    expect(formatPlayerCount(2, 'en')).toBe('2 players');
    expect(formatTeamCount(3, 'pl')).toBe('3 drużyny');
    expect(translate('pl', 'movePlayerToTeam', { name: 'Ada' })).toBe('Przenieś Ada do drużyny');
    expect(translate('en', 'answeredProgress', { answered: 1, total: 2 }))
      .toBe('Answered: 1 / 2');
  });

  it('normalizes names and strips markup/control characters', () => {
    expect(sanitizeNickname('  <b>Jo</b>\n   Lee\u0000 ')).toBe('Jo Lee');
    expect(sanitizeNickname(' x ')).toBe('x');
    expect(sanitizeNickname('a'.repeat(21))).toHaveLength(21);
  });

  it('removes invisible characters so names cannot be blank or impersonate another Player', () => {
    expect(sanitizeNickname('Ada\u200b')).toBe('Ada');
    expect(sanitizeNickname('\u200b\u200b\u3164\u2800')).toBe('');
    expect(sanitizeNickname('A\u202ebc')).toBe('Abc');
    expect(sanitizeNickname('e\u0301')).toBe('\u00e9');
    expect(sanitizeNickname('\u2764\ufe0f Ola')).toBe('\u2764\ufe0f Ola');
  });

  it('never scores NaN, even with a broken clock or time limit', () => {
    expect(scoreAnswer(true, Number.NaN, 20)).toBe(500);
    expect(scoreAnswer(true, 1000, 0)).toBe(500);
    expect(scoreAnswer(true, -5000, 20)).toBe(1000);
    expect(scoreAnswer(true, Number.POSITIVE_INFINITY, 20, 'DYNAMIC', 2)).toBe(1000);
  });

  it('accepts only version-4 room UUIDs', () => {
    expect(isValidRoomId('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(isValidRoomId('not-a-room')).toBe(false);
    expect(isValidRoomId('550e8400-e29b-11d4-a716-446655440000')).toBe(false);
  });

  it('encrypts, compresses, and restores room messages', async () => {
    const key = await importRoomKey(await generateRoomKey());
    const message = { type: 'SUBMIT_ANSWER', questionIndex: 0, selectedOption: 2, clientTimestamp: 123, note: '🌿'.repeat(100) };
    const envelope = await encodeMessage(message, key, 'player-peer');
    expect(envelope.compressed).toBe(true);
    expect(envelope.type).toBe('SUBMIT_ANSWER');
    expect(envelope.senderId).toBe('player-peer');
    expect(Number.isFinite(envelope.timestamp)).toBe(true);
    expect(envelope.payload).not.toContain('SUBMIT_ANSWER');
    await expect(decodeMessage(envelope, key, 'player-peer')).resolves.toEqual(message);
    await expect(decodeMessage(envelope, key, 'other-peer')).rejects.toThrow('sender');
    await expect(decodeMessage({ ...envelope, iv: 'not-base64' }, key)).rejects.toThrow('Malformed Base64');
    await expect(decodeMessage({ ...envelope, type: 'TIME_UP' }, key)).rejects.toThrow();
    await expect(decodeMessage(envelope, await importRoomKey(await generateRoomKey()))).rejects.toThrow();
    expect(envelopeSchema.safeParse(envelope).success).toBe(true);
    expect(wireMessageSchema.safeParse(message).success).toBe(true);
    expect(wireMessageSchema.safeParse({ ...message, selectedOption: 2.5 }).success).toBe(false);
  });

  it('sends encrypted room messages in enqueue order', async () => {
    const key = await importRoomKey(await generateRoomKey());
    const sent: unknown[] = [];
    const connection = {
      get open() { return true; },
      send: (envelope: unknown) => { sent.push(envelope); },
    };
    await Promise.all([
      sendSecure(connection, { type: 'TIME_UP', correctOption: 1 }, key, 'host-peer'),
      sendSecure(connection, {
        type: 'SCORE_UPDATE',
        phase: 'ROUND_SUMMARY',
        currentScore: 100,
        rank: 1,
        isCorrect: true,
        scoreGained: 100,
        correctAnswersCount: 1,
        totalQuestions: 5,
      }, key, 'host-peer'),
    ]);
    const decoded = await Promise.all(sent.map((envelope) => decodeMessage<{ type: string }>(envelope, key, 'host-peer')));
    expect(decoded.map(({ type }) => type)).toEqual(['TIME_UP', 'SCORE_UPDATE']);
  });

  it('rejects malformed session keys', async () => {
    await expect(importRoomKey('not+base64')).rejects.toThrow('Invalid session key');
    await expect(importRoomKey('AQ')).rejects.toThrow('Invalid session key');
    await expect(importRoomKey(`${'A'.repeat(42)}B`)).rejects.toThrow('Invalid session key');
  });
});

describe('removePlayerFromPodium', () => {
  const player = (id: string, score: number, teamId: string): Player =>
    ({ id, token: `t-${id}`, nickname: id, score, teamPoints: score / 2, connected: true, teamId, correctAnswers: 1, reactionMs: 10 });
  const teams = [{ id: 'a', name: 'A', color: '#111' }, { id: 'b', name: 'B', color: '#222' }];
  it('drops the Player, re-ranks, and recomputes team standings and MVP', () => {
    const all = [player('x', 900, 'a'), player('y', 500, 'b'), player('z', 500, 'b')];
    const podium: FinalPodium = {
      finalStandings: [
        { playerId: 'x', nickname: 'x', score: 900, rank: 1, correctAnswersCount: 1, totalQuestions: 1, teamId: 'a' },
        { playerId: 'y', nickname: 'y', score: 500, rank: 2, correctAnswersCount: 1, totalQuestions: 1, teamId: 'b' },
        { playerId: 'z', nickname: 'z', score: 500, rank: 2, correctAnswersCount: 1, totalQuestions: 1, teamId: 'b' },
      ],
      teamStandings: rankTeams(teams, all),
      mvp: { playerId: 'x', nickname: 'x' },
    };
    const next = removePlayerFromPodium(podium, 'x', all.slice(1), teams);
    expect(next.finalStandings.map((standing) => [standing.playerId, standing.rank])).toEqual([['y', 1], ['z', 1]]);
    expect(next.teamStandings?.[0]).toMatchObject({ totalScore: 1000, score: 500, rank: 1 });
    expect(next.teamStandings?.[1]).toMatchObject({ totalScore: 0, membersCount: 0 });
    expect(next.mvp).toEqual({ playerId: 'y', nickname: 'y' });
    expect(removePlayerFromPodium(podium, 'nobody', all, teams)).toBe(podium);
  });
  it('keeps the places lives decided, not only the points', () => {
    const all = [{ ...player('x', 900, 'a'), lives: 3 }, { ...player('y', 500, 'a'), lives: 2 }, { ...player('z', 500, 'b'), lives: 0 }];
    const podium: FinalPodium = {
      finalStandings: all.map((person, index) => (
        { playerId: person.id, nickname: person.id, score: person.score, rank: index + 1, correctAnswersCount: 1, totalQuestions: 1 })),
      mvp: null,
    };
    const next = removePlayerFromPodium(podium, 'x', all.slice(1), teams);
    expect(next.finalStandings.map((standing) => [standing.playerId, standing.rank])).toEqual([['y', 1], ['z', 2]]);
  });
});

describe('speedBonusFor', () => {
  it('is the part of the score above the guaranteed base', () => {
    expect(speedBonusFor(1000, 'DYNAMIC')).toBe(500);
    expect(speedBonusFor(750, 'DYNAMIC')).toBe(250);
    expect(speedBonusFor(500, 'DYNAMIC')).toBe(0);
    expect(speedBonusFor(2000, 'DYNAMIC', 2)).toBe(1000);
  });
  it('is zero for fixed scoring and wrong answers', () => {
    expect(speedBonusFor(1000, 'FIXED')).toBe(0);
    expect(speedBonusFor(0, 'DYNAMIC')).toBe(0);
  });
});

import { collectQuizIssues } from './domain';
describe('collectQuizIssues', () => {
  it('maps issues to question indexes', () => {
    const issues = collectQuizIssues({ title: 'T', description: '', questions: [{ text: '', options: ['a'], correctOptionIndex: 0 }] });
    expect(issues.some((issue) => issue.questionIndex === 0)).toBe(true);
    const codes = issues.filter((issue) => issue.questionIndex === 0).map((issue) => issue.code);
    expect(codes).toContain('questionText');
    expect(new Set(codes).size).toBe(codes.length);
  });
});

describe('empty media data URLs', () => {
  it('rejects an image Data URL without payload', () => {
    const quiz = { title: 'T', questions: [{ id: 'a', text: 'abc', options: ['a', 'b'], correctOptionIndex: 0, imageUrl: 'data:image/png;base64,' }] };
    expect(validateQuiz(quiz).quiz).toBeUndefined();
  });
});

describe('embedded picture validation is remembered per picture', () => {
  const quizWith = (imageUrl: string) => ({ title: 'T', questions: [{ id: 'a', text: 'abc', options: ['a', 'b'], correctOptionIndex: 0, imageUrl }] });
  it('gives the same verdict every time and keeps telling valid from invalid pictures apart', () => {
    const base64 = (bytes: number) => btoa('A'.repeat(bytes));
    const good = `data:image/png;base64,${base64(30000)}`;
    const wrongType = `data:text/html;base64,${base64(30)}`;
    const tooBig = `data:image/png;base64,${base64(3 * 1024 * 1024)}`;
    for (let round = 0; round < 3; round += 1) {
      expect(validateQuiz(quizWith(good)).quiz).toBeDefined();
      expect(validateQuiz(quizWith(wrongType)).quiz).toBeUndefined();
      expect(validateQuiz(quizWith(tooBig)).quiz).toBeUndefined();
    }
  });
});

describe('quiz issue codes name the real problem', () => {
  const issueFor = (question: Record<string, unknown>) => collectQuizIssues({ title: 'T', questions: [{ id: 'a', text: 'abc', options: ['a', 'b'], correctOptionIndex: 0, ...question }] }).map((issue) => issue.code);
  it('tells apart the shapes that used to share one generic message', () => {
    expect(issueFor({ kind: 'TRUE_FALSE', options: ['a', 'b', 'c'] })).toEqual(['trueFalseCount']);
    expect(issueFor({ kind: 'ORDERING', options: ['a'] })).toContain('orderingCount');
    expect(issueFor({ kind: 'SLIDER', options: ['a'], slider: { min: 0, max: 10, step: 1, correct: 5 } })).toEqual(['noOptions']);
    expect(issueFor({ kind: 'ORDERING', correctOptionIndex: 1 })).toEqual(['correctIndexZero']);
    expect(issueFor({ slider: { min: 0, max: 10, step: 1, correct: 5 } })).toEqual(['strayField']);
    expect(issueFor({ acceptedAnswers: ['x'] })).toEqual(['strayField']);
    expect(issueFor({ kind: 'SLIDER', options: [], slider: { min: 0, max: 100, step: 5, correct: 42 } })).toEqual(['sliderCorrect']);
    expect(issueFor({ kind: 'SLIDER', options: [], slider: { min: 0, max: 100, step: 5, correct: 40, tolerance: 500 } })).toEqual(['sliderTolerance']);
  });
});

describe('YouTube clip mode', () => {
  const question = { id: 'q', kind: 'CHOICE', text: 'Which song?', options: ['a', 'b'], correctOptionIndex: 0, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0 };
  const quiz = (extra: Record<string, unknown>) => ({ title: 'Quiz', language: 'en', questions: [{ ...question, ...extra }] });

  it('recognises the service behind a link', () => {
    expect(youtubeLinkSource('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=x')).toBe('music');
    expect(youtubeLinkSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('youtube');
    expect(youtubeLinkSource('dQw4w9WgXcQ')).toBe('youtube');
    expect(youtubeLinkSource('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });

  it('accepts the three modes and rejects anything else', () => {
    for (const youtubeMode of ['both', 'audio', 'video']) expect(validateQuiz(quiz({ youtubeMode })).quiz).toBeDefined();
    expect(validateQuiz(quiz({})).quiz).toBeDefined();
    expect(validateQuiz(quiz({ youtubeMode: 'silent' })).quiz).toBeUndefined();
  });

  it('accepts the answer-from-clip-start flag and rejects a non-boolean', () => {
    expect(validateQuiz(quiz({ answerFromClipStart: true })).quiz?.questions[0].answerFromClipStart).toBe(true);
    expect(validateQuiz(quiz({})).quiz?.questions[0].answerFromClipStart).toBeUndefined();
    expect(validateQuiz(quiz({ answerFromClipStart: 'yes' })).quiz).toBeUndefined();
  });
});

describe('image alt text and focus point', () => {
  const base = { title: 'Quiz', language: 'en', questions: [{ id: 'q1', kind: 'CHOICE', text: 'What is it?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, imageUrl: 'https://example.com/a.png' }] };
  const withImage = (extra: Record<string, unknown>) => validateQuiz({ ...base, questions: [{ ...base.questions[0], ...extra }] });
  it('keeps a valid description and focus point', () => {
    const quiz = withImage({ imageAlt: ' A red barn ', imageFocus: { x: 0.25, y: 1 } }).quiz;
    expect(quiz?.questions[0]).toMatchObject({ imageAlt: 'A red barn', imageFocus: { x: 0.25, y: 1 } });
  });
  it('treats an empty description as none and rejects out-of-range input', () => {
    expect(withImage({ imageAlt: '' }).quiz?.questions[0].imageAlt).toBeUndefined();
    expect(withImage({ imageAlt: 'x'.repeat(201) }).quiz).toBeUndefined();
    expect(withImage({ imageFocus: { x: 1.2, y: 0.5 } }).quiz).toBeUndefined();
    expect(withImage({ imageFocus: { x: 0.5 } }).quiz).toBeUndefined();
  });
});

describe('imageZoom', () => {
  const zoomQuiz = (imageZoom: unknown) => validateQuiz({ title: 'Z', questions: [{ id: 'q', text: 'What?', options: ['a', 'b'], correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, imageUrl: 'https://example.com/a.png', imageZoom }] });
  it('accepts 1 to 6 and rejects the rest', () => {
    expect(zoomQuiz(2.5).quiz?.questions[0].imageZoom).toBe(2.5);
    expect(zoomQuiz(6.5).quiz).toBeUndefined();
    expect(zoomQuiz(0.5).quiz).toBeUndefined();
  });
});
