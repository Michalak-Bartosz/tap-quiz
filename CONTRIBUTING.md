# Contributing to TapQuiz

Thanks for helping! TapQuiz is a small, serverless, browser-only project, so contributions of any size (bug reports, translations, quiz content, docs, code) are welcome.

## Getting started

```sh
git clone https://github.com/Michalak-Bartosz/tap-quiz.git
cd tap-quiz
npm ci
npm run dev
```

Node.js 22 or newer is required. Copy `.env.example` to `.env.local` if you need to override configuration.

## Before you open a pull request

Run the same checks as CI:

```sh
npm run typecheck
npm test
npx playwright install chromium   # once
npm run test:e2e
npm run build
```

In CI the end-to-end suite is split into four shards (`npm run test:e2e -- --shard=1/4`); the required `check` job is green when the static gate (`verify`) and every shard passed. CI also runs `npm run test:e2e:cross` (WebKit, Firefox, Android and TV subsets, one job per device) and `npm run test:e2e:webrtc` (real WebRTC, local relay); see the README. Every night (and on demand) a game is also played with Chrome on an Android emulator and Safari on an iPhone simulator (`npm run test:e2e:devices`, `DEVICE=android|ios`, with the emulator or simulator already running; see `.github/workflows/devices.yml`). When you add a spec that exercises an engine-specific risk (storage, layout units, touch, media), list it in `playwright.cross.config.ts`.

**Chaos games** (`npm run test:chaos`, nightly in `.github/workflows/chaos.yml`, not a required check) play whole games with a Host and up to 14 phone tabs on the transport stub. The quiz, the Room rules and everything the bots do (answers, double taps, reloads, leaving, lost networks, Host corrections) come from one seed; after every question the Room's points, every screen and the console are checked. `CHAOS_SEED=123 npm run test:chaos` plays a seed again (the game log lands in `test-results/chaos-logs/`); `CHAOS_GAMES=50 CHAOS_FROM=500` picks a range. The bots use ordinary clicks, so a new control is exercised without changing them.

Guidelines:

- Keep pull requests focused: one topic per PR, one PR per branch.
- Add or update tests for behavior changes (unit tests next to the code, e2e in `tests/e2e`).
- New styles go into their own CSS file next to the feature, not at the end of `src/styles/styles.css`; shared stylesheets live in `src/styles/`.
- UI strings live in `src/i18n/copy/<area>.en.ts` and `<area>.pl.ts` (areas: common, library, quiz, ai, host, player, practice, rules); the Polish table is typed `Record<keyof typeof <area>En, string>`, so TypeScript requires the same keys. Each language is its own chunk (`dictionaries.en.ts` / `dictionaries.pl.ts`, loaded by `loadLocale`), so a visitor downloads only the language they read; a new area must be added to both dictionary files and to `src/i18n/dictionaries.ts`. The editor and translation panels keep both languages side by side in their own `defineCopy` files in the same folder (they load with the editor). A key belongs to exactly one module; the i18n tests fail on a missing translation, a duplicate key, a mismatched `{placeholder}` or an unused key (add run-time-built prefixes to `DYNAMIC_PREFIXES` in `src/i18n/i18n.test.ts`).
- Update the docs (`docs/en`, `docs/pl`) and the README when user-visible behavior or configuration changes.
- Do not commit secrets. `VITE_*` values are compiled into the public bundle.

## Code layout

- `src/app/`: app-wide state (`state/` holds one hook per concern: navigation, settings, library, Host, Player, editor, room setup, media preloading), storage and the quiz library (`library/`: persistence, editor session, import, export, duplicate).
- `src/host/` and `src/player/`: the two sides of a Room. `src/player/connect/` holds the pure join and failure decisions (`joinInput.ts`, `peerFailure.ts`), so they are unit-tested without a browser.
- `src/game/`: rules, scoring and room options; `ruleScope.ts` says which rules apply to a Host and which to solo practice.
- `src/components/rules/`: the one rules panel used by Room setup (`mode="host"`) and Practice (`mode="solo"`).
- `src/i18n/`: UI copy (see below); `src/editor/`, `src/practice/`, `src/ai/`: the quiz editor, solo practice and the AI prompt builder.
- Logic goes into plain modules with unit tests next to them; hooks only wire state to those modules.

## Commit messages and releases

Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `ci:`). Release notes are generated from merged pull requests and grouped by their labels (see `.github/release.yml`). Pull requests are squash-merged.

### Releasing (GitHub UI only)

1. **Actions → Prepare release → Run workflow**, enter the version (e.g. `1.2.0`). It opens a PR "chore: release v1.2.0" that bumps `package.json`/`package-lock.json`.
   If the workflow only pushes the branch and the job summary shows a compare link, open the PR from that link. To have the PR created automatically, enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** (or add a `RELEASE_PAT` secret).
2. Merge that PR (if its checks did not start, close and reopen it once, or add a `RELEASE_PAT` secret to avoid this).
3. **Releases → Draft a new release**, new tag `v1.2.0` with **Create new tag on publish** (target `main`), **Generate release notes**, **Publish release**.
4. The *Release* workflow builds the app and attaches `tapquiz-v1.2.0.zip` and its `.sha256`. The tag and `package.json` then carry the same version.

To (re)attach assets to an already published release, open it, press **Edit** and **Update release**.

## Reporting bugs and ideas

Use the issue templates. For security problems, do **not** open a public issue: see [SECURITY.md](SECURITY.md).

By contributing you agree that your contribution is licensed under the project's [Apache License 2.0](LICENSE) (section 5: contributions are submitted under its terms) and that you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
