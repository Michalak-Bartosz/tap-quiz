import { expect, test } from '@playwright/test';

// A toast with a long action button (media error: "Continue despite the media error") must keep its message readable,
// not squeeze it into a one-letter column next to the button.
test('a toast with a long action label keeps a readable message column on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto('/');
  const width = await page.evaluate(() => {
    const viewport = document.createElement('div');
    viewport.className = 'toast-viewport';
    viewport.innerHTML = '<div class="toast-item" data-tone="warning"><span class="toast-icon">!</span><div class="toast-body"><span class="toast-message">Nie udało się wczytać multimediów w pytaniu 2.</span></div><button class="toast-action">Kontynuuj mimo błędu multimediów</button><button class="toast-close">x</button></div>';
    document.body.append(viewport);
    return viewport.querySelector('.toast-body')!.getBoundingClientRect().width;
  });
  expect(width).toBeGreaterThan(150);
});
