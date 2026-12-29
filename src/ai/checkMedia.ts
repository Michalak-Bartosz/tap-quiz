/**
 * Assistants that search the web still make links up now and then. Before a pasted quiz is used, every link in it
 * is tried: a video is looked up (which also tells its title, so the author can see it is the right song), a picture
 * or a recording is loaded.
 */
import type { Quiz } from '../domain';
import { loadsAsClip, loadsAsImage } from '../editor/linkProbe';
import { readLink } from '../editor/linkService';
import { checkTrack } from '../media/soundcloud';
import { checkVideo } from '../media/youtubeCheck';
import { playableCopy } from '../editor/wikiCopies';

export type MediaLink = { key: string; question: number; questionId: string; text: string; kind: 'youtube' | 'soundcloud' | 'image' | 'file'; link: string };
export type MediaResult = { state: 'ok' | 'blocked' | 'missing' | 'unknown'; title?: string };

const AT_ONCE = 4;
// A host that limits requests (Wikimedia answers 429) fails a good picture once; it gets another chance or two.
const RETRY_MS = [1_500, 4_000];

/** Every link of the quizzes, in question order (files stored in the quiz itself cannot be broken). */
export function mediaLinks(quizzes: Quiz[]): MediaLink[] {
  return quizzes.flatMap((quiz) => quiz.questions).flatMap((question, index) => {
    const file = question.audioSourceType === 'url' ? question.audioUrl : undefined;
    // A short link of SoundCloud names no track, so the reply keeps it as a plain link; SoundCloud is asked about it all the same.
    const short = file && readLink(file).service === 'soundcloud' ? file : undefined;
    const found: [MediaLink['kind'], string | undefined][] = [
      ['youtube', question.audioSourceType === 'youtube' ? question.youtubeVideoId : undefined],
      ['soundcloud', question.audioSourceType === 'soundcloud' ? question.audioUrl : short],
      ['file', short ? undefined : file],
      ['image', question.imageUrl?.startsWith('https:') ? question.imageUrl : undefined],
    ];
    return found.flatMap(([kind, link]) => link
      ? [{ key: `${index}-${kind}`, question: index + 1, questionId: question.id, text: question.text, kind, link }]
      : []);
  });
}

/** A picture or a recording, loaded far enough to know it is one. Slow or offline is not broken. */
async function loads(kind: 'image' | 'file', link: string): Promise<MediaResult> {
  // What is tried is what the quiz will hold.
  const address = await playableCopy(link);
  const loaded = await (kind === 'image' ? loadsAsImage(address) : loadsAsClip(address));
  return { state: loaded ? 'ok' : loaded === undefined || !navigator.onLine ? 'unknown' : 'missing' };
}

/** A track of SoundCloud; a link to a profile or a playlist is as useless as a missing one. */
async function track(link: string): Promise<MediaResult> {
  const check = await checkTrack(link);
  if (check.state === 'ok') return { state: 'ok', title: check.title };
  return { state: check.state === 'notTrack' ? 'missing' : check.state };
}

async function checkLink({ kind, link }: MediaLink, cancelled: () => boolean): Promise<MediaResult> {
  if (kind === 'youtube') return checkVideo(link);
  if (kind === 'soundcloud') return track(link);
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

/** The number a question had in the reply, for one kept after the questions numbered `dropped` (ascending) were left out. */
export const numberInReply = (number: number, dropped: readonly number[]): number =>
  dropped.reduce((at, gone) => (gone <= at ? at + 1 : at), number);

export const isBroken = (result: MediaResult | undefined): boolean => result?.state === 'missing' || result?.state === 'blocked';

/** Questions of a music quiz that play nothing: an assistant that did not search writes the songs out in words. */
export function silentQuestions(quizzes: Quiz[]): { question: number; questionId: string; text: string }[] {
  let number = 0;
  return quizzes.flatMap((quiz) => {
    const musical = quiz.suggestedRules === 'MELODY' || quiz.icon === 'music';
    return quiz.questions.flatMap((question) => {
      number += 1;
      return musical && !question.audioSourceType ? [{ question: number, questionId: question.id, text: question.text }] : [];
    });
  });
}

const KIND_NAME: Record<MediaLink['kind'], string> = { youtube: 'youtubeVideoId', soundcloud: 'audioUrl', file: 'audioUrl', image: 'imageUrl' };

/** The service that keeps a link to itself, for a link its owner lets play only there. */
export const serviceOf = (kind: MediaLink['kind']): string => kind === 'soundcloud' ? 'SoundCloud' : 'YouTube';

/** The request that sends the assistant back for the links that do not work and the clips that are not there. */
export function mediaFixRequest(broken: (MediaLink & { state: MediaResult['state'] })[], silent: { questionId: string; text: string }[], docsUrl: string): string {
  const lines = [
    ...broken.map((item) => `- question ${item.questionId} ("${item.text}"): ${KIND_NAME[item.kind]} "${item.link}" ${item.state === 'blocked' ? `does not allow playing outside ${serviceOf(item.kind)}` : 'does not exist or does not load'}`),
    ...silent.map((item) => `- question ${item.questionId} ("${item.text}"): no recording, so the players hear nothing`),
  ];
  return `The quiz you gave me for TapQuiz needs working media:\n${lines.join('\n')}\n\nSearch the web and give each of these questions a link copied from a result you actually found (never from memory): for a song "audioSourceType":"youtube" with "youtubeVideoId", "youtubeMode":"audio", "audioStartSec" at the recognisable part and "audioDurationSec" of 8-20. Keep the other questions; if there is no working link for a question, change the question. Reply with the complete corrected quiz as one JSON object in a single \`\`\`json code block, as described at ${docsUrl}format/`;
}
