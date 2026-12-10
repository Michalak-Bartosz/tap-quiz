import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { createRoom, joinPlayer, openRoom, seed, settle, VIEWPORTS, type Locale, type Theme } from './support';

/** Accessibility of the screens a Player lands on when the Host removes them or closes the Room mid-game. */
async function violations(page: Page) {
  await settle(page);
  const { violations: found } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  return found.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const combo of [{ theme: 'light', locale: 'en' }, { theme: 'dark', locale: 'pl' }] as Array<{ theme: Theme; locale: Locale }>) {
  test(`a11y of removed Player and closed Room screens (${combo.theme}, ${combo.locale})`, async ({ context }) => {
    await seed(context, combo);
    const host = await openRoom(context);
    await host.setViewportSize(VIEWPORTS.desktop);
    const link = await createRoom(host);
    const removed = await joinPlayer(context, link, 'Ola');
    const stays = await joinPlayer(context, link, 'Bob');
    await expect(host.locator('.roster-player')).toHaveCount(2);

    await host.locator('.roster-player').filter({ hasText: 'Ola' }).getByRole('button', { name: /Remove player|Usuń gracza/ }).click();
    const afterRemoval = await violations(removed);

    await host.getByRole('button', { name: /close room|Zamknij pokój/i }).click();
    await host.getByRole('alertdialog').getByRole('button', { name: /close room|Zamknij pokój/i }).click();
    const afterClose = await violations(stays);

    expect({ afterRemoval, afterClose }).toEqual({ afterRemoval: [], afterClose: [] });
  });
}
