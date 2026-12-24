/** Everything about one game that is decided before it starts: the quiz, the Room rules and who plays. */
import { DEFAULT_ROOM_OPTIONS, type RoomOptions } from '../../../src/game/roomOptions';
import { quizPackageSchema } from '../../../src/quiz/quizSchema';
import type { Random } from './random';

const NAMES = ['Ala', 'Bob', 'Cyd', 'Dan', 'Ewa', 'Zażółć', 'Ann O’Neil', 'Maximilian von Lange', 'WWWWWWWWWWWWWWWWWW', 'Łucja', 'Ян', '小明', 'Ben 10', 'Oz', 'żółw ninja', 'Kim', 'Lee', 'Max', 'Noa', 'Pia'];
const WORDS = ['alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel', 'india', 'juliett', 'kilo', 'lima'];

/** A second of silence as a WAV data URL: a clip that plays in every browser without the network. */
const SILENCE = (() => {
  const samples = 8000;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write('WAVEfmt ', 8);
  [16, 0x00010001, 8000, 8000, 0x00080001].forEach((value, index) => wav.writeUInt32LE(value, 16 + index * 4));
  wav.write('data', 36);
  wav.writeUInt32LE(samples, 40);
  return `data:audio/wav;base64,${wav.toString('base64')}`;
})();
const PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAUUlEQVR4nO3PMQ0AIADAMEA1StCLCI6GZFWwzX32+NnSAa8a0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQLg7mAeYd7uHQAAAAAElFTkSuQmCC';

function question(rng: Random, index: number) {
  const kind = rng.weighted([[6, 'CHOICE'], [2, 'TRUE_FALSE'], [2, 'MULTI'], [1.5, 'ORDERING'], [1.5, 'SLIDER'], [1.5, 'TEXT'], [1, 'ORAL']] as const);
  const long = rng.chance(0.08);
  const label = (at: number) => long ? `${WORDS[at]} ${'very long answer '.repeat(6)}`.slice(0, 120) : WORDS[at];
  const answers = (count: number) => Array.from({ length: count }, (_, at) => label(at));
  const delivery = kind === 'ORAL' ? 'buzzer'
    : kind === 'ORDERING' || kind === 'SLIDER' ? rng.weighted([[4, undefined], [1, 'single']] as const)
      : rng.weighted([[5, undefined], [1.5, 'buzzer'], [1, 'single']] as const);
  const count = kind === 'TRUE_FALSE' ? 2 : kind === 'ORDERING' ? rng.int(2, 4) : rng.int(2, 4);
  const clip = delivery === 'buzzer' && rng.chance(0.15);
  const min = rng.pick([0, -50, 1900]);
  const step = rng.pick([1, 5, 0.5]);
  const span = step * rng.int(4, 40);
  return {
    id: `q${index}`,
    text: `Question ${index + 1} ${kind}${long ? ` ${'with a very long text '.repeat(10)}` : ''}`.slice(0, 290),
    kind,
    options: kind === 'SLIDER' || kind === 'TEXT' || kind === 'ORAL' ? [] : answers(count),
    correctOptionIndex: kind === 'CHOICE' || kind === 'TRUE_FALSE' ? rng.int(0, count - 1) : 0,
    ...(kind === 'MULTI' ? { options: answers(Math.max(3, count)), correctOptionIndexes: [0, rng.int(1, Math.max(3, count) - 1)] } : {}),
    ...(kind === 'SLIDER' ? { slider: { min, max: min + span, step, correct: min + step * rng.int(0, span / step), tolerance: rng.chance(0.3) ? step : 0, ...(rng.chance(0.4) ? { closeRange: span / 2 + step } : {}) } } : {}),
    ...(kind === 'TEXT' ? { acceptedAnswers: ['alpha', 'Zażółć gęś'] } : {}),
    timeLimit: rng.weighted([[8, 60], [1, 10], [1, 30]] as const),
    pointsWeight: rng.weighted([[6, 1], [1, 2], [1, 0.5], [1, 1.5], [0.5, 0.33]] as const),
    ...(delivery ? { delivery } : {}),
    ...(delivery === 'single' && rng.chance(0.6) ? { single: { pick: rng.pick(['rotate', 'random', 'nominated', 'host'] as const) } } : {}),
    ...(delivery === 'buzzer' && (clip || rng.chance(0.5)) ? {
      buzzer: {
        ...(rng.chance(0.4) ? { answerSec: rng.int(3, 20) } : {}),
        ...(rng.chance(0.3) ? { afterWrong: rng.pick(['restart', 'resume'] as const) } : {}),
        ...(rng.chance(0.3) ? { wrongPenalty: rng.pick([0, 0.25, 1]) } : {}),
        ...(kind === 'CHOICE' && rng.chance(0.3) ? { dropWrongTile: true } : {}),
        ...(clip && rng.chance(0.5) ? { bid: true } : {}),
      },
    } : {}),
    ...(clip ? { audioSourceType: 'base64', audioUrl: SILENCE, audioDurationSec: rng.int(2, 4) } : {}),
    ...(!clip && rng.chance(0.15) ? {
      imageUrl: PICTURE,
      ...(rng.chance(0.4) ? { imageZoom: rng.int(2, 4), imageRevealZoomOut: rng.chance(0.5) } : {}),
      // Cinema mode by itself: the Host screen then hides its buttons until the answers are shown.
      ...(rng.chance(0.3) ? { autoCinema: true } : {}),
    } : {}),
  };
}

function options(rng: Random, players: number): RoomOptions {
  const lives = rng.chance(0.3) ? rng.int(1, 3) : 0;
  return {
    ...DEFAULT_ROOM_OPTIONS,
    maxPlayers: rng.chance(0.1) ? Math.max(2, players - 1) : DEFAULT_ROOM_OPTIONS.maxPlayers,
    lockJoinAfterStart: rng.chance(0.4),
    getReady: rng.chance(0.08),
    autoEndWhenAllAnswered: rng.chance(0.4),
    lockAnswerAfterFirstChoice: rng.chance(0.25),
    shuffleQuestions: rng.chance(0.3),
    shuffleAnswers: rng.chance(0.4),
    timeLimitOverride: rng.chance(0.05) ? 10 : null,
    showRoundRanking: rng.chance(0.85),
    manualApproval: rng.chance(0.12),
    turn: rng.weighted([[6, 'quiz'], [1, 'all'], [1.5, 'single'], [1.5, 'buzzer']] as const),
    buzzerPenalty: rng.pick([0, 0.25, 0.5, 1]),
    wrongPenalty: rng.chance(0.3) ? rng.pick([0.25, 0.5, 1]) : 0,
    targetScore: rng.chance(0.1) ? rng.pick([3000, 5000]) : 0,
    lives,
    nominate: rng.chance(0.3),
    buzzerFrom: lives && rng.chance(0.3) ? rng.int(2, 5) : 0,
  };
}

export function makeWorld(rng: Random) {
  const count = rng.weighted([[4, rng.int(2, 4)], [4, rng.int(5, 8)], [1.5, rng.int(9, 14)]] as const);
  const offset = rng.int(0, NAMES.length - 1);
  const names = Array.from({ length: count }, (_, index) => NAMES[(offset + index) % NAMES.length]);
  const teamMode = rng.chance(0.35);
  const quiz = {
    title: 'Chaos quiz',
    description: '',
    questions: Array.from({ length: rng.int(2, 6) }, (_, index) => question(rng, index)),
  };
  // A generator that writes a quiz the app would refuse tests nothing: fail loudly instead.
  quizPackageSchema.parse(quiz);
  return {
    names,
    quiz,
    options: options(rng, count),
    teams: teamMode ? { count: rng.int(2, Math.min(4, Math.max(2, count))), manual: rng.chance(0.5) } : null,
    fixedScoring: rng.chance(0.25),
    // Drawn last, so that a seed keeps its quiz and rules whatever is added here.
    buttons: rng.chance(0.25) ? rng.int(1, 3) : 0,
    judge: rng.chance(0.3),
  };
}

export type World = ReturnType<typeof makeWorld>;
