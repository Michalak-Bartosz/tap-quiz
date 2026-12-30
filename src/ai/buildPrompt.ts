import type { QuizLanguage } from '../domain';
import type { Locale } from '../i18n';
import { PROMPT_HINTS, PROMPT_KINDS, type PromptDelivery, type PromptKind, type PromptLink, type PromptMedia, type PromptRules, type PromptTone } from './promptHints';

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
  /** Name that tune: the questions about songs play a clip of them. */
  musicClips?: boolean;
  /** Who the quiz is for (free text), and the voice of the questions. */
  audience?: string;
  tone?: PromptTone;
  /** Order from easy to hard, with rising points. */
  ramp?: boolean;
  /** An exact number of questions per kind; the kinds with 0 are not used and `count` is ignored. */
  kindCounts?: Partial<Record<PromptKind, number>>;
  /** Options of every CHOICE question. */
  choiceOptions?: 2 | 3 | 4;
  /** Typical time limit in seconds, or one per question kind. */
  timeLimit?: number;
  timeLimits?: Partial<Record<PromptKind, number>>;
  /** Every question is answered the same way: all at once (explicit), only by buzzer, or only by one picked player. */
  deliveryOnly?: PromptDelivery | 'everyone';
  /** Percent of the questions that use the chosen deliveries. */
  deliveryShare?: number;
  /** Links the assistant may attach, each with a short note on what it is. */
  links?: PromptLink[];
  /** A fixed title, icon and colour (otherwise the assistant picks). */
  title?: string;
  icon?: string;
  color?: string;
  /** Things to leave out. */
  avoid?: string;
  notes: string;
  /** Where pictures, films and music come from (default: the assistant looks for them). */
  media?: PromptMedia;
  /** Adding to an existing quiz instead of writing a new one: its title and the texts of the questions it already has. */
  addTo?: { title: string; questions: string[] };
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
  checkMulti: string;
  output: string;
  addIntro: (topic: string, title: string, count: number) => string;
  existing: (list: string) => string;
  checkNew: string;
  addOutput: (title: string, count: number) => string;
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
      'Plain text in all strings (no Markdown, footnotes or citation marks); links are bare URLs; double quotes, no comments, no trailing commas.',
      ...(translations ? ['Each translation has the same question ids and exactly the same number and order of options as the original.'] : []),
    ],
    addIntro: (topic, title, count) => `Write ${count} new ${count === 1 ? 'question' : 'questions'} to add to an existing TapQuiz quiz ${title ? `titled "${title}"` : 'that has no title yet'}. Topic: ${topic}.`,
    existing: (list) => `The quiz already has these questions. Do not repeat or paraphrase them:\n${list}`,
    checkNew: 'None of the new questions repeats or paraphrases an existing one.',
    checkMulti: 'Every MULTI question lists all its correct options (at least two) in "correctOptionIndexes", and every option left out is clearly wrong.',
    addOutput: (title, count) => `Reply with ONE JSON object in a single \`\`\`json code block and nothing else: "title" set to ${title ? `"${title}"` : 'a short title that fits the questions'} and "questions" holding ONLY the ${count} new ${count === 1 ? 'question' : 'questions'} (ids q1, q2, ...), without the existing ones. No text before or after the block.`,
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
      'W tekstach zwykły tekst (bez Markdown, przypisów i oznaczeń cytowań); linki to same adresy URL; cudzysłowy proste, bez komentarzy i bez przecinków na końcu list.',
      ...(translations ? ['Każde tłumaczenie ma te same id pytań oraz dokładnie tyle samo opcji, w tej samej kolejności, co oryginał.'] : []),
    ],
    addIntro: (topic, title, count) => `Napisz ${count} ${count === 1 ? 'nowe pytanie' : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'nowe pytania' : 'nowych pytań'} do dodania do istniejącego quizu TapQuiz ${title ? `o tytule „${title}”` : 'bez nadanego tytułu'}. Temat: ${topic}.`,
    existing: (list) => `Quiz ma już te pytania. Nie powtarzaj ich ani nie parafrazuj:\n${list}`,
    checkNew: 'Żadne z nowych pytań nie powtarza ani nie parafrazuje istniejącego.',
    checkMulti: 'Każde pytanie MULTI ma w "correctOptionIndexes" wszystkie poprawne opcje (co najmniej dwie), a każda pominięta jest jednoznacznie błędna.',
    addOutput: (title, count) => `Odpowiedz JEDNYM obiektem JSON w jednym bloku kodu \`\`\`json i niczym więcej: "title" ustaw na ${title ? `„${title}”` : 'krótki tytuł pasujący do pytań'}, a w "questions" umieść WYŁĄCZNIE ${count} ${count === 1 ? 'nowe pytanie' : 'nowych pytań'} (id q1, q2, ...), bez istniejących. Bez tekstu przed ani po bloku.`,
    output: 'Odpowiedz JEDNYM obiektem JSON w jednym bloku kodu ```json i niczym więcej: bez tekstu przed ani po nim. Jeśli quiz byłby zbyt długi, napisz mniej pytań zamiast urywać JSON.',
  },
};

export function buildPrompt(options: PromptOptions): string {
  const { locale } = options;
  const copy = COPY[locale];
  const language = LANGUAGE_NAME[locale];
  const hints = PROMPT_HINTS[locale];
  const adding = options.addTo;
  const topic = options.topic.trim() || adding?.title.trim() || (locale === 'pl' ? '[TEMAT]' : '[TOPIC]');
  const exact = Object.entries(options.kindCounts ?? {}).filter(([, amount]) => (amount ?? 0) > 0) as [PromptKind, number][];
  const kindList: PromptKind[] = exact.length
    ? PROMPT_KINDS.filter((kind) => exact.some(([entry]) => entry === kind))
    : options.kinds.length ? options.kinds : PROMPT_KINDS.filter((kind) => kind !== 'ORAL');
  const count = exact.length ? exact.reduce((sum, [, amount]) => sum + amount, 0) : options.count;
  const timeLimits = PROMPT_KINDS.filter((kind) => kindList.includes(kind)).flatMap((kind) => options.timeLimits?.[kind] ? [[kind, options.timeLimits[kind]] as const] : []);
  const links = (options.links ?? []).filter((link) => link.url.trim());
  const music = options.musicClips === true;
  // Song clips cannot do without media.
  const media = music && options.media === 'none' ? 'find' : options.media ?? 'find';
  const translations = options.extraLanguages.filter((extra) => extra !== options.language);
  const notes = options.notes.trim();
  const audience = options.audience?.trim();
  const avoid = options.avoid?.trim();
  const title = options.title?.trim();
  const share = options.deliveryShare ?? 25;
  // These presets set the way of answering themselves: "everybody at once" would contradict what they ask for.
  const presetDecidesWhoAnswers = !adding && ['MELODY', 'DUEL', 'ELIMINATION'].includes(options.rules ?? 'auto');
  const existingList = (adding?.questions ?? []).map((text, index) => `${index + 1}. ${text}`).join('\n');
  const lines = [
    adding ? copy.addIntro(topic, adding.title.trim(), count) : copy.intro(topic),
    ...(media === 'find' ? ['', hints.searchFirst, ''] : []),
    ...(adding && existingList ? [copy.existing(existingList)] : []),
    copy.language(language[options.language], translations.map((extra) => language[extra])),
    ...(title && !adding ? [hints.title(title)] : []),
    copy.size(count, DIFFICULTY_NAME[locale][options.difficulty]),
    ...(audience ? [hints.audience(audience)] : []),
    ...(options.tone && options.tone !== 'neutral' ? [hints.tones[options.tone]] : []),
    ...(options.ramp ? [hints.ramp] : []),
    copy.kinds(kindList.join(', '), kindList.length > 1 && !exact.length),
    ...(exact.length ? [hints.counts(exact.map(([kind, amount]) => `${amount} × ${kind}`).join(', '))] : []),
    ...kindList.map((kind) => `- ${hints.kinds[kind]}`),
    ...(options.choiceOptions && kindList.includes('CHOICE') ? [hints.choiceOptions(options.choiceOptions)] : []),
    ...(options.timeLimit ? [hints.timeLimit(options.timeLimit)] : []),
    ...(timeLimits.length ? [hints.timeLimits(timeLimits.map(([kind, seconds]) => `${kind} ${seconds} s`).join(', '))] : []),
    ...(adding ? [] : [hints.rules[options.rules ?? 'auto']]),
    ...(options.deliveryOnly === 'everyone' ? (presetDecidesWhoAnswers ? [] : [hints.everyone]) : options.deliveryOnly ? [hints.deliveryOnly[options.deliveryOnly]] : (options.deliveries ?? []).map((delivery) => hints.deliveries[delivery](share))),
    ...(adding ? [] : [hints.appearance(options.icon ?? '', options.color ?? '')]),
    ...(avoid ? [hints.avoid(avoid)] : []),
    ...(notes ? [copy.notes(notes)] : []),
    '',
    hints.quality,
    '',
    hints.media[media],
    ...(links.length && media !== 'none' ? [hints.links(links.map((link, index) => `${index + 1}. ${link.url.trim()}${link.note.trim() ? ` (${link.note.trim()})` : ''}`).join('\n'))] : []),
    // A quiz on any topic may turn out to ask about songs, so the song rules come whenever the assistant can find one.
    ...(music || media === 'find' ? ['', hints.music] : []),
    '',
    copy.spec(options.docsUrl),
  ];
  // The format goes before the checklist and the output rule, so the last thing the assistant reads is what to return.
  if (options.includeFormat) lines.push('', copy.formatStart, options.formatText.trim(), copy.formatEnd);
  lines.push('', copy.checkTitle, ...[...copy.checks(count, translations.length > 0), ...(kindList.includes('MULTI') ? [copy.checkMulti] : []), ...(media === 'find' ? [hints.checkMedia] : []), ...(adding ? [copy.checkNew] : [])].map((check) => `- ${check}`), '', adding ? copy.addOutput(adding.title.trim(), count) : copy.output, ...(media === 'find' ? [hints.searchException] : []));
  return lines.join('\n');
}
