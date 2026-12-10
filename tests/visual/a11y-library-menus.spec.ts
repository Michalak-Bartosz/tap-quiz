import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { seed, settle, VIEWPORTS, VISUAL_QUIZ, type Locale, type Theme } from './support';

/** Accessibility of the library menus, the delete confirmation and the AI screen. */
// Open menus are transient popups portalled to <body>, outside every landmark by design.
async function violations(page: Page) {
  await settle(page);
  const { violations: found } = await new AxeBuilder({ page }).exclude('[role="menu"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const combo of [{ theme: 'light', locale: 'pl' }, { theme: 'dark', locale: 'en' }] as Array<{ theme: Theme; locale: Locale }>) {
  test(`a11y of library menus and AI screen (${combo.theme}, ${combo.locale})`, async ({ context, page }) => {
    await seed(context, combo);
    await page.setViewportSize(VIEWPORTS.phone);
    await page.goto('/');
    await page.locator('.quiz-grid').waitFor();
    const problems: string[] = [];
    const audit = async (name: string) => problems.push(...(await violations(page)).map((item) => `${name}: ${item}`));

    const toolbarMenu = page.locator('.action-menu-trigger, [aria-haspopup="menu"]').first();
    await toolbarMenu.click();
    await expect(page.getByRole('menu')).toBeVisible();
    await audit('library toolbar menu');
    await page.keyboard.press('Escape');

    const card = page.locator('.quiz-card').filter({ hasText: VISUAL_QUIZ.quiz.title });
    await card.locator('[aria-haspopup="menu"]').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await audit('quiz card menu');
    await page.getByRole('menuitem', { name: /Delete|Usuń/ }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await audit('delete confirmation');
    await page.getByRole('alertdialog').getByRole('button').last().click();

    await page.getByRole('button', { name: /Generate with AI|Generuj z AI/ }).click();
    await page.locator('main').first().waitFor();
    await audit('AI screen');
    expect(problems).toEqual([]);
  });
}
