import type { Quiz, Stage } from '../stage';

export const choice = (stage: Stage, id: string, text: string, extra: object = {}) => ({
  id, text: stage.text(text), options: ['Trzy', 'Cztery', 'Pięć', 'Sześć'].map((option) => stage.text(option)), correctOptionIndex: 1, timeLimit: 120, ...extra,
});

export const quizOf = (stage: Stage, storageId: string, title: string, questions: object[], description = 'Krótki quiz do przeglądu ekranów.'): Quiz =>
  ({ storageId, quiz: { title: stage.text(title), description: stage.text(description), questions } });

/** The quiz most walks play: two ordinary questions. */
export const basicQuiz = (stage: Stage) => quizOf(stage, 'basic', 'Quiz o wszystkim', [
  choice(stage, 'q1', 'Ile to jest dwa plus dwa?'),
  choice(stage, 'q2', 'Która planeta jest nazywana czerwoną?', { options: ['Wenus', 'Mars', 'Jowisz'].map((option) => stage.text(option)) }),
]);
