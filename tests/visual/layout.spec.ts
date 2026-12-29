/**
 * Every screen and state of the registry, at the sizes it is used at: layout rules everywhere, axe at the main size. This
 * is what a pull request that changes the look of the app has to pass.
 */
import { expect, test } from '@playwright/test';
import { accessibilityProblems, highContrastProblems, layoutProblems } from './checks';
import { STATES, type State, type WalkName } from './registry';
import { Stage, statesOf, type Profile } from './stage';
import { WALKS } from './walks';

const PHONE = [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 667, height: 375 }, { width: 1024, height: 768 }, { width: 768, height: 1024 }];
const DESKTOP = { width: 1280, height: 800 };
const TELEVISIONS = [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }, { width: 3840, height: 2160 }];
/** A phone, upright and sideways, whose reader chose 20px letters: every rem grows with them, the screen does not. */
const LARGE_PHONE = [{ width: 360, height: 780 }, { width: 780, height: 360 }];
const SMALL_PHONE = { width: 320, height: 568 };
const PROJECTORS = [{ width: 1280, height: 720 }, { width: 1024, height: 768 }];
const PICTURES: WalkName[] = ['room', 'kinds', 'teams', 'turns'];

type Check = Profile & { axe: boolean; highContrast?: true; walks?: WalkName[] };
const PROFILES: Check[] = [
  { id: 'desktop', locale: 'en', theme: 'light', touch: false, scale: 1, axe: true, host: [DESKTOP, ...TELEVISIONS], player: [DESKTOP] },
  { id: 'phone', locale: 'pl', theme: 'dark', touch: true, scale: 1, axe: true, host: PHONE, player: PHONE },
  { id: 'large-font', locale: 'pl', theme: 'light', touch: true, scale: 1, axe: false, fontSize: 20, host: [...LARGE_PHONE, { width: 390, height: 844 }, { width: 667, height: 375 }], player: [...LARGE_PHONE, { width: 667, height: 375 }] },
  // The browser's largest text, on a common phone both ways and on the smallest one: rows wrap, nothing widens the page or squeezes a field.
  { id: 'very-large-font', locale: 'pl', theme: 'light', touch: true, scale: 1, axe: false, fontSize: 24, host: [...LARGE_PHONE, SMALL_PHONE], player: [...LARGE_PHONE, SMALL_PHONE] },
  // The same text size in English, whose short words leave other rows tight.
  { id: 'very-large-font-en', locale: 'en', theme: 'dark', touch: true, scale: 1, axe: false, fontSize: 24, host: [SMALL_PHONE, ...LARGE_PHONE], player: [SMALL_PHONE, ...LARGE_PHONE] },
  // Projector mode makes the Host's letters larger; its screens keep to the TV rule.
  { id: 'projector', locale: 'pl', theme: 'light', touch: false, scale: 1, axe: false, settings: { projectorMode: true }, host: PROJECTORS, player: [DESKTOP] },
  { id: 'high-contrast', locale: 'en', theme: 'light', touch: false, scale: 1, axe: false, highContrast: true, host: [DESKTOP], player: [PHONE[0]!] },
  // Very long unbroken words, as an author could paste them: nothing may widen the page.
  { id: 'long', locale: 'pl', theme: 'light', touch: true, scale: 1, axe: false, longText: true, host: [PHONE[1]!, DESKTOP], player: [PHONE[1]!], walks: [...PICTURES, 'practice'] },
];

for (const profile of PROFILES) {
  test.describe(`layout ${profile.id}`, () => {
    test.use({ hasTouch: profile.touch, isMobile: profile.touch, actionTimeout: 20_000 });

    for (const walk of profile.walks ?? Object.keys(WALKS) as WalkName[]) {
      test(walk, async ({ context }) => {
        test.setTimeout(240_000);
        const info = test.info();
        const stage = new Stage(context, profile, async (page, id, size, primary) => {
          const state: State = STATES[id];
          const where = `${id} [${profile.id} ${size.width}x${size.height}]`;
          // What has to be reached without scrolling is measured from the top: a scroll left over from another size hides it.
          if (state.reach) await page.evaluate(() => window.scrollTo(0, 0));
          const layout = await layoutProblems(page, size, profile.touch, state, profile.longText, Boolean(profile.fontSize));
          if (profile.highContrast) layout.push(...await highContrastProblems(page));
          const access = primary && profile.axe ? await accessibilityProblems(page, state.popup) : [];
          if (layout.length || access.length) await info.attach(`${where}.png`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
          expect.soft(layout, where).toEqual([]);
          expect.soft(access, `${where} accessibility`).toEqual([]);
        });
        await WALKS[walk](stage);
        expect([...stage.seen].sort(), 'the walk shows every state the registry gives it').toEqual(statesOf(walk, profile.touch).sort());
      });
    }
  });
}
