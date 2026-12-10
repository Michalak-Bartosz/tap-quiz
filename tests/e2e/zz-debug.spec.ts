import { test } from '@playwright/test';
test('debug long title overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const long = (letter: string, length: number) => letter.repeat(length);
  const quiz = { title: long('W', 70), description: long('D', 180), language: 'en', questions: [{ id: 'l1', text: 'Question?', options: ['a', 'b'], correctOptionIndex: 0 }] };
  await page.goto('/');
  await page.locator('input[type="file"][accept*=".json"]').setInputFiles({ name: 'long.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(quiz)) });
  await page.locator('.quiz-card.selected').waitFor();
  const wide = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    return { vw, sw: document.documentElement.scrollWidth, items: Array.from(document.querySelectorAll('body *')).filter((e) => e.getBoundingClientRect().right > vw + 1).slice(0, 14).map((e) => `${e.tagName.toLowerCase()}.${e.className} w=${Math.round(e.getBoundingClientRect().width)} right=${Math.round(e.getBoundingClientRect().right)} ow=${getComputedStyle(e).overflowWrap} wb=${getComputedStyle(e).wordBreak}`) };
  });
  console.log('WIDE', JSON.stringify(wide));
});

test('debug practice tile stability', async ({ page, context }) => {
  test.setTimeout(120_000);
  await context.addInitScript(() => localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false })));
  await page.goto('/');
  await page.locator('.quiz-card.selected').getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  for (let i = 0; i < 11; i += 1) {
    const tile = page.locator('.answer-option').first();
    let kind = 'tile';
    try {
      if (await tile.count()) await tile.click({ timeout: 4000 });
      else if (await page.locator('.order-answer').count()) {
        kind = 'order';
        const pool = page.locator('.order-pool button');
        for (let k = 0; k < await pool.count(); k += 1) await page.locator('.order-pool button:enabled').first().click({ timeout: 4000 });
        await page.getByRole('button', { name: /Send/ }).click({ timeout: 4000 });
      } else if (await page.locator('.text-answer-input').count()) {
        kind = 'text';
        await page.locator('.text-answer-input').fill('nothing');
        await page.getByRole('button', { name: /Send/ }).click({ timeout: 4000 });
      } else { kind = 'slider'; await page.getByRole('button', { name: /Send/ }).click({ timeout: 4000 }); }
    } catch (error) {
      const info = await page.evaluate(() => {
        const el = document.querySelector('.answer-option, .order-pool button, .text-answer-input, .slider-answer button');
        const r = el?.getBoundingClientRect();
        return {
          main: document.querySelector('main')?.className, text: document.body.innerText.slice(0, 300),
          el: el ? `${el.tagName}.${el.className} disabled=${(el as HTMLButtonElement).disabled} rect=${r?.x},${r?.y},${r?.width},${r?.height} vis=${getComputedStyle(el).visibility} op=${getComputedStyle(el).opacity} pe=${getComputedStyle(el).pointerEvents}` : null,
          top: el && r ? (() => { const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return t ? `${t.tagName}.${t.className}` : null; })() : null,
          anims: document.getAnimations().map((a) => `${(a.effect as KeyframeEffect)?.target?.tagName}.${(a.effect as KeyframeEffect)?.target?.className}:${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty}`).slice(0, 10),
        };
      });
      console.log(`STUCK Q${i} ${kind}`, String(error).slice(0, 150), JSON.stringify(info));
      break;
    }
    await page.locator('.practice-feedback .button-primary').click({ timeout: 8000 });
  }
});
