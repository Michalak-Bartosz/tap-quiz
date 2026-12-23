# Feature overview

<div class="grid cards" markdown>

- **Live quiz, no install.** One Host screen, up to 60 phones (about 40 recommended), join by QR code or link. [Hosting](hosting.md)
- **Five question types.** Choice, true/false, ordering, slider, text. [Creating quizzes](creator.md)
- **Bilingual quizzes.** English and Polish in one quiz. [Translations](#translations)
- **Fair scoring.** Fixed or dynamic points, a points multiplier per question. [Scoring](concepts/scoring.md)
- **Solo and teams.** Individual leaderboard plus team standing. [Game flow](concepts/game-flow.md)
- **Practice mode.** Play alone, offline, review mistakes. [Practice](practice.md)
- **AI quiz generation.** Prompt builder and forgiving import. [Quizzes with AI](ai/index.md)
- **Private by design.** Peer-to-peer, end-to-end encrypted. [Security](concepts/security.md)

</div>

## Host and Player

The **Host** controls the game from a big screen: lobby with QR code, countdown ring, answer counts, round summaries, podium. **Players** use their phones as controllers with large coloured tiles (each with its own shape so colour is never the only cue). See [Hosting](hosting.md) and [Joining](joining.md).

## Question types

Choice, Multiple answers, True/False, Ordering, Slider and Text, with an optional image, audio or video clip, uploaded or from a link. Details in [Creating quizzes](creator.md) and the [JSON format](ai/format.md).

## Translations

A quiz has a base language and optional translations (English, Polish). The Host chooses the language of the Host screen; each Player either sees their own language or follows the Host. Text answers are accepted in any of the quiz's languages.

## Statistics and results export

After a game the podium links to **quiz statistics**: per-question correctness rate, average answer time and the distribution of chosen answers, so you can see which questions were too easy or too hard. Results can be exported as **CSV** or **JSON**. See [Statistics and export](results.md).

## Sounds, effects and haptics

Synthesised sound effects (countdown, correct, wrong, podium), animations and confetti make rounds feel alive. The speaker button mutes sound; phones vibrate on key moments if haptics are on. Settings (language, light/dark theme, haptics) are remembered on each device. On a Host screen the monitor button turns on **projector mode**: larger text and a high-contrast palette for a TV or projector, independent of the light/dark theme and remembered per device. Animations are shortened or removed if the device asks for reduced motion.

## Light and dark mode

Both Host and Player screens support light and dark themes that follow the TapQuiz design system (Warm Alabaster and Deep Jade in light mode, Obsidian and Mint Jade in dark mode).

## Room options

Presets (Lesson, Party), a Player limit, one time limit for all questions, shuffling, nickname rules and manual approval. See [Room options](room-options.md) and, for the buzzer and spoken answers, [Buzzer and spoken answers](buzzer.md).

## Install

TapQuiz installs like an app on computers and phones and keeps the library, the studio and practice mode available offline. See [Install the app](install.md).

## Reliability

Players reconnect automatically, the Host can resume after a reload (24 hours), and a second Host tab can take over with a warning. See [Game flow](concepts/game-flow.md).
