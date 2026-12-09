/** Gentle clean-up of quizzes written by AI assistants, applied before strict validation. */
import { QUESTION_KINDS, baseLanguageOf, normalizeYouTubeVideoId, type QuizLanguage } from '../domain';

type Record_ = Record<string, unknown>;
const isRecord = (value: unknown): value is Record_ => !!value && typeof value === 'object' && !Array.isArray(value);

const KIND_ALIASES: Record<string, string> = {
  MULTIPLE_CHOICE: 'CHOICE', MULTIPLECHOICE: 'CHOICE', SINGLE_CHOICE: 'CHOICE', MCQ: 'CHOICE',
  TRUEFALSE: 'TRUE_FALSE', BOOLEAN: 'TRUE_FALSE', TRUE_OR_FALSE: 'TRUE_FALSE',
  ORDER: 'ORDERING', SEQUENCE: 'ORDERING',
  NUMBER: 'SLIDER', NUMERIC: 'SLIDER',
  SHORT_ANSWER: 'TEXT', OPEN: 'TEXT', FREE_TEXT: 'TEXT',
};

function toNumber(value: unknown): unknown {
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return value;
}

function normalizeKind(question: Record_): void {
  if (typeof question.kind === 'string') {
    const key = question.kind.trim().toUpperCase().replace(/[\s-]+/g, '_');
    question.kind = KIND_ALIASES[key] ?? key;
    if (!(QUESTION_KINDS as readonly string[]).includes(question.kind as string)) delete question.kind;
  }
  if (question.kind === undefined) {
    if (isRecord(question.slider)) question.kind = 'SLIDER';
    else if (Array.isArray(question.acceptedAnswers)) question.kind = 'TEXT';
  }
}

function normalizeQuestion(raw: unknown, index: number): unknown {
  if (!isRecord(raw)) return raw;
  const question: Record_ = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === null) continue;
    if (value === '' && /^(imageUrl|audioUrl|youtubeVideoId|audioSourceType|uploadedMedia\w*)$/.test(key)) continue;
    question[key] = value;
  }
  if (typeof question.id === 'number') question.id = String(question.id);
  if (typeof question.id !== 'string' || !question.id.trim()) question.id = `q${index + 1}`;
  normalizeKind(question);
  for (const key of ['timeLimit', 'pointsWeight', 'correctOptionIndex', 'audioStartSec', 'audioEndSec', 'audioDurationSec']) {
    question[key] = toNumber(question[key]);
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
  const answerless = question.kind === 'SLIDER' || question.kind === 'TEXT';
  if (answerless || question.kind === 'ORDERING') {
    question.correctOptionIndex ??= 0;
    if (answerless && question.options === undefined) question.options = [];
  }
  if (question.audioSourceType === undefined) {
    if (typeof question.youtubeVideoId === 'string') question.audioSourceType = 'youtube';
    else if (typeof question.audioUrl === 'string') {
      question.audioSourceType = normalizeYouTubeVideoId(question.audioUrl) && /youtu/i.test(question.audioUrl) ? 'youtube' : 'url';
      if (question.audioSourceType === 'youtube') {
        question.youtubeVideoId = question.audioUrl;
        delete question.audioUrl;
      }
    }
  }
  if (typeof question.audioSourceType === 'string') question.audioSourceType = question.audioSourceType.trim().toLowerCase();
  // AI assistants cannot supply files, only links.
  if (question.audioSourceType === 'upload' || question.audioSourceType === 'base64') {
    delete question.audioSourceType;
    delete question.audioUrl;
  }
  delete question.uploadedMediaId;
  return question;
}

function normalizeOne(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const quiz: Record_ = {};
  for (const [key, value] of Object.entries(raw)) if (value !== null) quiz[key] = value;
  if (Array.isArray(quiz.questions)) quiz.questions = quiz.questions.map(normalizeQuestion);
  if (isRecord(quiz.translations)) {
    const base: QuizLanguage = baseLanguageOf({ language: quiz.language as QuizLanguage | undefined });
    const translations = { ...quiz.translations };
    delete translations[base];
    quiz.translations = translations;
  }
  return quiz;
}

export function normalizeAiQuiz(value: unknown): unknown {
  return Array.isArray(value) ? value.map(normalizeOne) : normalizeOne(value);
}
