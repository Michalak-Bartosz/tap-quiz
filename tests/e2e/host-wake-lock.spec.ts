import { expect, test } from '@playwright/test';

test('the Host keeps the screen awake during the Room, silently, and releases it on exit', async ({ context }) => {
  await context.addInitScript(() => {
    localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{
      storageId: 'wl-quiz',
      quiz: { title: 'Wake quiz', description: '', questions: [{ id: 'q', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }] },
    }]));
    const w = window as unknown as { __locks: { active: number; requested: number } };
    w.__locks = { active: 0, requested: 0 };
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          w.__locks.requested += 1;
          w.__locks.active += 1;
          let released = false;
          return { release: async () => { if (!released) { released = true; w.__locks.active -= 1; } } };
        },
      },
    });
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Wake quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await expect.poll(() => host.evaluate(() => (window as unknown as { __locks: { active: number } }).__locks.active)).toBe(0);
  await host.getByRole('button', { name: /Create Room/ }).click();
  await expect.poll(() => host.evaluate(() => (window as unknown as { __locks: { active: number } }).__locks.active)).toBe(1);
  // No notice about switching tabs: the lock is invisible.
  await expect(host.getByText(/switch tab|przełączaj karty/i)).toHaveCount(0);

  // Closing the empty lobby releases the lock.
  await host.getByRole('button', { name: 'Close Room' }).click();
  await expect.poll(() => host.evaluate(() => (window as unknown as { __locks: { active: number } }).__locks.active)).toBe(0);
});
