import { expect, test, type Locator, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';

const phone = (page: Page) => page.locator('.preview-phone');

test.beforeEach(async ({ page }) => {
  await useEnglish(page);
  await page.goto('./');
  await page.getByRole('button', { name: /Create quiz/ }).click();
  await page.getByRole('button', { name: 'Player phone' }).click();
});

test('the phone preview of a buzzer question shows the buzzer', async ({ page }) => {
  await page.locator('.delivery-panel').getByRole('button', { name: 'First to buzz in' }).click();
  // The label is light on the dome's colour: without the dome it is invisible on the preview's background.
  const dome = phone(page).locator('.buzzer-dome');
  await expect(dome).toContainText('BUZZ');
  await expect(dome).not.toHaveCSS('background-image', 'none');
  expect((await dome.boundingBox())!.width).toBeGreaterThan(120);
});

test('the phone preview of a slider starts where the phone does, in the middle', async ({ page }) => {
  await page.getByRole('button', { name: 'Number slider' }).click();
  const value = await phone(page).locator('.slider-value').innerText();
  await expect(phone(page).locator('.slider-input')).toHaveValue(value);
});

// The drawn phone is small and upright whatever the editor is open on: the big tiles of a real phone, or the two columns
// of one held sideways, once spilled its answers over each other. The drawn Host screen on a narrow phone had two
// columns of a few letters each.
for (const [name, width, height] of [['a phone', 360, 780], ['a phone held sideways', 844, 340]] as const) {
  test(`the previews keep the answers readable when the editor is on ${name}`, async ({ page }) => {
    await page.getByLabel('Your question').fill('How can a beaver gnaw wood under water without swallowing any of it?');
    const answers = ['It has a layer of mud on its muzzle', 'Its lips close behind its front teeth', 'It only gnaws above the surface', 'It drinks first'];
    await page.getByRole('button', { name: 'Add answer' }).click();
    await page.getByRole('button', { name: 'Add answer' }).click();
    for (const [index, answer] of answers.entries()) await page.getByPlaceholder(`Answer ${'ABCD'[index]}`).fill(answer);
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Preview', exact: true }).click();

    const measure = (tiles: Locator) => tiles.evaluateAll((nodes) => nodes.map((tile) => {
      const box = tile.getBoundingClientRect();
      const spill = [...tile.querySelectorAll('.answer-option-badge, .answer-option-text')].map((child) => {
        const rect = child.getBoundingClientRect();
        return Math.max(box.top - rect.top, rect.bottom - box.bottom);
      });
      return { left: Math.round(box.left), spill: Math.max(...spill) };
    }));
    await expect(phone(page).locator('.answer-option')).toHaveCount(4);
    const drawn = await measure(phone(page).locator('.answer-option'));
    expect(new Set(drawn.map((tile) => tile.left)).size).toBe(1);
    for (const tile of drawn) expect(tile.spill).toBeLessThanOrEqual(0.5);

    await page.getByRole('button', { name: 'Host screen' }).click();
    await expect(page.locator('.preview-host .answer-option')).toHaveCount(4);
    const host = await measure(page.locator('.preview-host .answer-option'));
    expect(new Set(host.map((tile) => tile.left)).size).toBe(width < 500 ? 1 : 2);
  });
}
