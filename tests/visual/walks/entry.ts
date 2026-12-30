import { fakeCamera } from '../../e2e/helpers/camera';
import type { Walk } from '../stage';

/** The join form: from an invitation, with a code typed by hand or scanned, and when nobody is hosting the Room. */
export const entry: Walk = async (stage) => {
  await stage.seed([]);
  const invited = await stage.open('player', './?join=550e8400-e29b-41d4-a716-446655440000#key=' + 'A'.repeat(43));
  await stage.visit(invited, 'join');
  await invited.locator('.join-card input[autocomplete="nickname"]').fill(stage.text('Ola'));
  await invited.locator('.join-card form > .button-primary').click();
  await stage.visit(invited, 'join-error');

  const byCode = await stage.open('player');
  // With a camera the form offers to scan.
  await fakeCamera(byCode);
  await byCode.reload();
  await byCode.getByRole('button', { name: stage.exact('joinGame') }).click();
  await stage.visit(byCode, 'join-code');
  await stage.button(byCode, 'scanQr').click();
  await stage.visit(byCode, 'join-scan');
};
