# Examples and JSON Schema

## Files

- [`example-quiz.json`](/tap-quiz/docs/ai/example-quiz.json): a complete quiz with every question kind and a Polish translation.
- [`example-music-quiz.json`](/tap-quiz/docs/ai/example-music-quiz.json): buzzer, spoken answers, picked-player questions, clips and suggested rules.
- [`quiz-schema.json`](/tap-quiz/docs/ai/quiz-schema.json): JSON Schema (draft 2020-12). TapQuiz does extra checks the schema cannot express (for example that a slider's correct value lies on its step grid), and shows precise errors when importing.
- [`quiz-format.txt`](/tap-quiz/docs/ai/quiz-format.txt): compact plain-text format description.

## Minimal quiz

```json
{
  "title": "Capitals",
  "language": "en",
  "questions": [
    {
      "id": "q1",
      "text": "What is the capital of Australia?",
      "options": ["Sydney", "Canberra", "Melbourne", "Perth"],
      "correctOptionIndex": 1
    }
  ]
}
```

## Full example

```json
{
  "title": "Solar System Basics",
  "description": "Six quick questions about our cosmic neighbourhood.",
  "language": "en",
  "icon": "rocket",
  "color": "indigo",
  "translations": {
    "pl": {
      "title": "Podstawy Układu Słonecznego",
      "description": "Sześć szybkich pytań o naszą kosmiczną okolicę.",
      "questions": {
        "q1": { "text": "Która planeta jest najbliżej Słońca?", "options": ["Merkury", "Wenus", "Mars", "Jowisz"] },
        "q6": { "text": "Które z nich są planetami?", "options": ["Mars", "Księżyc", "Wenus", "Słońce"] },
        "q2": { "text": "Księżyc jest planetą.", "options": ["Prawda", "Fałsz"] },
        "q3": { "text": "Ułóż planety od najbliższej Słońcu.", "options": ["Merkury", "Ziemia", "Jowisz", "Neptun"] },
        "q4": { "text": "Ile procent powierzchni Ziemi pokrywa woda?", "options": [] },
        "q5": { "text": "Jak nazywa się największa planeta Układu Słonecznego?", "options": [], "acceptedAnswers": ["Jowisz"] }
      }
    }
  },
  "questions": [
    {
      "id": "q1", "kind": "CHOICE", "text": "Which planet is closest to the Sun?",
      "options": ["Mercury", "Venus", "Mars", "Jupiter"], "correctOptionIndex": 0, "timeLimit": 15, "pointsWeight": 1
    },
    {
      "id": "q6", "kind": "MULTI", "text": "Which of these are planets?",
      "options": ["Mars", "The Moon", "Venus", "The Sun"], "correctOptionIndex": 0, "correctOptionIndexes": [0, 2], "timeLimit": 25, "pointsWeight": 1.5
    },
    {
      "id": "q2", "kind": "TRUE_FALSE", "text": "The Moon is a planet.",
      "options": ["True", "False"], "correctOptionIndex": 1, "timeLimit": 10, "pointsWeight": 0.5
    },
    {
      "id": "q3", "kind": "ORDERING", "text": "Put these planets in order, starting closest to the Sun.",
      "options": ["Mercury", "Earth", "Jupiter", "Neptune"], "correctOptionIndex": 0, "timeLimit": 40, "pointsWeight": 2
    },
    {
      "id": "q4", "kind": "SLIDER", "text": "What percentage of Earth's surface is covered by water?",
      "options": [], "correctOptionIndex": 0,
      "slider": { "min": 0, "max": 100, "step": 5, "correct": 70, "tolerance": 5 }, "timeLimit": 25, "pointsWeight": 1.5
    },
    {
      "id": "q5", "kind": "TEXT", "text": "What is the largest planet in the Solar System?",
      "options": [], "correctOptionIndex": 0, "acceptedAnswers": ["Jupiter"], "timeLimit": 30, "pointsWeight": 2
    }
  ]
}
```

## Name that tune example

A quiz for the **Name that tune** rules: spoken answers judged by the Host, a buzzer choice question with a clip, a question for one picked player and a question everybody answers. Raw file: [`example-music-quiz.json`](/tap-quiz/docs/ai/example-music-quiz.json).

```json
{
  "title": "Name That Tune",
  "description": "Buzz in first and name the song, the film or the answer.",
  "language": "en",
  "icon": "music",
  "color": "violet",
  "suggestedRules": "MELODY",
  "questions": [
    {
      "id": "q1", "kind": "ORAL", "text": "Which band performs this song?",
      "options": [], "correctOptionIndex": 0, "delivery": "buzzer",
      "parts": [
        { "id": "p1", "label": "Artist", "value": "Queen" },
        { "id": "p2", "label": "Title", "value": "Bohemian Rhapsody" }
      ],
      "buzzer": { "answerSec": 15, "afterWrong": "restart", "wrongPenalty": 0.25 },
      "audioSourceType": "youtube", "youtubeVideoId": "aqz-KE-bpKQ", "youtubeMode": "audio",
      "audioStartSec": 10, "audioDurationSec": 12, "answerFromClipStart": true, "timeLimit": 30, "pointsWeight": 2
    },
    {
      "id": "q2", "kind": "CHOICE", "text": "Which film is this clip from?",
      "options": ["Sintel", "Big Buck Bunny", "Tears of Steel", "Elephants Dream"], "correctOptionIndex": 1,
      "delivery": "buzzer", "buzzer": { "dropWrongTile": true, "wrongPenalty": 0.25 },
      "audioSourceType": "youtube", "youtubeVideoId": "aqz-KE-bpKQ", "audioStartSec": 60, "audioDurationSec": 6, "timeLimit": 20
    },
    {
      "id": "q3", "kind": "TEXT", "text": "What is the capital of Australia?",
      "options": [], "correctOptionIndex": 0, "acceptedAnswers": ["Canberra"],
      "delivery": "single", "single": { "pick": "rotate" }, "timeLimit": 20
    },
    {
      "id": "q4", "kind": "TRUE_FALSE", "text": "A piano has 88 keys.",
      "options": ["True", "False"], "correctOptionIndex": 0, "timeLimit": 10, "pointsWeight": 0.5
    }
  ]
}
```
