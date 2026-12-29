/**
 * An assistant links a Wikimedia file page, or the wiki's redirect to the file behind it, which both stand for the original:
 * a film there may be one Chromium does not play (Ogg Theora) or far larger than a screen needs, a recording one an older
 * Safari does not play. The wiki is asked for the copy that plays everywhere, as the editor's link field does.
 */
import type { Quiz } from '../domain';
import { readWikimediaRedirect } from '../editor/linkService';
import { findWikimediaFile } from '../editor/wikimedia';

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

/** The quizzes with their wiki links replaced by the copies to play. */
export function withPlayableCopies(quizzes: Quiz[]): Promise<Quiz[]> {
  return Promise.all(quizzes.map(async (quiz) => ({
    ...quiz,
    questions: await Promise.all(quiz.questions.map(async (question) => ({
      ...question,
      ...(question.audioSourceType === 'url' && question.audioUrl ? { audioUrl: await playableCopy(question.audioUrl) } : {}),
      ...(question.imageUrl ? { imageUrl: await playableCopy(question.imageUrl) } : {}),
    }))),
  })));
}
