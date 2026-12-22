# Design system export

`node scripts/design-system/build.mjs` rebuilds the TapQuiz design system from the app's sources:

- `design-system/` (committed): guidelines, `tokens.json` and component previews. Run the script and commit the result when tokens or components change.
- `dist/design-system/project/` (git-ignored): the same files plus the fonts, icons, logos and stylesheet bundle. Upload this folder to the design system page.

The previews are static markup with the app's class names, so change them in `build.mjs` when a component's markup changes.
