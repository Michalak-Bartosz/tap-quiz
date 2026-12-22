# Design system export

`node scripts/design-system/build.mjs` rebuilds the TapQuiz design system files from the app's sources into `dist/design-system/project/` (git-ignored): `tokens.json` from `src/styles/tokens.css`, `components/bundle.css` from `src/styles/index.css`, the bundled fonts, icons, logos, the guidelines and the component previews.

Upload the output to the design system page to update it. The previews are static markup with the app's class names, so change them in `build.mjs` when a component's markup changes.
