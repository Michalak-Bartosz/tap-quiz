import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function joinPlayer(context: BrowserContext, link: string, name: string): Promise<Page> {
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await phone.goto(link);
  await phone.getByLabel('Your name').fill(name);
  await phone.getByRole('button', { name: /Join/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
  return phone;
}

for (const width of [1280, 360]) {
  test(`the Host roster shows lives under the nickname without squeezing it (${width}px)`, async ({ context }) => {
    await context.addInitScript(() => {
      if (localStorage.getItem('tapquiz_settings_v1')) return;
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
      localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false, lives: 5 }));
      const q = (id: string) => ({ id, text: `Pick four ${id}?`, options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 });
      localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'lives', quiz: { title: 'Lives quiz', description: '', questions: [q('a'), q('b')] } }]));
    });
    const host = await context.newPage();
    await host.setViewportSize({ width, height: 800 });
    await host.goto('/');
    await host.locator('.quiz-card').filter({ hasText: 'Lives quiz' }).locator('.quiz-select').click();
    await host.getByRole('button', { name: /Set up a Room/ }).click();
    await host.getByRole('button', { name: /Create Room/ }).click();
    const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
    const ola = await joinPlayer(context, link, 'Aleksandra');
    await joinPlayer(context, link, 'Kuba');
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
