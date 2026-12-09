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

1. Open **Releases → Draft a new release**, type a new tag `vX.Y.Z` and pick **Create new tag on publish** (target: `main`).
2. Click **Generate release notes** (edit them if you like) and press **Publish release**.
3. The *Release* workflow builds the app and attaches `tapquiz-vX.Y.Z.zip` and its `.sha256` to the release (a few minutes). No terminal tags and no manual workflow runs are needed.

To (re)attach assets to an already published release, open it, press **Edit** and **Update release**.

### Wydawanie wersji (tylko GitHub UI)

1. **Releases → Draft a new release**, wpisz nowy tag `vX.Y.Z`, wybierz **Create new tag on publish** (cel: `main`).
2. **Generate release notes** (możesz poprawić opis) i **Publish release**.
3. Workflow *Release* zbuduje aplikację i dołączy `tapquiz-vX.Y.Z.zip` oraz `.sha256` do wydania. Nie trzeba pushować tagów ani ręcznie uruchamiać workflowów.

Aby dołączyć pliki do już opublikowanego wydania: **Edit → Update release**.

## Reporting bugs and ideas

Use the issue templates. For security problems, do **not** open a public issue: see [SECURITY.md](SECURITY.md).

By contributing you agree that your contribution is licensed under the project's [Apache License 2.0](LICENSE) (section 5: contributions are submitted under its terms) and that you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
