import { describe, expect, it } from 'vitest';
import { DEFAULT_DEMO_QUIZ, type Player, type Question, type RoomSnapshot } from '../domain';
import { toPlayerSnapshot } from './roomSnapshots';

/**
 * What a phone is sent must never carry what only the Host may know. Every Host-only field of the snapshot holds a marker
 * here, and no marker may appear in anything a Player receives; new Host-only fields (buzzer, judge notes) add a marker.
 */
const SECRET = 'HOSTONLY-MARKER';

const player = (id: string): Player =>
  ({ id, token: `${SECRET}-token-${id}`, nickname: id, score: 0, connected: true, correctAnswers: 0, reactionMs: 0 });

function snapshot(phase: RoomSnapshot['phase']): RoomSnapshot {
  const text: Question = {
    ...DEFAULT_DEMO_QUIZ.questions[0], id: 'qtext', kind: 'TEXT', options: [], correctOptionIndex: 0,
    acceptedAnswers: ['shown on reveal', `${SECRET}-alt-1`, `${SECRET}-alt-2`],
  };
  const slider: Question = {
    ...DEFAULT_DEMO_QUIZ.questions[0], id: 'qslider', kind: 'SLIDER', options: [], correctOptionIndex: 0,
    slider: { min: 0, max: 100, step: 1, correct: 73, tolerance: 4 },
  };
  const oral: Question = {
    ...DEFAULT_DEMO_QUIZ.questions[0], id: 'qoral', kind: 'ORAL', options: [], correctOptionIndex: 0, delivery: 'buzzer',
    buzzer: { answerSec: 10, afterWrong: 'restart' },
    parts: [
      { id: 'artist', label: 'Artist', value: `${SECRET}-artist`, visibility: 'hidden' },
      { id: 'title', label: 'Title', value: `${SECRET}-title`, visibility: 'hint' },
    ],
  };
  return {
    phase,
    quiz: {
      ...DEFAULT_DEMO_QUIZ, questions: [text, slider, oral],
      translations: { de: { title: 'T', description: 'D', questions: { qtext: { text: 'Frage', options: [], acceptedAnswers: [`${SECRET}-de`] } } } },
    } as RoomSnapshot['quiz'],
    questionIndex: 0, players: [player('ann'), player('bob')], teams: [], teamMode: false, roundAnswers: 0,
    startTime: 1000, answerWindowStartTime: 1000, endsAt: 21_000,
    pendingJoins: [{ id: `${SECRET}-pending`, nickname: `${SECRET}-pending-nick` }],
    answers: { [`${SECRET}-token-ann`]: { selectedOption: 0, text: 'typed', timestamp: 2000, answeredDuringAudioClip: false } },
  };
}

describe('Player snapshots keep Host-only data off the phone', () => {
  for (const phase of ['LOBBY', 'QUESTION_ACTIVE', 'ROUND_SUMMARY', 'FINAL_PODIUM'] as const) {
    it(`in ${phase}`, () => {
      const room = snapshot(phase);
      for (const person of room.players) {
        const sent = JSON.stringify(toPlayerSnapshot(room, person.token));
        expect(sent).not.toContain(SECRET);
      }
    });
  }

  it('sends a slider as its track only: no correct value, no tolerance', () => {
    const room = { ...snapshot('QUESTION_ACTIVE'), questionIndex: 1 };
    const sent = JSON.stringify(toPlayerSnapshot(room, `${SECRET}-token-ann`));
    expect(sent).not.toContain('"correct"');
    expect(sent).not.toContain('tolerance');
  });
});
