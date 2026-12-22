import { test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { ROOM_FLOW_TIMEOUT_MS, seed, shot, VARIANTS, variantId, VIEWPORTS, walkRoomScreens, walkStaticScreens } from './support';

// Baselines are recorded in a dedicated PR once the UI is stable (see tests/visual/README.md); until then there is nothing to compare with.
const hasBaselines = existsSync(new URL('./__snapshots__', import.meta.url)) || !!process.env.VISUAL_UPDATE;
test.skip(!hasBaselines, 'no snapshot baselines recorded yet');

for (const variant of VARIANTS) {
  const id = variantId(variant);

  test.describe(`screens ${id}`, () => {
    test('library, creator, join, practice', async ({ context, page }) => {
      await seed(context, variant);
      await page.setViewportSize(VIEWPORTS[variant.viewport]);
      await walkStaticScreens(page, (p, name) => shot(p, `${name}-${id}`));
    });

    test('host and player room flow', async ({ context, page }) => {
      test.setTimeout(ROOM_FLOW_TIMEOUT_MS);
      await seed(context, variant);
      await page.close();
      await walkRoomScreens(context, VIEWPORTS[variant.viewport], (p, name) => shot(p, `${name}-${id}`));
    });
  });
}
