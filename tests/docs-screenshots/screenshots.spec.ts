import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { loadLocale, translate, type Locale, type TranslationKey } from '../../src/i18n';
import { showcaseQuiz } from './showcase';

const OUT = 'docs';
const HOST_VIEWPORT = { width: 1280, height: 720 };
const PHONE_VIEWPORT = { width: 390, height: 780 };

for (const locale of ['en', 'pl'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`documentation screenshots: ${locale} ${theme}`, async ({ browser }) => {
      await loadLocale(locale);
      const t = (key: TranslationKey, values?: Record<string, string | number>) => translate(locale, key, values);
      const quiz = showcaseQuiz(locale);
      const context = await browser.newContext({ viewport: HOST_VIEWPORT, colorScheme: theme, locale });
      await context.addInitScript(({ locale: l, theme: th, quiz: q }) => {
        localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false, getReady: false }));
        if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
        localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: l, theme: th, hapticsEnabled: false }));
        localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'docs-quiz', quiz: q }]));
      }, { locale, theme, quiz });

      const dir = `${OUT}/${locale}/assets/screens/${theme}`;
      mkdirSync(dir, { recursive: true });
      const shot = async (page: Page, name: string, keepScroll = false) => {
        if (!keepScroll) await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 80, animations: 'disabled' });
      };
      const settle = (page: Page) => page.waitForTimeout(500);

      const phoneAt = async (ctx: BrowserContext, link: string, name: string) => {
        const phone = await ctx.newPage();
        await phone.setViewportSize(PHONE_VIEWPORT);
        await phone.goto(link);
        return { phone, name };
      };
      const join = async (phone: Page, name: string) => {
        await phone.getByLabel(t('yourName')).fill(name);
        await phone.getByRole('button', { name: new RegExp(t('joinRoom')) }).click();
        await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
      };

      // Library, creator and AI screens (no Room needed).
      const lib = await context.newPage();
      await lib.goto('/');
      await expect(lib.locator('.quiz-card').first()).toBeVisible();
      await settle(lib);
      await shot(lib, 'library');

      await lib.getByRole('button', { name: t('aiGenerate') }).click();
      await lib.getByLabel(t('aiTopic')).fill(locale === 'pl' ? 'Wulkany Islandii' : 'Volcanoes of Iceland');
      await settle(lib);
      await shot(lib, 'ai-generate');
      await lib.locator('.ai-tab').nth(1).click();
      await settle(lib);
      await shot(lib, 'ai-paste');
      await lib.goto('/');

      await lib.getByRole('button', { name: t('editQuizLabel', { name: quiz.title }) }).click();
      await expect(lib.locator('.question-editor')).toBeVisible();
      await settle(lib);
      await shot(lib, 'editor-choice');
      const sidebar = lib.locator('.sidebar-select');
      for (const [index, name] of [[2, 'editor-ordering'], [3, 'editor-slider'], [4, 'editor-text']] as const) {
        await sidebar.nth(index).click();
        await settle(lib);
        await shot(lib, name);
      }
      await lib.locator('.language-tabs').getByRole('button', { name: new RegExp(`^${locale === 'en' ? 'PL' : 'EN'}`) }).first().click().catch(() => undefined);
      await sidebar.nth(0).click();
      await settle(lib);
      await shot(lib, 'editor-translations');
      await lib.goto('/');

      // Practice mode.
      await lib.getByRole('button', { name: t('practiceSoloLabel', { name: quiz.title }) }).click();
      await settle(lib);
      await shot(lib, 'practice-setup');
      await lib.getByRole('button', { name: t('practiceStart') }).click();
      await settle(lib);
      await shot(lib, 'practice-question');
      await lib.locator('.answer-option').first().click();
      await expect(lib.locator('.practice-feedback')).toBeVisible();
      await settle(lib);
      await shot(lib, 'practice-feedback');
      await lib.goto('/');

      // Host: setup, advanced options, lobby.
      const host = lib;
      await host.locator('.quiz-card').filter({ hasText: quiz.title }).locator('.quiz-select').click();
      await host.getByRole('button', { name: t('setUpRoom') }).click();
      await settle(host);
      await shot(host, 'setup');
      await host.locator('.room-advanced > summary').click();
      await host.locator('.room-advanced').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await host.evaluate(() => window.scrollBy(0, -90));
      await settle(host);
      await shot(host, 'setup-advanced', true);
      await host.getByRole('button', { name: t('createRoom') }).click();
      const link = await host.locator('input[readonly]').first().inputValue();

      const first = await phoneAt(context, link, 'Ola');
      await shot(first.phone, 'player-join');
      await first.phone.getByLabel(t('yourName')).fill('Ola');
      await join(first.phone, 'Ola');
      await settle(first.phone);
      await shot(first.phone, 'player-waiting');
      const bob = await phoneAt(context, link, 'Bob');
      await join(bob.phone, 'Bob');
      const eve = await phoneAt(context, link, 'Eve');
      await join(eve.phone, 'Eve');
      await expect(host.locator('.roster-player')).toHaveCount(3);
      await settle(host);
      await shot(host, 'lobby');

      // Play every question kind.
      await host.getByRole('button', { name: t('startGame') }).click();
      const phones = [first.phone, bob.phone, eve.phone];
      await expect(first.phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
      await first.phone.locator('.answer-option').nth(1).click();
      await bob.phone.locator('.answer-option').nth(1).click();
      await settle(host);
      await shot(host, 'host-question');
      await shot(first.phone, 'player-choice');
      await host.getByRole('button', { name: t('endQuestion') }).click();
      await expect(first.phone.locator('.result-page')).toBeVisible({ timeout: 20_000 });
      await settle(host);
      await shot(host, 'host-round');
      await shot(first.phone, 'player-result');

      await host.getByRole('button', { name: t('nextQuestion') }).click();
      await expect(first.phone.locator('.is-true-false .answer-option')).toHaveCount(2, { timeout: 10_000 });
      await settle(first.phone);
      await shot(first.phone, 'player-truefalse');
      for (const p of phones) await p.locator('.answer-option').nth(0).click();
      await host.getByRole('button', { name: t('endQuestion') }).click();

      await host.getByRole('button', { name: t('nextQuestion') }).click();
      await expect(first.phone.locator('.order-answer')).toBeVisible({ timeout: 10_000 });
      const order = quiz.questions[2].options;
      for (const name of order.slice(0, 2)) await first.phone.locator('.order-pool button:not([aria-disabled="true"])', { hasText: name }).first().click();
      await settle(first.phone);
      await shot(first.phone, 'player-ordering');
      for (const name of order.slice(2)) {
        // Ola finishes in the right order; the others tap whatever is left first.
        await first.phone.locator('.order-pool button:not([aria-disabled="true"])', { hasText: name }).first().click();
      }
      await first.phone.getByRole('button', { name: t('orderSendAnswer') }).click();
      for (const p of [bob.phone, eve.phone]) {
        for (let i = 0; i < 4; i += 1) await p.locator('.order-pool button:not([aria-disabled="true"])').first().click();
        await p.getByRole('button', { name: t('orderSendAnswer') }).click();
      }
      await settle(host);
      await shot(host, 'host-ordering');
      await host.getByRole('button', { name: t('endQuestion') }).click();

      await host.getByRole('button', { name: t('nextQuestion') }).click();
      await expect(first.phone.locator('.slider-answer')).toBeVisible({ timeout: 10_000 });
      await first.phone.locator('.slider-input').fill('38');
      await settle(first.phone);
      await shot(first.phone, 'player-slider');
      await first.phone.locator('.slider-answer .button-primary').click();
      for (const [p, value] of [[bob.phone, '30'], [eve.phone, '20']] as const) {
        await p.locator('.slider-input').fill(value);
        await p.locator('.slider-answer .button-primary').click();
      }
      await host.getByRole('button', { name: t('endQuestion') }).click();

      await host.getByRole('button', { name: t('nextQuestion') }).click();
      await expect(first.phone.locator('.text-answer-input')).toBeVisible({ timeout: 10_000 });
      await first.phone.locator('.text-answer-input').fill(locale === 'pl' ? 'Księżyc' : 'Moon');
      await settle(first.phone);
      await shot(first.phone, 'player-text');
      await first.phone.getByRole('button', { name: t('textSend') }).click();
      await bob.phone.locator('.text-answer-input').fill(locale === 'pl' ? 'Księżyc' : 'The Moon');
      await bob.phone.getByRole('button', { name: t('textSend') }).click();
      await eve.phone.locator('.text-answer-input').fill('Sun');
      await eve.phone.getByRole('button', { name: t('textSend') }).click();
      await host.getByRole('button', { name: t('endQuestion') }).click();

      await host.getByRole('button', { name: t('seeFinalPodium') }).click();
      await expect(host.locator('.podium-card').first()).toBeVisible();
      await settle(host);
      await shot(host, 'podium');
      await expect(first.phone.locator('.podium-page, .player-podium, main').first()).toBeVisible();
      await shot(first.phone, 'player-podium');
      await host.locator('.stats-section > summary').evaluateAll((items) => items.forEach((item) => item.parentElement?.setAttribute('open', '')));
      await host.locator('.quiz-stats-card').first().scrollIntoViewIfNeeded();
      await settle(host);
      await shot(host, 'stats', true);
      await host.getByRole('button', { name: t('exportResultsCsv') }).scrollIntoViewIfNeeded();
      await shot(host, 'export', true);
      await context.close();
    });
  }
}
