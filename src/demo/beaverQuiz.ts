import type { Quiz } from '../domain';
import { demoQuestion as q, pl, youtubeClip } from './demoBuilders';
import { BEAVER_DAM_IMAGE, BEAVER_LODGE_IMAGE, BEAVER_SWIMMING_IMAGE, BEAVER_TEETH_IMAGE, YOUTUBE_BEAVER_DAM } from './demoMedia';

/**
 * The party demo, made for teams: it suggests the PARTY rules, which let each question decide who answers. Most are
 * answered by everybody, some by whoever buzzes in first (a true/false, a choice that drops the wrong tile) and some by
 * one picked Player (rotating or random), so a single game shows all three ways of answering next to pictures and a clip.
 */
export const beaverQuiz: Quiz = {
  id: 'demo-beaver',
  language: 'en',
  title: 'Beaver quiz',
  description: 'Teeth, tails, dams and lodges: a party quiz about nature’s busiest engineers, best played in teams.',
  icon: 'beaver',
  color: 'coral',
  suggestedRules: 'PARTY',
  questions: [
    q('beaver-q1', 'What colour are a beaver’s front teeth?', ['White', 'Yellow', 'Orange', 'Grey'], {
      correctOptionIndex: 2, imageUrl: BEAVER_TEETH_IMAGE, imageAlt: 'A close-up of a furry face with two large front teeth.', timeLimit: 15, pointsWeight: 1,
    }),
    q('beaver-q2', 'Beavers eat fish.', ['True', 'False'], {
      kind: 'TRUE_FALSE', correctOptionIndex: 1, delivery: 'buzzer', buzzer: { answerSec: 10, wrongPenalty: 0.25 }, timeLimit: 15, pointsWeight: 1,
    }),
    q('beaver-q3', 'What is this beaver structure called?', ['A burrow', 'A lodge', 'A nest', 'A hive'], {
      correctOptionIndex: 1, imageUrl: BEAVER_LODGE_IMAGE, imageAlt: 'A large heap of sticks rising out of calm water, with trees behind it.', timeLimit: 20, pointsWeight: 1,
    }),
    q('beaver-q4', 'Put the building of a dam in order.', [
      'Gnaw down trees', 'Drag branches to the stream', 'Pack the branches with mud and stones', 'A pond forms behind the dam',
    ], { kind: 'ORDERING', imageUrl: BEAVER_DAM_IMAGE, imageAlt: 'A low wall of sticks across a small stream in a forest.', timeLimit: 45, pointsWeight: 2 }),
    q('beaver-q5', 'How long is the largest known beaver dam, in metres?', [], {
      kind: 'SLIDER', slider: { min: 0, max: 1000, step: 50, correct: 850, tolerance: 100 }, timeLimit: 30, pointsWeight: 2.5,
    }),
    q('beaver-q6', 'Which animal is the largest rodent in the world, bigger even than a beaver?', [], {
      kind: 'TEXT', acceptedAnswers: ['Capybara'], delivery: 'single', single: { pick: 'random' }, timeLimit: 30, pointsWeight: 2,
    }),
    q('beaver-q7', 'For up to how many minutes can a beaver stay underwater?', [], {
      kind: 'SLIDER', slider: { min: 0, max: 30, step: 1, correct: 15, tolerance: 3 }, delivery: 'single', single: { pick: 'rotate' }, timeLimit: 25, pointsWeight: 1.5,
    }),
    q('beaver-q8', 'Which of these is a job of a beaver’s flat tail?', ['Slapping the water as a warning', 'Digging mud', 'Carrying logs', 'Catching fish'], {
      correctOptionIndex: 0, delivery: 'buzzer', buzzer: { answerSec: 10, dropWrongTile: true, wrongPenalty: 0.25 },
      imageUrl: BEAVER_SWIMMING_IMAGE, imageAlt: 'A brown animal swimming in muddy water with a long flat tail behind it.', timeLimit: 20, pointsWeight: 1.5,
    }),
    q('beaver-q9', 'What is the beaver in this time-lapse building?', ['A bridge', 'A dam', 'A nest', 'A tunnel'], {
      correctOptionIndex: 1, ...youtubeClip(YOUTUBE_BEAVER_DAM, 'video', 0, 8), timeLimit: 20, pointsWeight: 1.5,
    }),
    q('beaver-q10', 'How can a beaver gnaw wood underwater without swallowing water?', ['It wears a layer of mud', 'Its lips close behind its front teeth', 'It only gnaws above the surface'], {
      correctOptionIndex: 1, timeLimit: 20, pointsWeight: 2,
    }),
    q('beaver-q11', 'A beaver’s tail is covered in fur.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
  ],
  translations: {
    pl: {
      title: 'Quiz o bobrach',
      description: 'Zęby, ogony, tamy i żeremia: quiz imprezowy o najpracowitszych inżynierach przyrody, najlepszy w drużynach.',
      questions: {
        'beaver-q1': pl('Jakiego koloru są przednie zęby bobra?', ['Białe', 'Żółte', 'Pomarańczowe', 'Szare']),
        'beaver-q2': pl('Bobry jedzą ryby.', ['Prawda', 'Fałsz']),
        'beaver-q3': pl('Jak nazywa się ta budowla bobrów?', ['Nora', 'Żeremie', 'Gniazdo', 'Ul']),
        'beaver-q4': pl('Ułóż budowę tamy w kolejności.', [
          'Podgryza drzewa', 'Ciągnie gałęzie do strumienia', 'Uszczelnia gałęzie błotem i kamieniami', 'Za tamą powstaje staw',
        ]),
        'beaver-q5': pl('Ile metrów ma największa znana bobrza tama?'),
        'beaver-q6': pl('Które zwierzę jest największym gryzoniem świata, większym nawet od bobra?', [], { acceptedAnswers: ['Kapibara', 'Kapibary', 'Kapibarę'] }),
        'beaver-q7': pl('Przez ile minut bóbr może przebywać pod wodą?'),
        'beaver-q8': pl('Do czego służy płaski ogon bobra?', ['Do klaskania o wodę jako ostrzeżenie', 'Do kopania w błocie', 'Do noszenia kłód', 'Do łowienia ryb']),
        'beaver-q9': pl('Co buduje bóbr na tym filmie poklatkowym?', ['Most', 'Tamę', 'Gniazdo', 'Tunel']),
        'beaver-q10': pl('Jak bóbr może gryźć drewno pod wodą i nie łykać wody?', ['Ma warstwę błota na pysku', 'Wargi zamykają mu się za przednimi zębami', 'Gryzie tylko nad powierzchnią']),
        'beaver-q11': pl('Ogon bobra jest pokryty futrem.', ['Prawda', 'Fałsz']),
      },
    },
  },
};
