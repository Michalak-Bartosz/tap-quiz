import type { Quiz } from '../domain';
import { demoQuestion as q, pl } from './demoBuilders';

/**
 * The elimination demo (the ELIMINATION rules: one Player at a time, three lives, the last ones left fight it out on the
 * buzzer). Short, quick questions that one Player can answer alone, with the hard ones worth more points; they compare
 * the two animals, so the game doubles as a good opener for a mixed group.
 */
export const showdownQuiz: Quiz = {
  id: 'demo-showdown',
  language: 'en',
  title: 'Koala vs beaver showdown',
  description: 'One Player at a time, three lives each: who knows more about the marsupial and the rodent?',
  icon: 'target',
  color: 'amber',
  suggestedRules: 'ELIMINATION',
  questions: [
    q('showdown-q1', 'Koalas and beavers both live in Australia.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
    q('showdown-q2', 'Which of the two is a marsupial?', ['Koala', 'Beaver'], { timeLimit: 10, pointsWeight: 0.5 }),
    q('showdown-q3', 'Which of the two is a rodent?', ['Koala', 'Beaver'], { correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
    q('showdown-q4', 'Which of the two sleeps about twenty hours a day?', ['Beaver', 'Koala'], { correctOptionIndex: 1, timeLimit: 10, pointsWeight: 1 }),
    q('showdown-q5', 'Whose front teeth never stop growing?', ['Koala', 'Beaver'], { correctOptionIndex: 1, timeLimit: 10, pointsWeight: 1 }),
    q('showdown-q6', 'What do koalas and beavers have in common?', ['They are both herbivores', 'They both live in Australia', 'They are both marsupials', 'They both build lodges'], {
      timeLimit: 15, pointsWeight: 1,
    }),
    q('showdown-q7', 'In which country do wild koalas live?', [], { kind: 'TEXT', acceptedAnswers: ['Australia'], timeLimit: 15, pointsWeight: 1 }),
    q('showdown-q8', 'A koala’s fingerprints look very much like human ones.', ['True', 'False'], { kind: 'TRUE_FALSE', timeLimit: 10, pointsWeight: 1.5 }),
    q('showdown-q9', 'Beavers are the largest rodents in the world.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 1.5 }),
    q('showdown-q10', 'How many species of beaver are alive today?', [], {
      kind: 'SLIDER', slider: { min: 0, max: 10, step: 1, correct: 2, tolerance: 0 }, timeLimit: 15, pointsWeight: 2,
    }),
    q('showdown-q11', 'About how much does an adult beaver weigh, in kilograms?', [], {
      kind: 'SLIDER', slider: { min: 0, max: 50, step: 5, correct: 20, tolerance: 5 }, timeLimit: 20, pointsWeight: 2.5,
    }),
  ],
  translations: {
    pl: {
      title: 'Pojedynek koali z bobrem',
      description: 'Jeden gracz naraz, po trzy życia: kto wie więcej o torbaczu i o gryzoniu?',
      questions: {
        'showdown-q1': pl('Koale i bobry żyją w Australii.', ['Prawda', 'Fałsz']),
        'showdown-q2': pl('Które z nich jest torbaczem?', ['Koala', 'Bóbr']),
        'showdown-q3': pl('Które z nich jest gryzoniem?', ['Koala', 'Bóbr']),
        'showdown-q4': pl('Które z nich śpi około dwudziestu godzin na dobę?', ['Bóbr', 'Koala']),
        'showdown-q5': pl('Czyje przednie zęby rosną przez całe życie?', ['Koali', 'Bobra']),
        'showdown-q6': pl('Co łączy koale i bobry?', ['Oba są roślinożerne', 'Oba żyją w Australii', 'Oba są torbaczami', 'Oba budują żeremia']),
        'showdown-q7': pl('W jakim kraju żyją dzikie koale?', [], { acceptedAnswers: ['Australia', 'Australii'] }),
        'showdown-q8': pl('Odciski palców koali są bardzo podobne do ludzkich.', ['Prawda', 'Fałsz']),
        'showdown-q9': pl('Bobry są największymi gryzoniami świata.', ['Prawda', 'Fałsz']),
        'showdown-q10': pl('Ile gatunków bobrów żyje dziś na świecie?'),
        'showdown-q11': pl('Ile kilogramów waży dorosły bóbr?'),
      },
    },
  },
};
