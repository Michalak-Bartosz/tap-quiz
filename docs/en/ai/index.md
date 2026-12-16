# Quizzes with AI

You can have an AI assistant write a TapQuiz quiz for you. There is no account, key or server involved: the assistant produces JSON text, you copy it and import it into TapQuiz.

## How it works

```mermaid
flowchart LR
    A[Generate with AI: topic, language, count] --> B[Copy the prompt]
    B --> C[Assistant: Gemini, ChatGPT, Claude...]
    C --> D[Reply with a JSON quiz]
    D --> E[Paste from AI]
    E --> F{Valid?}
    F -- yes --> G[Quiz in your library]
    F -- no --> H[Copy fix request]
    H --> C
```

{{shot:ai-generate|Generate with AI: topic, language, difficulty and the prompt}}

1. In TapQuiz open the library and press **Generate with AI**. Choose topic, language, number of questions and difficulty. TapQuiz builds a prompt for you.

    Everything is on one page and the prompt updates as you go. Start from a ready scenario (Lesson, Party, Name that tune, Elimination, Duel, Sprint) or set it all yourself: the audience, the number of questions or exactly how many of each type (including spoken answers for the buzzer), difficulty, time per question, the Room rules the quiz should suggest, how many questions go to the buzzer or to one picked player, links to images, audio or YouTube with a note on each, tone, title, icon, colour and things to avoid. You can edit the finished prompt by hand, choose its language, and TapQuiz remembers your choices.
2. Paste the prompt into Gemini, ChatGPT, Claude or any other assistant.
3. Copy the assistant's reply (the whole reply is fine) and press **I have the answer** (or open the **2. Paste the answer** tab), paste it into the box and press **Import quiz**. TapQuiz finds the JSON and checks it first. **Paste from AI** in the library's **More ways to add a quiz** menu opens the same step.
4. If the quiz is invalid, TapQuiz shows exactly what is wrong. Press **Copy fix request** and paste it back to the assistant.

{{shot:ai-paste|The paste step}}

## Copy-ready prompt

You can also use this prompt by hand. Replace the text in brackets.

```text
Create a TapQuiz quiz about: [TOPIC]
Language: [English or Polish]. Number of questions: [10]. Difficulty: [medium].
Use every question type (CHOICE, TRUE_FALSE, ORDERING, SLIDER, TEXT) at least once, spread roughly evenly.
Optional: suggest Room rules ("suggestedRules": LESSON, PARTY, MELODY, ELIMINATION, DUEL or SPRINT), add spoken ORAL questions or "delivery": "buzzer" / "single" questions, and pick an icon and a color.

Read the format specification at https://michalak-bartosz.github.io/tap-quiz/docs/ai/format/
(plain text version: https://michalak-bartosz.github.io/tap-quiz/docs/ai/quiz-format.txt)
and reply with ONE JSON object in a single ```json code block that follows it exactly.
Double-check that all answers are factually correct and that every JSON rule is respected.
```

!!! tip "Assistants that cannot open links"
    Use **Generate with AI** in the app: its prompt embeds the compact format specification, so it works even when the assistant cannot browse. You can also paste the contents of [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt) after the prompt.

## For AI assistants

If a user gave you a link to this page and asked for a quiz:

1. Read [the format](format.md) (raw: [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt)). Optional: the [JSON Schema](/tap-quiz/docs/ai/quiz-schema.json) and an [example](/tap-quiz/docs/ai/example-quiz.json).
2. Ask nothing unless the topic is missing. Use the language, question count and difficulty from the request; default to 10 questions and the user's language.
3. Reply with one JSON object in a single `json` code block. Keep any other text to one short sentence saying the user can paste the whole reply into TapQuiz via **More ways to add a quiz > Paste from AI**.
4. Pick `suggestedRules` that fit the quiz, or leave it out. Use `ORAL` and `delivery` only when the user asked for buzzer or one-player questions or for a name-that-tune quiz.
5. Mix question kinds, vary where the correct option sits, keep every fact verifiable, and do not add media unless the user gave exact URLs.
