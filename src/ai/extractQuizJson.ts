/**
 * Finds a quiz in text copied from an AI chat. Assistants wrap JSON in Markdown code fences, add a sentence before or
 * after it, leave trailing commas or `//` comments. This is forgiving about all of that and strict about everything else.
 */

export type ExtractResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: 'empty' | 'noJson' | 'syntax' | 'truncated'; detail?: string };

/** Removes `//` and block comments and trailing commas outside of strings. */
export function repairJson(text: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      out += char;
      if (char === '\\') { out += text[i + 1] ?? ''; i += 1; } else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') { inString = true; out += char; continue; }
    if (char === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i += 1; out += '\n'; continue; }
    if (char === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 1;
      continue;
    }
    if (char === ',') {
      let j = i + 1;
      // A comment between the comma and the closing bracket must not hide the trailing comma.
      for (;;) {
        while (j < text.length && /\s/.test(text[j])) j += 1;
        if (text[j] === '/' && text[j + 1] === '/') { while (j < text.length && text[j] !== '\n') j += 1; continue; }
        if (text[j] === '/' && text[j + 1] === '*') {
          const end = text.indexOf('*/', j + 2);
          j = end < 0 ? text.length : end + 2;
          continue;
        }
        break;
      }
      if (text[j] === '}' || text[j] === ']') continue;
    }
    out += char;
  }
  return out;
}

const isTypographicQuote = (char: string): boolean => char === '\u201C' || char === '\u201D' || char === '\u201E';

/** What can follow the quote that ends a JSON string; a comma or a colon inside a sentence is followed by words instead. */
const AFTER_STRING = /^\s*(?:$|[\]}]|\/[/*]|[,:]\s*(?:$|["\u201C\u201D\u201E{[\]}\d-]|true\b|false\b|null\b|\/[/*]))/;

/**
 * Word processors and some chat clients turn the straight quotes of JSON into typographic ones. Only those that open or
 * close a string are turned back: a quoted title inside a text (common in Polish: „Hej”) stays as written.
 */
function straightenQuotes(text: string): string {
  let out = '';
  let open: 'none' | 'straight' | 'typographic' = 'none';
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const quote = char === '"' || isTypographicQuote(char);
    if (open === 'none') {
      if (quote) open = char === '"' ? 'straight' : 'typographic';
      out += quote ? '"' : char;
    } else if (char === '\\') {
      out += char + (text[i + 1] ?? '');
      i += 1;
    } else if (open === 'straight') {
      out += char;
      if (char === '"') open = 'none';
    } else if (quote && AFTER_STRING.test(text.slice(i + 1, i + 40))) {
      out += '"';
      open = 'none';
    } else {
      out += char === '"' ? '\\"' : char;
    }
  }
  return out;
}

/** Substrings that start at `{` or `[` and end at the matching bracket (string-aware), left to right, non-overlapping. */
function balancedSpans(text: string): string[] {
  const spans: string[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] !== '{' && text[i] !== '[') { i += 1; continue; }
    let depth = 0;
    let inString = false;
    let end = -1;
    for (let j = i; j < text.length; j += 1) {
      const char = text[j];
      if (inString) {
        if (char === '\\') j += 1; else if (char === '"') inString = false;
      } else if (char === '"') inString = true;
      else if (char === '{' || char === '[') depth += 1;
      else if (char === '}' || char === ']') {
        depth -= 1;
        if (depth === 0) { end = j; break; }
      }
    }
    if (end < 0) { i += 1; continue; }
    spans.push(text.slice(i, end + 1));
    i = end + 1;
  }
  return spans;
}

/** True when the text opens a JSON object or array that never closes, which is what a cut-off reply looks like. */
function isTruncatedJson(text: string): boolean {
  if (!text.startsWith('{') && !text.startsWith('[')) return false;
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (char === '\\') i += 1; else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '{' || char === '[') depth += 1;
    else if (char === '}' || char === ']') depth -= 1;
  }
  return depth > 0 || inString;
}

function fencedBlocks(text: string): string[] {
  return [...text.matchAll(/```[a-zA-Z0-9_-]*[ \t]*\r?\n([\s\S]*?)```/g)].map((match) => match[1]);
}

function tryParse(text: string): { value: unknown } | { error: string } {
  try {
    return { value: JSON.parse(text) };
  } catch (first) {
    try {
      return { value: JSON.parse(repairJson(text)) };
    } catch {
      try {
        return { value: JSON.parse(repairJson(straightenQuotes(text))) };
      } catch {
        return { error: first instanceof Error ? first.message : String(first) };
      }
    }
  }
}

const looksLikeQuiz = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(looksLikeQuiz);
  return !!value && typeof value === 'object' && ('questions' in value || 'quiz' in value || 'quizzes' in value);
};

/** `{ "quiz": {...} }` and `{ "quizzes": [...] }` wrappers are common in chat replies. */
function unwrapQuiz(value: unknown): unknown {
  if (value && typeof value === 'object' && !Array.isArray(value) && !('questions' in value)) {
    const record = value as Record<string, unknown>;
    if (record.quiz && typeof record.quiz === 'object') return record.quiz;
    if (Array.isArray(record.quizzes)) return record.quizzes;
  }
  return value;
}

export function extractQuizJson(input: string): ExtractResult {
  const text = input.replace(/^﻿/, '').trim();
  if (!text) return { ok: false, reason: 'empty' };
  const candidates = [text, ...fencedBlocks(text).map((block) => block.trim()), ...balancedSpans(text)];
  let firstError: string | undefined;
  let fallback: unknown;
  let hasFallback = false;
  for (const candidate of candidates) {
    if (!candidate.startsWith('{') && !candidate.startsWith('[')) continue;
    const parsed = tryParse(candidate);
    if ('error' in parsed) { firstError ??= parsed.error; continue; }
    if (looksLikeQuiz(parsed.value)) return { ok: true, value: unwrapQuiz(parsed.value) };
    if (!hasFallback && parsed.value && typeof parsed.value === 'object') { fallback = parsed.value; hasFallback = true; }
  }
  const cutOff = [text, ...fencedBlocks(text).map((block) => block.trim()), ...(text.includes('```') ? [text.slice(text.lastIndexOf('```') + 3).replace(/^[a-zA-Z0-9_-]*[ \t]*\r?\n/, '').trim()] : [])];
  if (cutOff.some(isTruncatedJson)) return { ok: false, reason: 'truncated' };
  if (hasFallback) return { ok: true, value: unwrapQuiz(fallback) };
  return firstError !== undefined ? { ok: false, reason: 'syntax', detail: firstError } : { ok: false, reason: 'noJson' };
}
