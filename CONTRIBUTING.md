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

CI also runs `npm run test:e2e:cross` (WebKit, Firefox, Android and TV subsets, one job per device) and `npm run test:e2e:webrtc` (real WebRTC, local relay); see the README. When you add a spec that exercises an engine-specific risk (storage, layout units, touch, media), list it in `playwright.cross.config.ts`.

Guidelines:

- Keep pull requests focused: one topic per PR, one PR per branch.
- Add or update tests for behavior changes (unit tests next to the code, e2e in `tests/e2e`).
- New styles go into their own CSS file next to the feature, not at the end of `src/styles/styles.css`; shared stylesheets live in `src/styles/`.
- UI strings live in the i18n dictionaries; add both English and Polish.
- Update the docs (`docs/en`, `docs/pl`) and the README when user-visible behavior or configuration changes.
- Do not commit secrets. `VITE_*` values are compiled into the public bundle.

## Commit messages and releases

Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`, `ci:`). Release notes are generated from merged pull requests and grouped by their labels (see `.github/release.yml`). Pull requests are squash-merged.

### Releasing (GitHub UI only)

1. **Actions → Prepare release → Run workflow**, enter the version (e.g. `1.2.0`). It opens a PR "chore: release v1.2.0" that bumps `package.json`/`package-lock.json`.
   If the workflow only pushes the branch and the job summary shows a compare link, open the PR from that link. To have the PR created automatically, enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** (or add a `RELEASE_PAT` secret).
2. Merge that PR (if its checks did not start, close and reopen it once, or add a `RELEASE_PAT` secret to avoid this).
3. **Releases → Draft a new release**, new tag `v1.2.0` with **Create new tag on publish** (target `main`), **Generate release notes**, **Publish release**.
4. The *Release* workflow builds the app and attaches `tapquiz-v1.2.0.zip` and its `.sha256`. The tag and `package.json` then carry the same version.

To (re)attach assets to an already published release, open it, press **Edit** and **Update release**.

### Wydawanie wersji (tylko GitHub UI)

1. **Actions → Prepare release → Run workflow**, wpisz wersję (np. `1.2.0`). Powstaje PR „chore: release v1.2.0" z podbitym `package.json`/`package-lock.json`.
   Jeśli workflow tylko wypchnie gałąź, a podsumowanie zadania pokaże link „compare", otwórz PR z tego linku. Aby PR powstawał automatycznie, włącz **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** (albo dodaj sekret `RELEASE_PAT`).
2. Zmerguj ten PR (jeśli checki się nie uruchomiły, zamknij i otwórz PR ponownie albo dodaj sekret `RELEASE_PAT`).
3. **Releases → Draft a new release**, nowy tag `v1.2.0` (**Create new tag on publish**, cel `main`), **Generate release notes**, **Publish release**.
4. Workflow *Release* zbuduje aplikację i dołączy `tapquiz-v1.2.0.zip` oraz `.sha256`. Tag i `package.json` mają tę samą wersję.

Aby dołączyć pliki do już opublikowanego wydania: **Edit → Update release**.

## Reporting bugs and ideas

Use the issue templates. For security problems, do **not** open a public issue: see [SECURITY.md](SECURITY.md).

By contributing you agree that your contribution is licensed under the project's [Apache License 2.0](LICENSE) (section 5: contributions are submitted under its terms) and that you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
