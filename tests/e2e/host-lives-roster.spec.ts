import { expect, test } from '@playwright/test';
import { createRoom, joinPhone, openQuiz, question, seedQuiz } from './helpers/room';

for (const width of [1280, 360]) {
  test(`the Host roster shows lives under the nickname without squeezing it (${width}px)`, async ({ context }) => {
    const questions = ['a', 'b'].map((id) => question(`Pick four ${id}?`, { id, timeLimit: 30 }));
    await seedQuiz(context, questions, { title: 'Lives quiz', rules: { autoEndWhenAllAnswered: false, lives: 5 } });
    const host = await openQuiz(context, 'Lives quiz', (page) => page.setViewportSize({ width, height: 800 }));
    const link = await createRoom(host);
    const ola = await joinPhone(context, link, 'Aleksandra');
    await joinPhone(context, link, 'Kuba');
    await expect(host.getByRole('button', { name: 'Remove player' })).toHaveCount(2);
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(ola.locator('.answering-page')).toBeVisible({ timeout: 10_000 });

    const tile = host.locator('.active-player-list > li').filter({ hasText: 'Aleksandra' });
    await expect(tile.locator('.lives .life')).toHaveCount(5);
    const [name, hearts, box] = await Promise.all([
      tile.locator('.active-player-name').boundingBox(), tile.locator('.lives').boundingBox(), tile.boundingBox(),
    ]);
    // Hearts sit on their own row, inside the tile, and the whole nickname stays readable.
    expect(hearts!.y).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
    expect(hearts!.x + hearts!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
    expect(await tile.locator('.active-player-name').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}
