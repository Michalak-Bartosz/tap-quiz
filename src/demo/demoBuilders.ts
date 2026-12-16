import type { Question } from '../domain';
import type { QuizTranslation } from '../quiz/translations';

/** A question with the defaults the demos share; `extra` sets its kind, media, delivery and the rest. */
export const demoQuestion = (id: string, text: string, options: string[], extra: Partial<Question> = {}): Question =>
  ({ id, text, options, correctOptionIndex: 0, timeLimit: 20, pointsWeight: 1, audioStartSec: 0, ...extra });

/** A YouTube clip window: `mode` says whether it plays picture and sound, sound only or picture only. */
export const youtubeClip = (videoId: string, mode: 'both' | 'audio' | 'video', startSec: number, durationSec: number): Partial<Question> =>
  ({ audioSourceType: 'youtube', youtubeVideoId: videoId, youtubeMode: mode, audioStartSec: startSec, audioDurationSec: durationSec });

/** A Polish translation entry in the short form the demo files use. */
export const pl = (text: string, options: string[] = [], rest: Partial<QuizTranslation['questions'][string]> = {}): QuizTranslation['questions'][string] =>
  ({ text, options, ...rest });
