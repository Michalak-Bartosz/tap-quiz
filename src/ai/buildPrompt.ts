import type { QuestionKind, QuizLanguage } from '../domain';
import type { Locale } from '../i18n';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'mixed'];

export type PromptOptions = {
  topic: string;
  language: QuizLanguage;
  extraLanguages: QuizLanguage[];
  count: number;
  difficulty: Difficulty;
  kinds: QuestionKind[];
  notes: string;
  /** Embed the compact format specification, so assistants that cannot open links still know the format. */
  includeFormat: boolean;
  docsUrl: string;
  formatText: string;
  locale: Locale;
};

const LANGUAGE_NAME: Record<Locale, Record<QuizLanguage, string>> = {
  en: { en: 'English', pl: 'Polish' },
  pl: { en: 'angielski', pl: 'polski' },
};
const DIFFICULTY_NAME: Record<Locale, Record<Difficulty, string>> = {
  en: { easy: 'easy', medium: 'medium', hard: 'hard', mixed: 'mixed (from easy to hard)' },
  pl: { easy: 'łatwy', medium: 'średni', hard: 'trudny', mixed: 'mieszany (od łatwych do trudnych)' },
};

export function buildPrompt(options: PromptOptions): string {
  const { locale } = options;
  const language = LANGUAGE_NAME[locale];
  const topic = options.topic.trim() || (locale === 'pl' ? '[TEMAT]' : '[TOPIC]');
  const kinds = options.kinds.length ? options.kinds.join(', ') : 'CHOICE, TRUE_FALSE, ORDERING, SLIDER, TEXT';
  const translations = options.extraLanguages.filter((extra) => extra !== options.language);
  const notes = options.notes.trim();
  const url = options.docsUrl;
  const lines = locale === 'pl'
    ? [
      `Stwórz quiz dla aplikacji TapQuiz na temat: ${topic}`,
      `Język quizu: ${language[options.language]}.${translations.length ? ` Dodaj też tłumaczenia (pole "translations"): ${translations.map((extra) => language[extra]).join(', ')}.` : ''}`,
      `Liczba pytań: ${options.count}. Trudność: ${DIFFICULTY_NAME.pl[options.difficulty]}.`,
      `Użyj typów pytań: ${kinds}. Jeśli to pasuje, mieszaj typy.`,
      ...(notes ? [`Dodatkowe życzenia: ${notes}`] : []),
      '',
      `Specyfikacja formatu: ${url} (wersja tekstowa: ${url}quiz-format.txt). Jeśli nie możesz otworzyć linku, trzymaj się specyfikacji poniżej.`,
      'Odpowiedz JEDNYM obiektem JSON w jednym bloku kodu ```json, dokładnie zgodnym ze specyfikacją. Sprawdź, czy wszystkie odpowiedzi są zgodne z faktami i jednoznaczne.',
    ]
    : [
      `Create a quiz for the TapQuiz app about: ${topic}`,
      `Quiz language: ${language[options.language]}.${translations.length ? ` Also add translations (the "translations" field): ${translations.map((extra) => language[extra]).join(', ')}.` : ''}`,
      `Number of questions: ${options.count}. Difficulty: ${DIFFICULTY_NAME.en[options.difficulty]}.`,
      `Question types to use: ${kinds}. Mix the types where it makes sense.`,
      ...(notes ? [`Extra wishes: ${notes}`] : []),
      '',
      `Format specification: ${url} (plain text: ${url}quiz-format.txt). If you cannot open links, follow the specification below.`,
      'Reply with ONE JSON object in a single ```json code block that follows the specification exactly. Double-check that all answers are factually correct and unambiguous.',
    ];
  if (options.includeFormat) {
    lines.push('', '--- TapQuiz format ---', options.formatText.trim(), '--- end of format ---');
  }
  return lines.join('\n');
}
