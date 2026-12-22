import { expect, test, type Page } from '@playwright/test';

/** A code chunk that cannot be fetched (flaky network, or a deploy that replaced the file) must never blank the app. */
const settings = (locale: 'en' | 'pl') => JSON.stringify({ locale, theme: 'light', hapticsEnabled: false });

async function seed(page: Page, locale: 'en' | 'pl') {
  await page.addInitScript((value) => { if (!localStorage.getItem('tapquiz_settings_v1')) localStorage.setItem('tapquiz_settings_v1', value); }, settings(locale));
}

test('a saved Polish language that cannot load starts in English with a message', async ({ page }) => {
  await seed(page, 'pl');
  await page.route('**/dictionaries.pl*', (route) => route.abort());
  await page.goto('.');
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'EN – English' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Could not load that language')).toBeVisible();
});

test('switching to a language that cannot load keeps the page and says why', async ({ page }) => {
  await seed(page, 'en');
  await page.route('**/dictionaries.pl*', (route) => route.abort());
  await page.goto('.');
  await page.getByRole('button', { name: 'PL – Polski' }).click();
  await expect(page.getByText('Could not load that language')).toBeVisible();
  await expect(page.getByRole('button', { name: 'EN – English' })).toHaveAttribute('aria-pressed', 'true');
});

test('a language chunk that fails once is retried and loads', async ({ page }) => {
  await seed(page, 'pl');
  let failures = 0;
  await page.route('**/dictionaries.pl*', (route) => (failures++ < 1 ? route.abort() : route.continue()));
  await page.goto('.');
  await expect(page.getByRole('button', { name: 'PL – Polski' })).toHaveAttribute('aria-pressed', 'true');
  expect(failures).toBeGreaterThan(1);
});

test('a screen chunk that cannot load shows a retry screen and recovers', async ({ page }) => {
  await seed(page, 'en');
  await page.goto('.');
  let blocked = true;
  await page.route('**/screens/EditorScreen*', (route) => (blocked ? route.abort() : route.continue()));
  await page.getByRole('button', { name: 'Create quiz' }).first().click();
  const alert = page.getByRole('alert').filter({ hasText: 'could not be loaded' });
  await expect(alert).toBeVisible({ timeout: 15_000 });
  // The app shell stays: the header is still there.
  await expect(page.locator('header').first()).toBeVisible();
  blocked = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(alert).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});

test('the error screen is in Polish for a Polish page, without any language table', async ({ page }) => {
  await seed(page, 'pl');
  await page.goto('.');
  await page.route('**/screens/EditorScreen*', (route) => route.abort());
  await page.getByRole('button', { name: 'Utwórz quiz' }).first().click();
  await expect(page.getByRole('alert').getByRole('button', { name: 'Spróbuj ponownie' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('button', { name: 'Odśwież stronę' })).toBeVisible();
});

test('a language file gone after a deploy reloads the page once at startup, then falls back to English', async ({ page }) => {
  await seed(page, 'pl');
  let loads = 0;
  page.on('load', () => { loads += 1; });
  await page.route('**/dictionaries.pl*', (route) => route.fulfill({ status: 404, body: 'Not found' }));
  await page.goto('.');
  await expect(page.getByText('Could not load that language')).toBeVisible({ timeout: 20_000 });
  expect(loads).toBe(2);
});

test('a screen chunk gone after a deploy shows the retry screen without reloading the page', async ({ page }) => {
  await seed(page, 'en');
  await page.goto('.');
  let loads = 0;
  page.on('load', () => { loads += 1; });
  await page.route('**/screens/EditorScreen*', (route) => route.fulfill({ status: 404, body: 'Not found' }));
  await page.getByRole('button', { name: 'Create quiz' }).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'could not be loaded' })).toBeVisible({ timeout: 20_000 });
  expect(loads).toBe(0);
});
