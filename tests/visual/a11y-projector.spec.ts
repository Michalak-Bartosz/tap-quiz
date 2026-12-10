import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { settle, VIEWPORTS, seed, openRoom, createRoom, type Theme } from './support';

/** Projector mode (large text, high contrast) must pass axe contrast checks in both themes, in the lobby and during a question. */
for (const theme of ['light', 'dark'] as Theme[]) {
  test(`a11y of projector mode (${theme})`, async ({ context }) => {
    await seed(context, { locale: 'en', theme });
    await context.addInitScript(() => {
      localStorage.setItem('tapquiz_room_options_v1', JSON.stringify({ autoEndWhenAllAnswered: false }));
      const settings = JSON.parse(localStorage.getItem('tapquiz_settings_v1') ?? '{}');
      localStorage.setItem('tapquiz_settings_v1', JSON.stringify({ ...settings, projectorMode: true }));
    });
    const host = await openRoom(context);
    await host.setViewportSize(VIEWPORTS.desktop);
    const link = await createRoom(host);
    await expect(host.locator('html')).toHaveAttribute('data-projector', 'on');

    const audit = async () => {
      await settle(host);
      const { violations } = await new AxeBuilder({ page: host }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice']).analyze();
      return violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    };
    const problems = [...(await audit()).map((p) => `lobby: ${p}`)];

    const phone = await context.newPage();
    await phone.setViewportSize(VIEWPORTS.phone);
    await phone.goto(link);
    await phone.getByLabel(/Your name/).fill('Ola');
    await phone.getByRole('button', { name: /Join/ }).click();
    await expect(host.locator('.roster-player')).toHaveCount(1, { timeout: 10_000 });
    await host.getByRole('button', { name: /Start game/ }).click();
    await expect(host.locator('.answer-option').first()).toBeVisible();
    problems.push(...(await audit()).map((p) => `question: ${p}`));
    await phone.locator('.answer-option').nth(1).click();
    await host.getByRole('button', { name: /End question/ }).click();
    problems.push(...(await audit()).map((p) => `results: ${p}`));
    expect(problems).toEqual([]);
  });
}
