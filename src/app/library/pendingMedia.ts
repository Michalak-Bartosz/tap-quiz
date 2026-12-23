import type { PendingMediaUpload } from '../../domain';

/** `q3-song.mp3` or `question 3.ogg` names question 3; the letters have to start a word, so `faq1` does not. */
const NUMBERED = /(?<![a-z])(?:q|question)[-_ ]?(\d+)/i;

/**
 * Which picked file fills which question still waiting for one. A file named as the question expects goes first (a quiz can
 * use one clip twice), then a question number in the name, and a single file fills the single gap whatever it is called.
 */
export function matchPendingFiles<F extends { name: string }>(files: readonly F[], pending: readonly PendingMediaUpload[]) {
  const matches = new Map<F, string[]>();
  const taken = new Set<string>();
  const assign = (file: F, targets: readonly PendingMediaUpload[]) => {
    if (!targets.length) return;
    for (const target of targets) taken.add(target.questionId);
    matches.set(file, targets.map((target) => target.questionId));
  };
  const free = () => pending.filter((item) => !taken.has(item.questionId));

  for (const file of files) {
    const name = file.name.toLowerCase();
    assign(file, free().filter((item) => item.expectedName.toLowerCase() === name));
  }
  for (const file of files) {
    const number = NUMBERED.exec(file.name)?.[1];
    if (!matches.has(file) && number) assign(file, free().filter((item) => item.questionIndex + 1 === Number(number)));
  }
  if (files.length === 1 && pending.length === 1 && !matches.size) assign(files[0], pending);

  return { matches, unused: files.filter((file) => !matches.has(file)).map((file) => file.name) };
}
