import { describe, expect, it } from 'vitest';
import { playerRoomSnapshotSchema } from './roomSchema';

const player = {
  id: 'p1', nickname: 'Ada', score: 10, rank: 1, connected: true, teamId: 't1', correctAnswers: 1, reactionMs: 120,
  lives: 2, streak: 1, prevRank: 2, lastCorrect: true, teamPoints: 5, roundScore: 10, lastAnswer: 0,
};
const snapshot = {
  phase: 'FINAL_PODIUM',
  quiz: { id: 'quiz', title: 'Quiz', description: '', questions: [{ id: 'q1', text: 'Q', options: ['a', 'b'], timeLimit: 20 }] },
  questionIndex: 0,
  players: [player],
  self: { ...player, roundBonus: 3, lastAnswerText: 'a' },
  teams: [{ id: 't1', name: 'Jade', color: '#005445' }],
  teamMode: true,
  roundAnswers: 1,
  finalPodium: {
    finalStandings: [{ playerId: 'p1', nickname: 'Ada', score: 10, rank: 1, correctAnswersCount: 1, totalQuestions: 1, teamId: 't1' }],
    teamStandings: [{ team: { id: 't1', name: 'Jade', color: '#005445' }, totalScore: 10, score: 5, membersCount: 1, rank: 1 }],
    mvp: { playerId: 'p1', nickname: 'Ada' },
  },
};

describe('the snapshot a Player phone accepts', () => {
  it('keeps every public field', () => {
    expect(playerRoomSnapshotSchema.parse(snapshot)).toEqual(snapshot);
  });

  it('drops what is not public, and round details of others', () => {
    const parsed = playerRoomSnapshotSchema.parse({
      ...snapshot,
      players: [{ ...player, token: 'secret', roundBonus: 3, lastAnswerText: 'a' }],
      self: { ...snapshot.self, token: 'secret' },
    });
    expect(parsed.players[0]).toEqual(player);
    expect(parsed.self).toEqual(snapshot.self);
  });

  it('rejects impossible lives for itself and for others', () => {
    expect(playerRoomSnapshotSchema.safeParse({ ...snapshot, players: [{ ...player, lives: 6 }] }).success).toBe(false);
    expect(playerRoomSnapshotSchema.safeParse({ ...snapshot, self: { ...snapshot.self, lives: -1 } }).success).toBe(false);
  });

  it('fills a missing team score on the podium', () => {
    const [team] = snapshot.finalPodium.teamStandings;
    const { score: _score, ...withoutScore } = team;
    const parsed = playerRoomSnapshotSchema.parse({ ...snapshot, finalPodium: { ...snapshot.finalPodium, teamStandings: [withoutScore] } });
    expect(parsed.finalPodium?.teamStandings?.[0].score).toBe(0);
  });
});
