import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { useEnglish } from './helpers/app';
import { cameraInUse, fakeCamera, showCode } from './helpers/camera';
import { openRoom } from './helpers/room';

/** A phone that came to the join screen from the library, with no invitation yet. */
async function openJoinByHand(context: BrowserContext, camera: 'working' | 'denied' | 'none'): Promise<Page> {
  await useEnglish(context);
  const phone = await context.newPage();
  await phone.setViewportSize({ width: 360, height: 640 });
  await fakeCamera(phone, camera);
  await phone.goto('./');
  await phone.getByRole('button', { name: 'Join a game' }).click();
  await expect(phone.getByLabel(/^Invitation link/)).toBeVisible();
  return phone;
}

test('the Room is joined by scanning the Host’s QR code', async ({ context }) => {
  const { link } = await openRoom(context);
  const phone = await openJoinByHand(context, 'working');
  await phone.getByRole('button', { name: 'Scan QR code' }).click();
  const dialog = phone.getByRole('dialog', { name: 'Scan the Room’s QR code' });
  await expect(dialog).toContainText('Point the camera');

  await showCode(phone, 'https://example.com/menu');
  await expect(dialog).toContainText('That code is not a TapQuiz invitation.');

  await showCode(phone, link);
  await expect(dialog).toHaveCount(0);
  await expect(phone.getByLabel(/^Invitation link/)).toHaveValue(link);
  await expect(phone.getByLabel('Your name')).toBeFocused();
  expect(await cameraInUse(phone)).toBe(false);

  await phone.getByLabel('Your name').fill('Ola');
  await phone.getByRole('button', { name: /Join Room/ }).click();
  await expect(phone.locator('.player-waiting')).toBeVisible();
});

test('a blocked camera is explained, and the dialog closes back onto its button', async ({ context }) => {
  const phone = await openJoinByHand(context, 'denied');
  const scan = phone.getByRole('button', { name: 'Scan QR code' });
  await scan.click();
  await expect(phone.getByRole('alert')).toContainText('The browser blocked the camera');
  await phone.getByRole('button', { name: 'Cancel' }).click();
  await expect(phone.getByRole('dialog')).toHaveCount(0);
  await expect(scan).toBeFocused();
});

test('on a phone held sideways the preview takes the height and nothing scrolls', async ({ context }) => {
  const phone = await openJoinByHand(context, 'working');
  await phone.setViewportSize({ width: 640, height: 360 });
  await phone.getByRole('button', { name: 'Scan QR code' }).click();
  const dialog = phone.getByRole('dialog');
  await expect.poll(async () => (await dialog.locator('.qr-scan-view').boundingBox())?.height).toBeGreaterThan(180);
  expect(await dialog.evaluate((card) => card.scrollHeight - card.clientHeight)).toBe(0);
});

test('closing the scanner gives the camera back', async ({ context }) => {
  const phone = await openJoinByHand(context, 'working');
  await phone.getByRole('button', { name: 'Scan QR code' }).click();
  await expect.poll(() => cameraInUse(phone)).toBe(true);
  await phone.keyboard.press('Escape');
  await expect(phone.getByRole('dialog')).toHaveCount(0);
  expect(await cameraInUse(phone)).toBe(false);
});

test('a device without a camera offers no scanning', async ({ context }) => {
  const phone = await openJoinByHand(context, 'none');
  await expect(phone.getByRole('button', { name: 'Scan QR code' })).toHaveCount(0);
});

// The button to scan made the form taller: on a phone held sideways the pinned "Join Room" lay over the name field.
test('a phone held sideways shows the name field above the pinned button', async ({ context }) => {
  const phone = await openJoinByHand(context, 'working');
  await expect(phone.getByRole('button', { name: 'Scan QR code' })).toBeVisible();
  for (const [width, height] of [[844, 390], [740, 360], [667, 375], [568, 320]]) {
    await phone.setViewportSize({ width, height });
    await expect.soft.poll(async () => {
      const name = (await phone.getByLabel('Your name').boundingBox())!;
      const join = (await phone.getByRole('button', { name: /Join Room/ }).boundingBox())!;
      return name.y + name.height - join.y;
    }, { message: `${width}x${height}` }).toBeLessThanOrEqual(0);
  }
});
