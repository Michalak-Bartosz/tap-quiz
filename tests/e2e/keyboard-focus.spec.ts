import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { wav } from './helpers/media';
import { createRoom, joinPhone, openQuiz, openRoom, seedQuiz } from './helpers/room';
import { stubYouTube } from './helpers/youtube';

/*
 * Keyboard use (WCAG 2.4.7 and 2.4.11): wherever Tab lands, the place is marked and nothing lies over it.
 */

type Stop = { id: string; name: string; box: { x: number; y: number; width: number; height: number }; covered: boolean };

/** Presses Tab through the screen and hands every stop to `look`, until the order comes round. */
async function tabThrough(page: Page, look: (stop: Stop) => Promise<unknown> | unknown): Promise<number> {
  const seen = new Set<string>();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (let press = 0; press < 90; press += 1) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate((): Stop | null => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el.matches('.skip-link')) return null;
      const counter = window as unknown as { stops?: number };
      el.dataset.stop ??= String(counter.stops = (counter.stops ?? 0) + 1);
      const { x, y, width, height } = el.getBoundingClientRect();
      // The middle and two sides: a corner of something else over an edge is not what hides a control.
      const hit = [0.5, 0.15, 0.85].filter((share) => {
        const top = document.elementFromPoint(x + width * share, y + height / 2);
        return top && (el.contains(top) || Boolean(top.closest('label')?.contains(el)));
      }).length;
      return { id: el.dataset.stop, name: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.closest('label')?.textContent || el.textContent || '').trim().slice(0, 40)}"`, box: { x, y, width, height }, covered: hit < 2 };
    });
    if (!stop) continue;
    if (seen.has(stop.id)) break;
    seen.add(stop.id);
    await look(stop);
  }
  return seen.size;
}

/** The stops that look the same with the focus on them as without it. */
async function unmarked(page: Page): Promise<string[]> {
  const out: string[] = [];
  const { width, height } = page.viewportSize()!;
  const stops = await tabThrough(page, async ({ id, name, box }) => {
    // Room for a ring around the control or around the row that holds it.
    const x = Math.max(0, box.x - 16);
    const y = Math.max(0, box.y - 16);
    const clip = { x, y, width: Math.min(width - x, box.width + 32), height: Math.min(height - y, box.height + 32) };
    if (clip.width <= 0 || clip.height <= 0) return out.push(`${name} is off screen`);
    // A caret or selected text would pass for a mark. High contrast paints the caret whatever the style says, unless the
    // field opts out of the forced colours for the two pictures.
    await page.evaluate(() => {
      const field = document.activeElement;
      if (!(field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && field.type === 'text'))) return;
      field.setSelectionRange(0, 0);
      field.style.setProperty('forced-color-adjust', 'none');
      field.style.setProperty('caret-color', 'transparent', 'important');
      field.dataset.uncaret = '';
    });
    const held = await page.screenshot({ clip, animations: 'disabled' });
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    const left = await page.screenshot({ clip, animations: 'disabled' });
    if (held.equals(left)) out.push(name);
    await page.evaluate(() => { for (const field of document.querySelectorAll<HTMLElement>('[data-uncaret]')) { field.removeAttribute('style'); delete field.dataset.uncaret; } });
    // The next Tab goes on from here.
    await page.locator(`[data-stop="${id}"]`).focus();
  });
  expect(stops).toBeGreaterThan(5);
  return out;
}

async function covered(page: Page): Promise<string[]> {
  // Where a control ends up, not where a transition has it on the way.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const out: string[] = [];
  await tabThrough(page, ({ name, covered: hidden }) => { if (hidden) out.push(name); });
  return out;
}

for (const forcedColors of ['none', 'active'] as const) {
  test(`every Tab stop of the editor is marked${forcedColors === 'active' ? ' in high contrast' : ''}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ forcedColors });
    await useEnglish(page);
    await page.goto('./');
    await page.getByRole('button', { name: /Create quiz/ }).click();
    await page.getByRole('textbox', { name: 'Quiz title' }).fill('Focus quiz');
    await page.getByRole('textbox', { name: 'Your question' }).fill('What is this?');
    await page.getByRole('textbox', { name: 'Answer A' }).fill('A');
    await page.getByRole('textbox', { name: 'Answer B' }).fill('B');
    // The media panel brings the buttons that open a file.
    await page.getByRole('button', { name: 'Add media' }).click();
    expect(await unmarked(page)).toEqual([]);
    await page.getByRole('button', { name: 'Put in order' }).click();
    await page.getByRole('textbox', { name: 'Item 1' }).fill('First');
    await page.getByRole('textbox', { name: 'Item 2' }).fill('Second');
    expect(await unmarked(page)).toEqual([]);
  });
}

async function cinemaQuiz(context: BrowserContext) {
  const question = { id: 'a', text: 'Which song is this?', options: ['A', 'B', 'C', 'D'], correctOptionIndex: 1, timeLimit: 60, audioSourceType: 'youtube', youtubeVideoId: 'dQw4w9WgXcQ', audioStartSec: 0, audioDurationSec: 30 };
  await seedQuiz(context, [question], { title: 'Cinema quiz', rules: null });
  await stubYouTube(context);
}

test('Tab stays on the cinema stage of the Host', async ({ context }) => {
  await cinemaQuiz(context);
  const host = await openQuiz(context, 'Cinema quiz');
  const link = await createRoom(host);
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-question-body')).toHaveClass(/is-cinema/);
  expect(await covered(host)).toEqual([]);
});

test('Tab stays on the cinema stage of Practice', async ({ context }) => {
  await cinemaQuiz(context);
  const page = await context.newPage();
  await page.goto('./');
  await page.locator('.quiz-card').filter({ hasText: 'Cinema quiz' }).getByRole('button', { name: 'Practice solo' }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.practice-play')).toHaveClass(/is-cinema/);
  expect(await covered(page)).toEqual([]);
});

test('a pinned bar does not hide what Tab moves to', async ({ context }) => {
  const { host, link } = await openRoom(context);
  await host.setViewportSize({ width: 390, height: 640 });
  // The start button of a phone lobby is pinned over the bottom edge.
  expect(await covered(host)).toEqual([]);
  await joinPhone(context, link, 'Ola');
  await joinPhone(context, link, 'Bartek');
  await host.bringToFront();
  await host.setViewportSize({ width: 900, height: 520 });
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(host.locator('.host-stage .stage-footer')).toBeVisible();
  expect(await covered(host)).toEqual([]);
});

/*
 * WCAG 2.4.3: a control that removes, disables or replaces itself must not take the focus with it, or the next Tab starts
 * again from the top of the page.
 */
test('the focus stays in place when a control of the editor removes itself', async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const press = async (name: string) => { await button(name).focus(); await page.keyboard.press('Enter'); };
  await page.getByRole('textbox', { name: 'Your question' }).fill('First question?');

  await press('Add translation: Polish PL');
  await expect(page.getByRole('button', { name: /^PL ?Polish/ })).toBeFocused();
  await page.getByRole('button', { name: /^EN ?English/ }).click();

  await press('＋ Add answer option');
  await press('＋ Add answer option');
  await press('Remove answer 4');
  await expect(button('Remove answer 3')).toBeFocused();

  await press('Duplicate question');
  await expect(button('Duplicate question')).toBeFocused();
  await press('Delete question');
  await expect(button('Delete question')).toHaveCount(0);
  await expect(page.locator(':focus')).toHaveCount(1);

  await press('Duplicate question');
  await press('Delete question 2');
  await expect(page.locator('.sidebar-item')).toHaveCount(1);
  await expect(page.locator('.sidebar-item :focus')).toHaveCount(1);

  // Switched off on the last row: the button that moves it back takes over.
  await press('Duplicate question 1');
  await press('Move question up 2');
  await expect(button('Move question down 1')).toBeFocused();

  await press('Add media');
  await expect(page.locator('main :focus')).toHaveCount(1);

  // A clip with no address to open: the focus goes past the card's "i", whose tip would cover the card.
  await page.getByRole('textbox', { name: 'Paste a link' }).fill(`data:audio/wav;base64,${wav(1).toString('base64')}`);
  await page.keyboard.press('Enter');
  await expect(page.locator('.clip-source')).toBeVisible();
  await expect(page.locator('.media-card :focus:not(.info-tip)')).toHaveCount(1);
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  await page.locator('.add-ai').focus();
  await page.keyboard.press('Enter');
  await press('I have the answer');
  await expect(page.getByRole('tab', { name: /Paste the answer/ })).toBeFocused();
});

test('closing the AI helper opened from the library leaves the focus on the editor', async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.getByRole('button', { name: 'Generate with AI' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: /AI/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { level: 1, name: 'Quiz editor' })).toBeFocused();
});

test('a tap leaves the focus alone, so no phone keyboard opens', async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('button', { name: '＋ Add answer option' }).click();
  await page.getByRole('button', { name: 'Remove answer 3' }).click();
  await expect(page.getByRole('button', { name: 'Remove answer 3' })).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(page.locator('main :focus')).toHaveCount(0);
});
