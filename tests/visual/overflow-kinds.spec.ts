import { expect, test, type Page } from '@playwright/test';
import { settle, VIEWPORTS } from './support';

/**
 * Long unbroken texts and the widest nicknames in the other question kinds and in team mode:
 * neither the Host (phone-sized and desktop) nor the phones may scroll horizontally.
 */
const LONG = 'Floccinaucinihilipilification';
const QUIZ = {
  storageId: 'kinds-overflow',
  quiz: {
    title: `Kinds overflow ${LONG}${LONG}`,
    description: '',
    questions: [
      { id: 'tf', text: `${LONG}${LONG}${LONG}?`, kind: 'TRUE_FALSE', options: ['True', 'False'], correctOptionIndex: 0, timeLimit: 120 },
      { id: 'ord', text: 'Order them', kind: 'ORDERING', options: [LONG.repeat(4), LONG.repeat(3), LONG.repeat(2)], correctOptionIndex: 0, timeLimit: 120 },
      { id: 'sl', text: `${LONG}${LONG}`, kind: 'SLIDER', options: [], correctOptionIndex: 0, timeLimit: 120, slider: { min: -1000000, max: 1000000, step: 2000, correct: 500000, tolerance: 2000 } },
      { id: 'tx', text: `${LONG}${LONG}${LONG}`, kind: 'TEXT', options: [], correctOptionIndex: 0, timeLimit: 120, acceptedAnswers: [LONG.repeat(2)] },
    ],
  },
};

async function problems(page: Page, name: string): Promise<string[]> {
  await settle(page);
  return page.evaluate((label) => {
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= vw + 1) return [];
    const culprits = Array.from(document.body.querySelectorAll('*'))
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && getComputedStyle(el).overflowX === 'visible')
      .filter((el) => !Array.from(el.children).some((c) => c.scrollWidth > c.clientWidth + 1 && c.clientWidth > 0)).slice(-4).map((el) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ')[0]}(${(el.textContent ?? '').trim().slice(0, 18)})`);
    return [`${label}: page scrolls horizontally (${document.documentElement.scrollWidth} > ${vw}) ${culprits.join(' ')}`];
  }, name);
}

for (const viewport of ['phone', 'desktop'] as const) {
  test(`long texts and nicknames in every question kind and team mode (${viewport})`, async ({ context }) => {
    test.setTimeout(120_000);
    await context.addInitScript((quiz) => {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false, soundEnabled: false }));
      localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([quiz]));
    }, QUIZ);
    const found: string[] = [];
    const host = await context.newPage();
    await host.setViewportSize(VIEWPORTS[viewport]);
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: 'Kinds overflow' }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    await host.locator('.radio-card').nth(1).click();
    await host.getByRole('button', { name: /Create Room/ }).click();
    const link = await host.getByRole('textbox', { name: /room link/i }).inputValue();
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 320, height: 640 });
    await phone.goto(link);
    await phone.getByLabel(/Your name/).fill('W'.repeat(20));
    await phone.getByRole('button', { name: /Join/ }).click();
    await phone.getByRole('button', { name: /Choose your team/ }).click();
    await phone.getByRole('listbox').getByRole('option').nth(0).click();
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    found.push(...await problems(host, 'host lobby'), ...await problems(phone, 'phone lobby'));

    const end = async () => { await host.getByRole('button', { name: /End question/ }).click(); await expect(phone.locator('.result-page')).toBeVisible({ timeout: 20_000 }); };
    const next = async () => { await host.getByRole('button', { name: /Next question|podium/i }).first().click(); };
    await host.getByRole('button', { name: /Start game/ }).first().click();
    await expect(phone.locator('.is-true-false .answer-option')).toHaveCount(2, { timeout: 10_000 });
    found.push(...await problems(host, 'host tf'), ...await problems(phone, 'phone tf'));
    await phone.locator('.answer-option').nth(0).click(); await end();
    found.push(...await problems(host, 'host tf results'), ...await problems(phone, 'phone tf result'));

    await next();
    await expect(phone.locator('.order-answer')).toBeVisible({ timeout: 10_000 });
    found.push(...await problems(host, 'host ordering'), ...await problems(phone, 'phone ordering'));
    for (const index of [0, 1, 2]) await phone.locator('.order-pool button:not([aria-disabled="true"])').first().click().catch(() => index);
    await phone.getByRole('button', { name: 'Send order' }).click(); await end();
    found.push(...await problems(host, 'host ordering results'), ...await problems(phone, 'phone ordering result'));

    await next();
    await expect(phone.locator('.slider-input')).toBeVisible({ timeout: 10_000 });
    found.push(...await problems(host, 'host slider'), ...await problems(phone, 'phone slider'));
    await phone.getByRole('button', { name: 'Send value' }).click(); await end();
    found.push(...await problems(host, 'host slider results'), ...await problems(phone, 'phone slider result'));

    await next();
    await expect(phone.locator('.text-answer-input')).toBeVisible({ timeout: 10_000 });
    await phone.locator('.text-answer-input').fill(LONG.repeat(2));
    found.push(...await problems(host, 'host text'), ...await problems(phone, 'phone text typed'));
    await phone.getByRole('button', { name: 'Send answer' }).click(); await end();
    found.push(...await problems(host, 'host text results'), ...await problems(phone, 'phone text result'));

    await next();
    await expect(host.locator('.podium-card').first()).toBeVisible({ timeout: 10_000 });
    found.push(...await problems(host, 'host podium'));
    expect(found).toEqual([]);
  });
}
