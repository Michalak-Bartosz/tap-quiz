import { DEMO_BEAVER_MP3, DEMO_BEAVER_PNG, DEMO_BEAVER_WEBM, DEMO_KOALA_MP3, DEMO_KOALA_PNG, DEMO_KOALA_WEBM } from './demoMedia';
import { demoBeaverPl, demoKoalaPl } from './demoTranslationsPl';
import type { Question, Quiz } from './domain';

const demoQuestion = (id: string, text: string, options: string[], extra: Partial<Question> = {}): Question =>
  ({ id, text, options, correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, audioStartSec: 0, ...extra });

/** Demo quizzes hold exactly one question of every kind: choice, true/false, ordering, image, audio and video. */
export const demoQuiz: Quiz = {
  id: 'demo-koala',
  demoKey: 'koala',
  language: 'en',
  translations: { pl: demoKoalaPl },
  title: 'Koala quiz',
  description: 'A little quiz about Australia’s most famous marsupial.',
  questions: [
    demoQuestion('koala-q1', 'What do koalas mainly eat?', ['Eucalyptus leaves', 'Bamboo shoots', 'Tree bark', 'Acacia flowers']),
    demoQuestion('koala-q2', 'A koala is a marsupial.', ['True', 'False'], { kind: 'TRUE_FALSE' }),
    demoQuestion('koala-q3', 'Put a koala’s early life in order.', ['A tiny joey crawls into the pouch', 'The joey grows in the pouch for about six months', 'The joey rides on its mother’s back', 'The young koala lives on its own'], { kind: 'ORDERING' }),
    demoQuestion('koala-q4', 'Which animal is in the picture?', ['Koala', 'Panda', 'Sloth', 'Wombat'], { imageUrl: DEMO_KOALA_PNG }),
    demoQuestion('koala-q5', 'How many beeps do you hear?', ['3', '2', '4', '5'], { audioSourceType: 'base64', audioUrl: DEMO_KOALA_MP3, timeLimit: 15 }),
    demoQuestion('koala-q6', 'What colour is the screen at the end of the clip?', ['Red', 'Blue', 'Yellow', 'Green'], { audioSourceType: 'base64', audioUrl: DEMO_KOALA_WEBM, timeLimit: 15 }),
    demoQuestion('koala-q7', 'How many hours a day does a koala sleep?', [], { kind: 'SLIDER', slider: { min: 0, max: 24, step: 1, correct: 20, tolerance: 2 } }),
    demoQuestion('koala-q8', 'Which tree’s leaves do koalas eat?', [], { kind: 'TEXT', acceptedAnswers: ['Eucalyptus', 'Gum tree'] }),
  ],
};

export const demoQuizTwo: Quiz = {
  id: 'demo-beaver',
  demoKey: 'beaver',
  language: 'en',
  translations: { pl: demoBeaverPl },
  title: 'Beaver quiz',
  description: 'Discover the remarkable engineers of the animal kingdom.',
  questions: [
    demoQuestion('beaver-q1', 'What do beavers use to build dams?', ['Branches and mud', 'Sand and shells', 'Grass and feathers', 'Leaves and stones only']),
    demoQuestion('beaver-q2', 'A beaver’s front teeth never stop growing.', ['True', 'False'], { kind: 'TRUE_FALSE' }),
    demoQuestion('beaver-q3', 'Put the steps of building a dam in order.', ['Gnaw down trees', 'Drag branches to the stream', 'Pack the branches with mud', 'A pond forms behind the dam'], { kind: 'ORDERING' }),
    demoQuestion('beaver-q4', 'Which animal is in the picture?', ['Beaver', 'Otter', 'Hamster', 'Squirrel'], { imageUrl: DEMO_BEAVER_PNG }),
    demoQuestion('beaver-q5', 'How many beeps do you hear?', ['4', '3', '2', '5'], { audioSourceType: 'base64', audioUrl: DEMO_BEAVER_MP3, timeLimit: 15 }),
    demoQuestion('beaver-q6', 'What colour is the screen at the end of the clip?', ['Green', 'Red', 'Blue', 'Yellow'], { audioSourceType: 'base64', audioUrl: DEMO_BEAVER_WEBM, timeLimit: 15 }),
    demoQuestion('beaver-q7', 'For how many minutes can a beaver stay underwater?', [], { kind: 'SLIDER', slider: { min: 0, max: 30, step: 1, correct: 15, tolerance: 3 } }),
    demoQuestion('beaver-q8', 'What is a beaver’s home called?', [], { kind: 'TEXT', acceptedAnswers: ['Lodge'] }),
  ],
};
