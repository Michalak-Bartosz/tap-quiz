import { expect, test } from '@playwright/test';
import { halfMinute, openQuiz, seedQuiz } from './helpers/room';

test('the Host keeps the screen awake during the Room, silently, and releases it on exit', async ({ context }) => {
  await seedQuiz(context, halfMinute('2 + 2?'), { title: 'Wake quiz' });
  await context.addInitScript(() => {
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
  const host = await openQuiz(context, 'Wake quiz');
  await expect.poll(() => host.evaluate(() => (window as unknown as { __locks: { active: number } }).__locks.active)).toBe(0);
  await host.getByRole('button', { name: /Create Room/ }).click();
  await expect.poll(() => host.evaluate(() => (window as unknown as { __locks: { active: number } }).__locks.active)).toBe(1);
  // No notice about switching tabs: the lock is invisible.
  await expect(host.getByText(/switch tab|przełączaj karty/i)).toHaveCount(0);

  // Closing the empty lobby releases the lock.
  await host.getByRole('button', { name: 'Close Room' }).click();
  await expect.poll(() => host.evaluate(() => (window as unknown as { __locks: { active: number } }).__locks.active)).toBe(0);
});
