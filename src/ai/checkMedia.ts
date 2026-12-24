/**
 * Assistants that search the web still make links up now and then. Before a pasted quiz is used, every link in it
 * is tried: a video is looked up (which also tells its title, so the author can see it is the right song), a picture
 * or a recording is loaded.
 */
import type { Quiz } from '../domain';
import { checkVideo } from '../media/youtubeCheck';

export type MediaLink = { key: string; question: number; questionId: string; text: string; kind: 'youtube' | 'image' | 'file'; link: string };
export type MediaResult = { state: 'ok' | 'blocked' | 'missing' | 'unknown'; title?: string };

const LOAD_TIMEOUT_MS = 12_000;
const AT_ONCE = 4;
// A host that limits requests (Wikimedia answers 429) fails a good picture once; it gets another chance or two.
const RETRY_MS = [1_500, 4_000];

/** Every link of the quizzes, in question order (files stored in the quiz itself cannot be broken). */
export function mediaLinks(quizzes: Quiz[]): MediaLink[] {
  return quizzes.flatMap((quiz) => quiz.questions).flatMap((question, index) => {
    const found: [MediaLink['kind'], string | undefined][] = [
      ['youtube', question.audioSourceType === 'youtube' ? question.youtubeVideoId : undefined],
      ['file', question.audioSourceType === 'url' ? question.audioUrl : undefined],
      ['image', question.imageUrl?.startsWith('https:') ? question.imageUrl : undefined],
    ];
    return found.flatMap(([kind, link]) => link
      ? [{ key: `${index}-${kind}`, question: index + 1, questionId: question.id, text: question.text, kind, link }]
      : []);
  });
}

/** Loads a picture or a recording far enough to know it is one. */
function loads(kind: 'image' | 'file', link: string): Promise<MediaResult> {
  return new Promise((resolve) => {
    const element = kind === 'image' ? new Image() : document.createElement('video');
    const settle = (state: MediaResult['state']) => {
      window.clearTimeout(timer);
      element.onload = element.onerror = null;
      if (element instanceof HTMLVideoElement) {
        element.onloadedmetadata = null;
        element.removeAttribute('src');
        element.load();
      }
      resolve({ state });
    };
    // Slow is not broken.
    const timer = window.setTimeout(() => settle('unknown'), LOAD_TIMEOUT_MS);
    element.onerror = () => settle(navigator.onLine ? 'missing' : 'unknown');
    if (element instanceof HTMLVideoElement) {
      element.preload = 'metadata';
      element.onloadedmetadata = () => settle('ok');
    } else element.onload = () => settle('ok');
    element.src = link;
  });
}

async function checkLink({ kind, link }: MediaLink, cancelled: () => boolean): Promise<MediaResult> {
  if (kind === 'youtube') return checkVideo(link);
  let result = await loads(kind, link);
  for (const wait of RETRY_MS) {
    if (result.state !== 'missing' || cancelled()) break;
    await new Promise((resolve) => window.setTimeout(resolve, wait));
    result = await loads(kind, link);
  }
  return result;
}

/** Tries the links a few at a time and reports each as soon as it is known; stops when `cancelled` says so. */
export async function checkMediaLinks(links: MediaLink[], onResult: (key: string, result: MediaResult) => void, cancelled: () => boolean): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < links.length && !cancelled()) {
      const item = links[next++];
      const result = await checkLink(item, cancelled);
      if (!cancelled()) onResult(item.key, result);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, links.length) }, worker));
}

export const isBroken = (result: MediaResult | undefined): boolean => result?.state === 'missing' || result?.state === 'blocked';

const KIND_NAME: Record<MediaLink['kind'], string> = { youtube: 'youtubeVideoId', file: 'audioUrl', image: 'imageUrl' };

/** The request that sends the assistant back to find the links that do not work. */
export function mediaFixRequest(broken: (MediaLink & { state: MediaResult['state'] })[], docsUrl: string): string {
  const lines = broken.map((item) => `- question ${item.questionId} ("${item.text}"): ${KIND_NAME[item.kind]} "${item.link}" ${item.state === 'blocked' ? 'does not allow playing outside YouTube' : 'does not exist or does not load'}`);
  return `Some links in the quiz you gave me for TapQuiz do not work:\n${lines.join('\n')}\n\nSearch the web again and replace each with a working link copied from a page you actually found (never from memory), keeping the question and checking the start and length of the clip. If there is none for a question, change the question. Reply with the complete corrected quiz as one JSON object in a single \`\`\`json code block, as described at ${docsUrl}format/`;
}
