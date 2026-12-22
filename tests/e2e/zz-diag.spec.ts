import { expect, test, type Page } from '@playwright/test';

const probe = (page: Page, label: string) => page.evaluate(async (name) => {
  let frames = 0; const t0 = performance.now();
  await new Promise<void>((resolve) => { const tick = () => { frames += 1; if (performance.now() - t0 > 600) resolve(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(resolve, 900); });
  const cancel = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel');
  const r = cancel?.getBoundingClientRect();
  return `DIAG ${name} vis=${document.visibilityState} focus=${document.hasFocus()} frames=${frames} cancel=${r ? [r.x, r.y, r.width, r.height].map(Math.round).join(',') : 'none'} anims=${document.getAnimations().map((a) => a.playState).join('/')}`;
}, label);

for (let run = 0; run < 8; run++) test(`DIAG host-flow dialog ${run}`, async ({ context }) => {
  test.setTimeout(50_000);
  await context.addInitScript(() => {
    if (!localStorage.getItem('tapquiz_room_options_v1')) localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'host-quiz', quiz: { title: 'Host quiz', description: '', questions: [{ id: 'a', text: '2 + 2?', options: ['3', '4', '5', '6'], correctOptionIndex: 1, timeLimit: 30 }] } }]));
  });
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Host quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phones: Page[] = [];
  for (const name of ['Ola', 'Bob']) {
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    phones.push(phone);
  }
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await expect(phones[0].locator('.answering-page')).toBeVisible({ timeout: 10_000 });
  await phones[0].locator('.answer-option').nth(1).click();
  await phones[1].locator('.answer-option').nth(1).click();
  await host.bringToFront();
  console.log(await probe(host, `run${run} before-dialog`));
  await host.locator('.active-player-list > li').filter({ hasText: 'Bob' }).getByRole('button', { name: 'Remove player' }).click();
  await expect(host.getByRole('alertdialog')).toContainText('Remove Bob?');
  await host.bringToFront();
  console.log(await probe(host, `run${run} dialog-open`));
  await host.getByRole('button', { name: 'Cancel' }).click({ timeout: 6000 }).then(() => console.log(`DIAG run${run} cancel ok`)).catch((e) => console.log(`DIAG run${run} cancel FAILED ${String(e).slice(0, 120)}`));
  console.log(await probe(host, `run${run} after`));
});
