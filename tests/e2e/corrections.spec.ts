import { expect, test, type BrowserContext, type Page } from '@playwright/test';

async function openRoom(context: BrowserContext, question: Record<string, unknown>, names: string[]) {
  await context.addInitScript((seeded) => {
    if (localStorage.getItem('tapquiz_custom_quizzes_v1')) return;
    localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ locale: 'en', theme: 'light', hapticsEnabled: false }));
    const next = { id: 'next', text: 'Which is a fruit?', options: ['Apple', 'Chair'], correctOptionIndex: 0, timeLimit: 20 };
    localStorage.setItem('tapquiz_custom_quizzes_v1', JSON.stringify([{ storageId: 'fix', quiz: { title: 'Fixable quiz', description: '', questions: [seeded, next] } }]));
  }, question);
  const host = await context.newPage();
  await host.goto('/');
  await host.locator('.quiz-card').filter({ hasText: 'Fixable quiz' }).locator('.quiz-select').click();
  await host.getByRole('button', { name: /Set up a Room/ }).click();
  await host.getByRole('button', { name: /Create Room/ }).click();
  const link = await host.getByRole('textbox', { name: 'Your room link' }).inputValue();
  const phones: Page[] = [];
  for (const name of names) {
    const phone = await context.newPage();
    await phone.setViewportSize({ width: 360, height: 640 });
    await phone.goto(link);
    await phone.getByLabel('Your name').fill(name);
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(phone.locator('.player-waiting')).toBeVisible({ timeout: 10_000 });
    phones.push(phone);
  }
  return { host, phones };
}

test('a typo can be accepted, the question cancelled and brought back, and the phones follow', async ({ context }) => {
  const { host, phones: [ola, bartek] } = await openRoom(context, { id: 'capital', text: 'Capital of Poland?', kind: 'TEXT', options: [], correctOptionIndex: 0, acceptedAnswers: ['Warsaw'], timeLimit: 30 }, ['Ola', 'Bartek']);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  for (const [phone, text] of [[ola, 'Warsaw'], [bartek, 'Warsw']] as const) {
    await phone.getByRole('textbox').fill(text);
    await phone.getByRole('button', { name: /Send/ }).click();
  }
  await expect(bartek.locator('.result-page h1')).toHaveText('Not quite.', { timeout: 15_000 });

  // A phone as the Host screen: the button that opens the corrections and the one that moves on both stay on screen.
  const size = host.viewportSize()!;
  await host.setViewportSize({ width: 360, height: 640 });
  await expect.poll(() => host.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await host.setViewportSize(size);
  const open = host.getByRole('button', { name: /Fix the result/ });
  const save = host.getByRole('button', { name: 'Save changes' });
  await host.getByRole('button', { name: 'Fix the result (1 rejected)' }).click();
  await host.getByRole('button', { name: 'Count as correct: Bartek' }).click();
  // Tried out in the dialog only: it can be taken back there, or left without any of it.
  await expect(host.getByRole('button', { name: 'Count as wrong: Bartek' })).toBeVisible();
  await expect(bartek.locator('.result-page h1')).toHaveText('Not quite.');
  await host.getByRole('button', { name: 'Undo changes' }).click();
  await expect(host.getByRole('button', { name: 'Count as correct: Bartek' })).toBeVisible();
  await expect(save).toHaveCount(0);
  await host.getByRole('button', { name: 'Count as correct: Bartek' }).click();
  await host.getByRole('button', { name: 'Leave without changes' }).click();
  await expect(host.getByRole('button', { name: 'Fix the result (1 rejected)' })).toBeVisible();
  await expect(bartek.locator('.result-page h1')).toHaveText('Not quite.');

  await open.click();
  await host.getByRole('button', { name: 'Count as correct: Bartek' }).click();
  await save.click();
  await expect(bartek.locator('.result-page h1')).toHaveText(/You got it/);
  await expect(bartek.locator('.result-stats')).not.toContainText('+0');

  await open.click();
  await host.getByRole('button', { name: 'Cancel this question' }).click();
  await save.click();
  await expect(host.locator('.correct-reveal')).toContainText('Question cancelled');
  await expect(ola.locator('.result-page h1')).toHaveText('No points this time');
  await expect(ola.locator('.result-answers')).toHaveCount(0);

  await open.click();
  await host.getByRole('button', { name: 'Bring the question back' }).click();
  await save.click();
  await expect(ola.locator('.result-page h1')).toHaveText(/You got it/);
  await expect(bartek.locator('.result-page h1')).toHaveText(/You got it/);

  // The next question starts from the corrected standing, and the block is gone with the old one.
  await host.getByRole('button', { name: /Next question/ }).click();
  await expect(host.locator('.round-corrections')).toHaveCount(0);
  await expect(bartek.locator('.answer-option')).toHaveCount(2);
});

test('a wrong verdict is overturned on the open buzzer question, and the judge can turn it back', async ({ context }) => {
  const { host, phones: [ola] } = await openRoom(context, {
    id: 'tune', text: 'Name this song', kind: 'ORAL', options: [], correctOptionIndex: 0, timeLimit: 20, delivery: 'buzzer', parts: [{ id: 'title', label: 'Title', value: 'Yesterday' }],
  }, ['Ola', 'Bartek']);
  const judge = await context.newPage();
  await judge.setViewportSize({ width: 360, height: 640 });
  await judge.goto(await host.getByRole('textbox', { name: 'Judge on a phone' }).inputValue());
  await expect(judge.locator('.judge-page')).toHaveAttribute('data-status', 'live', { timeout: 10_000 });
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();

  await ola.locator('.buzzer-button').click();
  await host.getByRole('button', { name: 'Wrong', exact: true }).click();
  await host.getByRole('button', { name: 'Ola was right after all' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Ola took the round');
  await expect(ola.locator('.result-page h1')).toHaveText(/You got it/, { timeout: 15_000 });

  await judge.getByRole('button', { name: 'Count as wrong: Ola' }).click();
  await expect(host.locator('.buzzer-summary')).toContainText('Nobody got it');
  await expect(ola.locator('.result-page h1')).toHaveText('Answer not accepted');
  await expect(judge.getByRole('button', { name: 'Count as correct: Ola' })).toBeVisible();
});

test('the Host adds and takes points by hand, and the phone says where they came from', async ({ context }) => {
  const { host, phones: [ola] } = await openRoom(context, { id: 'capital', text: 'Capital of Poland?', kind: 'TEXT', options: [], correctOptionIndex: 0, acceptedAnswers: ['Warsaw'], timeLimit: 30 }, ['Ola']);
  await host.bringToFront();
  await host.getByRole('button', { name: /Start game/ }).click();
  await ola.getByRole('textbox').fill('Krakow');
  await ola.getByRole('button', { name: /Send/ }).click();
  await expect(ola.locator('.result-page h1')).toHaveText('Not quite.', { timeout: 15_000 });

  await host.getByRole('button', { name: /Fix the result/ }).click();
  await host.getByText('Add or take points').click();
  const take = host.getByRole('button', { name: '\u2212100 points for Ola' });
  await expect(take).toHaveAttribute('aria-disabled', 'true');
  const give = host.getByRole('button', { name: '+100 points for Ola' });
  const save = host.getByRole('button', { name: 'Save changes' });
  await give.click();
  await give.click();
  await save.click();
  await expect(ola.locator('.result-stats')).toContainText('incl. +200 from the Host');
  await host.getByRole('button', { name: /Fix the result/ }).click();
  await host.getByText('Add or take points').click();
  await take.click();
  // The judged answer can still be corrected, and the Host's points stay on top of it.
  await host.getByRole('button', { name: 'Count as correct: Ola' }).click();
  await save.click();
  await expect(ola.locator('.result-page h1')).toHaveText(/You got it/);
  await expect(ola.locator('.result-stats')).toContainText('incl. +100 from the Host');
  await expect(host.locator('.round-delta')).toContainText(/\+[6-9]\d\d|\+1,\d{3}/);
});
