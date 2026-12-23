import { expect, test, type Page } from '@playwright/test';
import { createRoom, joinPlayer, openRoom, ROOM_FLOW_TIMEOUT_MS, seed, settle, VIEWPORTS, walkRoomScreens, walkStaticScreens } from './support';

/**
 * The app is used on very different screens: TVs and projectors read from a distance (1366x768 up to 4K), tablets in both
 * orientations and phones from 320px wide, also held sideways. Every screen is walked at each size and must keep to a few
 * rules: no horizontal scroll, controls of at least 44px on touch devices, a Host that does not scroll on a TV, an intact top bar,
 * and answers reachable without scrolling on a phone held sideways.
 */
const SIZES = {
  'tv-720p': { width: 1280, height: 720, touch: false },
  'tv-768p': { width: 1366, height: 768, touch: false },
  'tv-1080p': { width: 1920, height: 1080, touch: false },
  'tv-4k': { width: 3840, height: 2160, touch: false },
  'tablet-portrait': { width: 768, height: 1024, touch: true },
  'tablet-landscape': { width: 1024, height: 768, touch: true },
  'phone-320': { width: 320, height: 568, touch: true },
  'phone-430': { width: 430, height: 932, touch: true },
  'phone-landscape': { width: 667, height: 375, touch: true },
} as const;

async function problems(page: Page, touch: boolean): Promise<string[]> {
  return page.evaluate((touch) => {
    const out: string[] = [];
    const vw = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > vw + 1) out.push(`page scrolls horizontally (${document.documentElement.scrollWidth} > ${vw})`);
    const describe = (el: Element) => `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').trim().split(/\s+/)[0]} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
    const brand = document.querySelector('.topbar .brand')?.getBoundingClientRect();
    const actions = document.querySelector('.topbar-actions')?.getBoundingClientRect();
    if (brand && actions && brand.right > actions.left + 1) out.push('top bar: the brand overlaps the controls');
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || el.closest('svg, [aria-hidden="true"], .sr-only, [hidden]')) continue;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      // A zoomed picture is deliberately larger than its clipped stage.
      if (el.matches('.image-stage > img, .image-start-frame img')) continue;
      let scroller = el.parentElement; let inScroller = false;
      while (scroller && scroller !== document.body) {
        const o = getComputedStyle(scroller);
        if (/(auto|scroll)/.test(o.overflowX) && scroller.scrollWidth > scroller.clientWidth) { inScroller = true; break; }
        scroller = scroller.parentElement;
      }
      if (inScroller) continue;
      if (rect.right > vw + 1 || rect.left < -1) out.push(`outside viewport: ${describe(el)} [${Math.round(rect.left)}..${Math.round(rect.right)} of ${vw}]`);
      // The content of a closed <details> is not shown, so it cannot be tapped.
      const hiddenInDetails = el.closest('details:not([open])') && !el.closest('summary');
      if (touch && !hiddenInDetails && el.matches('button, a[href], [role="button"], input:not([type="hidden"])')) {
        const input = el as HTMLInputElement;
        // Checkboxes, radios and sliders are operated through their label or track, which is checked as a whole.
        if (el.tagName === 'INPUT' && /checkbox|radio|range|file/.test(input.type)) continue;
        if (rect.width < 43.5 || rect.height < 43.5) out.push(`touch target ${Math.round(rect.width)}x${Math.round(rect.height)}: ${describe(el)}`);
      }
    }
    return Array.from(new Set(out)).slice(0, 12);
  }, touch);
}

for (const [name, size] of Object.entries(SIZES)) {
  test.describe(`size matrix ${name} ${size.width}x${size.height}`, () => {
    test.use({ hasTouch: size.touch, isMobile: size.touch });

    test('every screen fits and is usable', async ({ context, page }) => {
      test.setTimeout(150_000);
      await seed(context, { locale: 'pl', theme: 'light' });
      const check = async (p: Page, label: string) => {
        // Players always hold the phone in the same orientation as the Host device under test.
        if (label.startsWith('player')) await p.setViewportSize({ width: size.width, height: size.height });
        await settle(p);
        expect.soft(await problems(p, size.touch), `${label} @ ${name}`).toEqual([]);
        const tv = !size.touch;
        if (tv && /^host-(lobby|question|results)$/.test(label)) {
          const [scrollHeight, innerHeight] = await p.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
          expect.soft(scrollHeight, `${label} must fit one TV screen without scrolling`).toBeLessThanOrEqual(innerHeight + 2);
        }
        if (name === 'phone-landscape' && label === 'player-answering') {
          const lowest = await p.evaluate(() => Math.max(...Array.from(document.querySelectorAll('.answer-option')).map((e) => e.getBoundingClientRect().bottom)));
          expect.soft(lowest, 'all four answers are reachable without scrolling on a phone held sideways').toBeLessThanOrEqual(size.height);
        }
      };
      await page.setViewportSize({ width: size.width, height: size.height });
      await walkStaticScreens(page, check);
      await page.close();
      await walkRoomScreens(context, { width: size.width, height: size.height }, check);
    });
  });
}

/** A question with a picture: Host and Practice stay inside the TV's safe edge strip and keep the answers reachable. */
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const MEDIA_QUIZ = {
  storageId: 'media-matrix',
  quiz: { title: 'Media matrix quiz', description: '', questions: [{ id: 'q1', text: 'What does the picture show?', options: ['A pixel', 'A cat', 'A dog', 'A bird'], correctOptionIndex: 0, timeLimit: 120, imageUrl: PIXEL, imageAlt: 'A single pixel', imageZoom: 2.5, imageFocus: { x: 0.3, y: 0.4 } }] },
};
for (const name of ['tv-1080p', 'tv-4k', 'tablet-portrait', 'phone-landscape'] as const) {
  const size = SIZES[name];
  test.describe(`picture question ${name}`, () => {
    test.use({ hasTouch: size.touch, isMobile: size.touch });

    test('Practice and Host keep to the screen', async ({ context }) => {
      test.setTimeout(100_000);
      await context.addInitScript(({ quiz }) => {
        if (localStorage.getItem('tapquiz_visual_seeded')) return;
        localStorage.setItem('tapquiz_visual_seeded', '1');
        localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false, soundEnabled: false }));
        localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
        localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([quiz]));
      }, { quiz: MEDIA_QUIZ });
      const edge = async (p: Page, what: string) => {
        await settle(p);
        expect.soft(await problems(p, size.touch), what).toEqual([]);
        if (size.width >= 1700) {
          const [left, right] = await p.evaluate(() => {
            const rects = Array.from(document.querySelectorAll('main > *, main')).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
            return [Math.min(...rects.map((r) => r.left)), Math.max(...rects.map((r) => r.right))];
          });
          expect.soft(left, `${what}: content stays inside the TV safe area (left)`).toBeGreaterThanOrEqual(size.width * 0.04);
          expect.soft(size.width - right, `${what}: content stays inside the TV safe area (right)`).toBeGreaterThanOrEqual(size.width * 0.04);
        }
      };
      const practice = await context.newPage();
      await practice.setViewportSize({ width: size.width, height: size.height });
      await practice.goto('/');
      await practice.locator('.quiz-card').filter({ hasText: MEDIA_QUIZ.quiz.title }).locator('.quiz-select').click();
      await practice.getByRole('button', { name: /Ćwicz solo|Practice/ }).first().click();
      await practice.getByRole('button', { name: /Zacznij|Rozpocznij|Start practice/ }).click();
      await practice.locator('.practice-play').waitFor();
      await edge(practice, `practice picture @ ${name}`);
      if (name === 'phone-landscape') {
        const lowest = await practice.evaluate(() => Math.max(...Array.from(document.querySelectorAll('.answer-option')).map((e) => e.getBoundingClientRect().bottom)));
        expect.soft(lowest, 'Practice: picture and all four answers fit a phone held sideways').toBeLessThanOrEqual(size.height);
      }
      await practice.close();

      const host = await context.newPage();
      await host.setViewportSize({ width: size.width, height: size.height });
      await host.goto('/');
      await host.locator('.quiz-card').filter({ hasText: MEDIA_QUIZ.quiz.title }).locator('.quiz-select').click();
      await host.getByRole('button', { name: /Skonfiguruj pokój|Ustaw pokój|Set up a Room/ }).click();
      await host.getByRole('button', { name: /Utwórz pokój|Create Room/ }).click();
      const link = await host.getByRole('textbox', { name: /link do pokoju|room link/i }).inputValue();
      const phone = await context.newPage();
      await phone.goto(link);
      await phone.getByLabel(/Twoje imię|Twój pseudonim|Your name/).fill('Ola');
      await phone.getByRole('button', { name: /Dołącz|Join/ }).click();
      await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
      await host.getByRole('button', { name: /Rozpocznij grę|Start game/ }).first().click();
      await expect(host.locator('img').first()).toBeVisible();
      await edge(host, `host picture @ ${name}`);
    });
  });
}

test.describe('toast on a phone held sideways', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 667, height: 375 } });
  test('sits at the bottom and does not cover the question', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      const viewport = document.createElement('div');
      viewport.className = 'toast-viewport';
      viewport.innerHTML = '<div class="toast-item" data-tone="info"><div class="toast-body"><span class="toast-message">Dostępna jest nowa wersja</span></div></div>';
      document.body.appendChild(viewport);
    });
    const box = await page.locator('.toast-item').boundingBox();
    expect(box!.y + box!.height).toBeGreaterThan(375 - 80);
    expect(box!.y).toBeGreaterThan(375 / 2);
  });
});

test.describe('picture question in the editor on a small phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } });

  test('start zoom and media source tabs keep 44px targets and fit', async ({ context }) => {
    await context.addInitScript(({ quiz }) => {
      if (localStorage.getItem('tapquiz_visual_seeded')) return;
      localStorage.setItem('tapquiz_visual_seeded', '1');
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false, soundEnabled: false }));
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([quiz]));
    }, { quiz: MEDIA_QUIZ });
    const page = await context.newPage();
    await page.goto('/');
    const card = page.locator('.quiz-card').filter({ hasText: MEDIA_QUIZ.quiz.title });
    await card.getByRole('button', { name: /Edytuj|Edit/ }).first().click();
    await page.locator('.image-start-zoom').waitFor();
    await settle(page);
    await page.waitForTimeout(1500); // the editor tabs animate in; measure once they rest
    expect(await problems(page, true)).toEqual([]);
  });
});

/** A buzzer question on small phones: the big BUZZ button must be fully on screen, large and tappable, with no scrolling. */
const BUZZER_QUIZ = {
  storageId: 'buzzer-matrix',
  quiz: { title: 'Buzzer matrix quiz', description: '', questions: [{ id: 'q1', text: 'Which city is the capital of Italy?', options: ['Rome', 'Milan', 'Naples', 'Turin'], correctOptionIndex: 0, timeLimit: 60, delivery: 'buzzer', buzzer: { wrongPenalty: 0.5 } }] },
};
for (const [name, size] of Object.entries({ 'phone-320x568': [320, 568], 'phone-360x640': [360, 640], 'phone-375x560': [375, 560], 'phone-390x664': [390, 664], 'phone-430x932': [430, 932] } as const)) {
  test.describe(`buzzer question ${name}`, () => {
    test.use({ hasTouch: true, isMobile: true });
    test('BUZZ is fully visible without scrolling', async ({ context }) => {
      test.setTimeout(90_000);
      await seed(context, { locale: 'en', theme: 'light' }, BUZZER_QUIZ as never);
      const host = await openRoom(context, BUZZER_QUIZ as never);
      const link = await createRoom(host);
      const phone = await joinPlayer(context, link, 'Ola');
      await phone.setViewportSize({ width: size[0], height: size[1] });
      await host.bringToFront();
      await host.getByRole('button', { name: /Start game/ }).first().click();
      const buzz = phone.locator('.buzzer-button');
      await expect(buzz).toBeVisible({ timeout: 15_000 });
      await settle(phone);
      const box = await buzz.boundingBox();
      expect(box!.y, 'BUZZ starts on screen').toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, 'BUZZ ends inside the screen').toBeLessThanOrEqual(size[1] + 0.5);
      expect(box!.height, 'BUZZ stays large').toBeGreaterThanOrEqual(112);
      const [scrollHeight, innerHeight] = await phone.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
      expect(scrollHeight, 'the phone page does not scroll').toBeLessThanOrEqual(innerHeight + 1);
      expect(await problems(phone, true)).toEqual([]);
    });
  });
}

/** The team results screen (answer, distribution, 2 to 6 team rows, next button) fits every TV size without scrolling or overlap. */
const TEAM_QUIZ = {
  storageId: 'team-matrix',
  quiz: { title: 'Team matrix quiz', description: '', questions: [{ id: 'q1', text: 'What is two plus two?', options: ['Three', 'Four', 'Five', 'Six'], correctOptionIndex: 1, timeLimit: 120 }] },
};
for (const name of ['tv-720p', 'tv-768p', 'tv-1080p', 'tv-4k'] as const) {
  const size = SIZES[name];
  for (const teams of [2, 3, 6]) {
    test(`team results with ${teams} teams ${name}`, async ({ context }) => {
      test.setTimeout(ROOM_FLOW_TIMEOUT_MS);
      await seed(context, { locale: 'en', theme: 'light' }, TEAM_QUIZ as never);
      const host = await openRoom(context, TEAM_QUIZ as never);
      await host.setViewportSize({ width: size.width, height: size.height });
      await host.locator('.radio-card').nth(1).click();
      if (teams !== 3) {
        await host.getByRole('button', { name: /teams/i }).first().click();
        await host.getByRole('listbox').getByRole('option', { name: new RegExp(`^${teams}\\b`) }).click();
      }
      const link = await createRoom(host);
      const join = async (nick: string, team: number) => {
        const phone = await context.newPage();
        await phone.setViewportSize(VIEWPORTS.phone);
        await phone.goto(link);
        await phone.getByLabel(/Your name/).fill(nick);
        await phone.getByRole('button', { name: /Join/ }).click();
        await phone.getByRole('button', { name: /Choose your team/ }).click();
        await phone.getByRole('listbox').getByRole('option').nth(team).click();
        await phone.getByRole('button', { name: /Join/ }).click();
        await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
        return phone;
      };
      // One Player in every team: a team nobody joined has no row.
      const phones = [];
      for (let team = 0; team < teams; team += 1) phones.push(await join(team === 0 ? 'Ola' : `Player ${team + 1}`, team));
      await expect(host.locator('.roster-player')).toHaveCount(teams);
      await host.getByRole('button', { name: /Start game/ }).first().click();
      for (const [index, phone] of phones.entries()) {
        await expect(phone.locator('.answering-page')).toBeVisible({ timeout: 10_000 });
        await phone.locator('.answer-option').nth(index === 0 ? 1 : 0).click();
      }
      await expect(host.locator('.team-standings > div')).toHaveCount(teams, { timeout: 15_000 });
      await settle(host);
      expect(await problems(host, false), 'no overflow or overlap in the top bar').toEqual([]);
      const [scrollHeight, innerHeight] = await host.evaluate(() => [document.documentElement.scrollHeight, window.innerHeight]);
      expect(scrollHeight, 'the Host does not scroll').toBeLessThanOrEqual(innerHeight + 2);
      const [lastRow, next] = await host.evaluate(() => {
        const rows = document.querySelectorAll('.team-standings > div');
        const button = document.querySelector('.host-stage > .button-wide')!;
        return [rows[rows.length - 1].getBoundingClientRect().bottom, button.getBoundingClientRect().top];
      });
      expect(lastRow, 'the pinned next button does not cover the last team').toBeLessThanOrEqual(next + 1);
    });
  }
}
