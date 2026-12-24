import { expect, test, type Page } from '@playwright/test';
import { createRoom, halfMinute, joinPhone, openPhone, openQuiz, openRoom, openSetup, seedQuiz } from './helpers/room';

const questions = () => halfMinute('2 + 2?', '1 + 3?', '3 + 1?');

/** Two presses at one spot, as a hurried Host or a double tap makes them. */
async function doubleClick(page: Page, name: RegExp) {
  const target = page.getByRole('button', { name });
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
}

// Removing from a list moves the next entry, with its own button, under the pointer.
test('a double-click on a Player\'s remove button removes that Player only', async ({ context }) => {
  const { host, link } = await openRoom(context, questions());
  for (const name of ['Ola', 'Jan', 'Ewa']) await joinPhone(context, link, name);
  await host.bringToFront();
  const remove = host.getByRole('button', { name: /^Remove player:/ });
  await doubleClick(host, /^Remove player: Ola/);
  await expect(remove).toHaveCount(2);
  // A second, separate press is meant.
  await remove.first().click();
  await expect(remove).toHaveCount(1);
});

test('a double-click on Decline turns away one waiting Player only', async ({ context }) => {
  const host = await openSetup(context, questions(), { rules: null });
  await host.locator('.room-advanced > summary').click();
  await host.getByLabel('Approve each Player manually').check();
  const link = await createRoom(host);
  for (const name of ['Ola', 'Jan', 'Ewa']) await openPhone(context, link, name);
  await host.bringToFront();
  const waiting = host.locator('.pending-join');
  await expect(waiting).toHaveCount(3);
  const decline = waiting.first().getByRole('button', { name: 'Decline' });
  const box = (await decline.boundingBox())!;
  await host.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await expect(waiting).toHaveCount(2);
});

// A held Enter repeats, and every repeat presses the focused button again.
test('a held Enter presses a button once', async ({ context }) => {
  const { host, link } = await openRoom(context, questions());
  await joinPhone(context, link, 'Ola');
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await host.getByRole('button', { name: 'Pause' }).focus();
  // Each further `down` of a held key is a repeat.
  for (let press = 0; press < 4; press++) await host.keyboard.down('Enter');
  await host.keyboard.up('Enter');
  await expect(host.getByRole('button', { name: 'Resume' })).toBeVisible();
});

// At these sizes the next screen puts a button under the one just pressed.
for (const viewport of [{ width: 1024, height: 600 }, { width: 667, height: 375 }]) {
  test(`a double-click does not press what comes next on a ${viewport.width}x${viewport.height} Host`, async ({ context }) => {
    const { host, link } = await openRoom(context, questions());
    await joinPhone(context, link, 'Ola');
    await host.setViewportSize(viewport);
    await host.bringToFront();
    await doubleClick(host, /Start game/);
    // Neither paused nor ended by the second press.
    await expect(host.getByRole('button', { name: /End question/ })).toBeVisible();
    await expect(host.getByRole('button', { name: 'Pause' })).toBeVisible();
    await doubleClick(host, /End question/);
    await expect(host.getByRole('button', { name: /Next question/ })).toBeVisible();
    await expect(host.locator('.room-heading')).toContainText('1 / 3');
  });
}

test('a double tap in Practice does not answer the question it brings up', async ({ context }) => {
  const page = await openSetup(context, questions());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  await page.locator('.quiz-card').filter({ hasText: 'Room quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await doubleClick(page, /^Start/);
  await expect(page.locator('.answer-option').first()).toBeEnabled();
  await page.locator('.answer-option').nth(1).click();
  await doubleClick(page, /Next/);
  await expect(page.getByText('Question 2 of 3')).toBeVisible();
  await expect(page.locator('.answer-option')).toHaveCount(4);
  await expect(page.getByRole('button', { name: /Next/ })).toHaveCount(0);
});

// Not every phone counts the second tap of a double tap as such: it can arrive as a single click of its own.
test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('two quick taps where a Player was removed do not remove the one who moved there', async ({ context }) => {
    const { host, link } = await openRoom(context, questions());
    for (const name of ['Ola', 'Jan', 'Ewa']) await joinPhone(context, link, name);
    // A tablet as the Host: here the next Player's button moves into the very spot.
    await host.setViewportSize({ width: 1280, height: 800 });
    await host.bringToFront();
    const first = host.getByRole('button', { name: /^Remove player: Ola/ });
    await first.scrollIntoViewIfNeeded();
    const box = (await first.boundingBox())!;
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await host.touchscreen.tap(point.x, point.y);
    await expect(first).toHaveCount(0);
    // Counted as a tap of its own, as some phones do.
    const under = await host.evaluate(({ x, y }) => {
      const target = document.elementFromPoint(x, y)?.closest('button');
      target?.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch', clientX: x, clientY: y }));
      return target?.getAttribute('aria-label') ?? '';
    }, point);
    expect(under).toContain('Remove player: Jan');
    await expect(host.getByRole('button', { name: /^Remove player:/ })).toHaveCount(2);
  });

  test('a double tap in Practice does not answer the question it brings up, even counted as two taps', async ({ context }) => {
    const page = await openSetup(context, questions());
    await page.goto('./');
    await page.locator('.quiz-card').filter({ hasText: 'Room quiz' }).getByRole('button', { name: /Practice solo/ }).click();
    await page.getByRole('button', { name: /^Start/ }).tap();
    await page.locator('.answer-option').nth(1).tap();
    const next = page.getByRole('button', { name: /Next/ });
    await next.scrollIntoViewIfNeeded();
    const box = (await next.boundingBox())!;
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.touchscreen.tap(point.x, point.y);
    await expect(page.getByText('Question 2 of 3')).toBeVisible();
    // The second tap, made by hand in the page so that it counts as one whatever the browser would say.
    const under = await page.evaluate(({ x, y }) => {
      const target = document.elementFromPoint(x, y)?.closest('button');
      target?.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch', clientX: x, clientY: y }));
      return target?.className ?? '';
    }, point);
    expect(under).toContain('answer-option');
    await expect(page.locator('.answer-option')).toHaveCount(4);
    await expect(page.getByRole('button', { name: /Next/ })).toHaveCount(0);
  });
});

test('a phone still tapping BUZZ does not answer with the tile that arrives under the thumb', async ({ context }) => {
  const question = { id: 'fruit', text: 'Which of these is a fruit?', options: ['Apple', 'Chair', 'Table', 'Window'], correctOptionIndex: 0, timeLimit: 30, delivery: 'buzzer' };
  await seedQuiz(context, [question], { title: 'Buzz twice', rules: null });
  const host = await openQuiz(context, 'Buzz twice');
  const link = await createRoom(host);
  const ola = await joinPhone(context, link, 'Ola');
  await ola.setViewportSize({ width: 390, height: 844 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.bringToFront();

  const button = ola.locator('.buzzer-button');
  await expect(button).toHaveAttribute('aria-disabled', 'false', { timeout: 20_000 });
  const box = (await button.boundingBox())!;
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // The second tap, made in the page the moment the floor is shown, so that it cannot come late.
  const second = ola.evaluate(({ x, y }) => new Promise<string>((resolve) => {
    const tap = () => {
      if (!document.querySelector('[data-buzzer-state="mine"]')) return requestAnimationFrame(tap);
      const under = document.elementFromPoint(x, y)?.closest('button');
      under?.click();
      resolve(under?.className ?? '');
    };
    tap();
  }), point);
  await ola.mouse.click(point.x, point.y);
  expect(await second).toContain('answer-option');

  // Nothing was answered, and a moment later the tiles count.
  await expect(ola.locator('.answer-option[aria-pressed="true"]')).toHaveCount(0);
  await expect(ola.locator('.answer-option').first()).toBeEnabled();
  await expect(host.locator('.buzzer-holder')).toContainText('Ola has the floor');
  await ola.locator('.answer-option', { hasText: 'Apple' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Ola took the round');
});

// The message above the buzzer changes after a false start and moves the button: the taps that follow are still meant for it.
test.describe('a small phone hammering the buzzer', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 640 } });

  test('gets the floor although the button shifted under the thumb', async ({ context }) => {
    const text = 'Which of these very different things from the kitchen table is in fact a fruit that grows on a tree?';
    const question = { id: 'fruit', text, options: ['Apple', 'Chair', 'Table', 'Window'], correctOptionIndex: 0, timeLimit: 30, delivery: 'buzzer' };
    const host = await openSetup(context, [question], { rules: null });
    const link = await createRoom(host);
    const ola = await joinPhone(context, link, 'Ola');
    await host.bringToFront();
    await host.getByRole('button', { name: /Start game/ }).click();
    await ola.bringToFront();

    const box = (await ola.locator('.buzzer-button').boundingBox())!;
    // Without a pause long enough to start a new series of taps, from the reading time until the floor is theirs.
    await expect(async () => {
      await ola.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      await expect(ola.locator('[data-buzzer-state="mine"]')).toBeVisible({ timeout: 100 });
    }).toPass({ intervals: [100], timeout: 20_000 });
  });
});
