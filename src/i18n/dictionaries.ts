/** Both tables and the copy modules together, for tests and tooling. The app itself loads one table at a time through `loadLocale`. */
import { commonEn } from './copy/common.en';
import { libraryEn } from './copy/library.en';
import { quizEn } from './copy/quiz.en';
import { aiEn } from './copy/ai.en';
import { hostEn } from './copy/host.en';
import { playerEn } from './copy/player.en';
import { practiceEn } from './copy/practice.en';
import { rulesEn } from './copy/rules.en';
import { commonPl } from './copy/common.pl';
import { libraryPl } from './copy/library.pl';
import { quizPl } from './copy/quiz.pl';
import { aiPl } from './copy/ai.pl';
import { hostPl } from './copy/host.pl';
import { playerPl } from './copy/player.pl';
import { practicePl } from './copy/practice.pl';
import { rulesPl } from './copy/rules.pl';
export { en } from './dictionaries.en';
export { pl } from './dictionaries.pl';

/** Exported for the completeness tests, which also check that no key is defined in two modules. */
export const copyModules = { common: { en: commonEn, pl: commonPl }, library: { en: libraryEn, pl: libraryPl }, quiz: { en: quizEn, pl: quizPl }, ai: { en: aiEn, pl: aiPl }, host: { en: hostEn, pl: hostPl }, player: { en: playerEn, pl: playerPl }, practice: { en: practiceEn, pl: practicePl }, rules: { en: rulesEn, pl: rulesPl } };
