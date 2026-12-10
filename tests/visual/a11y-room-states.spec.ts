import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settle, VIEWPORTS, seed, openRoom, createRoom, type Locale, type Theme } from './support';

/** Accessibility of room states the main walk skips: advanced options, join requests awaiting approval, removal of a Player. */
async function violations(page: Page) {
  await settle(page);
  const { violations: found } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const combo of [{ theme: 'light', locale: 'pl' }, { theme: 'dark', locale: 'en' }] as Array<{ theme: Theme; locale: Locale }>) {
  test(`a11y of advanced options and manual approval (${combo.theme}, ${combo.locale})`, async ({ context }) => {
    await seed(context, combo);
    await context.addInitScript(() => {
      if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ manualApproval: true }));
    });
    const problems: string[] = [];
    const audit = async (page: Page, name: string) => problems.push(...(await violations(page)).map((item) => `${name}: ${item}`));

    const host = await openRoom(context);
    await host.setViewportSize(VIEWPORTS.desktop);
    await host.locator('summary').first().click();
    await audit(host, 'host advanced options');
    const link = await createRoom(host);

    const phone = await context.newPage();
    await phone.setViewportSize(VIEWPORTS.phone);
    await phone.goto(link);
    await phone.getByLabel(/Your name|Twoje imię|Twój pseudonim/).fill('Ola');
    await phone.getByRole('button', { name: /Join|Dołącz/ }).click();
    await expect(phone.locator('.spinner')).toBeVisible({ timeout: 10_000 });
    await audit(phone, 'phone awaiting approval');
    await audit(host, 'host join request');

    await host.getByRole('button', { name: /^(Accept|Akceptuj)$/ }).first().click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    await expect(host.locator('.roster-player')).toHaveCount(1);
    await audit(host, 'host lobby with one player');
    await host.getByRole('button', { name: /Remove player|Usuń gracza/ }).click();
    await audit(host, 'host remove confirmation');

    expect(problems).toEqual([]);
  });
}
