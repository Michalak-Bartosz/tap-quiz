# Visual, accessibility and overflow suite

Slow checks that are **not** part of `npm run test:e2e` or the default PR CI. Config: `playwright.visual.config.ts`
(mock-transport build previewed on :4175, reduced motion, sound/haptics off, fonts are bundled with the app, so renders use the real Work Sans, Bricolage Grotesque and Space Mono).

| Script | What it does |
| --- | --- |
| `npm run test:visual` | everything below |
| `npm run test:a11y` | axe-core scans + overflow checks only |
| `npm run test:visual:update` | re-records the screenshot baselines |

Cheap, always-on companions: `src/i18n/i18n.test.ts` (vitest: same keys in EN/PL, same `{placeholders}`, no untranslated strings) and
`tests/e2e/layout-stability.spec.ts` (language/theme switches move nothing; desktop, tablet, phone; library, creator, join, practice).

## Specs
- `screens.spec.ts` - screenshots of library, creator, join, practice (setup + question), Host (setup, lobby, question, results, podium, statistics) and Player (lobby, answering, answered, result, podium). Four variants that together cover each axis twice: desktop/light/EN, desktop/dark/PL, tablet/light/PL, phone/dark/EN. Volatile parts (QR code, timer, scores, room link) are masked; animations disabled.
- `a11y.spec.ts` - axe-core (WCAG 2 A/AA + best practice) on the same screens, desktop/light/EN and phone/dark/PL.
- `overflow.spec.ts` - no horizontal page scroll, nothing outside the viewport, no clipped text; PL and EN, phone/tablet/desktop.

Volatile fields (QR, room link, room code) are masked in `volatile()` in `support.ts`.

Room flow note: a question ends by itself once every connected Player answered (auto-end), so the walk lets the last Player answer instead of clicking "End question".

## Baselines
- **Screenshots** live in `tests/visual/__snapshots__` (one PNG per screen and variant, Linux only, no platform suffix). Until that folder exists the screenshot spec is skipped. Record them on Linux/CI (run the `Visual` workflow manually on a branch with `update_snapshots`: it commits the PNGs to that branch) and commit in a dedicated PR so UI changes do not churn them. ~64 PNGs; keep it that way (do not add more variants lightly).
- **Stale baselines:** a PR runs this job only when it touches `tests/visual`, so a UI change elsewhere leaves them behind. Run the `Visual` workflow with `update_snapshots` on the branch of a change that alters a pictured screen, then push one more commit: the workflow's own commit does not start CI.
- **Accessibility** known violations live in `a11y-baseline.json` (axe rule ids, per screen name, `*` = all screens). A screen fails on any rule *not* listed. Fixing a defect? delete its entry. `A11Y_REPORT=1 npm run test:a11y` prints every current violation with selectors.
- **Overflow** known defects: `KNOWN` list at the top of `overflow.spec.ts` (currently empty).
