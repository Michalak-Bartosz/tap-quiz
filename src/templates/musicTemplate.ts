import type { Quiz } from '../domain';
import { demoQuestion as q, pl } from '../demo/demoBuilders';

/**
 * A "name that tune" round on the buzzer (the MELODY rules). The questions are written without clips; the author adds a
 * YouTube clip to each one (and can turn on the auction before a clip) in the editor.
 */
export const musicTemplate: Omit<Quiz, 'id'> = {
  language: 'en',
  title: 'Music quiz with buzzers',
  description: 'Name that tune: the first to buzz in answers, the Host judges. Add a clip to each question to play it.',
  icon: 'music',
  color: 'indigo',
  suggestedRules: 'MELODY',
  questions: [
    q('t-music-1', 'Name the artist and the song.', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { answerSec: 15, wrongPenalty: 0.25 },
      parts: [
        { id: 'artist', label: 'Artist', value: 'Queen', visibility: 'hidden' },
        { id: 'title', label: 'Title', value: 'Bohemian Rhapsody', visibility: 'hidden' },
      ], timeLimit: 30, pointsWeight: 2,
    }),
    q('t-music-2', 'Which band is this? (Add a clip to play it.)', [], {
      kind: 'ORAL', delivery: 'buzzer', buzzer: { answerSec: 10, wrongPenalty: 0.25 },
      parts: [{ id: 'band', label: 'Band', value: 'The Beatles', visibility: 'hidden' }], timeLimit: 25, pointsWeight: 1,
    }),
    q('t-music-3', 'Which instrument has 88 keys?', ['Guitar', 'Piano', 'Violin', 'Harp'], {
      correctOptionIndex: 1, delivery: 'buzzer', buzzer: { answerSec: 8, dropWrongTile: true, wrongPenalty: 0.5 }, timeLimit: 15,
    }),
    q('t-music-4', 'Which decade was disco at its peak?', [], {
      kind: 'TEXT', acceptedAnswers: ['1970s', '70s', 'Seventies', '1970'], delivery: 'buzzer', buzzer: { answerSec: 12, wrongPenalty: 0.25 }, timeLimit: 20, pointsWeight: 1.5,
    }),
  ],
  translations: {
    pl: {
      title: 'Quiz muzyczny z buzzerami',
      description: 'Jaka to melodia: odpowiada ten, kto pierwszy wciśnie buzzer, a Host ocenia. Dodaj do pytań nagrania, żeby je odtwarzać.',
      questions: {
        't-music-1': pl('Podaj wykonawcę i tytuł utworu.', [], { parts: { artist: { label: 'Wykonawca', value: 'Queen' }, title: { label: 'Tytuł', value: 'Bohemian Rhapsody' } } }),
        't-music-2': pl('Jaki to zespół? (Dodaj nagranie, żeby je odtworzyć.)', [], { parts: { band: { label: 'Zespół', value: 'The Beatles' } } }),
        't-music-3': pl('Który instrument ma 88 klawiszy?', ['Gitara', 'Pianino', 'Skrzypce', 'Harfa']),
        't-music-4': pl('W której dekadzie disco było na szczycie?', [], { acceptedAnswers: ['Lata 70', 'Lata siedemdziesiąte', '1970', 'Lata 70.'] }),
      },
    },
  },
};
