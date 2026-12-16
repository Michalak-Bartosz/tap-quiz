/** Catalog of quiz icons and colors: ids, categories and bilingual labels. */
import type { Locale } from '../i18n';

export const QUIZ_ICON_CATEGORIES = ['general', 'knowledge', 'culture', 'nature', 'life', 'world'] as const;
export type QuizIconCategory = typeof QUIZ_ICON_CATEGORIES[number];

export const QUIZ_ICON_CATEGORY_LABELS: Record<QuizIconCategory, { en: string; pl: string }> = {
  general: { en: 'General', pl: 'Ogólne' },
  knowledge: { en: 'Knowledge', pl: 'Wiedza' },
  culture: { en: 'Culture', pl: 'Kultura' },
  nature: { en: 'Nature', pl: 'Natura' },
  life: { en: 'Life', pl: 'Życie' },
  world: { en: 'World', pl: 'Świat' },
};

type Entry = { category: QuizIconCategory; en: string; pl: string };

export const QUIZ_ICON_CATALOG = {
  sparkle: { category: 'general', en: 'Sparkle', pl: 'Iskra' },
  trophy: { category: 'general', en: 'Trophy', pl: 'Puchar' },
  star: { category: 'general', en: 'Star', pl: 'Gwiazda' },
  bolt: { category: 'general', en: 'Lightning', pl: 'Błyskawica' },
  heart: { category: 'general', en: 'Heart', pl: 'Serce' },
  flag: { category: 'general', en: 'Flag', pl: 'Flaga' },
  target: { category: 'general', en: 'Target', pl: 'Cel' },
  bulb: { category: 'general', en: 'Idea', pl: 'Pomysł' },
  crown: { category: 'general', en: 'Crown', pl: 'Korona' },
  rocket: { category: 'general', en: 'Rocket', pl: 'Rakieta' },
  gift: { category: 'general', en: 'Gift', pl: 'Prezent' },
  question: { category: 'general', en: 'Question', pl: 'Pytanie' },
  book: { category: 'knowledge', en: 'Book', pl: 'Książka' },
  globe: { category: 'knowledge', en: 'Globe', pl: 'Globus' },
  atom: { category: 'knowledge', en: 'Atom', pl: 'Atom' },
  flask: { category: 'knowledge', en: 'Flask', pl: 'Kolba' },
  calculator: { category: 'knowledge', en: 'Calculator', pl: 'Kalkulator' },
  pencil: { category: 'knowledge', en: 'Pencil', pl: 'Ołówek' },
  cap: { category: 'knowledge', en: 'Graduation', pl: 'Dyplom' },
  chat: { category: 'knowledge', en: 'Languages', pl: 'Języki' },
  code: { category: 'knowledge', en: 'Code', pl: 'Kod' },
  music: { category: 'culture', en: 'Music', pl: 'Muzyka' },
  film: { category: 'culture', en: 'Film', pl: 'Film' },
  gamepad: { category: 'culture', en: 'Games', pl: 'Gry' },
  palette: { category: 'culture', en: 'Art', pl: 'Sztuka' },
  camera: { category: 'culture', en: 'Photo', pl: 'Fotografia' },
  mic: { category: 'culture', en: 'Microphone', pl: 'Mikrofon' },
  dice: { category: 'culture', en: 'Board games', pl: 'Planszówki' },
  koala: { category: 'nature', en: 'Koala', pl: 'Koala' },
  beaver: { category: 'nature', en: 'Beaver', pl: 'Bóbr' },
  leaf: { category: 'nature', en: 'Leaf', pl: 'Liść' },
  paw: { category: 'nature', en: 'Animals', pl: 'Zwierzęta' },
  fish: { category: 'nature', en: 'Fish', pl: 'Ryba' },
  flower: { category: 'nature', en: 'Flower', pl: 'Kwiat' },
  tree: { category: 'nature', en: 'Tree', pl: 'Drzewo' },
  sun: { category: 'nature', en: 'Sun', pl: 'Słońce' },
  moon: { category: 'nature', en: 'Moon', pl: 'Księżyc' },
  mountain: { category: 'nature', en: 'Mountain', pl: 'Góry' },
  drop: { category: 'nature', en: 'Water', pl: 'Woda' },
  fire: { category: 'nature', en: 'Fire', pl: 'Ogień' },
  ball: { category: 'life', en: 'Sport', pl: 'Sport' },
  bike: { category: 'life', en: 'Bike', pl: 'Rower' },
  coffee: { category: 'life', en: 'Coffee', pl: 'Kawa' },
  pizza: { category: 'life', en: 'Pizza', pl: 'Pizza' },
  pin: { category: 'world', en: 'Place', pl: 'Miejsce' },
  compass: { category: 'world', en: 'Compass', pl: 'Kompas' },
  landmark: { category: 'world', en: 'History', pl: 'Historia' },
  clock: { category: 'world', en: 'Time', pl: 'Czas' },
  shield: { category: 'world', en: 'Shield', pl: 'Tarcza' },
  key: { category: 'world', en: 'Key', pl: 'Klucz' },
} as const satisfies Record<string, Entry>;

export type QuizIconKey = keyof typeof QUIZ_ICON_CATALOG;
export const QUIZ_ICON_IDS = Object.keys(QUIZ_ICON_CATALOG) as unknown as readonly [QuizIconKey, ...QuizIconKey[]];

export const QUIZ_COLOR_CATALOG = {
  teal: { en: 'Teal', pl: 'Morski' },
  green: { en: 'Green', pl: 'Zielony' },
  sky: { en: 'Sky', pl: 'Błękitny' },
  blue: { en: 'Blue', pl: 'Niebieski' },
  indigo: { en: 'Indigo', pl: 'Indygo' },
  violet: { en: 'Violet', pl: 'Fioletowy' },
  plum: { en: 'Plum', pl: 'Śliwkowy' },
  rose: { en: 'Rose', pl: 'Różowy' },
  crimson: { en: 'Crimson', pl: 'Karmazyn' },
  coral: { en: 'Coral', pl: 'Koralowy' },
  amber: { en: 'Amber', pl: 'Bursztyn' },
  slate: { en: 'Slate', pl: 'Grafit' },
} as const;

export type QuizColorKey = keyof typeof QUIZ_COLOR_CATALOG;
export const QUIZ_COLOR_IDS = Object.keys(QUIZ_COLOR_CATALOG) as unknown as readonly [QuizColorKey, ...QuizColorKey[]];

export function quizIconLabel(id: QuizIconKey, locale: Locale): string {
  return QUIZ_ICON_CATALOG[id][locale];
}
export function quizColorLabel(id: QuizColorKey, locale: Locale): string {
  return QUIZ_COLOR_CATALOG[id][locale];
}
