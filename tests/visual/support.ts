import { expect, type BrowserContext, type Page } from '@playwright/test';

export type Locale = 'en' | 'pl';
export type Theme = 'light' | 'dark';
export const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
} as const;
export type ViewportName = keyof typeof VIEWPORTS;

/** Combinations covered by snapshots: every axis (theme, language, viewport) shows up at least twice. */
export const VARIANTS: Array<{ viewport: ViewportName; theme: Theme; locale: Locale }> = [
  { viewport: 'desktop', theme: 'light', locale: 'en' },
  { viewport: 'desktop', theme: 'dark', locale: 'pl' },
  { viewport: 'tablet', theme: 'light', locale: 'pl' },
  { viewport: 'phone', theme: 'dark', locale: 'en' },
];

export const variantId = (v: { viewport: string; theme: string; locale: string }) => `${v.viewport}-${v.theme}-${v.locale}`;

/** Deterministic library content: one fixed quiz per question type that matters visually. */
export const VISUAL_QUIZ = {
  storageId: 'visual-quiz',
  quiz: {
    title: 'Visual regression quiz',
    description: 'A fixed quiz used for screenshots and accessibility checks.',
    questions: [
      { id: 'q1', text: 'What is two plus two?', options: ['Three', 'Four', 'Five', 'Six'], correctOptionIndex: 1, timeLimit: 120 },
      { id: 'q2', text: 'Which planet is known as the red planet?', options: ['Mars', 'Venus', 'Jupiter'], correctOptionIndex: 0, timeLimit: 120 },
    ],
  },
};

/** Very long unbroken words, as an author could paste them (a URL, a chemical name): nothing may widen the page. */
export const LONG_TEXT_QUIZ = {
  storageId: 'long-text-quiz',
  quiz: {
    title: 'Long text quiz '.concat('Supercalifragilisticexpialidocious'.repeat(2)),
    description: '',
    questions: [
      { id: 'q1', text: 'Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(6), options: ['Floccinaucinihilipilification'.repeat(5), 'Four', 'Five', 'Six'], correctOptionIndex: 0, timeLimit: 120 },
      { id: 'q2', text: 'https://example.com/'.concat('a-very-long-path-segment-'.repeat(8)), options: ['Floccinaucinihilipilification'.repeat(5), 'Two', 'Three'], correctOptionIndex: 1, timeLimit: 120 },
    ],
  },
};

/** Seeds settings and library before the app boots. Sound and haptics are always off. */
export async function seed(context: BrowserContext, opts: { locale: Locale; theme: Theme }, library: typeof VISUAL_QUIZ = VISUAL_QUIZ) {
  await context.addInitScript(({ locale, theme, quiz }) => {
    if (localStorage.getItem('tapquiz_visual_seeded')) return;
    localStorage.setItem('tapquiz_visual_seeded', '1');
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale, theme, hapticsEnabled: false, soundEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([quiz]));
  }, { ...opts, quiz: library });
}

/** Everything that changes between runs: room ids and links, QR codes, timers, clocks, scores that depend on speed. */
function volatile(page: Page) {
  return [
    page.locator('.timer-orb, .countdown-ring, .room-qr, .qr-code, svg[role="img"][aria-label*="QR" i], canvas'),
    page.locator('.stage-score, .player-self-score, .result-stats, .score-value, .final-standing-row > span:nth-last-child(2)'),
    page.getByRole('textbox', { name: /room link|link do pokoju/i }),
    page.locator('.room-code, .room-id'),
  ];
}

export async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
}

export async function shot(page: Page, name: string, fullPage = true) {
  await settle(page);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage,
    animations: 'disabled',
    caret: 'hide',
    mask: volatile(page),
    maxDiffPixelRatio: 0.012,
  });
}

/** Opens a Room from the library and returns the Host page and the join link. */
export async function openRoom(context: BrowserContext, library: typeof VISUAL_QUIZ = VISUAL_QUIZ) {
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: library.quiz.title }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room|Skonfiguruj pokój|Ustaw pokój/ }).click();
  return host;
}

export async function createRoom(host: Page) {
  await host.getByRole('button', { name: /Create Room|Utwórz pokój/ }).click();
  return host.getByRole('textbox', { name: /room link|link do pokoju/i }).inputValue();
}

export async function joinPlayer(context: BrowserContext, link: string, name: string) {
  const phone = await context.newPage();
  await phone.setViewportSize(VIEWPORTS.phone);
  await phone.goto(link);
  await phone.getByLabel(/Your name|Twoje imię|Twój pseudonim/).fill(name);
  await phone.getByRole('button', { name: /Join|Dołącz/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

/** A whole Room flow (Host + two Players, a dozen axe/overflow/screenshot visits) legitimately takes 25-35 s on CI-class CPUs. */
export const ROOM_FLOW_TIMEOUT_MS = 60_000;

export type Visit = (page: Page, name: string) => Promise<void>;

/** Library, creator, join form and practice screens (no Room needed). */
export async function walkStaticScreens(page: Page, visit: Visit) {
  await page.goto('/');
  await page.locator('.quiz-grid').waitFor();
  await visit(page, 'library');

  await page.getByRole('button', { name: /Create quiz|Utwórz quiz/ }).first().click();
  await page.locator('.editor-page, .editor-shell, main').first().waitFor();
  await visit(page, 'creator');

  await page.goto('/?join=ABCD1234#key=abc');
  await visit(page, 'join');

  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: VISUAL_QUIZ.quiz.title }).getByRole('button', { name: /Practice|Ćwicz|Trening/ }).first().click();
  // The pointer stays where the card's button was; without this it can rest on an "i" and open its tip.
  await page.mouse.move(0, 0);
  await visit(page, 'practice-setup');
  await page.getByRole('button', { name: /Start practice|Zacznij|Rozpocznij/ }).click();
  await page.locator('.answer-option, .practice-question, main').first().waitFor();
  await visit(page, 'practice-question');
}

/** A whole two-question game with two Players: Host and Player screens in every state. */
export async function walkRoomScreens(context: BrowserContext, hostViewport: { width: number; height: number }, visit: Visit, library: typeof VISUAL_QUIZ = VISUAL_QUIZ) {
  const host = await openRoom(context, library);
  await host.setViewportSize(hostViewport);
  await visit(host, 'host-setup');
  const link = await createRoom(host);
  const ola = await joinPlayer(context, link, 'Ola');
  const bob = await joinPlayer(context, link, 'Bob');
  await expect(host.locator('.roster-player')).toHaveCount(2);
  await visit(host, 'host-lobby');
  await visit(ola, 'player-lobby');

  await host.getByRole('button', { name: /Start game|Rozpocznij grę|Start/ }).first().click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await visit(host, 'host-question');
  await visit(ola, 'player-answering');

  // The question ends by itself once every connected Player has answered, so Bob answers last.
  await ola.locator('.answer-option').nth(1).click();
  await expect(ola.locator('.answer-option.is-selected .answer-option-mark')).toBeVisible();
  await visit(ola, 'player-answered');
  await bob.locator('.answer-option').nth(0).click();
  await expect(host.locator('.answer-distribution')).toBeVisible();
  await visit(host, 'host-results');
  await expect(ola.locator('.result-page')).toBeVisible({ timeout: 10_000 });
  await visit(ola, 'player-result');

  await host.getByRole('button', { name: /Next question|Następne pytanie/ }).click();
  await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await ola.locator('.answer-option').nth(0).click();
  await bob.locator('.answer-option').nth(0).click();
  await expect(host.locator('.answer-distribution')).toBeVisible();
  await host.getByRole('button', { name: /podium|finish|results|wyniki|zakończ/i }).first().click();
  await expect(host.locator('.podium-card').first()).toBeVisible();
  await visit(host, 'host-podium');
  await host.locator('.stats-section > summary').evaluateAll((items) => items.forEach((item) => item.parentElement?.setAttribute('open', '')));
  await expect(host.locator('.quiz-stats-card')).toHaveCount(2);
  await visit(host, 'host-statistics');
  // The Player may already be on the podium; do not wait for a button that will never appear.
  const seePodium = ola.getByRole('button', { name: /See the podium|Zobacz podium/ });
  await expect(ola.locator('.player-podium').or(seePodium)).toBeVisible();
  if (await seePodium.isVisible()) await seePodium.click();
  await expect(ola.locator('.player-podium')).toBeVisible();
  await visit(ola, 'player-podium');
}
