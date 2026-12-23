/**
 * Reference pictures of the few screens a game stands on, desktop in light English and phone in dark Polish. They catch
 * what no rule can name (a colour, a gap, an icon gone missing); everything else is covered by layout.spec.ts. Record
 * them on CI only (see README.md): pixels differ between machines.
 */
import { expect, test, type Page } from '@playwright/test';
import { Stage, settle, type Profile } from './stage';
import { basicQuiz } from './walks/quizzes';

const PHONE = { width: 390, height: 844 };
const PROFILES: Profile[] = [
  { id: 'desktop-light-en', locale: 'en', theme: 'light', touch: false, scale: 1, host: [{ width: 1280, height: 800 }], player: [PHONE] },
  { id: 'phone-dark-pl', locale: 'pl', theme: 'dark', touch: true, scale: 1, host: [PHONE], player: [PHONE] },
];

/** What changes between runs: room ids and links, QR codes, timers and scores that depend on speed. */
const volatile = (page: Page) => [
  '.timer-orb, .countdown-ring, .player-clock, .player-progress, .room-qr, .qr-code, svg[role="img"][aria-label*="QR" i], canvas',
  '.stage-scores, .player-self-score, .result-stats, .score-value, .link-field, .room-code, .room-id',
].map((selector) => page.locator(selector));

async function shot(page: Page, name: string) {
  await settle(page);
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, animations: 'disabled', caret: 'hide', mask: volatile(page), maxDiffPixelRatio: 0.012 });
}

for (const profile of PROFILES) {
  test.describe(`screens ${profile.id}`, () => {
    test.use({ hasTouch: profile.touch, isMobile: profile.touch });

    test('library, lobby, question, answering and results', async ({ context }) => {
      test.setTimeout(90_000);
      const stage = new Stage(context, profile, async () => {});
      const quiz = basicQuiz(stage);
      await stage.seed([quiz]);
      const library = await stage.open('host');
      await expect(library.locator('.quiz-grid')).toBeVisible();
      await shot(library, `library-${profile.id}`);
      await library.close();

      const host = await stage.openSetup(quiz);
      const link = await stage.createRoom(host);
      const ola = await stage.join(link, 'Ola');
      await expect(host.locator('.roster-player')).toHaveCount(1);
      await shot(host, `host-lobby-${profile.id}`);
      await host.locator('.lobby-start .button-primary').click();
      await expect(ola.locator('.answering-page .answer-option').first()).toBeEnabled({ timeout: 20_000 });
      await shot(host, `host-question-${profile.id}`);
      await shot(ola, `player-answering-${profile.id}`);
      await ola.locator('.answer-option').nth(1).click();
      await host.locator('.host-stage').getByRole('button', { name: stage.exact('endQuestion') }).click();
      await expect(host.locator('.answer-distribution')).toBeVisible();
      await shot(host, `host-results-${profile.id}`);
    });
  });
}
