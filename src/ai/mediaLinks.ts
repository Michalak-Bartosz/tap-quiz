/** The links a pasted quiz points at, and the request to send back when some of them do not work. */
import type { Quiz } from '../domain';

export type MediaLinkKind = 'youtube' | 'image' | 'clip';
export type MediaLink = { kind: MediaLinkKind; target: string; question: number; questionId: string; text: string };
export type BrokenReason = 'missing' | 'blocked' | 'unloadable';

export const linkKey = (link: Pick<MediaLink, 'kind' | 'target'>): string => `${link.kind} ${link.target}`;

/** Every link of every question (uploaded files are not links). */
export function mediaLinks(quizzes: readonly Quiz[]): MediaLink[] {
  return quizzes.flatMap((quiz) => quiz.questions.flatMap((question, index) => {
    const at = { question: index + 1, questionId: question.id, text: question.text };
    const links: MediaLink[] = [];
    if (question.imageUrl && /^https?:/i.test(question.imageUrl)) links.push({ ...at, kind: 'image', target: question.imageUrl });
    if (question.audioSourceType === 'youtube' && question.youtubeVideoId) links.push({ ...at, kind: 'youtube', target: question.youtubeVideoId });
    else if (question.audioSourceType === 'url' && question.audioUrl) links.push({ ...at, kind: 'clip', target: question.audioUrl });
    return links;
  }));
}

const REASON: Record<BrokenReason, string> = {
  missing: 'there is no such video',
  blocked: 'its owner does not allow playing it on other sites',
  unloadable: 'the file does not load',
};

/** English text to paste back to the assistant. */
export function linkFixRequest(broken: readonly (MediaLink & { reason: BrokenReason })[]): string {
  const lines = broken.map((link) => `- question ${link.questionId} ("${link.text}"): ${link.kind === 'youtube' ? `https://www.youtube.com/watch?v=${link.target}` : link.target} (${REASON[link.reason]})`);
  return [
    'Some media links in your quiz do not work in TapQuiz:',
    ...lines,
    '',
    'Search the web for each of them again and use only a link you see in the results (for YouTube an official upload that plays on other sites, such as the artist\'s "- Topic" audio). Do not guess an address. Keep everything else and reply with the complete corrected quiz as one JSON object in a single ```json code block.',
  ].join('\n');
}
