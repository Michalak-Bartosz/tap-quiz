/** Gentle clean-up of quizzes written by AI assistants, applied before strict validation. */
import { fileBehindPage } from '../editor/linkService';
import { ROOM_PRESET_IDS } from '../game/rulePresetIds';
import { ALL_QUESTION_KINDS, baseLanguageOf, normalizeYouTubeVideoId, type QuizLanguage } from '../domain';

type Record_ = Record<string, unknown>;
const isRecord = (value: unknown): value is Record_ => !!value && typeof value === 'object' && !Array.isArray(value);

const KIND_ALIASES: Record<string, string> = {
  MULTIPLE_CHOICE: 'CHOICE', MULTIPLECHOICE: 'CHOICE', SINGLE_CHOICE: 'CHOICE', MCQ: 'CHOICE',
  MULTI_SELECT: 'MULTI', MULTISELECT: 'MULTI', MULTIPLE_SELECT: 'MULTI', MULTIPLE_ANSWERS: 'MULTI', MULTI_CHOICE: 'MULTI', CHECKBOX: 'MULTI',
  TRUEFALSE: 'TRUE_FALSE', BOOLEAN: 'TRUE_FALSE', TRUE_OR_FALSE: 'TRUE_FALSE',
  ORDER: 'ORDERING', SEQUENCE: 'ORDERING',
  NUMBER: 'SLIDER', NUMERIC: 'SLIDER',
  SPOKEN: 'ORAL', ORAL_ANSWER: 'ORAL', VOICE: 'ORAL', SPOKEN_ANSWER: 'ORAL',
  SHORT_ANSWER: 'TEXT', OPEN: 'TEXT', FREE_TEXT: 'TEXT',
};

const RULE_ALIASES: Record<string, string> = {
  CLASSROOM: 'LESSON', SCHOOL: 'LESSON', QUIZ_NIGHT: 'PARTY', NAME_THAT_TUNE: 'MELODY', BUZZER: 'MELODY', ONE_OF_TEN: 'ELIMINATION', LIVES: 'ELIMINATION',
};

function toNumber(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return value;
}

const toBoolean = (value: unknown): unknown => typeof value === 'string' && /^(true|false)$/i.test(value.trim()) ? value.trim().toLowerCase() === 'true' : value;

function numbers(record: Record_): Record_ {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== null).map(([key, value]) => [key, toNumber(value)]));
}

function normalizeBuzzer(raw: Record_): Record_ {
  const buzzer = numbers(raw);
  for (const key of ['bid', 'dropWrongTile']) if (key in buzzer) buzzer[key] = toBoolean(buzzer[key]);
  if (typeof buzzer.afterWrong === 'string') buzzer.afterWrong = buzzer.afterWrong.trim().toLowerCase();
  // A share of the points: 25 (percent) is what a person would write, 0.25 is what the format wants.
  if (typeof buzzer.wrongPenalty === 'number' && buzzer.wrongPenalty > 1 && buzzer.wrongPenalty <= 100) buzzer.wrongPenalty /= 100;
  return buzzer;
}

function normalizePart(raw: unknown, index: number): unknown {
  if (!isRecord(raw)) return raw;
  // Apart from its weight every field of a part is text: a year or a number the assistant wrote bare is still what the host reads out.
  const part: Record_ = {};
  for (const [key, value] of Object.entries(raw)) if (value !== null) part[key] = key === 'weight' ? toNumber(value) : typeof value === 'number' ? String(value) : value;
  if (typeof part.id !== 'string' || !part.id.trim()) part.id = `p${index + 1}`;
  return part;
}

/** A link the chat turned into Markdown or wrapped in angle brackets is still the link. */
const bareLink = (value: unknown): unknown => typeof value === 'string'
  ? value.trim().replace(/^\[[^\]]*\]\((https?:\/\/\S+)\)$/i, '$1').replace(/^<(https?:\/\/[^\s>]+)>$/i, '$1')
  : value;

function normalizeKind(question: Record_): void {
  if (typeof question.kind === 'string') {
    const key = question.kind.trim().toUpperCase().replace(/[\s-]+/g, '_');
    question.kind = KIND_ALIASES[key] ?? key;
    if (!(ALL_QUESTION_KINDS as readonly string[]).includes(question.kind as string)) delete question.kind;
  }
  if (question.kind === undefined) {
    if (isRecord(question.slider)) question.kind = 'SLIDER';
    else if (Array.isArray(question.acceptedAnswers)) question.kind = 'TEXT';
  }
}

/** Several correct answers, however the assistant wrote them: a list means MULTI, a list of one is an ordinary choice. */
function normalizeCorrectList(question: Record_): void {
  const listed = [question.correctOptionIndexes, question.correctOptionIndices, question.correctOptionIndex].find(Array.isArray);
  delete question.correctOptionIndices;
  if (!listed || (question.kind !== undefined && question.kind !== 'CHOICE' && question.kind !== 'MULTI')) return;
  const indexes = [...new Set(listed.map(toNumber))].sort((a, b) => Number(a) - Number(b));
  if (indexes.length === 1) {
    question.kind = 'CHOICE';
    question.correctOptionIndex = indexes[0];
    delete question.correctOptionIndexes;
    return;
  }
  question.kind = 'MULTI';
  question.correctOptionIndex = 0;
  question.correctOptionIndexes = indexes;
}

function normalizeQuestion(raw: unknown, index: number): unknown {
  if (!isRecord(raw)) return raw;
  const question: Record_ = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === null) continue;
    if (value === '' && /^(imageUrl|audioUrl|youtubeVideoId|audioSourceType|uploadedMedia\w*)$/.test(key)) continue;
    question[key] = /^(imageUrl|audioUrl|youtubeVideoId)$/.test(key) ? bareLink(value) : value;
  }
  if (typeof question.id === 'number') question.id = String(question.id);
  if (typeof question.id !== 'string' || !question.id.trim()) question.id = `q${index + 1}`;
  normalizeKind(question);
  normalizeCorrectList(question);
  // Years and numbers come unquoted; an answer is text.
  for (const key of ['options', 'acceptedAnswers']) {
    const list = question[key];
    if (Array.isArray(list)) question[key] = list.map((entry) => typeof entry === 'number' ? String(entry) : entry);
  }
  for (const key of ['timeLimit', 'pointsWeight', 'correctOptionIndex', 'audioStartSec', 'audioEndSec', 'audioDurationSec', 'imageZoom']) {
    question[key] = toNumber(question[key]);
  }
  for (const key of ['answerFromClipStart', 'autoCinema', 'imageRevealZoomOut']) {
    if (key in question) question[key] = toBoolean(question[key]);
  }
  if (typeof question.timeLimit === 'number') question.timeLimit = Math.min(120, Math.max(5, Math.round(question.timeLimit)));
  if (isRecord(question.slider)) {
    const slider: Record_ = {};
    for (const [key, value] of Object.entries(question.slider)) if (value !== null) slider[key] = toNumber(value);
    question.slider = slider;
  }
  if (question.kind === 'TRUE_FALSE' && typeof question.correctOptionIndex === 'boolean') {
    question.correctOptionIndex = question.correctOptionIndex ? 0 : 1;
  }
  const answerless = question.kind === 'SLIDER' || question.kind === 'TEXT' || question.kind === 'ORAL';
  if (answerless || question.kind === 'ORDERING' || question.kind === 'MULTI') {
    question.correctOptionIndex ??= 0;
    if (answerless && question.options === undefined) question.options = [];
  }
  if (typeof question.delivery === 'string') {
    const delivery = question.delivery.trim().toLowerCase();
    question.delivery = delivery === 'buzz' || delivery === 'first' ? 'buzzer' : delivery;
  }
  // The sub-objects only make sense with their delivery, so a sloppy assistant that leaves "delivery" out still gets what it meant.
  if (question.delivery === undefined && isRecord(question.buzzer)) question.delivery = 'buzzer';
  if (question.delivery === undefined && isRecord(question.single)) question.delivery = 'single';
  if (question.kind === 'ORAL' && question.delivery === undefined) question.delivery = 'buzzer';
  if (question.delivery === 'all' || question.delivery === 'everyone') delete question.delivery;
  if (isRecord(question.buzzer)) question.buzzer = normalizeBuzzer(question.buzzer);
  if (isRecord(question.single) && typeof question.single.pick === 'string') question.single = { ...question.single, pick: question.single.pick.trim().toLowerCase() };
  if (Array.isArray(question.parts)) question.parts = question.parts.map(normalizePart);
  if (typeof question.youtubeMode === 'string') question.youtubeMode = question.youtubeMode.trim().toLowerCase();
  if (isRecord(question.imageFocus)) question.imageFocus = numbers(question.imageFocus);
  if (typeof question.audioSourceType === 'string') question.audioSourceType = question.audioSourceType.trim().toLowerCase();
  if (question.audioSourceType === undefined && typeof question.youtubeVideoId === 'string') question.audioSourceType = 'youtube';
  // The page of a Jamendo track or of a Wikimedia file stands for its file, as in the editor's link field.
  for (const key of ['audioUrl', 'imageUrl'] as const) {
    const value = question[key];
    const file = typeof value === 'string' ? fileBehindPage(value) : null;
    if (file) question[key] = file;
  }
  // A YouTube address is a YouTube clip, also when the assistant called it a plain link: it would not play as a file.
  if ((question.audioSourceType === undefined || question.audioSourceType === 'url') && typeof question.audioUrl === 'string') {
    question.audioSourceType = normalizeYouTubeVideoId(question.audioUrl) && /youtu/i.test(question.audioUrl) ? 'youtube' : 'url';
    if (question.audioSourceType === 'youtube') {
      question.youtubeVideoId = question.audioUrl;
      delete question.audioUrl;
    }
  }
  // The same for a SoundCloud track: two names, the artist's and the track's, and the key of a private one. A track named
  // as such is written the one way the quiz format takes, too.
  const track = (question.audioSourceType === 'url' || question.audioSourceType === 'soundcloud') && typeof question.audioUrl === 'string'
    ? /^(?:https?:\/\/)?(?:(?:www|m)\.)?soundcloud\.com\/([^/?#\s]+\/(?!sets(?:[/?#]|$))[^/?#\s]+(?:\/s-[^/?#\s]+)?)/i.exec(question.audioUrl.trim()) : null;
  if (track) Object.assign(question, { audioSourceType: 'soundcloud', audioUrl: `https://soundcloud.com/${track[1]}` });
  // AI assistants cannot supply files, only links.
  if (question.audioSourceType === 'upload' || question.audioSourceType === 'base64') {
    delete question.audioSourceType;
    delete question.audioUrl;
  }
  delete question.uploadedMediaId;
  return question;
}

const TITLE_MAX = 70;
const DESCRIPTION_MAX = 180;
// Never cut an emoji in half: a lone first half shows as a broken character.
const clamp = (value: unknown, max: number): unknown => typeof value === 'string' && value.trim().length > max
  ? value.trim().slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trimEnd()
  : value;

/**
 * The editor caps titles at 70 and descriptions at 180 characters (the documented format), but nothing else enforced
 * it, so an over-long import would open in an editor that cannot represent it. Cut the text down instead of rejecting.
 */
export function clampQuizText(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const fit = (record: Record_): Record_ => ({
    ...record,
    ...(typeof record.title === 'string' ? { title: clamp(record.title, TITLE_MAX) } : {}),
    ...(typeof record.description === 'string' ? { description: clamp(record.description, DESCRIPTION_MAX) } : {}),
  });
  const quiz = fit(raw);
  if (isRecord(quiz.translations)) {
    quiz.translations = Object.fromEntries(Object.entries(quiz.translations).map(([language, entry]) => [
      language, isRecord(entry) ? fit(entry) : entry,
    ]));
  }
  return quiz;
}

/** Translations get the same forgiveness as the base texts: `null` is left out, and a bare year or number is text. */
function asWritten(value: unknown): unknown {
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map((entry) => entry === null ? '' : asWritten(entry));
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== null).map(([key, entry]) => [key, asWritten(entry)]));
}

function normalizeOne(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const quiz: Record_ = {};
  for (const [key, value] of Object.entries(clampQuizText(raw) as Record_)) if (value !== null) quiz[key] = value;
  if (typeof quiz.suggestedRules === 'string') {
    const key = quiz.suggestedRules.trim().toUpperCase().replace(/[\s-]+/g, '_');
    const rules = RULE_ALIASES[key] ?? key;
    if ((ROOM_PRESET_IDS as readonly string[]).includes(rules)) quiz.suggestedRules = rules;
    else delete quiz.suggestedRules; // a hint, not worth rejecting the quiz for
  }
  if (Array.isArray(quiz.questions)) quiz.questions = quiz.questions.map(normalizeQuestion);
  if (isRecord(quiz.translations)) {
    const base: QuizLanguage = baseLanguageOf({ language: quiz.language as QuizLanguage | undefined });
    const translations = asWritten(quiz.translations) as Record_;
    delete translations[base];
    quiz.translations = translations;
  }
  return quiz;
}

export function normalizeAiQuiz(value: unknown): unknown {
  return Array.isArray(value) ? value.map(normalizeOne) : normalizeOne(value);
}
