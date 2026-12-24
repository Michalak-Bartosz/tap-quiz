import { expect, test, type Page } from '@playwright/test';
import { halfMinute, seedQuiz } from './helpers/room';

async function openSetup(page: Page, locale: 'en' | 'pl' = 'en') {
  await seedQuiz(page.context(), halfMinute('2 + 2?', '3 + 1?'), { title: 'Tip quiz', rules: null, locale });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Tip quiz' }).locator('.quiz-select').click();
  await page.getByRole('button', { name: locale === 'pl' ? /Skonfiguruj pokój|Utwórz pokój/ : /Set up a Room/ }).first().click();
  await page.locator('.room-advanced > summary').click();
}

test('an option explains itself from its "i" on hover, focus and tap, and closing it does not toggle the option', async ({ page }) => {
  await openSetup(page);
  const row = page.locator('.check-row', { hasText: 'Lock joining after the game starts' });
  const tip = row.getByRole('button', { name: /More info/ });
  const checkbox = row.getByRole('checkbox');
  const before = await checkbox.isChecked();

  await tip.hover();
  await expect(page.getByRole('tooltip')).toContainText('latecomers');
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  await tip.click();
  await expect(page.getByRole('tooltip')).toBeVisible();
  expect(await checkbox.isChecked()).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);

  await page.keyboard.press('Tab');
  await tip.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('tooltip')).toBeVisible();
  await expect(tip).toHaveAttribute('aria-describedby', /.+/);

  const box = await page.getByRole('tooltip').boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width);
});

test('a Select option has its tip too, and the tip fits a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openSetup(page, 'pl');
  const label = page.locator('.label-with-tip', { hasText: 'Czas na pytanie' });
  await label.getByRole('button', { name: /Więcej informacji/ }).tap().catch(() => label.getByRole('button').click());
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toContainText('czas');
  const box = await tooltip.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  await page.mouse.click(5, 5);
  await expect(tooltip).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('an open tip highlights only its icon, not a finger-sized circle over the words beside it', async ({ page }) => {
    await openSetup(page);
    const tip = page.locator('.check-row', { hasText: 'Lock joining after the game starts' }).getByRole('button', { name: /More info/ });
    await tip.tap();
    await expect(tip).toHaveAttribute('aria-expanded', 'true');
    // The button stays finger-sized; what is painted over its whole area must stay see-through.
    await expect(tip).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(tip).toHaveCSS('background-image', /radial-gradient\(closest-side/);
  });
});
