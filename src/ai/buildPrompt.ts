import type { QuizLanguage } from '../domain';
import type { Locale } from '../i18n';
import { PROMPT_HINTS, PROMPT_KINDS, type PromptDelivery, type PromptKind, type PromptRules } from './promptHints';

export type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'mixed'];

export type PromptOptions = {
  topic: string;
  language: QuizLanguage;
  extraLanguages: QuizLanguage[];
  count: number;
  difficulty: Difficulty;
  kinds: PromptKind[];
  /** Which room rules the quiz should suggest (default: the assistant decides). */
  rules?: PromptRules;
  /** Question kinds that are not answered by everybody at once, to mix in. */
  deliveries?: PromptDelivery[];
  /** The links in the notes are song clips for name-that-tune questions (implies media). */
  musicClips?: boolean;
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

type Copy = {
  intro: (topic: string) => string;
  language: (name: string, translations: string[]) => string;
  size: (count: number, difficulty: string) => string;
  kinds: (kinds: string, mixes: boolean) => string;
  notes: (notes: string) => string;
  spec: (url: string) => string;
  formatStart: string;
  formatEnd: string;
  checkTitle: string;
  checks: (count: number, translations: boolean) => string[];
  output: string;
};

const COPY: Record<Locale, Copy> = {
  en: {
    intro: (topic) => `Create a quiz for the TapQuiz app about: ${topic}`,
    language: (name, translations) => `Quiz language: ${name}.${translations.length ? ` Also add translations (the "translations" field): ${translations.join(', ')}.` : ''}`,
    size: (count, difficulty) => `Number of questions: ${count}. Difficulty: ${difficulty}.`,
    kinds: (kinds, mixes) => `Question types to use: ${kinds}.${mixes ? ' Use every one of them at least once (if the number of questions allows) and spread them roughly evenly, in a mixed order.' : ''}`,
    notes: (notes) => `Extra notes: ${notes}`,
    spec: (url) => `Format specification: ${url} (plain text: ${url}quiz-format.txt). If you cannot open links, follow the specification below.`,
    formatStart: '--- TapQuiz format ---',
    formatEnd: '--- end of format ---',
    checkTitle: 'Before you reply, check your quiz against this list and fix what does not match:',
    checks: (count, translations) => [
      `Exactly ${count} questions, with unique ids q1, q2, ...`,
      'Every "correctOptionIndex" points at the right entry of "options" (0-based); the correct answer is NOT always first.',
      'Lengths: title up to 70, description up to 180, question text up to 300, each option up to 150 characters.',
      'Every fact is true and every question has exactly one defensible answer; leave out anything you are unsure of.',
      'Plain text in all strings (no Markdown); double quotes, no comments, no trailing commas.',
      ...(translations ? ['Each translation has the same question ids and exactly the same number and order of options as the original.'] : []),
    ],
    output: 'Reply with ONE JSON object in a single ```json code block and nothing else: no text before or after it. If the quiz would be too long to finish, write fewer questions instead of cutting the JSON off.',
  },
  pl: {
    intro: (topic) => `Stwórz quiz dla aplikacji TapQuiz na temat: ${topic}`,
    language: (name, translations) => `Język quizu: ${name}.${translations.length ? ` Dodaj też tłumaczenia (pole "translations"): ${translations.join(', ')}.` : ''}`,
    size: (count, difficulty) => `Liczba pytań: ${count}. Trudność: ${difficulty}.`,
    kinds: (kinds, mixes) => `Użyj typów pytań: ${kinds}.${mixes ? ' Wykorzystaj każdy z nich co najmniej raz (jeśli liczba pytań na to pozwala) i rozłóż je mniej więcej równo, w mieszanej kolejności.' : ''}`,
    notes: (notes) => `Dodatkowe życzenia: ${notes}`,
    spec: (url) => `Specyfikacja formatu: ${url} (wersja tekstowa: ${url}quiz-format.txt). Jeśli nie możesz otworzyć linku, trzymaj się specyfikacji poniżej.`,
    formatStart: '--- Format TapQuiz ---',
    formatEnd: '--- koniec formatu ---',
    checkTitle: 'Zanim odpowiesz, sprawdź quiz według tej listy i popraw to, co się nie zgadza:',
    checks: (count, translations) => [
      `Dokładnie ${count} pytań, z unikalnymi id q1, q2, ...`,
      'Każde "correctOptionIndex" wskazuje właściwy element "options" (licząc od 0); poprawna odpowiedź NIE jest zawsze pierwsza.',
      'Długości: tytuł do 70, opis do 180, treść pytania do 300, każda opcja do 150 znaków.',
      'Wszystkie fakty są prawdziwe, a każde pytanie ma dokładnie jedną uzasadnioną odpowiedź; pomiń to, czego nie jesteś pewien.',
      'W tekstach zwykły tekst (bez Markdown); cudzysłowy proste, bez komentarzy i bez przecinków na końcu list.',
      ...(translations ? ['Każde tłumaczenie ma te same id pytań oraz dokładnie tyle samo opcji, w tej samej kolejności, co oryginał.'] : []),
    ],
    output: 'Odpowiedz JEDNYM obiektem JSON w jednym bloku kodu ```json i niczym więcej: bez tekstu przed ani po nim. Jeśli quiz byłby zbyt długi, napisz mniej pytań zamiast urywać JSON.',
  },
};

export function buildPrompt(options: PromptOptions): string {
  const { locale } = options;
  const copy = COPY[locale];
  const language = LANGUAGE_NAME[locale];
  const topic = options.topic.trim() || (locale === 'pl' ? '[TEMAT]' : '[TOPIC]');
  const kindList: PromptKind[] = options.kinds.length ? options.kinds : PROMPT_KINDS.filter((kind) => kind !== 'ORAL');
  const hints = PROMPT_HINTS[locale];
  const music = options.musicClips === true;
  const media = options.useMedia === true || music;
  const translations = options.extraLanguages.filter((extra) => extra !== options.language);
  const notes = options.notes.trim();
  const lines = [
    copy.intro(topic),
    copy.language(language[options.language], translations.map((extra) => language[extra])),
    copy.size(options.count, DIFFICULTY_NAME[locale][options.difficulty]),
    copy.kinds(kindList.join(', '), kindList.length > 1),
    ...kindList.map((kind) => `- ${hints.kinds[kind]}`),
    hints.rules[options.rules ?? 'auto'],
    ...(options.deliveries ?? []).map((delivery) => hints.deliveries[delivery]),
    ...(media ? [hints.media] : []),
    ...(music ? [hints.music] : []),
    hints.look,
    ...(notes ? [copy.notes(notes)] : []),
    '',
    copy.spec(options.docsUrl),
  ];
  // The format goes before the checklist and the output rule, so the last thing the assistant reads is what to return.
  if (options.includeFormat) lines.push('', copy.formatStart, options.formatText.trim(), copy.formatEnd);
  lines.push('', copy.checkTitle, ...copy.checks(options.count, translations.length > 0).map((check) => `- ${check}`), '', copy.output);
  return lines.join('\n');
}
