/**
 * A wiki's file page, and its redirect to the file behind it, both stand for the original: a film there may be one Chromium
 * does not play (Ogg Theora) or far larger than a screen needs, a recording one an older Safari does not play. Where a quiz
 * got such a link without the wiki being asked (an AI reply, a link pasted offline), the wiki is asked for the copy that
 * plays everywhere, as the editor's link field does.
 */
import type { Question, Quiz } from '../domain';
import { fileBehindPage, readLink, readWikimediaRedirect } from './linkService';
import { resolveLink } from './linkProbe';
import { findWikimediaFile } from './wikimedia';

export type WikiLink = { id: string; key: 'audioUrl' | 'imageUrl'; url: string; file: string };

/** The wiki links left in a question's recording and picture, each with the redirect that names its file. */
export const wikiLinks = (question: Question): WikiLink[] =>
  ([['audioUrl', question.audioSourceType === 'url' ? question.audioUrl : undefined], ['imageUrl', question.imageUrl]] as const).flatMap(([key, url]) => {
    const file = url ? fileBehindPage(url) ?? url : '';
    return url && readWikimediaRedirect(file) ? [{ id: question.id, key, url, file }] : [];
  });

/** The link check and the quiz that is used ask for the same files. */
const asked = new Map<string, Promise<string>>();

/** The address a link should be played or shown from; the link itself when the wiki cannot say. */
export function playableCopy(link: string): Promise<string> {
  const file = readWikimediaRedirect(link);
  if (!file) return Promise.resolve(link);
  let answer = asked.get(link);
  if (!answer) {
    answer = findWikimediaFile(file.host, file.title).then((found) => {
      if (found && found !== 'missing') return found.url;
      // No answer (offline, too many requests) is asked for again the next time.
      asked.delete(link);
      return link;
    });
    asked.set(link, answer);
  }
  return answer;
}

/** A recording's link as the question should hold it: a short link of SoundCloud becomes the track behind it. */
async function playableClip(url: string): Promise<Partial<Question>> {
  const link = readLink(url);
  if (link.service !== 'soundcloud') return { audioUrl: await playableCopy(url) };
  const found = await resolveLink(url, link);
  return found && typeof found === 'object' && found.kind === 'soundcloud' ? { audioSourceType: 'soundcloud', audioUrl: found.url } : {};
}

/** The quizzes with their wiki links replaced by the copies to play, and SoundCloud's short links by their tracks. */
export function withPlayableCopies(quizzes: Quiz[]): Promise<Quiz[]> {
  return Promise.all(quizzes.map(async (quiz) => ({
    ...quiz,
    questions: await Promise.all(quiz.questions.map(async (question) => ({
      ...question,
      ...(question.audioSourceType === 'url' && question.audioUrl ? await playableClip(question.audioUrl) : {}),
      ...(question.imageUrl ? { imageUrl: await playableCopy(question.imageUrl) } : {}),
    }))),
  })));
}
