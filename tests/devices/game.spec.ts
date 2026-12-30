import { expect, test, type Browser, type Page } from '@playwright/test';
import { openPhone, recordRoutes, type Phone } from './phone';

/**
 * A game with one player on a phone browser in a real mobile OS (see playwright.devices.config.ts): what the desktop
 * engines cannot show, namely the browser's own toolbars, the on-screen keyboard, real touch, and leaving for the home
 * screen. Selectors on the phone are classes, so they hold in any language. Screenshots go to device-shots/.
 */
const PORTS = [4177, Number(process.env.WEBRTC_RELAY_PORT ?? 7778)];

async function openRoom(browser: Browser, questions: unknown[]) {
  const context = await browser.newContext();
  await context.addInitScript((quiz) => {
    if (localStorage.getItem('tapquiz_settings_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false, getReady: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'device-quiz', quiz }]));
  }, { title: 'Device quiz', description: '', questions });
  const host = await context.newPage();
  await host.addInitScript(recordRoutes);
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Device quiz' }).locator('.quiz-select').click();
  await host.locator('.quiz-card.selected .quiz-launch').click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  return { host, link };
}

/** Opens the Room link on a phone that remembers nothing from an earlier game, and joins with the on-screen keyboard. */
async function join(phone: Phone, host: Page, link: string, settings: { locale: string; theme: string }) {
  await phone.open(link);
  // Only once the app is up: it writes its own settings while starting and would overwrite these.
  await phone.waitFor('.join-card input');
  await phone.evaluate(`localStorage.clear(); sessionStorage.clear(); localStorage.setItem('tapquiz_settings_v1', JSON.stringify(${JSON.stringify(settings)})); return null;`);
  await phone.reload();
  await phone.waitFor('.join-card input');
  await phone.screenshot(`${settings.locale}-01-join`);
  await phone.type('.join-card input[autocomplete="nickname"]', 'Zażółć');
  await phone.screenshot(`${settings.locale}-02-join-keyboard`);
  await phone.tap('.join-card .button-wide');
  await phone.waitFor('.player-waiting', { timeout: 45_000 }).catch(async (error: unknown) => {
    console.log('Host routes:', await host.evaluate(() => (window as unknown as { routes?: string[] }).routes));
    console.log('Phone routes:', await phone.evaluate('return window.routes ?? null;'));
    throw error;
  });
  await phone.screenshot(`${settings.locale}-03-waiting`);
  await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(1);
}

/** Nothing wider than the screen, and each match lies wholly inside what is visible without scrolling. */
async function expectOnScreen(phone: Phone, selector: string) {
  await expect.configure({ soft: true, timeout: 5_000 }).poll(() => phone.evaluate<string[]>(`
    const view = window.visualViewport;
    const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const hidden = [...document.querySelectorAll(${JSON.stringify(selector)})].flatMap((el) => {
      const box = el.getBoundingClientRect();
      const top = box.top - view.offsetTop, bottom = box.bottom - view.offsetTop;
      return top >= -1 && bottom <= view.height + 1 ? [] : [el.textContent.trim() + ' at ' + Math.round(top) + '-' + Math.round(bottom) + ' of ' + Math.round(view.height)];
    });
    if (wide > 0) hidden.push('page is ' + wide + 'px too wide');
    return hidden;
  `), { message: `${selector} on screen` }).toEqual([]);
}

const answered = (host: Page) => expect(host.locator('.stage-progress')).toContainText('1 / 1', { timeout: 30_000 });
const endQuestion = async (host: Page, phone: Phone, name: string) => {
  await host.getByRole('button', { name: /End question/ }).click();
  await phone.waitFor('.result-page', { timeout: 30_000 });
  await phone.screenshot(name);
};

test('a phone plays every kind of question, leaving the browser and reloading on the way', async ({ browser }) => {
  const q = (id: string, text: string, rest: object) => ({ id, text, options: [], correctOptionIndex: 0, timeLimit: 120, ...rest });
  const { host, link } = await openRoom(browser, [
    q('choice', 'Which of these is the largest planet in the Solar System?', { options: ['Mars', 'Jupiter', 'Venus', 'The one with the very long name that wraps onto a second line'], correctOptionIndex: 1 }),
    q('slider', 'How many legs does a spider have?', { kind: 'SLIDER', slider: { min: 0, max: 20, step: 1, correct: 8, tolerance: 1 } }),
    q('text', 'What is the capital of Poland?', { kind: 'TEXT', acceptedAnswers: ['Warsaw'] }),
    q('order', 'Order from the smallest', { kind: 'ORDERING', options: ['Ant', 'Cat', 'Horse', 'Whale'] }),
    q('multi', 'Which of these are planets?', { kind: 'MULTI', options: ['Mars', 'Moon', 'Venus', 'The one with the very long name that wraps onto a second line'], correctOptionIndexes: [0, 2] }),
  ]);
  const phone = await openPhone(PORTS);
  try {
    await join(phone, host, link, { locale: 'en', theme: 'light' });
    console.log('phone:', await phone.evaluate<string>('return `${innerWidth}x${innerHeight} @${devicePixelRatio} ${navigator.userAgent}`;'));

    if (test.info().retry > 0) await phone.evaluate('window.scrollTo = () => {}; return null;');
    await host.getByRole('button', { name: /Start game/ }).click();
    await phone.waitFor('.answer-option', { timeout: 30_000 });
    await phone.screenshot('en-10-choice');
    await expectOnScreen(phone, '.answer-option');
    await phone.evaluate('window.timesHidden = 0; document.addEventListener("visibilitychange", () => { if (document.hidden) window.timesHidden += 1; }); return null;');
    await phone.background(5_000);
    await phone.waitFor('.answer-option', { timeout: 30_000 });
    expect.soft(await phone.evaluate<number>('return window.timesHidden;'), 'the page was left for the home screen').toBeGreaterThan(0);
    await phone.tap('.answer-option', 'Jupiter');
    await answered(host);
    await endQuestion(host, phone, 'en-11-choice-result');

    await host.getByRole('button', { name: /Next question/ }).click();
    await phone.waitFor('.slider-input', { timeout: 30_000 });
    await expectOnScreen(phone, '.slider-input, .slider-answer .button');
    // TEMP diagnostic (do not merge): the first try runs the app as it is, the retry without any window.scrollTo.
    await phone.evaluate(`
      window.seen = [];
      const note = (e) => window.seen.push(e.type + ':' + (e.target.className || e.target.tagName) + (e.touches && e.touches[0] ? '@' + Math.round(e.touches[0].clientX) + ',' + Math.round(e.touches[0].clientY) : '') + (e.type === 'input' ? '=' + e.target.value : ''));
      for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointercancel', 'input', 'click', 'scroll']) document.addEventListener(type, note, { capture: true, passive: true });
      return null;`);
    const where = () => phone.evaluate<string>('const r = document.querySelector(".slider-input").getBoundingClientRect(); const v = window.visualViewport; return JSON.stringify({ y: scrollY, h: document.documentElement.scrollHeight, inner: innerHeight, vv: [v.offsetTop, v.height, v.scale], slider: [r.x, r.y, r.width, r.height].map(Math.round), seen: window.seen.slice(0, 40) });');
    console.log('slider before:', await where(), 'retry', test.info().retry);
    await phone.drag('.slider-input', 0.5, 0.8);
    console.log('slider after first drag:', await where());
    await phone.drag('.slider-input', 0.5, 0.8);
    console.log('slider after second drag:', await where());
    const picked = await phone.evaluate<number>('return Number(document.querySelector(".slider-value").textContent);');
    expect.soft(picked, 'a finger drag moves the slider').toBeGreaterThan(12);
    await phone.screenshot('en-20-slider');
    await phone.tap('.slider-answer .button');
    await answered(host);
    await phone.reload();
    await phone.waitFor('.slider-input', { timeout: 45_000 });
    await expect.poll(() => phone.evaluate<number>('return Number(document.querySelector(".slider-value").textContent);'), { message: 'the sent value survives a reload' }).toBe(picked);
    await endQuestion(host, phone, 'en-21-slider-result');

    await host.getByRole('button', { name: /Next question/ }).click();
    await phone.waitFor('.text-answer-input', { timeout: 30_000 });
    await phone.type('.text-answer-input', 'warsaw');
    await phone.screenshot('en-30-text-keyboard');
    await expectOnScreen(phone, '.text-answer-input, .text-answer .button');
    await phone.tap('.text-answer .button');
    await answered(host);
    await endQuestion(host, phone, 'en-31-text-result');

    await host.getByRole('button', { name: /Next question/ }).click();
    await phone.waitFor('.order-pool button', { timeout: 30_000 });
    await phone.screenshot('en-40-ordering');
    for (const item of ['Ant', 'Cat', 'Horse', 'Whale']) await phone.tap('.order-pool button', item);
    await phone.screenshot('en-41-ordering-picked');
    await phone.tap('.order-actions .button-primary');
    await answered(host);
    await endQuestion(host, phone, 'en-42-ordering-result');

    await host.getByRole('button', { name: /Next question/ }).click();
    await phone.waitFor('.multi-send', { timeout: 30_000 });
    await phone.screenshot('en-43-multi');
    // The send button stays on screen over the tiles, however many of them fit.
    await expectOnScreen(phone, '.multi-send');
    await phone.tap('.answer-option', 'Mars');
    await phone.tap('.answer-option', 'Venus');
    await phone.tap('.multi-send');
    await answered(host);
    await endQuestion(host, phone, 'en-44-multi-result');

    await host.getByRole('button', { name: /podium/i }).click();
    await phone.waitFor('.player-podium', { timeout: 30_000 });
    await phone.screenshot('en-50-podium');
  } catch (error) {
    await phone.screenshot('en-failure').catch(() => {});
    throw error;
  } finally {
    await phone.close();
  }
});

test('a phone buzzes in a game in Polish and dark colours', async ({ browser }) => {
  const { host, link } = await openRoom(browser, [{
    id: 'tune', text: 'Jak nazywa się ta piosenka i kto ją śpiewa?', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 60,
    delivery: 'buzzer', parts: [{ id: 'title', label: 'Tytuł', value: 'Yesterday' }],
  }]);
  const phone = await openPhone(PORTS);
  try {
    await join(phone, host, link, { locale: 'pl', theme: 'dark' });
    await host.getByRole('button', { name: /Start game/ }).click();
    await phone.waitFor('.buzzer-button[aria-disabled="false"]', { timeout: 30_000 });
    await phone.screenshot('pl-10-buzzer');
    await expectOnScreen(phone, '.buzzer-button');
    await phone.tap('.buzzer-button');
    await expect(host.locator('.buzzer-holder')).toContainText('Zażółć');
    await phone.screenshot('pl-11-floor');
  } catch (error) {
    await phone.screenshot('pl-failure').catch(() => {});
    throw error;
  } finally {
    await phone.close();
  }
});
