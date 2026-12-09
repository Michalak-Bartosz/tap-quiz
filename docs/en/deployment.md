# Deployment

TapQuiz is a static site; any static host works. The reference setup is **GitHub Pages**, which hosts the app at `/tap-quiz/` and this documentation at `/tap-quiz/docs/` from one deployment.

```mermaid
flowchart LR
    M[Push to main] --> T[npm test and e2e tests]
    T --> V[Vite build -> dist/]
    T --> D[MkDocs build -> dist/docs/]
    V --> U[One Pages artifact]
    D --> U
    U --> X[Deploy to GitHub Pages]
```

## Settings

1. *Settings > Pages > Build and deployment > Source*: **GitHub Actions**.
2. Optional TURN relay: repository *Variables* `VITE_TURN_URLS`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` (see [Connectivity](concepts/connectivity.md)).

## Local commands

```sh
npm ci
npm run dev        # app
npm test           # unit tests
npm run test:e2e   # browser tests
npm run build      # production build into dist/

pip install -r docs-requirements.txt
mkdocs serve       # live documentation preview
scripts/build-docs.sh dist/docs   # what the workflow runs
```

## Base path

The Vite base is `/tap-quiz/`. To host elsewhere change `base` in `vite.config.ts` and `site_url` in `mkdocs.yml`.

## Releases

Each release on the [Releases page](https://github.com/Michalak-Bartosz/tap-quiz/releases) has a ready-to-host `tapquiz-vX.Y.Z.zip` (the contents of `dist/`) and a `.sha256` checksum.

Maintainers release from the GitHub UI only:

1. **Actions → Prepare release → Run workflow** with the version (e.g. `1.2.0`); it opens a PR bumping `package.json`. Merge it.
   If the workflow only pushes the branch and the job summary shows a compare link, open the PR from that link. To have the PR created automatically, enable **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** (or add a `RELEASE_PAT` secret).
2. **Releases → Draft a new release**, new tag `v1.2.0` on `main` (*Create new tag on publish*), **Generate release notes**, **Publish release**.
3. The *Release* workflow builds the app and attaches the zip and checksum. To re-attach them later, open the release and use **Edit → Update release**.
