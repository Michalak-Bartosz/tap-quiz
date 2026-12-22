import type { Quiz } from '../domain';
import { demoQuestion as q, pl } from '../demo/demoBuilders';

/** Many fast true/false and choice questions, ten seconds each (the SPRINT rules). */
export const sprintTemplate: Omit<Quiz, 'id'> = {
  language: 'en',
  title: 'Ten-second sprint',
  description: 'Fast true/false and choice questions, ten seconds each. Add as many as you like.',
  icon: 'bolt',
  color: 'amber',
  suggestedRules: 'SPRINT',
  questions: [
    q('t-sprint-1', 'A spider is an insect.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
    q('t-sprint-2', 'Water boils at 100 °C at sea level.', ['True', 'False'], { kind: 'TRUE_FALSE', timeLimit: 10, pointsWeight: 0.5 }),
    q('t-sprint-3', 'What is 7 × 8?', ['54', '56', '58', '64'], { correctOptionIndex: 1, timeLimit: 10 }),
    q('t-sprint-4', 'The Pacific is the largest ocean.', ['True', 'False'], { kind: 'TRUE_FALSE', timeLimit: 10, pointsWeight: 0.5 }),
    q('t-sprint-5', 'Which is the smallest prime number?', ['0', '1', '2', '3'], { correctOptionIndex: 2, timeLimit: 10 }),
    q('t-sprint-6', 'Humans have five senses only.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
  ],
  translations: {
    pl: {
      title: 'Sprint po dziesięć sekund',
      description: 'Szybkie pytania prawda/fałsz i zamknięte, po dziesięć sekund. Dodaj, ile chcesz.',
      questions: {
        't-sprint-1': pl('Pająk jest owadem.', ['Prawda', 'Fałsz']),
        't-sprint-2': pl('Woda wrze w 100 °C na poziomie morza.', ['Prawda', 'Fałsz']),
        't-sprint-3': pl('Ile to 7 × 8?', ['54', '56', '58', '64']),
        't-sprint-4': pl('Ocean Spokojny jest największym oceanem.', ['Prawda', 'Fałsz']),
        't-sprint-5': pl('Która liczba jest najmniejszą liczbą pierwszą?', ['0', '1', '2', '3']),
        't-sprint-6': pl('Człowiek ma tylko pięć zmysłów.', ['Prawda', 'Fałsz']),
      },
    },
  },
};
