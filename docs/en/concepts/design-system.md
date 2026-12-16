---
name: "TapQuiz"
description: "Studio-grade P2P game-show design system pairing Warm Alabaster & Deep Jade with Persimmon accents and Bricolage Grotesque."
---

## Overview

TapQuiz is a zero-install, real-time P2P quiz platform built for two simultaneous worlds: a shared **Host Display** (laptop or projector) and fast, tactile **Player Controllers** (smartphones). The interface balances playful game-show energy with crisp, distraction-free legibility in both bright rooms and dark theater environments.

- **Design Style:** Studio Broadcast — warm alabaster light surfaces (`#FAF9F7`) and deep obsidian dark surfaces (`#121413`) with subtle `1px` borders, soft elevation, and Deep Jade (`#005445` / `#83D6C0`) paired with Persimmon (`#AC3400` / `#FFB59D`).
- **Audience:** Casual party hosts, educators, and team leads running live quizzes for 2–30+ players on their own devices.
- **Polarity:** Full Light and Dark mode support across Host and Player views.

## Colors

The palette anchors on **Warm Alabaster** (`#FAF9F7`) and **Deep Jade** (`#005445`) in light mode, shifting to **Obsidian Slate** (`#121413`) and **Mint Jade** (`#83D6C0`) in dark mode, accented by **Persimmon** (`#AC3400` / `#FFB59D`) for live timers and game moments. Answer tiles A–D use four unmistakable, contrast-checked jewel tones paired with distinct geometric shapes.

```yaml
colors:
  success: "#0B6E5C"
  on-success: "#FFFFFF"
  success-container: "#D1FAE5"
  on-success-container: "#00382D"
  warning: "#92400E"
  on-warning: "#FFFFFF"
  warning-container: "#FEF3C7"
  on-warning-container: "#78350F"
  option-a: "#BE123C"
  on-option-a: "#FFFFFF"
  option-b: "#1D4ED8"
  on-option-b: "#FFFFFF"
  option-c: "#B45309"
  on-option-c: "#FFFFFF"
  option-d: "#047857"
  on-option-d: "#FFFFFF"
  light:
    primary: "#005445"
    on-primary: "#FFFFFF"
    primary-container: "#0B6E5C"
    on-primary-container: "#FFFFFF"
    primary-soft: "#DAE5E0"
    on-primary-soft: "#002019"
    secondary: "#AC3400"
    on-secondary: "#FFFFFF"
    secondary-container: "#FFDBD0"
    on-secondary-container: "#5D1800"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    surface: "#FAF9F7"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F3F1"
    surface-container: "#EFEEEC"
    surface-container-high: "#E9E8E6"
    on-surface: "#1A1C1B"
    on-surface-variant: "#3E4945"
    outline: "#6E7975"
    outline-variant: "#BEC9C4"
  dark:
    primary: "#83D6C0"
    on-primary: "#00382D"
    primary-container: "#0B6E5C"
    on-primary-container: "#FFFFFF"
    primary-soft: "#00382D"
    on-primary-soft: "#9FF2DB"
    secondary: "#FFB59D"
    on-secondary: "#5D1800"
    secondary-container: "#832600"
    on-secondary-container: "#FFDBD0"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    surface: "#121413"
    surface-container-lowest: "#0D0E0E"
    surface-container-low: "#1A1C1B"
    surface-container: "#1E201F"
    surface-container-high: "#292A29"
    on-surface: "#E3E2E0"
    on-surface-variant: "#BEC9C4"
    outline: "#88938F"
    outline-variant: "#3E4945"
```

## Typography

**Bricolage Grotesque** brings expressive, punchy character to quiz questions, room codes, and podium headlines. **Work Sans** handles all UI labels, player rosters, and form controls with clean geometric clarity. **Space Mono** renders room IDs, timers, and tabular scores.

```yaml
typography:
  display-lg:
    fontFamily: "Bricolage Grotesque"
    fontSize: 48px
    fontWeight: 800
    lineHeight: 54px
    letterSpacing: -1px
  display-lg-mobile:
    fontFamily: "Bricolage Grotesque"
    fontSize: 32px
    fontWeight: 800
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Bricolage Grotesque"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Bricolage Grotesque"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Bricolage Grotesque"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-sm:
    fontFamily: "Bricolage Grotesque"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Work Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Work Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Work Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Work Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Work Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-lg:
    fontFamily: "Space Mono"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: 0.5px
  mono-sm:
    fontFamily: "Space Mono"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.3px
```

## Layout & Spacing

Host screens use a **1280px max-width fluid grid** with generous `24px`–`32px` outer margins so projector viewers can scan from across the room. Mobile controller screens use a **390px single-column layout** with `16px` horizontal padding and large `48px+` touch targets. All spacing follows a strict `4px` / `8px` modular rhythm.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
```

## Elevation & Depth

Hierarchy relies on **tonal surface tiers** (`surface` -> `surface-container-low` -> `surface-container-lowest`) paired with crisp `1px` `outline-variant` borders (`border border-light-outline-variant dark:border-dark-outline-variant`) and soft elevation (`shadow-sm`). Inner list items, stat tiles, and roster rows use tonal background contrast (`surface-container-low`) without redundant borders to avoid box-in-box clutter. Primary action buttons and A–D answer tiles use a tactile `4px` solid bottom lip (`border-b-4`) for a physical arcade-button feel. On dark surfaces, positive status text uses `dark:text-dark-primary` (`#83D6C0`) for WCAG AA contrast.

## Shapes

Cards, team columns, and QR containers use `16px` (`lg`) corners; buttons, inputs, and player tiles use `12px` (`md`) corners; status badges and team pills use `9999px` (`full`). Inner nested elements step down by `4px` (`12px` inside `16px`). Every screen header includes the compact Language & Theme menu trigger (`menu` icon + `EN • Light`/`EN • Dark` on desktop, `EN` on mobile).

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel immediate and tactile. Button presses translate down `2px` in `80ms`; countdown bars and leaderboard bars transition smoothly on `transform` and `opacity` only. Respect `prefers-reduced-motion` for all confetti and podium entrances.

```yaml
motion:
  tap-press:
    duration: 80ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  timer-tick:
    duration: 150ms
    delay: 0ms
    timingFunction: linear
```

## Voice & Content Strategy

- **Tone of voice:** Energetic, clear, and direct — like a sharp game-show host. Never robotic or overly wordy.
- **Capitalisation:** Sentence case for headings, instructions, and status messages; concise verb-first labels on buttons (`Start Game`, `Join Room`, `Skip Audio`, `Balance Teams`).
- **Terminology:** Always use **Room**, **Host**, **Player**, **Team**, **Round**, and **Podium**. Avoid "Session" or "Channel" in player-facing copy.
- **Numbers:** Always format scores and timers with `tabular-nums` so digits never jitter during live countdowns.

## Design tokens in code

The YAML above is the design intent; `src/styles/tokens.css` is the implementation and is loaded before every other stylesheet. Components must use the variables, never literal values (`src/styles/tokens.test.ts` fails the build on a hex colour or numeric `z-index` outside `tokens.css`, and on a `var(--x)` that nothing defines).

| Group | Variables | Notes |
|---|---|---|
| Palette (theme independent) | `--white`, `--ink-light`, `--jade-500…975`, `--mint-200/300`, `--amber-*`, `--avatar-*`, `--medal-*`, … | Fixed values for things that look the same in both themes |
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
| Button | `.button` + `-primary`, `-quiet`, `-danger`, `-wide`; `src/styles/styles.css` | Primary (jade, 4px lip), quiet (outlined), danger; with leading icon | Default, hover (lifts 1px), pressed, focus, disabled, busy (label replaced by a progress label, button disabled). One primary action per screen section |
| Text button | `.text-button` (+ `.muted`, `.danger`) | Inline link-like action | Hover underlines; used for low-emphasis actions such as "Forget this Room" |
| Icon button | `.icon-button` (+ `.danger`); `src/ui/Icon.tsx` | Square 44px target with a 16–20px icon | Needs an `aria-label`; hover tints the border |
| Chip | `.chip`, `.chip-row`, `.ai-chip`; `src/ui/chips.css` | Choice chip, number chip | One look everywhere. `.active` or `aria-pressed` for the selected chip, `.is-selected` for picks in the game; 44px on touch screens |
| Check row | `src/ui/CheckRow.tsx`, `src/ui/check-row.css` | Plain row (lists of settings, hairline separated) or `card` row | Native checkbox with a 22px custom box, label and optional hint; the whole row is the target. Use it for every yes/no setting |
| Info tip | `src/ui/InfoTip.tsx` (`InfoTip`, `LabelWithTip`), `src/ui/info-tip.css`; `CheckRow` takes `tip` | The "i" next to a setting | Explains an option on hover, keyboard focus and tap (tap again, Escape or a tap elsewhere closes it); the bubble is a portal clamped to the window, with a 44px touch target. Put a setting's longer explanation here, not in a line under it |
| Radio cards | `src/ui/RadioCards.tsx`, `src/ui/radio-cards.css` | Big either-or choices with icon and hint | `role=radiogroup`, arrow keys move the selection; used for the game mode |
| Select | `src/ui/Select.tsx`, `src/ui/forms.css` | Listbox with portal menu (never a native `<select>`) | Closed, open (`aria-expanded`), option hover/active, selected (check), disabled option, danger option; keyboard: arrows, Home/End, type-ahead, Escape |
| Action menu | `src/ui/ActionMenu.tsx` ("⋯") | Trigger + menu of actions | Open/closed, danger item; used for secondary actions in cards and headers |
| Form field | `.field-label`, `.field-caption`, `.field-hint`; `src/ui/forms.css` | Text, textarea, number, slider (`--accent`) | Default, focus, filled, invalid (danger border and message), disabled, read-only. Label always visible above the control |
| Language toggle | `src/components/LanguageToggle.tsx` | EN / PL segmented control | `aria-pressed` marks the active language |
| Team selector | `src/components/TeamSelector.tsx` | Dropdown with colour swatch | Closed, open, selected (check), disabled when teams are auto-assigned |

### Answer tiles

`src/components/AnswerOption.tsx`, `src/styles/answer-option.css`. One component for Host, phone, practice and the editor preview.

- Anatomy: coloured tile (`--option-a…d`), badge with shape and letter, answer text, optional mark.
- States: default, **selected** (ink ring, slight scale), **dim** (desaturated, others after a choice), **correct** (ink outline plus check mark), **wrong** (desaturated plus cross mark), pressed (drops 3px), disabled after time is up.
- Layouts: two columns on Host and tablets, one column of full-width tiles on phones; an odd last tile spans the row; true/false uses two tall tiles.

### Display and feedback

| Component | Code | States and rules |
|---|---|---|
| Card | `.quiz-card`, `.join-card`, `.setup-quiz-card`, `.quiz-stats-card` | Static, interactive (hover lifts, whole card is a button), selected; 16px radius, `--elev-2` resting and `--elev-3` hovered |
| Status pill | `.secure-pill[data-status]` | `connected` (jade), `connecting` (persimmon), `disconnected` / `error` (danger); text plus dot, never colour alone |
| Connection banner | `PlayerConnectionBanner`, `SavedRoomBanner` | Reconnecting, lost, saved Room available (resume or forget) |
| Countdown ring | `src/components/CountdownRing.tsx` | Running, `urgent` (last seconds, persimmon), finished; digits use `tabular-nums` |
| Podium | `src/components/Podium.tsx`, `Confetti.tsx` | Places 1–3 with medals, empty place, team and solo variants; confetti is off under reduced motion |
| Player row / avatar | `.avatar`, `.avatar-1…4` | Connected, waiting, disconnected, kicked; waiting approval shows approve and reject actions |
| Toast | `src/ui/notify` (`ToastViewport`) | Tones info, success, warning, error; auto-dismiss, with action, grouped counter (`.toast-count`), closable; sits on `--z-toast` |
| Confirm dialog | `src/ui/notify/ConfirmDialog.tsx` | Neutral and destructive (focus starts on the safe button); focus trapped, Escape and backdrop cancel; sits on `--z-dialog` |
| Quiz artwork | `QuizArtworkIcon`, `.quiz-art` | Colour and icon chosen by the author; text on it stays at 4.5:1 |

### Screens

Reference mock-ups for every Host and Player screen, light and dark, live in the sibling folders of this file (`host_lobby_qr_join_light`, `player_answering_dark`, …). Each Host and Player screen in `src/screens/` must work in both themes, at 390px phone width and at 1280px Host width, in EN and PL; `tests/visual` guards this with screenshots, axe and overflow checks.

### Adding a component

1. Put its styles in a new CSS file next to the component, imported from `src/main.tsx`; do not append to `styles.css`.
2. Use only tokens; add a token to `tokens.css` first if one is missing.
3. Implement the states above and run `npm test` (token checks) and `npm run test:visual`.
4. Add the component to the tables on this page.
