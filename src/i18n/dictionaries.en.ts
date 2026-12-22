/** The English table: every key of the app-wide copy. Loaded on demand by `loadLocale`, never imported by app code directly. */
import { commonEn } from './copy/common.en';
import { libraryEn } from './copy/library.en';
import { quizEn } from './copy/quiz.en';
import { aiEn } from './copy/ai.en';
import { hostEn } from './copy/host.en';
import { playerEn } from './copy/player.en';
import { practiceEn } from './copy/practice.en';
import { rulesEn } from './copy/rules.en';

export const en = { ...commonEn, ...libraryEn, ...quizEn, ...aiEn, ...hostEn, ...playerEn, ...practiceEn, ...rulesEn } as const;
