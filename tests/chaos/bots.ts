/** How the bots choose what to do: ordinary clicks and typing on whatever their screen offers, with seeded odds. */
import type { Page } from '@playwright/test';
import { en } from '../../src/i18n/dictionaries.en';
import { controls, type Control } from './dom';
import type { Random } from './random';

const label = (...keys: Array<keyof typeof en>) => keys.map((key) => en[key]);

/** Buttons that end the game or leave the page: only the script presses these, when it means to. */
const NEVER_HOST = label('endQuestion', 'nextQuestion', 'nextQuestionSkipMedia', 'seeFinalPodium', 'startGame', 'closeRoom', 'exportThisQuiz', 'exitToLibrary', 'playAgain', 'changeQuiz', 'changeRules', 'shareLink', 'copyLink', 'connectButtons', 'backToLibrary', 'resumeRoom', 'fixInEditor', 'retryHosting');
const NEVER_PHONE = label('leaveRoom', 'leaveRoomConfirm', 'backToJoin', 'backToLibrary', 'leave');

const starts = (control: Control, texts: readonly string[]) => texts.some((text) => control.text.startsWith(text));
const has = (control: Control, ...classes: string[]) => classes.some((name) => ` ${control.cls} `.includes(` ${name} `));
const inside = (control: Control, ...classes: string[]) => classes.some((name) => ` ${control.path} `.includes(` ${name} `));

export function hostWeight(control: Control): number {
  if (starts(control, NEVER_HOST) || has(control, 'judge-invite-link', 'link-field') || inside(control, 'judge-invite', 'topbar', 'app-header', 'invite-actions')) return 0;
  if (starts(control, label('resumeQuestion'))) return 4;
  if (starts(control, label('pauseQuestion'))) return 0.5;
  if (starts(control, label('approveJoin', 'approveAllJoins'))) return 8;
  if (control.cls.includes('is-spoken-pick') || inside(control, 'buzzer-verdicts')) return 4;
  if (inside(control, 'active-player-list', 'row-menu', 'roster-player') && (has(control, 'danger') || control.tag === 'summary')) return 0.04;
  if (starts(control, label('kickPlayer'))) return 0.1;
  if (inside(control, 'dialog-actions')) return 2;
  if (inside(control, 'dialog-card')) return 3;
  if (has(control, 'round-corrections')) return 2;
  if (inside(control, 'stage-progress')) return 2;
  if (inside(control, 'host-question-media')) return 0.1;
  return 0.4;
}

export function phoneWeight(control: Control): number {
  // The join form is filled by `join()`, under the bot's own name. A screen still loading when the bot chose what to do may
  // turn into the form: typing there would bring the phone in as somebody the checks do not know.
  if (starts(control, NEVER_PHONE) || inside(control, 'topbar', 'app-header', 'join-card') || has(control, 'leave-armed')) return 0;
  // Aria-disabled controls must ignore a tap: try one now and then.
  const odds = control.off ? 0.05 : 1;
  if (starts(control, label('retryRoomConnection', 'playInThisTab'))) return 8 * odds;
  if (control.tag === 'input') return 4 * odds;
  if (has(control, 'answer-option', 'multi-send', 'buzzer-button') || inside(control, 'order-pool', 'slider-answer', 'text-answer', 'order-actions', 'bid-panel', 'nominate', 'select-menu', 'order-slot') || control.tag === 'div') return 5 * odds;
  return 0.4 * odds;
}

const TYPED = ['alpha', 'ALPHA ', 'zażółć gęś', 'zazolc ges', 'bravo', 'no idea', 'x'.repeat(60), '🙂', ' '];

/**
 * One thing a bot does on its screen. Returns what it did for the game log, `null` when the screen offered nothing, and reports
 * a control that looked usable but could not be clicked (something covers it).
 */
export async function act(page: Page, rng: Random, weight: (control: Control) => number, stuck: (problem: string) => void): Promise<string | null> {
  const choices = (await controls(page)).map((control) => [weight(control), control] as const).filter(([odds]) => odds > 0);
  if (!choices.length) return null;
  const control = rng.weighted(choices);
  const target = page.locator(`[data-chaos="${control.id}"]`);
  const value = control.type === 'range' ? String(rng.int(Number(control.min), Number(control.max))) : rng.pick(TYPED);
  const submit = rng.chance(0.6);
  const double = rng.chance(0.08);
  const forced = control.off;
  try {
    if (control.type === 'range') await target.fill(value, { timeout: 1500 });
    else if (control.tag === 'input' && control.type !== 'checkbox' && control.type !== 'radio') {
      await target.fill(value, { timeout: 1500 });
      if (submit) await target.press('Enter', { timeout: 1500 });
    } else if (double) await target.dblclick({ timeout: 1500, force: forced });
    else await target.click({ timeout: 1500, force: forced });
  } catch (error) {
    // The screen moved on under the bot's finger (the element left or was disabled) is normal; a covered control is not.
    const covered = /<([^\n]*)> (?:from <[^\n]*> subtree )?intercepts pointer events/.exec(String(error));
    // A person would scroll on, so only what stays covered in the middle of the screen counts. Cinema mode covers on purpose.
    const reachable = covered && await target.evaluate((element) => {
      if (document.querySelector('.is-cinema')) return true;
      element.scrollIntoView({ block: 'center' });
      const box = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    }, undefined, { timeout: 1000 }).catch(() => true);
    if (covered && !forced && !reachable) stuck(`"${control.text || control.cls}" is covered by <${covered[1].slice(0, 120)}>`);
    return `missed "${control.text || control.cls}"`;
  }
  return `${double ? 'double ' : ''}${control.tag === 'input' ? `type ${value.slice(0, 12)}` : `tap "${control.text || control.cls}"`}`;
}
