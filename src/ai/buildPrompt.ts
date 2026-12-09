import { QUESTION_KINDS, type QuestionKind, type QuizLanguage } from '../domain';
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
  /** The user will supply image/audio/YouTube links in the notes, and the assistant should attach them to questions. */
  useMedia?: boolean;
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

const KIND_HINT: Record<Locale, Record<QuestionKind, string>> = {
  en: {
    CHOICE: 'CHOICE: 2-4 options, one correct; vary its position',
    TRUE_FALSE: 'TRUE_FALSE: a statement with exactly two options ("True"/"False")',
    ORDERING: 'ORDERING: 2-4 items listed in the correct order (the app shuffles them)',
    SLIDER: 'SLIDER: a numeric answer with "slider" {min,max,step,correct,tolerance}, options []',
    TEXT: 'TEXT: a short free answer with "acceptedAnswers" (synonyms), options []',
  },
  pl: {
    CHOICE: 'CHOICE: 2-4 odpowiedzi, jedna poprawna; zmieniaj jej pozycję',
    TRUE_FALSE: 'TRUE_FALSE: twierdzenie i dokładnie dwie opcje ("Prawda"/"Fałsz")',
    ORDERING: 'ORDERING: 2-4 elementy w poprawnej kolejności (aplikacja je pomiesza)',
    SLIDER: 'SLIDER: odpowiedź liczbowa z obiektem "slider" {min,max,step,correct,tolerance}, options []',
    TEXT: 'TEXT: krótka odpowiedź tekstowa z "acceptedAnswers" (synonimy), options []',
  },
};

export function buildPrompt(options: PromptOptions): string {
  const { locale } = options;
  const language = LANGUAGE_NAME[locale];
  const topic = options.topic.trim() || (locale === 'pl' ? '[TEMAT]' : '[TOPIC]');
  const kindList: QuestionKind[] = options.kinds.length ? options.kinds : [...QUESTION_KINDS];
  const kinds = kindList.join(', ');
  const hints = KIND_HINT[locale];
  const kindLines = kindList.map((kind) => `- ${hints[kind]}`);
  const mixes = kindList.length > 1;
  const media = options.useMedia === true;
  const translations = options.extraLanguages.filter((extra) => extra !== options.language);
  const notes = options.notes.trim();
  const url = options.docsUrl;
  const lines = locale === 'pl'
    ? [
      `Stwórz quiz dla aplikacji TapQuiz na temat: ${topic}`,
      `Język quizu: ${language[options.language]}.${translations.length ? ` Dodaj też tłumaczenia (pole "translations"): ${translations.map((extra) => language[extra]).join(', ')}.` : ''}`,
      `Liczba pytań: ${options.count}. Trudność: ${DIFFICULTY_NAME.pl[options.difficulty]}.`,
      `Użyj typów pytań: ${kinds}.${mixes ? ` Wykorzystaj każdy z nich co najmniej raz (jeśli liczba pytań na to pozwala) i rozłóż je mniej więcej równo, w mieszanej kolejności.` : ''}`,
      ...kindLines,
      ...(media ? ['Media: do pytań dołącz linki podane w dodatkowych życzeniach (imageUrl, audioUrl albo youtubeVideoId; opcjonalnie audioStartSec/audioEndSec). Używaj WYŁĄCZNIE linków podanych przeze mnie, niczego nie wymyślaj.'] : []),
      ...(notes ? [`Dodatkowe życzenia: ${notes}`] : []),
      '',
      `Specyfikacja formatu: ${url} (wersja tekstowa: ${url}quiz-format.txt). Jeśli nie możesz otworzyć linku, trzymaj się specyfikacji poniżej.`,
      'Odpowiedz JEDNYM obiektem JSON w jednym bloku kodu ```json, dokładnie zgodnym ze specyfikacją. Sprawdź, czy wszystkie odpowiedzi są zgodne z faktami i jednoznaczne.',
    ]
    : [
      `Create a quiz for the TapQuiz app about: ${topic}`,
      `Quiz language: ${language[options.language]}.${translations.length ? ` Also add translations (the "translations" field): ${translations.map((extra) => language[extra]).join(', ')}.` : ''}`,
      `Number of questions: ${options.count}. Difficulty: ${DIFFICULTY_NAME.en[options.difficulty]}.`,
      `Question types to use: ${kinds}.${mixes ? ' Use every one of them at least once (if the number of questions allows) and spread them roughly evenly, in a mixed order.' : ''}`,
      ...kindLines,
      ...(media ? ['Media: attach the links I give in the extra wishes to the matching questions (imageUrl, audioUrl or youtubeVideoId; optionally audioStartSec/audioEndSec). Use ONLY links I supplied; never invent any.'] : []),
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
