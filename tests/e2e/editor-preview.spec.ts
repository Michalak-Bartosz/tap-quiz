import { expect, test, type Page } from '@playwright/test';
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
