TapQuiz is a browser-based live quiz for two surfaces at once: a shared **Host display** (laptop or projector) and **Player controllers** on phones. It should feel like a game show and stay legible from across a room.

## Voice
- Energetic, clear and direct, like a sharp game-show host. Never wordy or robotic.
- Sentence case for headings, instructions and status. Buttons are short and verb-first: "Create Room", "Start game", "Join Room".
- Say **Room**, **Host**, **Player**, **Team**, **Round**, **Podium**. Never "session" or "channel" to players.
- Eyebrows and state lines are uppercase mono: "ROOM LOBBY", "SENT · TAP AGAIN TO CHANGE".
- Speak to "you". Real copy: "Pick a quiz. Make it a moment." / "Private from the first tap." / "Too late: your answer arrived after time ran out and did not count."
- English and Polish ship together; leave room for longer strings.
- No emoji; use icons.

## Color
- Page is `surface`; panels are `card` with a 1px `line` border; quiet fills are `low`. Text is `ink`, secondary text `muted`.
- `primary` (Deep Jade, mint in dark) carries brand and actions. The light primary button is `jade-900` with `white`; in dark it is `mint-300` with `jade-950`.
- `secondary` (Persimmon) is for time pressure and "connecting". `danger` is for errors and destruction.
- `option-a` to `option-d` are only for answers, always with shape and letter.
- Tints (`primary-soft`, `secondary-soft`, `success-soft`) sit behind text of their own hue.
- In new UI use the semantic tokens (surfaces, text, primary, secondary, status, answers). Fixed palette values serve the parts named in their notes; translucent tints and `art-*` are not for new UI.
- Text holds 4.5:1 and icons and focus rings 3:1 in all four themes; `src/styles/contrast.test.ts` checks the pairs.
- Never signal by colour alone.
- Four themes: light, dark, and projector variants with stronger colour, no shadows or glass and larger type for the Host screen.

## Type
- Bricolage Grotesque (`display`, 700–800, tight tracking) for headlines, questions, answers and names.
- Work Sans (`body`) for UI, forms and prose.
- Space Mono 700 (`mono`) for timers, scores, room codes and eyebrows; use tabular digits.
- Headings use the display face by default. Buttons stay in the body face, also inside a mono status line.
- Never below 11px (`fs-2xs`). Fonts are bundled for offline use.

## Layout
- Spacing is a 4px rhythm (`space-1` to `space-7`) with half steps ending in `h`. All lengths are rem so they follow the browser font size; `hairline` is the only px value.
- Pages are centred columns from one width scale: `page-narrow` (forms), `page-medium`, `page-wide` (library, Host room), `page-studio` (editor). The Player page is max 27.5rem.
- Touch targets are at least 44px on phones.

## Shape and depth
- Controls `radius-md` (12; items nested inside a control, such as segmented and menu options, stay smaller), answer tiles `radius-md-plus` (14), cards `radius-lg` (16), pills `radius-full`.
- Depth comes from surface tiers, borders and four elevation steps: `elev-1` chips, `elev-2` cards, `elev-3` hover and menus, `elev-4` dialogs and toasts. Glass (translucent blur) is only for bars, menus and dialogs.
- Buttons and answer tiles have a solid bottom lip that reads as a physical arcade button.

## Motion and states
- Press moves down in `dur-press` (80ms); hover lifts 1px; cards lift by `lift`.
- Focus is a 2px `primary` outline, 2px offset. Disabled is `state-disabled-opacity`.
- Celebration (podium rise, confetti) is reserved for results. Respect reduced motion.
- Gradients are limited to the logo tile and quiz artwork (`art-*` pairs).

## Iconography
Filled Material-style 24×24 single paths (`src/ui/Icon.tsx`), inheriting `currentColor`. The mark is a white "T" on a jade tile (`assets/Logos/tapquiz-mark.svg`); the wordmark is "TapQuiz" in Bricolage Grotesque 800.

## Using components
Load `tokens.css`, then `components/bundle.css` (the app's own stylesheets, in its cascade layers). Components are React in the repository; the previews here are static markup with the same class names. Set the theme with `data-theme` on `<html>`.

## Not synced
- React components are not built into a live bundle; previews are static renditions.
- Previews cover the main pieces of each screen, not every state.
