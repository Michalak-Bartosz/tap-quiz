# Import and export

## Export

On a quiz card:

- the **download arrow** saves a `.json` file (quiz content only);
- **Export ZIP** saves a package with a manifest and any uploaded audio/video files.

## Import

Press **Import quiz** and choose a `.json` or `.zip` file. A file may contain one quiz or an array of quizzes. Imported quizzes get a fresh id, so importing never overwrites an existing quiz. If a quiz with the same title is already in your library, the imported one gets a number, for example "Space (2)". The imported quiz is selected and the list scrolls to it. Files over 200 MB are refused. If a ZIP lacks a media file, the question shows a re-upload placeholder.

## Paste from AI

**Generate with AI** also has a paste box that accepts text copied from an AI chat: it finds the JSON even when it is wrapped in a Markdown code block or surrounded by explanations, and lists precise problems if the quiz is invalid.

{{shot:ai-paste|The Paste from AI box}}


See [Quizzes with AI](ai/index.md).

## Format

The JSON format is documented in [Quiz JSON format](ai/format.md).
