/**
 * Pictures of every screen and state for a person to look through before a release. Runs only with `GALLERY_DIR` set:
 * `npm run gallery` writes the pictures and an index.html there.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STATES, type StateId, type WalkName } from './registry';
import { Stage, statesOf, type Profile } from './stage';
import { WALKS } from './walks';

const out = process.env.GALLERY_DIR;
test.skip(!out, 'set GALLERY_DIR to take the gallery pictures');

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const TV = { width: 1920, height: 1080 };

// The skip link waits above the window until it is focused; a whole-page picture reaches up there once the page is scrolled.
const PICTURE_STYLE = '.skip-link:not(:focus) { visibility: hidden }';

const PROFILES: Array<Profile & { sizeNames: Record<number, string> }> = [
  { id: 'phone', locale: 'pl', theme: 'light', touch: true, scale: 1.5, host: [PHONE], player: [PHONE], sizeNames: { 390: 'phone' } },
  { id: 'desktop', locale: 'pl', theme: 'dark', touch: false, scale: 1, host: [DESKTOP, TV], player: [DESKTOP], sizeNames: { 1280: 'desktop', 1920: 'tv' } },
];

for (const profile of PROFILES) {
  test.describe(`gallery ${profile.id}`, () => {
    test.use({ hasTouch: profile.touch, isMobile: profile.touch, deviceScaleFactor: profile.scale, actionTimeout: 20_000 });

    for (const [walk, play] of Object.entries(WALKS) as Array<[WalkName, (typeof WALKS)[WalkName]]>) {
      test(walk, async ({ context }) => {
        test.setTimeout(240_000);
        const shots: Array<{ id: StateId; no: number; title: string; walk: WalkName; device: string; file: string; full: boolean }> = [];
        mkdirSync(join(out!, 'img'), { recursive: true });
        const stage = new Stage(context, profile, async (page, id, size) => {
          // A phone's own screens are only looked at on the phone; on the desktop they would repeat the Host's set.
          if (profile.id === 'desktop' && size.width === TV.width && !('tv' in STATES[id])) return;
          const device = profile.sizeNames[size.width];
          // The extra window sizes some states are checked at are no device of their own.
          if (!device) return;
          const transient = 'transient' in STATES[id];
          const save = async (suffix: string, fullPage: boolean) => {
            const file = `img/${id}--${device}${suffix}.jpg`;
            await page.screenshot({ path: join(out!, file), type: 'jpeg', quality: 72, fullPage, animations: transient ? 'allow' : 'disabled', caret: 'hide', style: PICTURE_STYLE });
            shots.push({ id, no: STATES[id].no, title: STATES[id].title, walk, device, file, full: fullPage });
          };
          await save('', false);
          // A dialog covers the window only: the whole page would show the screen under it sticking out below.
          const longer = () => document.documentElement.scrollHeight > window.innerHeight + 4 && !document.querySelector('[aria-modal="true"]');
          if (!transient && await page.evaluate(longer)) await save('-full', true);
        });
        try {
          await play(stage);
        } finally {
          writeFileSync(join(out!, `${profile.id}-${walk}.json`), JSON.stringify(shots));
        }
        expect([...stage.seen].sort(), 'the walk shows every state the registry gives it').toEqual(statesOf(walk, profile.touch).sort());
      });
    }
  });
}
