# Creating quizzes

Press **Create quiz** in the library to open the quiz studio. Everything is saved on your device (browser storage); nothing is uploaded.

The app quietly asks the browser to keep this storage persistent (so it is not cleared when the device runs low on space). Some browsers may ask for permission once; refusing is harmless, but exporting a backup now and then is still wise.

```mermaid
flowchart LR
    A[Create quiz] --> B[Title, icon, colour]
    B --> C[Add questions]
    C --> D[Optional: translation]
    D --> E[Save quiz]
    E --> F[Practice solo or set up a Room]
```

The studio has a question list on the left, the editor in the middle and a live preview on the right (switch between the Host screen and the Player phone). The editor warns about anything that would make a question unplayable, and your work is kept as a draft while you type. If the same quiz was saved meanwhile (in another tab, say), saving asks first: overwrite that version, keep yours as a copy, or go on editing.

{{shot:editor-choice|The quiz studio editing a Choice question}}

## Basics

Give the quiz a **Quiz title**, an optional **Short description**, a base **Quiz language**, and pick an icon and colour for its card. Under **Quiz details** you can also choose the **Suggested room rules** of the quiz (for example Name that tune or Elimination): the Host sees them selected in Setup and can change them. The page ends with an at-a-glance summary of the question types, media and buzzer questions.

## Questions

Add questions with the **Add question** button (more types are under **More question types**); reorder or duplicate them in the question list (on a phone, the **Questions** tab). The ← and → arrows above a question open the previous and the next one. Every question has a text, a **Time limit** (5-120 s) and a **Points multiplier** (a factor applied to the base points).

| Kind | Description |
| --- | --- |
| Choice | 2-4 answers, one correct. |
| Multiple answers | A multiple-choice question with **Several correct answers** ticked: 2-4 answers, at least two correct; Players pick all of them and send. Picking only some of the correct ones earns [part of the points](concepts/scoring.md#several-correct-answers), one wrong pick earns nothing. |
| True / False | Exactly two answers. |
| Ordering | 2-4 items; you enter them in the correct order and Players see them shuffled. |
| Slider | A numeric range, step, correct value and tolerance, with optional points for being close. |
| Text | Players type an answer; add every accepted spelling or synonym. |

=== "Ordering"

    Write the items in the **correct** order. Players get them shuffled.

    {{shot:editor-ordering|Editing an Ordering question}}

=== "Slider"

    Set the range and step, the correct value and how far off an answer may be and still count. **Points for being close** also rewards near misses, [the closer the more](concepts/scoring.md#points-for-closeness-on-a-slider).

    {{shot:editor-slider|Editing a Slider question}}

=== "Text"

    List every accepted answer. Matching ignores case, accents and punctuation.

    {{shot:editor-text|Editing a Text question}}

Optional media: an image (click it in the editor to mark where the subject is: zoom and small thumbnails aim there; set a starting zoom to open the picture close up on that point, with a preview of what the Host screen shows first, for "Which film is this frame from?" questions; add a short description for screen readers), and an audio or video clip with start and end times: an embedded file up to 2 MiB, an upload up to 10 MiB, or a link. Paste it into the one **Paste a link** field and the app tells what it is: YouTube and YouTube Music videos, SoundCloud and Jamendo tracks, file pages of Wikimedia Commons and Wikipedia, and direct links to files. A SoundCloud track plays sound only, with its player covered so that the title stays hidden; some commercial tracks play only a 30-second preview there, and an owner may forbid playing a track elsewhere. Links of other services (Spotify and the like) are refused with the reason. **Remove clip** takes the clip away. For an online video you choose the mode: picture and sound, sound only (the picture stays covered, on the Host screen and in Practice alike) or picture only (muted). A link from a music service defaults to sound only. The editor warns when the owner does not allow embedding the video. **Open in cinema mode** decides whether the picture or film fills the Host screen by itself (on by default for films only), and under a starting zoom **Zoom out after the answer** decides whether the summary shows the whole picture or keeps it framed.

**Adding media.** Drop or paste a picture, an audio or video file, or a link anywhere in the editor: it goes to the open question, and **Undo** takes it back. A linked picture is copied into the quiz when its site allows that; otherwise it stays a link, and the editor says so. On a phone, paste the link into **Paste a link**.

**Trimming a clip.** Under the player in the editor (for an online video press **Listen and trim** first) the whole recording is a line: drag its two handles to where the fragment starts and ends, or drag the middle to move it whole. **Play the fragment** plays just that part. The **Start** and **End** fields take seconds or `1:30`, an empty **End** plays to the end of the recording, and a link that points at a moment (`?t=43`) starts the fragment there.

## Translations

Add a second language to play the same quiz in English and Polish. Answers keep their order across languages, so scoring never changes. Players see their own language (or the Host's, depending on Room settings). The language bar shows how much of each translation is done. A language you added but left completely blank is not offered when you set up a Room; any blank field falls back to the original text.

{{shot:editor-translations|Translating a quiz into Polish with a live preview}}

## Keyboard shortcuts

Press **?** in the studio (or the keyboard button) to see them. Shortcuts pause while a dialog is open.

| Keys | Action |
| --- | --- |
| Ctrl+S | Save the quiz |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo (outside text fields; text fields use the browser's own undo) |
| Ctrl+Enter | Add a question |
| Ctrl+D | Duplicate the question |
| Alt+Delete | Delete the question |
| Alt+↑ / ↓ | Previous / next question |
| Alt+Shift+↑ / ↓ | Move the question up / down |

## Faster: let an AI write it

Use **Generate with AI** (in the library, or in the editor to rewrite the quiz or add questions) to build a prompt, paste it into an AI assistant and use the answer. See [Quizzes with AI](ai/index.md).

## Next steps

- Check the quiz alone with [Practice mode](practice.md).
- Move it to another device with [Import and export](import-export.md).
- Run it for a group: [Hosting a game](hosting.md).
