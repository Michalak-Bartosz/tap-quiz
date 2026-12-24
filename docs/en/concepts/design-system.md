---
name: "TapQuiz"
description: "How TapQuiz looks and sounds: tokens, components and copy rules."
---

## Overview

TapQuiz is a zero-install, real-time P2P quiz platform built for two simultaneous worlds: a shared **Host Display** (laptop or projector) and fast, tactile **Player Controllers** (smartphones). The interface balances playful game-show energy with crisp, distraction-free legibility in both bright rooms and dark theater environments.

- **Design Style:** Studio Broadcast — warm alabaster light surfaces (`#FAF9F7`) and deep obsidian dark surfaces (`#121413`) with subtle `1px` borders, soft elevation, and Deep Jade (`#005445` / `#83D6C0`) paired with Persimmon (`#AC3400` / `#FFB59D`).
- **Audience:** Casual party hosts, educators, and team leads running live quizzes for 2–30+ players on their own devices.
- **Polarity:** Full Light and Dark mode support across Host and Player views.

## Colors

Warm Alabaster surfaces with Deep Jade in light mode, Obsidian with Mint Jade in dark mode, and Persimmon for timers and warnings. Answer tiles A to D each have their own colour, shape and letter. Projector mode has its own high-contrast light and dark values.

Every value, with where it is used, is listed in [`design-system/tokens.json`](https://github.com/Michalak-Bartosz/tap-quiz/blob/main/design-system/tokens.json), exported by `node scripts/design-system/build.mjs`. Text holds 4.5:1 and icons 3:1; `src/styles/contrast.test.ts` checks the pairs.

## Typography

**Bricolage Grotesque** for questions, room codes and podium headlines, **Work Sans** for labels, lists and forms, **Space Mono** for room IDs, timers and scores. All three are bundled with the app.

## Voice & Content Strategy

- **Tone of voice:** Energetic, clear, and direct — like a sharp game-show host. Never robotic or overly wordy.
- **Capitalisation:** Sentence case for headings, instructions, and status messages; concise verb-first labels on buttons (`Start Game`, `Join Room`, `Skip Audio`, `Balance Teams`).
- **Terminology:** Always use **Room**, **Host**, **Player**, **Team**, **Round**, and **Podium**. Avoid "Session" or "Channel" in player-facing copy.
- **Numbers:** Always format scores and timers with `tabular-nums` so digits never jitter during live countdowns.

## Design tokens in code

`src/styles/tokens.css` is the single source of truth for colours, type, spacing, radius, elevation and motion. It is loaded before every other stylesheet. Components must use the variables, never literal values (`src/styles/tokens.test.ts` fails the build on a hex colour or numeric `z-index` outside `tokens.css`, and on a `var(--x)` that nothing defines).

| Group | Variables | Notes |
|---|---|---|
| Palette (theme independent) | `--white`, `--ink-light`, `--jade-500…975`, `--mint-300`, `--amber-*`, `--avatar-*`, `--medal-*`, … | Fixed values for things that look the same in both themes |
| Semantic colours | `--surface`, `--card`, `--low`, `--container`, `--high`, `--ink`, `--muted`, `--line`, `--primary(-hover/-soft)`, `--secondary(-soft)`, `--success(-soft)`, `--danger(-soft)` | Redefined under `:root[data-theme='dark']`; always use these for text and surfaces |
| Answers | `--option-a…d`, `--on-option` | A rose, B blue, C amber, D green; each tile also has a shape and a letter |
| States | `--state-correct`, `--state-wrong`, `--state-selected`, `--state-disabled-opacity` | Never colour alone: every state also has an icon or outline |
| Typography | `--font-body`, `--font-display`, `--font-mono`, `--fs-2xs…2xl` (11, 12, 13, 14, 16, 18, 20, 24 px) | 11px is the minimum size; larger display sizes use `clamp()` locally |
| Radius | `--radius-xs…xl` (6, 8, 10, 12, 14, 16, 18, 24 px), `--radius-full`, `--radius-round` | 12px for controls, 16px for cards, full for pills |
| Spacing | `--space-1…7` (4, 8, 12, 16, 24, 32, 48 px) plus half steps `--space-0h` (2), `--space-1h` (6), `--space-2h` (10), `--space-3h` (14), `--space-4h` (20) and `--space-5h` (28) | 4px rhythm (0.25 rem); every length in CSS is `rem` so it follows the browser font size, and the only `px` value is `--hairline` (1 px borders) |
| Stacking | `--z-raised`, `--z-dropdown`, `--z-sticky`, `--z-overlay`, `--z-toast`, `--z-dialog`, `--z-popup` | Portal menus sit on `--z-popup` |
| Motion | `--dur-press` 80ms, `--dur-fast` 120ms, `--dur-base` 150ms, `--dur-slow` 220ms, `--dur-enter` 280ms, `--ease-press`, `--ease-enter`, `--ease-exit`, `--ease-spring`, `--lift` | Press feedback and bars move on `transform` and `opacity`; reduced motion switches animations off |
| Elevation | `--elev-1..4`, `--elev-up` (strength follows the theme through `--shadow-k`; none in projector mode) | 1 chips, 2 cards and panels, 3 hovered cards and menus, 4 dialogs and toasts; no literal `box-shadow` outside tokens.css |
| Glass | `--glass-blur`, `--glass-tint`, `--glass-edge`, rules in `styles/surfaces.css` | Menus, dialogs and the editor save bar only; off on small touch phones, in projector mode and with reduced transparency |
| Page width | `--page-narrow` 640, `--page-medium` 1080 (AI, podium), `--page-wide` 1200 (library, Setup, Host), `--page-studio` 1480, `--page-gutter` | One width scale for every screen; the top bar follows `--page-wide` so the brand lines up with the content |
| Overlays | `--scrim`, `--shadow-tint*`, `--black-aNN` | Backdrops and shadow colours |

The quiz artwork palette (`--art-a` / `--art-b` per colour in `src/styles/quiz-art.css`) is a data palette chosen by the quiz author and is deliberately kept next to the artwork.

Fonts are bundled in `src/assets/fonts` (latin and latin-ext, SIL OFL) and declared in `src/styles/fonts.css`, so the app looks the same offline and the PWA precaches them.

## Components

Each component lists its code location, variants and the states it must handle. Unless noted, states are: **default**, **hover** (pointer only), **focus-visible** (2px `--primary` outline, 2px offset), **active/pressed** (moves down 2px in 80ms), **disabled** (`--state-disabled-opacity`, no pointer), and where relevant **loading** and **error**. Touch targets are at least 44px on phones.

### Controls

| Component | Code | Variants | States and rules |
|---|---|---|---|
| Button | `.button` + `-primary`, `-quiet`, `-danger`, `-wide`; `src/styles/base/buttons.css` | Primary (jade, 4px lip), quiet (outlined), danger; with leading icon | Default, hover (lifts 1px), pressed, focus, disabled, busy (label replaced by a progress label, button disabled). One primary action per screen section |
| Text button | `.text-button` (+ `.muted`, `.danger`) | Inline link-like action | Hover underlines; used for low-emphasis actions such as "Forget this Room" |
| Icon button | `.icon-button` (+ `.danger`); `src/ui/Icon.tsx` | Square 44px target with a 16–20px icon | Needs an `aria-label`; hover tints the border |
| Chip | `.chip`, `.chip-row`, `.ai-chip`; `src/ui/chips.css` | Choice chip, number chip | One look everywhere. `.active` or `aria-pressed` for the selected chip, `.is-selected` for picks in the game; 44px on touch screens |
| Check row | `src/ui/CheckRow.tsx`, `src/ui/check-row.css` | Plain row (lists of settings, hairline separated) or `card` row | Native checkbox with a 22px custom box, label and optional hint; the whole row is the target. Use it for every yes/no setting |
| Info tip | `src/ui/InfoTip.tsx` (`InfoTip`, `LabelWithTip`), `src/ui/info-tip.css`; `CheckRow` takes `tip` | The "i" next to a setting | Explains an option on hover, keyboard focus and tap (tap again, Escape or a tap elsewhere closes it); the bubble is a portal clamped to the window, with a 44px touch target. Put a setting's longer explanation here, not in a line under it |
| Radio cards | `src/ui/RadioCards.tsx`, `src/ui/radio-cards.css` | Big either-or choices with icon and hint | `role=radiogroup`, arrow keys move the selection; used for the game mode |
| Select | `src/ui/Select.tsx`, `src/ui/forms.css` | Listbox with portal menu (never a native `<select>`) | Closed, open (`aria-expanded`), option hover/active, selected (check), disabled option, danger option; keyboard: arrows, Home/End, type-ahead, Escape |
| Disclosure | `summary.disclosure`, `src/styles/disclosure.css` | Every section that folds (advanced options, AI prompt parts, statistics, manual points, team management): one chevron at the end of the line, turned up when open; an optional `<small>` note sits before it |
| Action menu | `src/ui/ActionMenu.tsx` (icon `moreHoriz`) | Trigger + menu of actions | Open/closed, danger item; used for secondary actions in cards and headers |
| Form field | `.field-label`, `.field-caption`, `.field-hint`; `src/ui/forms.css` | Text, textarea, number, slider (`--accent`) | Default, focus, filled, invalid (danger border and message), disabled, read-only. Label always visible above the control |
| Language toggle | `src/components/LanguageToggle.tsx` | EN / PL segmented control | `aria-pressed` marks the active language |
| Team selector | `src/components/TeamSelector.tsx` | Dropdown with colour swatch | Closed, open, selected (check), disabled when teams are auto-assigned |

### Answer tiles

`src/components/AnswerOption.tsx`, `src/styles/answer-option.css`. One component for Host, phone, practice and the editor preview.

- Anatomy: coloured tile (`--option-a…d`), badge with shape and letter, answer text, optional mark.
- Several correct answers (`MultiAnswer.tsx`): tiles carry a box that gets ticked, sent with one button.
- States: default, **selected** (ink ring, slight scale), **dim** (desaturated, others after a choice), **correct** (ink outline plus check mark), **wrong** (desaturated plus cross mark), pressed (drops 3px), disabled after time is up.
- Layouts: two columns on Host and tablets, one column of full-width tiles on phones; an odd last tile spans the row; true/false uses two tall tiles.

### Display and feedback

| Component | Code | States and rules |
|---|---|---|
| Card | `.quiz-card`, `.join-card`, `.setup-quiz-card`, `.quiz-stats-card` | Static, interactive (hover lifts, whole card is a button), selected; 16px radius, `--elev-2` resting and `--elev-3` hovered |
| Status pill | `.secure-pill[data-status]` | `connected` (jade), `connecting` (persimmon), `disconnected` / `error` (danger); text plus dot, never colour alone |
| Connection banner | `PlayerConnectionBanner`, `SavedRoomBanner` | Reconnecting, lost, saved Room available (resume or forget) |
| Countdown ring | `src/components/CountdownRing.tsx` | Running, `urgent` (last seconds, persimmon), finished; digits use `tabular-nums` |
| Team mark | `src/components/TeamMark.tsx` | The team of a Player named on screen: colour dot and name; `compact` keeps the name for screen readers only |
| Verdict list | `src/components/VerdictList.tsx` | Judged answers with the button that reverses each, on the Host and the judge's phone |
| Podium | `src/components/Podium.tsx`, `Confetti.tsx` | Places 1–3 with medals, empty place, team and solo variants; confetti is off under reduced motion |
| Player row / avatar | `.avatar`, `.avatar-1…4` | Connected, waiting, disconnected, kicked; waiting approval shows approve and reject actions |
| Toast | `src/ui/notify` (`ToastViewport`) | Tones info, success, warning, error; auto-dismiss, with action, grouped counter (`.toast-count`), closable; sits on `--z-toast` |
| Dialog | `src/ui/notify/Modal.tsx` (shell), `ConfirmDialog.tsx` | Every modal window: confirmations (neutral or destructive, focus on the safe button), Host corrections, editor crop and shortcuts. Focus trapped, Escape, Back and backdrop dismiss; actions in `.dialog-actions`; sits on `--z-dialog`. Only the AI helper is its own full-height sheet |
| Quiz artwork | `QuizArtworkIcon`, `.quiz-art` | Colour and icon chosen by the author; text on it stays at 4.5:1 |

### Screens

Each Host and Player screen in `src/screens/` must work in every theme (light, dark and both projector themes), at 390px phone width and at 1280px Host width, in EN and PL. `tests/visual` guards this: layout and axe rules on every screen and reference pictures of the key ones. A new screen or state goes on the list in `tests/visual/registry.ts`, or `npm test` fails.

### Adding a component

1. Put its styles in a new CSS file next to the component, imported from `src/styles/index.css`, not into an unrelated existing stylesheet.
2. Use only tokens; add a token to `tokens.css` first if one is missing.
3. Implement the states above and run `npm test` (token checks) and `npm run test:visual`.
4. Add the component to the tables on this page and a preview to `scripts/design-system/build.mjs`, then run it.
