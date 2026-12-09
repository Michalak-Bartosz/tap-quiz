# Wdrożenie

TapQuiz to strona statyczna; zadziała na dowolnym hostingu statycznym. Referencyjna konfiguracja to **GitHub Pages**: aplikacja pod `/tap-quiz/`, a ta dokumentacja pod `/tap-quiz/docs/`, z jednego wdrożenia.

```mermaid
flowchart LR
    M[Push do main] --> T[Testy: npm test i e2e]
    T --> V[Build Vite -> dist/]
    T --> D[Build MkDocs -> dist/docs/]
    V --> U[Jeden artefakt Pages]
    D --> U
    U --> X[Wdrożenie na GitHub Pages]
```

## Ustawienia

1. *Settings > Pages > Build and deployment > Source*: **GitHub Actions**.
2. Opcjonalny TURN: *Variables* repozytorium `VITE_TURN_URLS`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` (zobacz [Łączność](concepts/connectivity.md)).

## Polecenia lokalne

```sh
npm ci
npm run dev        # aplikacja
npm test           # testy jednostkowe
npm run test:e2e   # testy w przeglądarce
npm run build      # build produkcyjny do dist/

pip install -r docs-requirements.txt
mkdocs serve       # podgląd dokumentacji na żywo
scripts/build-docs.sh dist/docs   # to uruchamia workflow
```

## Ścieżka bazowa

Baza Vite to `/tap-quiz/`. Aby hostować gdzie indziej, zmień `base` w `vite.config.ts` i `site_url` w `mkdocs.yml`.

## Wydania

Każde wydanie na [stronie Releases](https://github.com/Michalak-Bartosz/tap-quiz/releases) ma gotowy do hostowania plik `tapquiz-vX.Y.Z.zip` (zawartość `dist/`) i sumę kontrolną `.sha256`.

Maintainerzy wydają wersje wyłącznie z interfejsu GitHuba:

1. **Actions → Prepare release → Run workflow** z wersją (np. `1.2.0`); powstaje PR z podbitym `package.json`. Zmerguj go.
   Jeśli workflow tylko wypchnie gałąź, a podsumowanie zadania pokaże link „compare", otwórz PR z tego linku. Aby PR powstawał automatycznie, włącz **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests** (albo dodaj sekret `RELEASE_PAT`).
2. **Releases → Draft a new release**, nowy tag `v1.2.0` na `main` (*Create new tag on publish*), **Generate release notes**, **Publish release**.
3. Workflow *Release* zbuduje aplikację i dołączy zip oraz sumę. Aby dołączyć je ponownie, otwórz wydanie i użyj **Edit → Update release**.
