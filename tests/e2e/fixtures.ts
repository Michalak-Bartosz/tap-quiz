/** A persisted Host session in the canonical `HostState` shape, as saved in localStorage. */
export function savedHostSession(lastActiveTimestamp = Date.now()) {
  return {
    roomId: '550e8400-e29b-41d4-a716-446655440000',
    roomKey: 'A'.repeat(43),
    quizId: 'saved-room-quiz',
    hostState: {
      status: 'LOBBY',
      podiumReadyEmitted: false,
      roomConfig: { gameMode: 'SOLO', teams: [], teamAssignment: 'AUTO' },
      scoringMode: 'DYNAMIC',
      quizData: {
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
      currentQuestionIndex: 0,
      players: {},
      roundAnswers: {},
      lastCorrectOption: null,
      currentQuestionTiming: null,
      lastActiveTimestamp,
    },
  };
}
