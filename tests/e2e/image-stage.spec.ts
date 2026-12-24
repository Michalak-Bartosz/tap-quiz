import { expect, test } from '@playwright/test';
import { png } from './helpers/media';
import { seedQuiz } from './helpers/room';

const question = (id: string, imageUrl: string, extra: Record<string, unknown> = {}) => ({ id, text: `Picture ${id}?`, options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, timeLimit: 30, imageUrl, ...extra });

async function startPractice(page: import('@playwright/test').Page, imageUrl: string, extra: Record<string, unknown> = {}) {
  await seedQuiz(page.context(), [question('a', imageUrl, extra)], { title: 'Stage quiz', rules: null });
  await page.goto('/');
  await page.locator('.quiz-card').filter({ hasText: 'Stage quiz' }).getByRole('button', { name: /Practice solo/ }).click();
  await page.getByRole('button', { name: /Start practice/ }).click();
  await expect(page.locator('.image-stage, .image-stage-error')).toBeVisible();
}

test('the picture zooms with Ctrl+wheel and keys, resets, and opens cinema on click and F, leaving with Esc', async ({ page }) => {
  await startPractice(page, png(400, 300));
  const stage = page.locator('.image-stage');
  const img = stage.locator('img');
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  const reset = stage.getByRole('button', { name: 'Reset zoom' });
  await expect(reset).toBeVisible();
  await page.keyboard.press('0');
  await expect(reset).toHaveCount(0);
  await page.keyboard.press('+');
  await expect(reset).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await reset.click();
  await expect(reset).toHaveCount(0);

  const toggle = page.locator('.cinema-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await stage.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('f');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('f');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('a picture that does not load shows a notice with a retry button and no empty hole', async ({ page }) => {
  await startPractice(page, 'https://images.example.invalid/missing.png');
  const notice = page.locator('.image-stage-error');
  await expect(notice).toContainText('could not be loaded');
  await expect(notice.getByRole('button', { name: 'Try again' })).toBeVisible();
  await notice.getByRole('button', { name: 'Try again' }).click();
  await expect(notice).toBeVisible();
});

test('the picture description reaches the question image and the focus point survives a round trip through the editor', async ({ page }) => {
  await startPractice(page, png(400, 300), { imageAlt: 'A grey rectangle', imageFocus: { x: 0.25, y: 0.75 } });
  await expect(page.locator('.image-stage img')).toHaveAttribute('alt', 'A grey rectangle');
  await page.getByRole('button', { name: /Quit practice/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Quit practice' }).click();
  await page.locator('.quiz-card').filter({ hasText: 'Stage quiz' }).getByRole('button', { name: 'Edit quiz' }).click();
  const pick = page.locator('.image-focus-pick');
  await expect(pick).toBeVisible();
  await expect(page.getByLabel('Picture description (for screen readers)')).toHaveValue('A grey rectangle');
  await pick.focus();
  await page.keyboard.press('ArrowRight');
  const dot = page.locator('.image-focus-dot');
  await expect(dot).toBeVisible();
  // Polled: the picture may still be taking its size when the dot appears.
  await expect.poll(async () => {
    const [pickBox, dotBox] = [(await pick.boundingBox())!, (await dot.boundingBox())!];
    return Math.abs((dotBox.x + dotBox.width / 2 - pickBox.x) / pickBox.width - 0.3);
  }).toBeLessThan(0.03);
  await page.getByRole('button', { name: 'Clear focus point' }).click();
  await expect(dot).toHaveCount(0);
});

test('a small picture grows to the screen in cinema mode and the toggle goes away when it fails to load', async ({ page }) => {
  await startPractice(page, png(120, 90));
  await page.keyboard.press('f');
  await expect(page.locator('.cinema-toggle')).toHaveAttribute('aria-pressed', 'true');
  const box = (await page.locator('.image-stage img').boundingBox())!;
  expect(box.width).toBeGreaterThan(600);
});

test('the cinema button is not offered for a picture that failed to load', async ({ page }) => {
  await startPractice(page, 'https://images.example.invalid/missing.png');
  await expect(page.locator('.image-stage-error')).toBeVisible();
  await expect(page.locator('.cinema-toggle')).toBeHidden();
});

test('a picture with a starting zoom opens close up on the focus point, the editor preview matches it, and - shows the whole picture', async ({ page }) => {
  await startPractice(page, png(400, 300), { imageFocus: { x: 0.25, y: 0.25 }, imageZoom: 3 });
  const stage = page.locator('.image-stage');
  const reset = stage.getByRole('button', { name: 'Reset zoom' });
  await expect(reset).toContainText('300%');
  const hostTransform = await stage.locator('img').evaluate((el) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const box = el.parentElement!.getBoundingClientRect();
    return { scale: m.a, x: m.e / box.width, y: m.f / box.height };
  });
  expect(hostTransform.scale).toBeCloseTo(3, 1);
  expect(hostTransform.x).toBeCloseTo(-0.25, 1);
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  await expect(reset).toHaveCount(0);

  await page.getByRole('button', { name: /Quit practice/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Quit practice' }).click();
  await page.locator('.quiz-card').filter({ hasText: 'Stage quiz' }).getByRole('button', { name: 'Edit quiz' }).click();
  const preview = page.getByTestId('start-zoom-preview').locator('img');
  await expect(preview).toBeVisible();
  const editorTransform = await preview.evaluate((el) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    const box = el.parentElement!.getBoundingClientRect();
    return { scale: m.a, x: m.e / box.width, y: m.f / box.height };
  });
  expect(editorTransform.scale).toBeCloseTo(hostTransform.scale, 1);
  expect(editorTransform.x).toBeCloseTo(hostTransform.x, 1);
  expect(editorTransform.y).toBeCloseTo(hostTransform.y, 1);
  await page.getByLabel('Starting zoom').fill('1');
  await expect(page.getByTestId('start-zoom-preview')).toHaveCount(0);
});
