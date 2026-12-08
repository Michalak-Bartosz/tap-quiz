import { DEMO_BEAVER_MP3, DEMO_BEAVER_PNG, DEMO_BEAVER_WEBM, DEMO_KOALA_MP3, DEMO_KOALA_PNG, DEMO_KOALA_WEBM } from './demoMedia';
import { demoBeaverPl, demoKoalaPl } from './demoTranslationsPl';
import type { Question, Quiz } from './domain';

/** A short, embeddable Blender Foundation film (CC-BY); the only remote media in the demos. */
export const DEMO_YOUTUBE_ID = 'aqz-KE-bpKQ';

const demoQuestion = (id: string, text: string, options: string[], extra: Partial<Question> = {}): Question =>
  ({ id, text, options, correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, audioStartSec: 0, ...extra });

/** Demo quizzes cover every kind and option: choice (2-4 answers), true/false, ordering, image, audio, video, image+audio,
 * a YouTube clip, slider (with and without tolerance, whole and half steps) and short text, with varied time limits and point weights. */
export const demoQuiz: Quiz = {
  id: 'demo-koala',
  demoKey: 'koala',
  language: 'en',
  translations: { pl: demoKoalaPl },
  title: 'Koala quiz',
  description: 'A little quiz about Australia’s most famous marsupial.',
  questions: [
    demoQuestion('koala-q1', 'What do koalas mainly eat?', ['Eucalyptus leaves', 'Bamboo shoots', 'Tree bark', 'Acacia flowers'], { timeLimit: 20, pointsWeight: 1 }),
    demoQuestion('koala-q2', 'A koala is a marsupial.', ['True', 'False'], { kind: 'TRUE_FALSE', timeLimit: 10, pointsWeight: 0.5 }),
    demoQuestion('koala-q3', 'Put a koala’s early life in order.', ['A tiny joey crawls into the pouch', 'The joey grows in the pouch for about six months', 'The joey rides on its mother’s back', 'The young koala lives on its own'], { kind: 'ORDERING', timeLimit: 45, pointsWeight: 2 }),
    demoQuestion('koala-q4', 'Which animal is in the picture?', ['Koala', 'Panda', 'Sloth', 'Wombat'], { imageUrl: DEMO_KOALA_PNG, timeLimit: 15, pointsWeight: 1 }),
    demoQuestion('koala-q5', 'How many beeps do you hear?', ['3', '2', '4', '5'], { audioSourceType: 'base64', audioUrl: DEMO_KOALA_MP3, timeLimit: 15, pointsWeight: 1.5 }),
    demoQuestion('koala-q6', 'What colour is the screen at the end of the clip?', ['Red', 'Blue', 'Yellow', 'Green'], { audioSourceType: 'base64', audioUrl: DEMO_KOALA_WEBM, timeLimit: 20, pointsWeight: 1 }),
    demoQuestion('koala-q7', 'How many hours a day does a koala sleep?', [], { kind: 'SLIDER', slider: { min: 0, max: 24, step: 1, correct: 20, tolerance: 2 }, timeLimit: 30, pointsWeight: 1.5 }),
    demoQuestion('koala-q8', 'Which tree’s leaves do koalas eat?', [], { kind: 'TEXT', acceptedAnswers: ['Eucalyptus', 'Gum tree'], timeLimit: 30, pointsWeight: 2 }),
    demoQuestion('koala-q9', 'What is the main character of this short film?', ['A rabbit', 'A koala', 'A beaver'], { audioSourceType: 'youtube', youtubeVideoId: DEMO_YOUTUBE_ID, audioStartSec: 30, audioEndSec: 36, timeLimit: 30, pointsWeight: 3 }),
    demoQuestion('koala-q10', 'Look at the picture and count the beeps: is the number odd or even?', ['Odd', 'Even'], { imageUrl: DEMO_KOALA_PNG, audioSourceType: 'base64', audioUrl: DEMO_KOALA_MP3, timeLimit: 15, pointsWeight: 1 }),
    demoQuestion('koala-q11', 'How long is a newborn joey, in centimetres?', [], { kind: 'SLIDER', slider: { min: 0, max: 10, step: 0.5, correct: 2, tolerance: 0 }, timeLimit: 20, pointsWeight: 1 }),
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
    demoQuestion('beaver-q1', 'What do beavers use to build dams?', ['Branches and mud', 'Sand and shells', 'Grass and feathers', 'Leaves and stones only'], { timeLimit: 20, pointsWeight: 1 }),
    demoQuestion('beaver-q2', 'A beaver’s front teeth never stop growing.', ['True', 'False'], { kind: 'TRUE_FALSE', timeLimit: 10, pointsWeight: 0.5 }),
    demoQuestion('beaver-q3', 'Put the steps of building a dam in order.', ['Gnaw down trees', 'Drag branches to the stream', 'Pack the branches with mud', 'A pond forms behind the dam'], { kind: 'ORDERING', timeLimit: 45, pointsWeight: 2 }),
    demoQuestion('beaver-q4', 'Which animal is in the picture?', ['Beaver', 'Otter', 'Hamster', 'Squirrel'], { imageUrl: DEMO_BEAVER_PNG, timeLimit: 15, pointsWeight: 1 }),
    demoQuestion('beaver-q5', 'How many beeps do you hear?', ['4', '3', '2', '5'], { audioSourceType: 'base64', audioUrl: DEMO_BEAVER_MP3, timeLimit: 15, pointsWeight: 1.5 }),
    demoQuestion('beaver-q6', 'What colour is the screen at the end of the clip?', ['Green', 'Red', 'Blue', 'Yellow'], { audioSourceType: 'base64', audioUrl: DEMO_BEAVER_WEBM, timeLimit: 20, pointsWeight: 1 }),
    demoQuestion('beaver-q7', 'For how many minutes can a beaver stay underwater?', [], { kind: 'SLIDER', slider: { min: 0, max: 30, step: 1, correct: 15, tolerance: 3 }, timeLimit: 30, pointsWeight: 1.5 }),
    demoQuestion('beaver-q8', 'What is a beaver’s home called?', [], { kind: 'TEXT', acceptedAnswers: ['Lodge'], timeLimit: 30, pointsWeight: 2 }),
    demoQuestion('beaver-q9', 'Which Blender Foundation short film is this?', ['Big Buck Bunny', 'Sintel', 'Tears of Steel'], { audioSourceType: 'youtube', youtubeVideoId: DEMO_YOUTUBE_ID, audioStartSec: 60, audioDurationSec: 6, timeLimit: 30, pointsWeight: 3 }),
    demoQuestion('beaver-q10', 'Look at the picture and count the beeps: is the number odd or even?', ['Even', 'Odd'], { imageUrl: DEMO_BEAVER_PNG, audioSourceType: 'base64', audioUrl: DEMO_BEAVER_MP3, timeLimit: 15, pointsWeight: 1 }),
    demoQuestion('beaver-q11', 'About how long is a beaver’s flat tail, in centimetres?', [], { kind: 'SLIDER', slider: { min: 10, max: 50, step: 5, correct: 30, tolerance: 0 }, timeLimit: 20, pointsWeight: 1 }),
  ],
};
