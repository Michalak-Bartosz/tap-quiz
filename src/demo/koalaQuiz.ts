import type { Quiz } from '../domain';
import { demoQuestion as q, pl, youtubeClip } from './demoBuilders';
import { KOALA_CLIMBING_IMAGE, KOALA_JOEY_IMAGE, KOALA_MOTION_VIDEO, KOALA_WALKING_IMAGE, YOUTUBE_KOALA_JOEY } from './demoMedia';

/**
 * The classroom demo: everybody answers every question, the Host reveals after each one (the LESSON rules). It shows
 * every question type that does not need the buzzer: choice with 2, 3 and 4 answers, true/false, ordering, sliders
 * (whole and half steps, with and without tolerance), free text, pictures (also zoomed in), a video file and a YouTube
 * clip, with a mix of time limits and point weights.
 */
export const koalaQuiz: Quiz = {
  id: 'demo-koala',
  language: 'en',
  title: 'Koala quiz',
  description: 'Sleepy, fussy and not a bear: how well do you know Australia’s most famous marsupial?',
  icon: 'koala',
  color: 'teal',
  suggestedRules: 'LESSON',
  questions: [
    q('koala-q1', 'Where do wild koalas live?', ['Only in Tasmania', 'Madagascar', 'Eastern and south-eastern Australia', 'Papua New Guinea'], {
      correctOptionIndex: 2, imageUrl: KOALA_WALKING_IMAGE, imageAlt: 'A grey animal with large round ears walking along a branch.', timeLimit: 15, pointsWeight: 1,
    }),
    q('koala-q2', 'A koala is a type of bear.', ['True', 'False'], { kind: 'TRUE_FALSE', correctOptionIndex: 1, timeLimit: 10, pointsWeight: 0.5 }),
    q('koala-q3', 'Zoomed in: whose face is this?', ['Wombat', 'Koala', 'Sloth'], {
      correctOptionIndex: 1, imageUrl: KOALA_CLIMBING_IMAGE, imageAlt: 'A grey-brown animal holding on to a tree trunk.',
      imageFocus: { x: 0.49, y: 0.3 }, imageZoom: 3, timeLimit: 15, pointsWeight: 1,
    }),
    q('koala-q4', 'How many hours a day does a koala sleep?', [], {
      kind: 'SLIDER', slider: { min: 0, max: 24, step: 1, correct: 20, tolerance: 2 }, timeLimit: 25, pointsWeight: 1.5,
    }),
    q('koala-q5', 'Put the start of a joey’s life in order.', [
      'It is born as small as a jellybean', 'It crawls into the pouch and latches on', 'It leaves the pouch after about six months', 'It rides on its mother’s back',
    ], { kind: 'ORDERING', imageUrl: KOALA_JOEY_IMAGE, imageAlt: 'Two koalas close together in the fork of a tree.', timeLimit: 45, pointsWeight: 2 }),
    q('koala-q6', 'How long is a newborn joey, in centimetres?', [], {
      kind: 'SLIDER', slider: { min: 0, max: 10, step: 0.5, correct: 2, tolerance: 0.5 }, timeLimit: 20, pointsWeight: 1,
    }),
    q('koala-q7', 'Leaves of which tree make up a koala’s diet?', [], {
      kind: 'TEXT', acceptedAnswers: ['Eucalyptus', 'Eucalypt', 'Gum tree'], timeLimit: 30, pointsWeight: 2,
    }),
    q('koala-q8', 'What is the koala in this clip doing?', ['Eating leaves', 'Sleeping in a fork', 'Climbing along a branch', 'Grooming its fur'], {
      correctOptionIndex: 2, audioSourceType: 'url', audioUrl: KOALA_MOTION_VIDEO, audioStartSec: 0, audioDurationSec: 8, timeLimit: 20, pointsWeight: 1.5,
    }),
    q('koala-q9', 'Where does this young koala spend its first months?', ['In a leafy nest', 'In its mother’s pouch', 'In a tree hollow', 'In a burrow'], {
      correctOptionIndex: 1, ...youtubeClip(YOUTUBE_KOALA_JOEY, 'both', 0, 8), timeLimit: 20, pointsWeight: 1.5,
    }),
    q('koala-q10', 'How do koalas get most of their water?', ['They drink at rivers several times a day', 'Mostly from the leaves they eat'], {
      correctOptionIndex: 1, timeLimit: 15, pointsWeight: 1,
    }),
    q('koala-q11', 'How many days does a koala pregnancy last?', [], {
      kind: 'SLIDER', slider: { min: 20, max: 50, step: 1, correct: 35, tolerance: 2 }, timeLimit: 30, pointsWeight: 1.5,
    }),
    q('koala-q12', 'Which animal is the koala’s closest living relative?', [], {
      kind: 'TEXT', acceptedAnswers: ['Wombat', 'Wombats'], timeLimit: 30, pointsWeight: 2.5,
    }),
    q('koala-q13', 'In 2022 Australia listed koalas in Queensland, New South Wales and the ACT as…', ['Extinct', 'Endangered', 'Vulnerable', 'Common'], {
      correctOptionIndex: 1, timeLimit: 20, pointsWeight: 2,
    }),
  ],
  translations: {
    pl: {
      title: 'Quiz o koalach',
      description: 'Śpiochy, wybredne i wcale nie misie: jak dobrze znasz najsłynniejszego australijskiego torbacza?',
      questions: {
        'koala-q1': pl('Gdzie żyją dzikie koale?', ['Tylko na Tasmanii', 'Na Madagaskarze', 'We wschodniej i południowo-wschodniej Australii', 'W Papui-Nowej Gwinei']),
        'koala-q2': pl('Koala to gatunek niedźwiedzia.', ['Prawda', 'Fałsz']),
        'koala-q3': pl('Z bliska: czyja to twarz?', ['Wombata', 'Koali', 'Leniwca']),
        'koala-q4': pl('Ile godzin na dobę śpi koala?'),
        'koala-q5': pl('Ułóż w kolejności początek życia małego koali.', [
          'Rodzi się wielkości żelkowej fasolki', 'Wspina się do torby i przyczepia do sutka', 'Po około sześciu miesiącach wychodzi z torby', 'Jeździ na plecach mamy',
        ]),
        'koala-q6': pl('Ile centymetrów ma nowo narodzony koala?'),
        'koala-q7': pl('Liście jakiego drzewa są pokarmem koali?', [], { acceptedAnswers: ['Eukaliptus', 'Eukaliptusa', 'Eukaliptusowe'] }),
        'koala-q8': pl('Co robi koala na tym nagraniu?', ['Je liście', 'Śpi w rozwidleniu gałęzi', 'Wspina się po gałęzi', 'Czyści sierść']),
        'koala-q9': pl('Gdzie ten młody koala spędza pierwsze miesiące życia?', ['W gnieździe z liści', 'W torbie mamy', 'W dziupli', 'W norze']),
        'koala-q10': pl('Skąd koale biorą większość wody?', ['Piją z rzek kilka razy dziennie', 'Głównie z liści, które jedzą']),
        'koala-q11': pl('Ile dni trwa ciąża koali?'),
        'koala-q12': pl('Jakie zwierzę jest najbliższym żyjącym krewnym koali?', [], { acceptedAnswers: ['Wombat', 'Wombaty', 'Wombata'] }),
        'koala-q13': pl('W 2022 roku Australia uznała koale w Queensland, Nowej Południowej Walii i ACT za…', ['Wymarłe', 'Zagrożone wymarciem', 'Narażone', 'Pospolite']),
      },
    },
  },
};
