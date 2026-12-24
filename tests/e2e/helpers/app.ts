import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';

/** English UI, light theme, no vibration; kept when the page reloads. */
export async function useEnglish(target: Page | BrowserContext): Promise<void> {
  await target.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_settings_v1')) {
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    }
  });
}

/** Picks an entry of the app's own listbox, found by the visible label of the field. */
export async function choose(scope: Page | Locator, label: string | RegExp, option: string | RegExp): Promise<void> {
  const page = 'page' in scope ? scope.page() : scope;
  const trigger = typeof label === 'string'
    ? scope.locator('.field-label', { has: page.getByText(label, { exact: true }) }).locator('.select-trigger')
    : scope.getByRole('button', { name: label });
  await trigger.click();
  await page.getByRole('option', { name: option, exact: typeof option === 'string' }).first().click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}
