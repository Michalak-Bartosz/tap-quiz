/** What is on a page right now, read in one go so a bot can choose what to do and a check can compare it with the Room. */
import type { Page } from '@playwright/test';

export type Control = { id: number; tag: string; type: string; cls: string; path: string; text: string; off: boolean; min: string; max: string };

/** Marks every control a person could reach (only the dialog or menu on top, when one is open) and describes each. */
export const controls = (page: Page) => page.evaluate(() => {
  const scope = document.querySelector('[role=listbox], [role=menu]') ?? document.querySelector('.dialog-card') ?? document.body;
  document.querySelectorAll('[data-chaos]').forEach((element) => element.removeAttribute('data-chaos'));
  const found: Control[] = [];
  scope.querySelectorAll<HTMLInputElement>('button, summary, input:not([type=hidden]):not([type=file]), [role=option], [role=menuitem]').forEach((element) => {
    if (element.disabled || element.readOnly || !element.checkVisibility({ visibilityProperty: true })) return;
    const path: string[] = [];
    for (let parent = element.parentElement; parent && path.length < 4; parent = parent.parentElement) if (parent.className && typeof parent.className === 'string') path.push(parent.className);
    element.setAttribute('data-chaos', String(found.length));
    found.push({
      id: found.length, tag: element.tagName.toLowerCase(), type: element.type ?? '', cls: element.getAttribute('class') ?? '', path: path.join(' '),
      text: (element.getAttribute('aria-label') || element.textContent || '').trim().slice(0, 60), off: element.getAttribute('aria-disabled') === 'true', min: element.min ?? '', max: element.max ?? '',
    });
  });
  return found;
});

export const screenOf = (page: Page) => page.evaluate(() => {
  const has = (selector: string) => document.querySelector(selector) !== null;
  const text = (selector: string) => document.querySelector(selector)?.textContent ?? '';
  const number = (value: string) => Number(value.replace(/[−–]/g, '-').replace(/[^\d-]/g, '') || NaN);
  const stats = [...document.querySelectorAll('.result-stats > div > strong')].map((element) => element.textContent ?? '');
  return {
    name: has('.player-podium') ? 'podium' : has('.result-page') ? 'result' : has('.answering-page') ? 'answering' : has('.player-waiting') ? 'lobby' : has('.join-page') ? 'join'
      : has('.podium-page') ? 'hostPodium' : has('.host-room-page') ? 'host' : has('.setup-page') ? 'setup' : has('.library-page, .quiz-card') ? 'library' : 'other',
    offline: has('.answering-page[data-offline]'),
    status: text('.answer-status'),
    selected: [...document.querySelectorAll('.answering-page:not(.buzzer-page) .answer-board:not(.multi-answer *) .answer-option')].findIndex((element) => element.classList.contains('is-selected')),
    roundPoints: stats.length ? number(stats[0]) : undefined,
    total: stats.length ? number(stats[1]) : has('.player-self-score') ? number(text('.player-self-score strong')) : undefined,
    board: [...document.querySelectorAll('.stage-scores > div')].map((row) => ({ name: row.querySelector('strong')?.firstChild?.textContent ?? '', total: number(row.querySelector('.total-score')?.textContent ?? '') })),
    teamBoard: [...document.querySelectorAll('.team-standings > div')].map((row) => ({ name: row.querySelector('strong')?.textContent ?? '', total: number(row.querySelector('b')?.textContent ?? '') })),
    body: document.body.innerText.slice(0, 600),
  };
});
