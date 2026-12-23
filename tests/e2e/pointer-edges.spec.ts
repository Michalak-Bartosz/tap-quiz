import { expect, type Locator, type Page, test } from '@playwright/test';

// Regression: a control that lifts under the pointer or sinks when pressed moved out from under a pointer resting on its edge.
// On the bottom edge it then jumped up and down frame after frame (CI saw a button that was never "stable"); a press on the
// top edge ended outside the control and the click was lost.

// Tall enough to show a whole card: a pointer below the window hovers nothing.
test.use({ viewport: { width: 1280, height: 1000 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false })));
  await page.goto('./');
});

/** The box once the element has stopped moving. */
async function settledBox(element: Locator) {
  await expect.poll(() => element.evaluate(async (node) => {
    const before = node.getBoundingClientRect().top;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return node.getBoundingClientRect().top - before;
  })).toBe(0);
  return (await element.boundingBox())!;
}

/** After the control has lifted, the pointer on the bottom edge where it rested must still be over it. */
async function expectHitAreaToStay(element: Locator, rest: () => Promise<void>) {
  await rest();
  const resting = await settledBox(element);
  await element.hover();
  await expect.poll(async () => (await element.boundingBox())!.y).toBeLessThan(resting.y);
  const edge = { x: resting.x + resting.width / 2, y: resting.y + resting.height - 0.5 };
  expect(await element.evaluate((node, { x, y }) => node.contains(document.elementFromPoint(x, y)), edge)).toBe(true);
}

/** A press as long as a real one, just under the top edge of the hovered control; the click must still reach it. */
async function expectClickOnTopEdge(page: Page, element: Locator) {
  await element.hover();
  const box = await settledBox(element);
  // Kept on the body: the control itself may be gone by the time the answer is checked.
  await element.evaluate((node) => node.addEventListener('click', () => { document.body.dataset.pressed = 'yes'; }, { once: true }));
  await page.mouse.move(box.x + box.width / 2, box.y + 0.5);
  await page.mouse.down();
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect(page.locator('body')).toHaveAttribute('data-pressed', 'yes');
}

test('a card and its button stay under a pointer on their edges', async ({ page }) => {
  const card = page.locator('.quiz-card').first();
  await card.locator('.quiz-select').click();
  await expectHitAreaToStay(card, () => page.mouse.move(0, 0));
  const launch = page.locator('.quiz-launch');
  // The card is already lifted while the pointer is on its title.
  await expectHitAreaToStay(launch, () => card.locator('strong').hover());
  await expectClickOnTopEdge(page, launch);
  await expect(page.getByRole('button', { name: /Create Room/ })).toBeVisible();
});

test('a press on the top edge of an answer tile still answers', async ({ page }) => {
  await page.locator('.quiz-card').first().getByRole('button', { name: 'Practice solo' }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expectClickOnTopEdge(page, page.locator('button.answer-option').first());
});
