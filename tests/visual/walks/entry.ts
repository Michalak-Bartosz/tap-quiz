import type { Walk } from '../stage';

/** The join form: from an invitation, with a code typed by hand, and when nobody is hosting the Room. */
export const entry: Walk = async (stage) => {
  await stage.seed([]);
  const invited = await stage.open('player', './?join=550e8400-e29b-41d4-a716-446655440000#key=' + 'A'.repeat(43));
  await stage.visit(invited, 'join');
  await invited.locator('.join-card input[autocomplete="nickname"]').fill(stage.text('Ola'));
  await invited.locator('.join-card form > .button-primary').click();
  await stage.visit(invited, 'join-error');

  const byCode = await stage.open('player');
  await byCode.getByRole('button', { name: stage.exact('moreWaysToAdd') }).click();
  await byCode.getByRole('menuitem', { name: stage.exact('joinWithCode') }).click();
  await stage.visit(byCode, 'join-code');
};
