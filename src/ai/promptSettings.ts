/** Everything the person chooses in the prompt builder, remembered between visits, and how it turns into prompt options. */
import { QUIZ_LANGUAGES, QUESTION_KINDS, type QuizLanguage } from '../domain';
import type { Locale } from '../i18n';
import type { Difficulty, PromptOptions } from './buildPrompt';
import { DIFFICULTIES } from './buildPrompt';
import { DELIVERY_SHARES, PROMPT_DELIVERIES, PROMPT_KINDS, PROMPT_MEDIA, PROMPT_TONES, type PromptDelivery, type PromptKind, type PromptLink, type PromptMedia, type PromptRules, type PromptTone } from './promptHints';
import { QUIZ_COLOR_IDS, QUIZ_ICON_IDS, type QuizColorKey, type QuizIconKey } from '../quiz/quizIconCatalog';
import { ROOM_PRESET_IDS } from '../game/rulePresetIds';

export const COUNT_MIN = 3;
export const COUNT_MAX = 40;
export const ADD_COUNT_MAX = 20;
export const LINKS_MAX = 30;
export const TIME_LIMITS = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;
/** One of `TIME_LIMITS` each: the list of a type shows nothing for any other value. */
export const DEFAULT_TIME_LIMITS: Record<PromptKind, (typeof TIME_LIMITS)[number]> = { CHOICE: 15, MULTI: 30, TRUE_FALSE: 10, ORDERING: 45, SLIDER: 30, TEXT: 30, ORAL: 30 };
/** Who answers: everybody at once (the default, stated outright), only by buzzer, only one picked player, or a share of each. */
export type PromptAnswering = 'everyone' | 'buzzer' | 'single' | 'mix';
export const PROMPT_ANSWERING: readonly PromptAnswering[] = ['everyone', 'buzzer', 'single', 'mix'];

/** Which question kinds can be answered that way (only CHOICE, MULTI, TRUE_FALSE, TEXT and the spoken kind can use the buzzer; the spoken kind cannot go to one picked player). */
export function allowedKinds(answering: PromptAnswering): readonly PromptKind[] {
  if (answering === 'buzzer') return ['CHOICE', 'MULTI', 'TRUE_FALSE', 'TEXT', 'ORAL'];
  if (answering === 'single') return PROMPT_KINDS.filter((kind) => kind !== 'ORAL');
  return PROMPT_KINDS;
}
const STORAGE_KEY = 'tapquiz_ai_prompt_v2';

export type PromptSettings = {
  topic: string;
  audience: string;
  tone: PromptTone;
  /** Left empty until chosen: the quiz is written in the language of the app. */
  language: QuizLanguage | '';
  translateTo: QuizLanguage | '';
  /** Raw text of the number field, so typing "25" does not snap to the minimum after the first digit. */
  countText: string;
  /** The same for "add questions to this quiz", where even one question is fine. */
  addCountText: string;
  difficulty: Difficulty;
  ramp: boolean;
  kinds: PromptKind[];
  /** `even`: the assistant spreads the types; `exact`: the person sets how many of each. */
  mix: 'even' | 'exact';
  kindCounts: Record<PromptKind, number>;
  choiceOptions: 'auto' | 2 | 3 | 4;
  /** `auto`: the assistant picks; `fixed`: one limit; `perType`: one limit per question type. */
  timeMode: 'auto' | 'fixed' | 'perType';
  timeLimit: number;
  timeLimits: Record<PromptKind, number>;
  answering: PromptAnswering;
  rules: PromptRules;
  deliveries: PromptDelivery[];
  deliveryShare: number;
  links: PromptLink[];
  media: PromptMedia;
  musicClips: boolean;
  title: string;
  /** Pick the icon and colour here instead of leaving them to the assistant. */
  customLook: boolean;
  icon: QuizIconKey;
  color: QuizColorKey;
  avoid: string;
  notes: string;
  includeFormat: boolean;
  /** Language of the prompt itself: the app's, or a fixed one (assistants often follow English instructions most reliably). */
  promptLanguage: 'app' | Locale;
};

const emptyKindCounts = (): Record<PromptKind, number> => ({ CHOICE: 3, MULTI: 1, TRUE_FALSE: 2, ORDERING: 1, SLIDER: 1, TEXT: 2, ORAL: 0 });

export function defaultSettings(): PromptSettings {
  return {
    topic: '', audience: '', tone: 'neutral', language: '', translateTo: '', countText: '10', addCountText: '3', difficulty: 'mixed', ramp: false,
    kinds: [...QUESTION_KINDS], mix: 'even', kindCounts: emptyKindCounts(), choiceOptions: 'auto', timeMode: 'auto', timeLimit: 20, timeLimits: { ...DEFAULT_TIME_LIMITS }, answering: 'everyone',
    rules: 'auto', deliveries: [], deliveryShare: 25, media: 'find', links: [], musicClips: false, title: '', customLook: false, icon: 'sparkle', color: 'teal', avoid: '', notes: '',
    includeFormat: true, promptLanguage: 'app',
  };
}

export const clampCount = (text: string): number => Math.min(COUNT_MAX, Math.max(COUNT_MIN, Math.round(Number(text)) || 10));
export const clampAddCount = (text: string): number => Math.min(ADD_COUNT_MAX, Math.max(1, Math.round(Number(text)) || 3));
export const exactTotal = (settings: PromptSettings): number => PROMPT_KINDS.reduce((sum, kind) => sum + (settings.kindCounts[kind] || 0), 0);

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, fallback: string, max = 600): string => typeof value === 'string' ? value.slice(0, max) : fallback;
const oneOf = <T,>(value: unknown, allowed: readonly T[], fallback: T): T => allowed.includes(value as T) ? value as T : fallback;

/** Reads what was stored, keeping only what is still valid (the stored shape is never trusted). */
export function sanitizeSettings(raw: unknown): PromptSettings {
  const base = defaultSettings();
  if (!isRecord(raw)) return base;
  const kinds = Array.isArray(raw.kinds) ? PROMPT_KINDS.filter((kind) => (raw.kinds as unknown[]).includes(kind)) : base.kinds;
  const counts = isRecord(raw.kindCounts) ? raw.kindCounts : {};
  const links = Array.isArray(raw.links)
    ? raw.links.filter(isRecord).slice(0, LINKS_MAX).map((link) => ({ url: text(link.url, '', 500), note: text(link.note, '', 120) }))
    : [];
  return {
    topic: text(raw.topic, '', 160), audience: text(raw.audience, '', 120), tone: oneOf(raw.tone, PROMPT_TONES, 'neutral'),
    language: oneOf(raw.language, ['', ...QUIZ_LANGUAGES] as const, ''), translateTo: oneOf(raw.translateTo, ['', ...QUIZ_LANGUAGES] as const, ''),
    countText: String(clampCount(text(raw.countText, '10', 3))), addCountText: String(clampAddCount(text(raw.addCountText, '3', 3))), difficulty: oneOf(raw.difficulty, DIFFICULTIES, 'mixed'), ramp: raw.ramp === true,
    kinds: kinds.length ? kinds : base.kinds, mix: raw.mix === 'exact' ? 'exact' : 'even',
    kindCounts: Object.fromEntries(PROMPT_KINDS.map((kind) => [kind, Math.min(COUNT_MAX, Math.max(0, Math.round(Number(counts[kind])) || 0))])) as Record<PromptKind, number>,
    choiceOptions: oneOf(raw.choiceOptions, ['auto', 2, 3, 4] as const, 'auto'), timeMode: oneOf(raw.timeMode, ['auto', 'fixed', 'perType'] as const, 'auto'), timeLimit: oneOf(raw.timeLimit, TIME_LIMITS, 20),
    timeLimits: Object.fromEntries(PROMPT_KINDS.map((kind) => [kind, oneOf((isRecord(raw.timeLimits) ? raw.timeLimits : {})[kind], TIME_LIMITS, DEFAULT_TIME_LIMITS[kind])])) as Record<PromptKind, number>,
    answering: raw.answering === undefined && Array.isArray(raw.deliveries) && raw.deliveries.length ? 'mix' : oneOf(raw.answering, PROMPT_ANSWERING, 'everyone'),
    rules: oneOf(raw.rules, ['auto', 'none', ...ROOM_PRESET_IDS] as const, 'auto'), deliveries: PROMPT_DELIVERIES.filter((entry) => Array.isArray(raw.deliveries) && raw.deliveries.includes(entry)),
    deliveryShare: oneOf(raw.deliveryShare, DELIVERY_SHARES, 25), media: oneOf(raw.media, PROMPT_MEDIA, 'find'), links, musicClips: raw.musicClips === true,
    title: text(raw.title, '', 70), customLook: raw.customLook === true, icon: oneOf(raw.icon, QUIZ_ICON_IDS, 'sparkle'), color: oneOf(raw.color, QUIZ_COLOR_IDS, 'teal'), avoid: text(raw.avoid, '', 300), notes: text(raw.notes, '', 1000),
    includeFormat: raw.includeFormat !== false, promptLanguage: oneOf(raw.promptLanguage, ['app', 'en', 'pl'] as const, 'app'),
  };
}

export function loadPromptSettings(): PromptSettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? sanitizeSettings(JSON.parse(stored)) : defaultSettings();
  } catch {
    return defaultSettings();
  }
}

/** The language of a new quiz and of its translation; a translation into the quiz's own language is none. */
export function promptLanguages(settings: PromptSettings, appLocale: Locale): { language: QuizLanguage; translateTo: QuizLanguage | '' } {
  const language = settings.language || appLocale;
  return { language, translateTo: settings.translateTo === language ? '' : settings.translateTo };
}

export function savePromptSettings(settings: PromptSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // The builder still works without being remembered.
  }
}

/** The quiz open in the editor, when the prompt is for adding questions to it. */
export type PromptTarget = { title: string; language: QuizLanguage; translations: QuizLanguage[]; questions: string[] };

/** The assistant may only use links it can open and the app can show: secure ones. */
export const isPromptLink = (url: string): boolean => /^https:\/\/\S+$/i.test(url.trim());

export function settingsToOptions(settings: PromptSettings, appLocale: Locale, source: { docsUrl: string; formatText: string; icons: readonly string[]; colors: readonly string[]; target?: PromptTarget }): PromptOptions {
  const exact = settings.mix === 'exact' && exactTotal(settings) > 0;
  const { target } = source;
  const { language, translateTo } = promptLanguages(settings, appLocale);
  return {
    topic: settings.topic, language: target?.language ?? language, extraLanguages: target ? target.translations : translateTo ? [translateTo] : [],
    count: target ? clampAddCount(settings.addCountText) : clampCount(settings.countText),
    ...(target ? { addTo: { title: target.title, questions: target.questions } } : {}), difficulty: settings.difficulty, kinds: settings.kinds,
    ...(exact ? { kindCounts: settings.kindCounts } : {}),
    audience: settings.audience, tone: settings.tone, ramp: settings.ramp,
    ...(settings.choiceOptions !== 'auto' ? { choiceOptions: settings.choiceOptions } : {}),
    ...(settings.timeMode === 'fixed' ? { timeLimit: settings.timeLimit } : settings.timeMode === 'perType' ? { timeLimits: settings.timeLimits } : {}),
    rules: settings.rules, deliveries: settings.answering === 'mix' ? settings.deliveries : [], deliveryShare: settings.deliveryShare,
    deliveryOnly: settings.answering === 'everyone' ? 'everyone' : settings.answering === 'mix' ? undefined : settings.answering,
    links: settings.links.filter((link) => isPromptLink(link.url)), media: settings.media, musicClips: settings.musicClips, title: target ? '' : settings.title,
    icon: !target && settings.customLook && source.icons.includes(settings.icon) ? settings.icon : '', color: !target && settings.customLook && source.colors.includes(settings.color) ? settings.color : '',
    avoid: settings.avoid, notes: settings.notes, includeFormat: settings.includeFormat, docsUrl: source.docsUrl, formatText: source.formatText,
    locale: settings.promptLanguage === 'app' ? appLocale : settings.promptLanguage,
  };
}
