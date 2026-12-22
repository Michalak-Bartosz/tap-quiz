/** The Polish table: exactly the keys of the English one. Loaded on demand by `loadLocale`. */
import type { en } from './dictionaries.en';
import { commonPl } from './copy/common.pl';
import { libraryPl } from './copy/library.pl';
import { quizPl } from './copy/quiz.pl';
import { aiPl } from './copy/ai.pl';
import { hostPl } from './copy/host.pl';
import { playerPl } from './copy/player.pl';
import { practicePl } from './copy/practice.pl';
import { rulesPl } from './copy/rules.pl';

export const pl: Record<keyof typeof en, string> = { ...commonPl, ...libraryPl, ...quizPl, ...aiPl, ...hostPl, ...playerPl, ...practicePl, ...rulesPl };
