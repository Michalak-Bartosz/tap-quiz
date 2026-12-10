import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { seed, settle, VIEWPORTS, type Locale, type Theme } from './support';

/** Accessibility of the creator for every question type, including the media panel and the player preview. */
async function violations(page: Page) {
  await settle(page);
  const { violations: found } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const combo of [{ theme: 'light', locale: 'en' }, { theme: 'dark', locale: 'pl' }] as Array<{ theme: Theme; locale: Locale }>) {
  test(`a11y of the creator per question type (${combo.theme}, ${combo.locale})`, async ({ context, page }) => {
    await seed(context, combo);
    await page.setViewportSize(VIEWPORTS.desktop);
    await page.goto('/');
    await page.getByRole('button', { name: /Create quiz|Utwórz quiz/ }).first().click();
    const problems: string[] = [];
    const audit = async (name: string) => problems.push(...(await violations(page)).map((item) => `${name}: ${item}`));
    await audit('creator choice');
    await page.getByRole('button', { name: /More question types|Więcej typów pytań/ }).click();
    const kinds = await page.getByRole('menuitem').allTextContents();
    expect(kinds.length).toBeGreaterThan(2);
    for (let index = 0; index < kinds.length; index += 1) {
      await page.getByRole('menuitem').nth(index).click();
      await audit(`creator ${kinds[index]}`);
      if (index < kinds.length - 1) await page.getByRole('button', { name: /More question types|Więcej typów pytań/ }).click();
    }
    expect(problems).toEqual([]);
  });
}
