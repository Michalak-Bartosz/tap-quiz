import type { Quiz } from '../domain';
import { demoQuestion as q, pl, youtubeClip } from './demoBuilders';
import { YOUTUBE_KOALA_BELLOW, YOUTUBE_KOALA_SOUND } from './demoMedia';

/**
 * The buzzer demo (the MELODY rules: whoever buzzes in first answers, a wrong answer costs a quarter of the points).
 * It shows the spoken-answer question the Host judges (one part, several parts, hinted parts), the auction before a clip,
 * a quick guess where the clock starts with the clip, and choice, true/false and text questions on the buzzer.
 */
export const buzzerQuiz: Quiz = {
  id: 'demo-buzzer',
  language: 'en',
  title: 'Buzzer round',
  description: 'Fingers on the buzzers: spoken answers, a clip auction and quick guesses about koalas and beavers.',
  icon: 'mic',
  color: 'indigo',
  suggestedRules: 'MELODY',
  questions: [
    q('buzzer-q1', 'Which Australian marsupial is wrongly called a bear?', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { answerSec: 10, wrongPenalty: 0.25 },
      parts: [{ id: 'animal', label: 'Animal', value: 'Koala', visibility: 'hidden' }], timeLimit: 20, pointsWeight: 1,
    }),
    q('buzzer-q2', 'Give the Latin name of the koala, genus first.', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { answerSec: 20, afterWrong: 'restart', wrongPenalty: 0.25 },
      parts: [
        { id: 'genus', label: 'Genus', value: 'Phascolarctos', visibility: 'hint' },
        { id: 'species', label: 'Species', value: 'cinereus', visibility: 'hidden' },
      ], timeLimit: 30, pointsWeight: 2,
    }),
    q('buzzer-q3', 'Name the two living species of beaver.', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { answerSec: 20, wrongPenalty: 0.25 },
      parts: [
        { id: 'north-america', label: 'Species of North America', value: 'North American (Canadian) beaver', visibility: 'hidden' },
        { id: 'eurasia', label: 'Species of Europe and Asia', value: 'Eurasian (European) beaver', visibility: 'hidden' },
      ], timeLimit: 30, pointsWeight: 2,
    }),
    q('buzzer-q4', 'Listen to this thunderous bellow: which sex makes it most often?', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { bid: true, answerSec: 10, afterWrong: 'resume', wrongPenalty: 0.25 },
      parts: [
        { id: 'animal', label: 'Animal', value: 'Koala', visibility: 'shown' },
        { id: 'sex', label: 'Who bellows', value: 'Males', visibility: 'hidden' },
      ], ...youtubeClip(YOUTUBE_KOALA_BELLOW, 'audio', 0, 12), timeLimit: 30, pointsWeight: 3,
    }),
    q('buzzer-q5', 'Quick guess: which animal makes this sound?', ['A wild boar', 'A koala', 'A tiger', 'A donkey'], {
      correctOptionIndex: 1, delivery: 'buzzer', buzzer: { answerSec: 8, afterWrong: 'resume', dropWrongTile: true, wrongPenalty: 0.5 },
      ...youtubeClip(YOUTUBE_KOALA_SOUND, 'audio', 0, 15), answerFromClipStart: true, timeLimit: 20, pointsWeight: 2,
    }),
    q('buzzer-q6', 'The beaver is a national emblem: of which country, and on which coin does it appear?', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { answerSec: 15, wrongPenalty: 0.25 },
      parts: [
        { id: 'country', label: 'Country', value: 'Canada', visibility: 'hidden', weight: 2 },
        { id: 'coin', label: 'Coin', value: 'The five-cent coin (nickel)', visibility: 'hidden', weight: 1 },
      ], timeLimit: 30, pointsWeight: 2,
    }),
    q('buzzer-q7', 'What is a beaver’s home called?', [], {
      kind: 'TEXT', acceptedAnswers: ['Lodge', 'Beaver lodge'], delivery: 'buzzer', buzzer: { answerSec: 15, wrongPenalty: 0.25 }, timeLimit: 25, pointsWeight: 1.5,
    }),
    q('buzzer-q8', 'What is a baby koala called?', ['A pup', 'A joey', 'A kit', 'A cub'], {
      correctOptionIndex: 1, delivery: 'buzzer', buzzer: { answerSec: 10, wrongPenalty: 0.25 }, timeLimit: 15, pointsWeight: 1,
    }),
    q('buzzer-q9', 'What is a baby beaver called?', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { answerSec: 10, wrongPenalty: 0.25 },
      parts: [{ id: 'name', label: 'Name', value: 'A kit', visibility: 'hint' }], timeLimit: 20, pointsWeight: 1,
    }),
  ],
  translations: {
    pl: {
      title: 'Runda z buzzerem',
      description: 'Palce na buzzerach: odpowiedzi ustne, licytacja przed nagraniem i szybkie zgadywanki o koalach i bobrach.',
      questions: {
        'buzzer-q1': pl('Który australijski torbacz jest błędnie nazywany niedźwiedziem?', [], { parts: { animal: { label: 'Zwierzę', value: 'Koala' } } }),
        'buzzer-q2': pl('Podaj łacińską nazwę koali, najpierw rodzaj.', [], { parts: { genus: { label: 'Rodzaj', value: 'Phascolarctos' }, species: { label: 'Gatunek', value: 'cinereus' } } }),
        'buzzer-q3': pl('Wymień dwa żyjące gatunki bobra.', [], {
          parts: {
            'north-america': { label: 'Gatunek z Ameryki Północnej', value: 'Bóbr kanadyjski (amerykański)' },
            eurasia: { label: 'Gatunek z Europy i Azji', value: 'Bóbr europejski' },
          },
        }),
        'buzzer-q4': pl('Posłuchaj tego gromkiego ryku: która płeć wydaje go najczęściej?', [], { parts: { animal: { label: 'Zwierzę', value: 'Koala' }, sex: { label: 'Kto ryczy', value: 'Samce' } } }),
        'buzzer-q5': pl('Szybki strzał: jakie zwierzę wydaje ten dźwięk?', ['Dzik', 'Koala', 'Tygrys', 'Osioł']),
        'buzzer-q6': pl('Bóbr jest symbolem narodowym: którego kraju i na jakiej monecie się pojawia?', [], {
          parts: { country: { label: 'Kraj', value: 'Kanada' }, coin: { label: 'Moneta', value: 'Moneta pięciocentowa (nikiel)' } },
        }),
        'buzzer-q7': pl('Jak nazywa się dom bobra?', [], { acceptedAnswers: ['Żeremie', 'Żeremia', 'Bobrowe żeremie'] }),
        'buzzer-q8': pl('Jak po angielsku nazywa się młode koali?', ['Pup', 'Joey', 'Kit', 'Cub']),
        'buzzer-q9': pl('Jak po angielsku nazywa się młode bobra?', [], { parts: { name: { label: 'Nazwa', value: 'Kit' } } }),
      },
    },
  },
};
