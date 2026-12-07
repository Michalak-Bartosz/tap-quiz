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

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
