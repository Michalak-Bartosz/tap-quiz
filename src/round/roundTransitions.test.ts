import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { DEFAULT_ROOM_OPTIONS } from '../game/roomOptions';
import { clipEnded, clipStarted, openQuestion } from './roundTransitions';
import { resumeRound, secondsLeft } from './pauseRound';

const player = (id: string, extra: Partial<Player> = {}): Player =>
  ({ id, token: `t-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0, ...extra });

function room(question: Partial<Question> = {}, overrides: Partial<RoomSnapshot> = {}): RoomSnapshot {
  const first = { ...DEFAULT_DEMO_QUIZ.questions[0], timeLimit: 20, ...question };
  return {
    phase: 'LOBBY', quiz: { ...DEFAULT_DEMO_QUIZ, questions: [first, ...DEFAULT_DEMO_QUIZ.questions.slice(1)] }, questionIndex: 0,
    players: [player('ann', { lastAnswer: 2, lastCorrect: true, roundScore: 900 })],
    teams: [], teamMode: false, roundAnswers: 1, options: { ...DEFAULT_ROOM_OPTIONS, getReady: false }, ...overrides,
  };
}

describe('openQuestion', () => {
  it('opens a question without a clip with its clock running and the previous round cleared', () => {
    const next = openQuestion(room({}, { correctOptionIndex: 1, answers: { 't-ann': { selectedOption: 2, timestamp: 1, answeredDuringAudioClip: false } } }), 5000, false);
    expect(next).toMatchObject({ phase: 'QUESTION_ACTIVE', startTime: 5000, answerWindowStartTime: 5000, endsAt: 25_000, audioClipActive: false, clipPending: false, answers: {}, roundAnswers: 0 });
    expect(next.correctOptionIndex).toBeUndefined();
    expect(next.players[0]).toMatchObject({ lastAnswer: undefined, lastCorrect: undefined, roundScore: undefined });
  });

  it('starts the clock after the "get ready" countdown when the rules ask for it', () => {
    const next = openQuestion(room({}, { options: { ...DEFAULT_ROOM_OPTIONS, getReady: true } }), 5000, false);
    expect(next).toMatchObject({ startTime: 8000, answerWindowStartTime: 8000, endsAt: 28_000 });
  });

  it('waits for the clip: no clock and no deadline yet', () => {
    const next = openQuestion(room(), 5000, true);
    expect(next).toMatchObject({ phase: 'QUESTION_ACTIVE', startTime: 5000, clipPending: true });
    expect(next.answerWindowStartTime).toBeUndefined();
    expect(next.endsAt).toBeUndefined();
  });
});

describe('clip transitions', () => {
  const clipQuestion: Partial<Question> = { audioSourceType: 'url', audioUrl: 'https://example.com/a.mp3' };
  const pending = () => openQuestion(room(clipQuestion), 1000, true);

  it('ignore a clip that was not pending or playing', () => {
    expect(clipStarted(room(), 2000)).toBeNull();
    expect(clipEnded(room({}, { phase: 'ROUND_SUMMARY' }), 2000)).toBeNull();
    expect(clipEnded(openQuestion(room(), 1000, false), 2000)).toBeNull();
  });

  it('start the clip without touching the clock of a normal question, and open the window when it ends', () => {
    const playing = clipStarted(pending(), 2000, 8) as RoomSnapshot;
    expect(playing).toMatchObject({ audioClipActive: true, clipPending: false });
    expect(playing.endsAt).toBeUndefined();
    const ended = clipEnded(playing, 11_000) as RoomSnapshot;
    expect(ended).toMatchObject({ audioClipActive: false, clipPending: false, answerWindowStartTime: 11_000, endsAt: 31_000 });
  });

  it('a question answered from the start of the clip starts its clock and forecast with the clip', () => {
    const fromStart = openQuestion(room({ ...clipQuestion, answerFromClipStart: true }), 1000, true);
    const playing = clipStarted(fromStart, 2000, 8) as RoomSnapshot;
    expect(playing).toMatchObject({ audioClipActive: true, answerWindowStartTime: 2000, endsAt: 2000 + (8 + 20) * 1000 });
    const ended = clipEnded(playing, 9000) as RoomSnapshot;
    // the clock keeps running from the clip's start; only the end becomes real
    expect(ended).toMatchObject({ audioClipActive: false, answerWindowStartTime: 2000, endsAt: 29_000 });
  });

  it('counts a clip that ends during a pause from the moment of the pause', () => {
    const playing = { ...clipStarted(pending(), 2000, 8)!, pausedAt: 3000 };
    const ended = clipEnded(playing, 60_000)!;
    expect(secondsLeft(ended, 60_000)).toBe(20);
    expect(secondsLeft(resumeRound(ended, 90_000), 90_000)).toBe(20);
  });

  it('skipping a clip that never started opens the window right away', () => {
    const ended = clipEnded(pending(), 4000) as RoomSnapshot;
    expect(ended).toMatchObject({ clipPending: false, answerWindowStartTime: 4000, endsAt: 24_000 });
  });
});
