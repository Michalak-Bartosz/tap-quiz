import { expect, type BrowserContext, type Page } from '@playwright/test';

/** A short question with four tiles; `extra` adds or replaces any field of it. */
export const question = (text: string, extra: Record<string, unknown> = {}) =>
  ({ id: text, text, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 60, ...extra });

/** `question` for each text, with the half-minute limit most whole-game specs are written with. */
export const halfMinute = (...texts: string[]) => texts.map((text) => question(text, { timeLimit: 30 }));

export type Seed = {
  /** The title of the seeded quiz. */
  title?: string;
  /** The remembered room options; `null` leaves the app's defaults. */
  rules?: Record<string, unknown> | null;
  locale?: 'en' | 'pl';
  theme?: 'light' | 'dark';
};

/**
 * Seeds one quiz (by default English, light theme and no auto-end) into the storage that every page of the context shares, so a
 * page opened afterwards can host it or join. A later load keeps what the app has saved in the meantime.
 */
export async function seedQuiz(context: BrowserContext, questions: unknown[], { title = 'Room quiz', rules = { autoEndWhenAllAnswered: false }, locale = 'en', theme = 'light' }: Seed = {}): Promise<void> {
  await context.addInitScript((seed) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: seed.locale, theme: seed.theme, hapticsEnabled: false }));
    if (seed.rules) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify(seed.rules));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'seeded', quiz: { title: seed.title, description: '', questions: seed.questions } }]));
  }, { title, rules, locale, theme, questions });
}

/**
 * Opens a Host tab on the Setup screen of a quiz from the library. A string matches any text of the quiz card, a RegExp only its
 * title. `before` runs on the new tab before the app loads (viewport, fake clock).
 */
export async function openQuiz(context: BrowserContext, title: string | RegExp, before?: (host: Page) => Promise<unknown>): Promise<Page> {
  const host = await context.newPage();
  await before?.(host);
  await host.goto('./');
  const card = typeof title === 'string' ? { hasText: title } : { has: host.locator('strong', { hasText: title }) };
  await host.locator('.quiz-card').filter(card).locator('.quiz-select').click();
  await host.locator('.quiz-card.selected .quiz-launch').click();
  return host;
}

/** `seedQuiz` and `openQuiz` of the seeded quiz. */
export async function openSetup(context: BrowserContext, questions: unknown[] = [question('2 + 2?')], seed: Seed = {}): Promise<Page> {
  await seedQuiz(context, questions, seed);
  return openQuiz(context, seed.title ?? 'Room quiz');
}

/** Creates the Room from the Setup screen and returns its invitation link. */
export async function createRoom(host: Page): Promise<string> {
  await host.getByRole('button', { name: /Create Room/ }).click();
  return host.getByRole('textbox', { name: 'Your room link' }).inputValue();
}

/** The phone of the specs that were written against a taller screen. */
export const TALL_PHONE = { width: 360, height: 740 };

/** `openSetup` and `createRoom`. */
export async function openRoom(context: BrowserContext, questions?: unknown[], seed?: Seed): Promise<{ host: Page; link: string }> {
  const host = await openSetup(context, questions, seed);
  return { host, link: await createRoom(host) };
}

export type Phone = {
  /** The team to take, by its place in the list; only for a Room in team mode. */
  team?: number;
  /** `null` keeps the viewport of the context. */
  viewport?: { width: number; height: number } | null;
  /** The labels of the join form in another language. */
  nameLabel?: string;
  joinLabel?: RegExp;
  /** Runs on the new tab before the link is opened (a skewed clock, blocked storage). */
  before?: (phone: Page) => Promise<unknown>;
};

/** `before` for a phone whose clock is `ms` off the Host's (ahead when positive). */
export const skewedClock = (ms: number) => (phone: Page) => phone.addInitScript((skew) => {
  const real = Date.now.bind(Date);
  Date.now = () => real() + skew;
}, ms);

/** A phone-sized tab that sends the join form of the link, without waiting for what the Host answers. */
export async function openPhone(context: BrowserContext, link: string, name: string, { viewport = { width: 360, height: 640 }, nameLabel = 'Your name', joinLabel = /Join/, before }: Phone = {}): Promise<Page> {
  const phone = await context.newPage();
  if (viewport) await phone.setViewportSize(viewport);
  await before?.(phone);
  await phone.goto(link);
  await phone.getByLabel(nameLabel).fill(name);
  await phone.getByRole('button', { name: joinLabel }).click();
  return phone;
}

/** `openPhone` that also takes the team, if any, and waits in the lobby for the game to start. */
export async function joinPhone(context: BrowserContext, link: string, name: string, options: Phone = {}): Promise<Page> {
  const phone = await openPhone(context, link, name, options);
  if (options.team !== undefined) {
    // The invitation must survive the first click (the link leaves the address bar): no link is asked for.
    await expect(phone.getByLabel(/^Invitation link/)).toHaveCount(0);
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(options.team).click();
    await phone.getByRole('button', { name: /Join/ }).click();
  }
  await expect(phone.locator('.player-waiting')).toBeVisible();
  return phone;
}

/** During a game a Player is removed from the menu of their tile; this opens it and picks the item, leaving the confirmation. */
export async function askToRemove(host: Page, name: string): Promise<void> {
  await host.getByRole('button', { name: `${name}: player options` }).click();
  await host.getByRole('menuitem', { name: 'Remove player' }).click();
}

/** The Host leaves the page for another app and comes back: on a touch screen (`coarse`) that pauses the question. */
export async function leaveHostPage(host: Page, pointer: 'coarse' | 'fine'): Promise<void> {
  await host.evaluate((kind) => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) => (query === '(pointer: coarse)' ? { ...real(query), matches: kind === 'coarse' } : real(query));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    window.matchMedia = real;
  }, pointer);
}
