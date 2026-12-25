# How the app looks

Checks of every screen and state: that nothing is cut off, sticks out or is too small to tap, that it passes the
accessibility rules, and that the key screens still look as before. Config: `playwright.visual.config.ts`
(mock-transport build previewed on :4175, reduced motion, sound and haptics off, fonts bundled with the app).

CI runs them on every pull request that touches something that draws the app (`changes` job in `ci.yml`), and `check`
requires them.

| Script | What it does |
| --- | --- |
| `npm run test:visual` | layout and accessibility rules, team results on TVs, reference pictures |
| `npm run test:a11y` | the rules only, without reference pictures |
| `npm run test:visual:update` | re-records the reference pictures (CI only, see below) |
| `npm run gallery` | pictures of every screen and `gallery/index.html` to look through |

Locally without the bundled browser: `PW_CHROMIUM_PATH=/path/to/chromium npm run test:a11y`.

## One list of screens and states
`registry.ts` names every screen and state, the components it shows and the sizes and rules that are special to it.
`walks/` plays the app and calls `stage.visit(page, id)` for each. Everything else reads that list:

- `layout.spec.ts` checks every state: desktop and TVs (English, light), phones and tablets (Polish, dark), large and very large
  browser text, and very long words. A walk that skips one of its states fails. Its rules live in `checks.ts`: among them, labels named by a state's
  `oneLine` stay on one line, a time bar covers no text and a one-line toast is no taller than its line.
- `gallery.spec.ts` takes a picture of each, for a person to judge before a release ("Prepare release" attaches them; the
  `Visual` workflow can take them any time).
- `src/visualCoverage.test.ts` (part of `npm test`) fails when a component, screen, question kind or dialog is not on the
  list.

**A new screen or state:** add it to `STATES` in `registry.ts` (and `SCREEN_STATES`, `KIND_STATES` or `DIALOGS` if it
is one of those) with the next free `no`, then visit it in the walk you named. The gallery shows that number, and people
quote it, so it never changes and is never reused: a removed state's number goes to `RETIRED_NUMBERS`.

The rules are in `checks.ts`. A finding names the state and size, for example `host-lobby [desktop 1280x720]`, and the
report holds a picture of it. There is no list of known violations: fix the screen.

## Reference pictures
`screens.spec.ts` compares only five screens the game stands on (library, lobby, Host question and results, Player
answering), each on a desktop in light English and on a phone in dark Polish. Timers, scores, links and QR codes are
masked. Keep the set small: every picture has to be re-recorded when its screen changes.

Pixels differ between machines, so record them on CI: run the `Visual` workflow on your branch with `update_snapshots`
(it commits the PNGs there), then push one more commit, because the workflow's own commit does not start CI.
