# Examples and JSON Schema

## Files

- [`example-quiz.json`](/tap-quiz/docs/ai/example-quiz.json): a complete quiz with every question kind and a Polish translation.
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
  "description": "Five quick questions about our cosmic neighbourhood.",
  "language": "en",
  "icon": "rocket",
  "color": "indigo",
  "translations": {
    "pl": {
      "title": "Podstawy Układu Słonecznego",
      "description": "Pięć szybkich pytań o naszą kosmiczną okolicę.",
      "questions": {
        "q1": { "text": "Która planeta jest najbliżej Słońca?", "options": ["Merkury", "Wenus", "Mars", "Jowisz"] },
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
