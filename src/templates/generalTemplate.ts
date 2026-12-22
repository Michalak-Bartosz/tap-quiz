import type { Quiz } from '../domain';
import { demoQuestion as q, pl } from '../demo/demoBuilders';

/** A classroom-style mix of every everyday question type, with the LESSON rules. */
export const generalTemplate: Omit<Quiz, 'id'> = {
  language: 'en',
  title: 'General knowledge',
  description: 'A calm warm-up with choice, true/false, text, ordering and slider questions. Swap in your own topic.',
  icon: 'bulb',
  color: 'teal',
  suggestedRules: 'LESSON',
  questions: [
    q('t-general-1', 'What is the capital of France?', ['Lyon', 'Paris', 'Marseille', 'Nice'], { correctOptionIndex: 1, timeLimit: 15 }),
    q('t-general-2', 'The Great Wall of China can be seen with the naked eye from the Moon.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
    q('t-general-3', 'Which planet is known as the Red Planet?', [], { kind: 'TEXT', acceptedAnswers: ['Mars'], timeLimit: 20, pointsWeight: 1.5 }),
    q('t-general-4', 'Put these planets in order, starting closest to the Sun.', ['Mercury', 'Earth', 'Jupiter', 'Neptune'], { kind: 'ORDERING', timeLimit: 30, pointsWeight: 2 }),
    q('t-general-5', 'How many continents are there?', [], { kind: 'SLIDER', slider: { min: 1, max: 12, step: 1, correct: 7, tolerance: 0 }, timeLimit: 20 }),
  ],
  translations: {
    pl: {
      title: 'Wiedza ogólna',
      description: 'Spokojna rozgrzewka z pytaniami zamkniętymi, prawda/fałsz, tekstowymi, porządkowaniem i suwakiem. Podmień na własny temat.',
      questions: {
        't-general-1': pl('Jaka jest stolica Francji?', ['Lyon', 'Paryż', 'Marsylia', 'Nicea']),
        't-general-2': pl('Wielki Mur Chiński widać gołym okiem z Księżyca.', ['Prawda', 'Fałsz']),
        't-general-3': pl('Którą planetę nazywamy Czerwoną Planetą?', [], { acceptedAnswers: ['Mars'] }),
        't-general-4': pl('Ułóż planety od najbliższej Słońcu.', ['Merkury', 'Ziemia', 'Jowisz', 'Neptun']),
        't-general-5': pl('Ile jest kontynentów?'),
      },
    },
  },
};
