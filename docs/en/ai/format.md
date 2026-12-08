# Quiz JSON format

A quiz is one JSON object. TapQuiz also accepts an array of such objects when importing a file. The compact plain-text version of this page is [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt); the machine-readable version is [`quiz-schema.json`](/tap-quiz/docs/ai/quiz-schema.json).

## Quiz

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | Required, 1-70 characters. |
| `description` | string | Optional, up to 180 characters. |
| `language` | `"en"` or `"pl"` | Language of the title, questions and answers. |
| `icon` | string | Optional, one of the icon ids below. |
| `color` | string | Optional: `teal green sky blue indigo violet plum rose crimson coral amber slate`. |
| `translations` | object | Optional, see [Translations](#translations). |
| `questions` | array | Required, at least one question. |

Icons: `sparkle trophy star bolt heart flag target bulb crown rocket gift question book globe atom flask calculator pencil cap chat code music film gamepad palette camera mic dice koala beaver leaf paw fish flower tree sun moon mountain drop fire ball bike coffee pizza pin compass landmark clock shield key`.

## Question

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Required, unique in the quiz, for example `q1`. |
| `kind` | string | `CHOICE` (default), `TRUE_FALSE`, `ORDERING`, `SLIDER`, `TEXT`. |
| `text` | string | Required, 3-300 characters. |
| `options` | string[] | Answers, 1-150 characters each; rules depend on `kind`. |
| `correctOptionIndex` | integer | Zero-based index of the correct option. Must be `0` for `ORDERING`, `SLIDER`, `TEXT`. |
| `timeLimit` | integer | Seconds, 5-120. Default 20. |
| `pointsWeight` | number | Greater than 0. Default 1. Use 0.5 for easy, 2-3 for hard questions. |

### Kinds

- **`CHOICE`**: 2-4 `options`; `options[correctOptionIndex]` is correct. Vary the position of the correct answer.
- **`TRUE_FALSE`**: exactly 2 `options`, for example `["True", "False"]`; `correctOptionIndex` is `0` or `1`.
- **`ORDERING`**: 2-4 `options` written in the **correct order**. Players see them shuffled. `correctOptionIndex` is `0`.
- **`SLIDER`**: `options` is `[]`, `correctOptionIndex` is `0`, and a `slider` object is required:
  `{ "min": 0, "max": 100, "step": 5, "correct": 70, "tolerance": 5 }`. `correct` must lie on the grid `min + k * step`, there may be at most 1000 steps, `tolerance` is 0 or more (0 means exact).
- **`TEXT`**: `options` is `[]`, `correctOptionIndex` is `0`, and `acceptedAnswers` lists 1-10 accepted strings (up to 60 characters each). Matching ignores case, accents and punctuation, so list synonyms and alternative names, not spelling variants.

### Optional media

Leave media out unless the user supplied exact URLs. Supported fields: `imageUrl` (HTTPS URL), `audioSourceType` (`"url"` or `"youtube"`) with `audioUrl` or `youtubeVideoId`, and `audioStartSec` / `audioEndSec`.

## Translations

`translations` maps another language (`en` or `pl`, never the base `language`) to translated content:

```json
"translations": {
  "pl": {
    "title": "Tytuł",
    "description": "Opis",
    "questions": {
      "q1": { "text": "Pytanie?", "options": ["A", "B", "C", "D"] },
      "q5": { "text": "Pytanie tekstowe?", "options": [], "acceptedAnswers": ["odpowiedź"] }
    }
  }
}
```

Keys under `questions` are the original question ids. `options` must have the same number and order of entries as the original (`[]` for sliders and text questions).

## Common mistakes

- Missing or duplicate `id`.
- `correctOptionIndex` outside the options, or non-zero for `ORDERING`, `SLIDER`, `TEXT`.
- Options on a `SLIDER` or `TEXT` question.
- A slider `correct` value that is not on the `step` grid.
- Markdown formatting, comments or trailing commas inside the JSON.
