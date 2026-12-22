import type { Quiz } from '../domain';
import { demoQuestion as q, pl } from '../demo/demoBuilders';

/** Quick, light questions for a group of friends split into teams (the PARTY rules). */
export const partyTemplate: Omit<Quiz, 'id'> = {
  language: 'en',
  title: 'Team party quiz',
  description: 'Short, fun questions for teams of friends: the first answer counts. Turn on teams when you open the Room.',
  icon: 'gamepad',
  color: 'coral',
  suggestedRules: 'PARTY',
  questions: [
    q('t-party-1', 'Which animal is the fastest on land?', ['Lion', 'Cheetah', 'Horse', 'Greyhound'], { correctOptionIndex: 1, timeLimit: 12 }),
    q('t-party-2', 'Pineapple on pizza was invented in Italy.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
    q('t-party-3', 'Which colour do you get by mixing blue and yellow?', ['Green', 'Purple', 'Orange', 'Brown'], { timeLimit: 12 }),
    q('t-party-4', 'How many players are on the pitch for one football team?', ['9', '10', '11', '12'], { correctOptionIndex: 2, timeLimit: 12 }),
    q('t-party-5', 'Honey never spoils.', ['True', 'False'], { kind: 'TRUE_FALSE', timeLimit: 10, pointsWeight: 0.5 }),
    q('t-party-6', 'Which instrument has black and white keys?', [], { kind: 'TEXT', acceptedAnswers: ['Piano', 'Keyboard', 'Grand piano'], timeLimit: 15, pointsWeight: 1.5 }),
  ],
  translations: {
    pl: {
      title: 'Quiz drużynowy na imprezę',
      description: 'Krótkie, zabawne pytania dla drużyn znajomych: liczy się pierwsza odpowiedź. Włącz drużyny, otwierając pokój.',
      questions: {
        't-party-1': pl('Które zwierzę jest najszybsze na lądzie?', ['Lew', 'Gepard', 'Koń', 'Chart']),
        't-party-2': pl('Ananas na pizzy wymyślono we Włoszech.', ['Prawda', 'Fałsz']),
        't-party-3': pl('Jaki kolor powstaje z zmieszania niebieskiego i żółtego?', ['Zielony', 'Fioletowy', 'Pomarańczowy', 'Brązowy']),
        't-party-4': pl('Ilu zawodników jednej drużyny jest na boisku w piłce nożnej?', ['9', '10', '11', '12']),
        't-party-5': pl('Miód nigdy się nie psuje.', ['Prawda', 'Fałsz']),
        't-party-6': pl('Który instrument ma czarne i białe klawisze?', [], { acceptedAnswers: ['Pianino', 'Fortepian', 'Keyboard'] }),
      },
    },
  },
};
