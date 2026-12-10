import { test } from '@playwright/test';
test('debug practice tile stability', async ({ page, context }) => {
  test.setTimeout(90_000);
  await context.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'pl', theme: 'light', hapticsEnabled: false })));
  await page.goto('/');
  await page.locator('.quiz-card.selected').getByRole('button', { name: /Ćwicz solo/ }).click();
  await page.getByRole('button', { name: /Zacznij ćwiczyć/ }).click();
  for (let i = 0; i < 11; i += 1) {
    await page.waitForTimeout(700);
    const info = await page.evaluate(async () => {
      const tile = document.querySelector('.answer-option');
      if (!tile) return { none: true, html: document.querySelector('main')?.className, text: document.body.innerText.slice(0, 200) };
      const samples: string[] = [];
      for (let k = 0; k < 6; k += 1) { const r = tile.getBoundingClientRect(); samples.push(`${r.x.toFixed(1)},${r.y.toFixed(1)},${r.width.toFixed(1)},${r.height.toFixed(1)}`); await new Promise((res) => requestAnimationFrame(() => res(null))); }
      const anims = document.getAnimations().map((a) => `${(a.effect as KeyframeEffect)?.target?.tagName}.${(a.effect as KeyframeEffect)?.target?.className}:${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty}:${a.playState}`);
      return { samples, anims: anims.slice(0, 12), cls: tile.className, parent: tile.parentElement?.className };
    });
    console.log(`Q${i}`, JSON.stringify(info));
    const tile = page.locator('.answer-option').first();
    if (await tile.count()) await tile.click({ force: true });
    else if (await page.locator('.order-answer').count()) { for (let j = 0; j < 5; j += 1) await page.locator('.order-pool button:enabled').first().click({ force: true }).catch(() => undefined); await page.getByRole('button', { name: /Zatwierdź|Sprawdź|Wyślij/ }).first().click().catch(() => undefined); }
    await page.locator('.practice-feedback .button-primary').click({ timeout: 8000 }).catch(() => console.log('no feedback button', i));
  }
});
