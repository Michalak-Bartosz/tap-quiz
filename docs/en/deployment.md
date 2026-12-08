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
