import quizFormatText from '../../docs/en/ai/quiz-format.txt?raw';

/** Compact plain-text description of the quiz JSON; the same file is published with the documentation. */
export const QUIZ_FORMAT_TEXT: string = quizFormatText.trim();

/** Absolute URL of a page of the documentation site that is deployed next to the app. */
export function docsUrl(path = 'ai/', origin = window.location.origin, base = import.meta.env.BASE_URL): string {
  return `${origin}${base}docs/${path}`;
}
