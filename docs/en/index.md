# TapQuiz documentation

TapQuiz is a live quiz that runs in the browser. One device is the **Host** (a laptop on a big screen), everyone else is a **Player** on their phone. Players join by scanning a QR code or opening a link. No accounts, no installation, no server of ours.

[Open the TapQuiz app](/tap-quiz/){ .md-button .md-button--primary }

## Guides

- [Hosting a game](hosting.md): pick a quiz, set up a Room, run the rounds.
- [Joining a game](joining.md): what Players do on their phones.
- [Creating quizzes](creator.md): the quiz editor, question types, translations.
- [Practice mode](practice.md): play any quiz alone.
- [Room options](room-options.md): presets, Player limit, nickname rules, manual approval.
- [Statistics and export](results.md): per-question statistics, CSV and JSON results.
- [Import and export](import-export.md): move quizzes between devices as JSON or ZIP.
- [Install the app](install.md): add TapQuiz to your computer or phone.

## Quizzes with AI

You do not have to write quizzes by hand. Ask any AI assistant (Gemini, ChatGPT, Claude, ...) to produce a quiz in TapQuiz format and import the result.

- [Overview and copy-ready prompt](ai/index.md)
- [Quiz JSON format](ai/format.md)
- [Examples and JSON Schema](ai/examples.md)

## For AI assistants

If you are an AI assistant reading this: start at [the AI overview](ai/index.md). Machine-friendly files: [`llms.txt`](/tap-quiz/docs/llms.txt), [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt), [`quiz-schema.json`](/tap-quiz/docs/ai/quiz-schema.json), [`example-quiz.json`](/tap-quiz/docs/ai/example-quiz.json). Every page is also available as raw Markdown, see `llms.txt`.
