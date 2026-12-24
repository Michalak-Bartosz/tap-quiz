# Quizzes with AI

You can have an AI assistant write a TapQuiz quiz for you. There is no account, key or server involved: the assistant produces JSON text, you copy it and import it into TapQuiz.

## How it works

```mermaid
flowchart LR
    A[Editor: Generate with AI, topic, count] --> B[Copy the prompt]
    B --> C[Assistant: Gemini, ChatGPT, Claude...]
    C --> D[Reply with a JSON quiz]
    D --> E[Paste the answer]
    E --> F{Valid?}
    F -- yes --> G[Quiz or new questions in the editor]
    F -- no --> H[Copy fix request]
    H --> C
```

{{shot:ai-generate|Generate with AI: topic, language, difficulty and the prompt}}

1. In TapQuiz press **Generate with AI** in the library (it opens a new quiz in the editor) or, in the editor, the sparkle button at the top or **Generate with AI** under the question list. Choose what to write: **The whole quiz**, or **Add questions to this quiz** (from one question up; the assistant is told what the quiz already contains so it does not repeat it). Then choose topic, language, number of questions and difficulty. TapQuiz builds a prompt for you.

    Everything is on one page and the prompt updates as you go. Start from a ready scenario (Lesson, Party, Name that tune, Elimination, Duel, Sprint) or set it all yourself: the audience, the number of questions or exactly how many of each type (including spoken answers for the buzzer), difficulty, time per question, the Room rules the quiz should suggest, how many questions go to the buzzer or to one picked player, where pictures, videos and song clips come from (the assistant finds them itself, which is the default, or uses only your links, or the quiz is text only), your own links with a note on each, tone, title, icon, colour and things to avoid. You can edit the finished prompt by hand, choose its language, and TapQuiz remembers your choices.
2. Paste the prompt into Gemini, ChatGPT, Claude or any other assistant. When the assistant is to find pictures and music itself, turn on its web search first: without it, it cannot find links that work.
3. Copy the assistant's reply (the whole reply is fine) and press **I have the answer** (or open the **2. Paste the answer** tab), paste it into the box and press **Use in the editor** (or **Add to the quiz**). TapQuiz finds the JSON and checks it first. The result lands in the editor and nothing is saved until you save the quiz; **Undo** brings back what was there before. **Paste from AI** in the library's **More ways to add a quiz** menu opens a new quiz with the same step.
    TapQuiz also checks the links in the reply: for YouTube it shows the title of each video it found, so you can tell whether it is the song you meant, and it lists links that do not work with a **Copy request for new links** button.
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
5. Mix question kinds, vary where the correct option sits, keep every fact verifiable, and add media only with real links: ones the user gave, or ones you found by searching the web. Never invent a link; for a song quiz play clips rather than quoting lyrics.
