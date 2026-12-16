/** All app-wide copy modules merged into one English and one Polish table. Add new modules to `modules`. */
import { aiCopy } from './copy/ai';
import { commonCopy } from './copy/common';
import { hostCopy } from './copy/host';
import { libraryCopy } from './copy/library';
import { playerCopy } from './copy/player';
import { practiceCopy } from './copy/practice';
import { quizCopy } from './copy/quiz';
import { rulesCopy } from './copy/rules';

/** Exported for the completeness tests, which also check that no key is defined in two modules. */
export const copyModules = { common: commonCopy, library: libraryCopy, quiz: quizCopy, ai: aiCopy, host: hostCopy, player: playerCopy, practice: practiceCopy, rules: rulesCopy };

export const en = {
  ...commonCopy.en, ...libraryCopy.en, ...quizCopy.en, ...aiCopy.en,
  ...hostCopy.en, ...playerCopy.en, ...practiceCopy.en, ...rulesCopy.en,
};

export const pl: Record<keyof typeof en, string> = {
  ...commonCopy.pl, ...libraryCopy.pl, ...quizCopy.pl, ...aiCopy.pl,
  ...hostCopy.pl, ...playerCopy.pl, ...practiceCopy.pl, ...rulesCopy.pl,
};
