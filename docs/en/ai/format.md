# Quiz JSON format

A quiz is one JSON object. TapQuiz also accepts an array of such objects when importing a file. The compact plain-text version of this page is [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt); the machine-readable version is [`quiz-schema.json`](/tap-quiz/docs/ai/quiz-schema.json).

## Quiz

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string | Required, 1-70 characters. |
| `description` | string | Optional, up to 180 characters. |
| `language` | `"en"` or `"pl"` | Language of the title, questions and answers. |
| `suggestedRules` | text | Optional: `LESSON PARTY MELODY ELIMINATION DUEL SPRINT`. The room rules the quiz suggests when a Host sets it up; the Host can change them. |
| `icon` | string | Optional, one of the icon ids below. |
| `color` | string | Optional: `teal green sky blue indigo violet plum rose crimson coral amber slate`. |
| `translations` | object | Optional, see [Translations](#translations). |
| `questions` | array | Required, at least one question. |

Icons: `sparkle trophy star bolt heart flag target bulb crown rocket gift question book globe atom flask calculator pencil cap chat code music film gamepad palette camera mic dice koala beaver leaf paw fish flower tree sun moon mountain drop fire ball bike coffee pizza pin compass landmark clock shield key`.

## Question

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Required, unique in the quiz, for example `q1`. |
| `kind` | string | `CHOICE` (default), `MULTI`, `TRUE_FALSE`, `ORDERING`, `SLIDER`, `TEXT`, `ORAL`. |
| `text` | string | Required, 3-300 characters. |
| `options` | string[] | Answers, 1-150 characters each; rules depend on `kind`. |
| `correctOptionIndex` | integer | Zero-based index of the correct option. Must be `0` for `MULTI`, `ORDERING`, `SLIDER`, `TEXT`, `ORAL`. |
| `correctOptionIndexes` | integer[] | `MULTI` only: the zero-based indexes of every correct option (at least 2). |
| `timeLimit` | integer | Seconds, 5-120. Default 20. |
| `pointsWeight` | number | Greater than 0. Default 1. Use 0.5 for easy, 2-3 for hard questions. |

### Kinds

- **`CHOICE`**: 2-4 `options`; `options[correctOptionIndex]` is correct. Vary the position of the correct answer.
- **`MULTI`**: 2-4 `options` with at least two correct ones listed in `correctOptionIndexes`; `correctOptionIndex` is `0`. Players pick all of them: some of them and nothing else earns a share of the points, one wrong pick earns nothing.
- **`TRUE_FALSE`**: exactly 2 `options`, for example `["True", "False"]`; `correctOptionIndex` is `0` or `1`.
- **`ORDERING`**: 2-4 `options` written in the **correct order**. Players see them shuffled. `correctOptionIndex` is `0`.
- **`SLIDER`**: `options` is `[]`, `correctOptionIndex` is `0`, and a `slider` object is required:
  `{ "min": 0, "max": 100, "step": 5, "correct": 70, "tolerance": 5 }`. `correct` must lie on the grid `min + k * step`, there may be at most 1000 steps, `tolerance` is 0 or more (0 means exact). Optional `closeRange` (larger than `tolerance`, at most `max - min`) gives points for closeness: a miss still earns points that fall evenly to zero at that distance from `correct`.
- **`TEXT`**: `options` is `[]`, `correctOptionIndex` is `0`, and `acceptedAnswers` lists 1-10 accepted strings (up to 60 characters each). Matching ignores case, accents and punctuation, so list synonyms and alternative names, not spelling variants.
- **`ORAL`**: a spoken answer, for example "name that tune". `options` is `[]`, `correctOptionIndex` is `0`, `delivery` must be `"buzzer"` (the first player to press the buzzer answers aloud and the Host judges). Optional `parts` (up to 6) hold what the Host judges: `{ "id": "p1", "label": "Artist", "value": "Queen" }`. Optional `buzzer`: `{ "answerSec": 15, "afterWrong": "restart", "wrongPenalty": 0.25 }`. `CHOICE`, `MULTI`, `TRUE_FALSE` and `TEXT` may also use `"delivery": "buzzer"`: the player who buzzes in answers on their phone and the app judges it (`buzzer.bid: true` runs an auction before a clip that has `audioEndSec` or `audioDurationSec`: players bid how few seconds they need, the lowest bid wins, hears only that much and scores up to x2.5; `buzzer.dropWrongTile: true` removes a wrong `CHOICE` tile for the others). `ORDERING` and `SLIDER` cannot use the buzzer. `"delivery": "single"` (any kind except `ORAL`) lets one picked player answer while the others watch; optional `"single": { "pick": "rotate" | "random" | "host" }`, in turns by default.

### Optional media

Media works on every question kind. Use only links that really exist: ones the user supplied, or ones found by searching the web and copied exactly. Never invent a link or a video id. In the AI screen the prompt asks the assistant to find media itself (under "Pictures, films and music" you can limit it to your own links or to text only), and your own links go under "Links to attach".

| Field | Notes |
| --- | --- |
| `imageUrl` | HTTPS image link shown with the question. |
| `imageAlt` | Optional short description of the picture for screen readers (up to 200 characters). Say what is shown, not the answer. |
| `imageFocus` | Optional `{ "x": 0.5, "y": 0.5 }`: where the subject sits in the picture (0 to 1 from the top-left corner). Zoom keys and small cropped thumbnails aim there. |
| `imageZoom` | Optional number 1 to 6 (the editor offers 1.5 to 6 in steps of 0.5): the picture opens zoomed in on `imageFocus` (the middle if there is none). Omit it to show the whole picture. |
| `imageRevealZoomOut` | Optional. After the answer a zoomed-in picture zooms out to the whole frame; `false` keeps it zoomed in. |
| `autoCinema` | Optional. Whether the picture or film opens in cinema mode by itself (the whole Host screen, a clip while it plays, a still picture from the start). Omit it for the default: only films do, which means a video file or YouTube unless `youtubeMode` is `"audio"`. |
| `audioSourceType` | `"url"` (with `audioUrl`, a direct audio or video file) `"youtube"` (with `youtubeVideoId`, an 11-character id or a YouTube link) or `"soundcloud"` (with `audioUrl`, the link of one track; sound only). Inferred when missing. |
| `youtubeMode` | Only for `"youtube"`: `"both"` (picture and sound, default), `"audio"` (sound only, picture covered) or `"video"` (picture only, muted). Links from music.youtube.com work too. |
| `answerFromClipStart` | Optional `true` for "name that tune" questions: the answer clock starts with the clip, players can answer while it plays, and the faster the answer, the more points. The time limit is added on top of the clip length. Omit it to keep the classic behaviour (the clock starts when the clip ends). |
| `audioStartSec` | Where playback starts, 0 or more. |
| `audioEndSec` or `audioDurationSec` | Optional clip end (after the start) or clip length. Use one of them, never both. |

Uploaded and Base64 files cannot come from an assistant; TapQuiz drops them on import.

```json
{ "id": "q9", "kind": "CHOICE", "text": "Which film is this clip from?",
  "options": ["Sintel", "Big Buck Bunny"], "correctOptionIndex": 1,
  "audioSourceType": "youtube", "youtubeVideoId": "aqz-KE-bpKQ", "audioStartSec": 60, "audioDurationSec": 6 }
```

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
- `correctOptionIndex` outside the options, or non-zero for `MULTI`, `ORDERING`, `SLIDER`, `TEXT`.
- Options on a `SLIDER` or `TEXT` question.
- A slider `correct` value that is not on the `step` grid.
- Markdown formatting, comments or trailing commas inside the JSON.
