# Design system export

`node scripts/design-system/build.mjs` rebuilds the TapQuiz design system from the app's sources:

- `design-system/` (committed): guidelines, `tokens.json` and component previews. Run the script and commit the result when tokens, icons, stylesheets or cards change.
- `dist/design-system/project/` (git-ignored): the same files plus the fonts, icons, logos and stylesheet bundle. Upload this folder to the design system page.

`npm test` (and so CI) fails when `design-system/` is out of date (`build.mjs --check`) or a preview uses a class name the app no longer has.

The previews are static markup with the app's class names, so change them in `build.mjs` and `screen-cards.mjs` when a component's markup changes.
