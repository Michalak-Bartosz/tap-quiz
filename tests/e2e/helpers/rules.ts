import { expect, type Page } from '@playwright/test';

/**
 * A quiz can suggest a rule preset, and the preset replaces the remembered room options when the Setup screen opens, so seeding
 * localStorage is not enough. With one Player the question would end 1.8 s after the answer and the Host's "End question" button
 * disappears under the click (seen on slower WebKit runners). Turn the rule off on the Setup screen so the Host ends the question.
 */
export async function turnOffAutoEnd(host: Page): Promise<void> {
  const advanced = host.locator('details.room-advanced');
  if (!(await advanced.evaluate((element) => (element as HTMLDetailsElement).open))) await advanced.locator('summary').click();
  const rule = host.getByRole('checkbox', { name: 'End the question when everyone has answered' });
  await rule.uncheck();
  await expect(rule).not.toBeChecked();
}
