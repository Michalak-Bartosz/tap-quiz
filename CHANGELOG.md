# Changelog

Release notes for each version are generated from merged pull requests when a `vX.Y.Z` tag is pushed and published on the [Releases page](https://github.com/Michalak-Bartosz/tap-quiz/releases). This file records the highlights.

## Unreleased

- On a phone a song with its artist is read whole on the answer tiles of a buzzer question before anyone buzzes in (on common phones it ended in "…"): a board with long answers sets them a step smaller and gives the words more of the tile.
- On a phone the editor's **Player phone** preview keeps its answers inside their tiles (long ones lay over each other, and a phone held sideways showed them a letter per line), and the **Host screen** preview on an upright phone shows one answer under another instead of breaking words in two narrow columns.

- On the Host screen the answers in the bars of a result are read whole: they take another line wherever the screen has height for it (a television showed "…" above empty space), and on a low screen they are set a little smaller instead of cut. Ten or more Players stay above the bottom button under a clip on a 720p screen.
- In the editor the **Player phone** preview shows the buzzer button of a buzzer or spoken question again (it was blank), a number slider starts in the middle like on a real phone, and the short-answer hint is no longer cut off.
- In the AI helper every type under **Per question type** starts with a time limit (three lists stood empty).

- On the Host screen on a 720p screen or a small laptop, a buzzer question (or one asked of a single Player) with two-line answers keeps who has the floor above the bottom button, and the result of a question that takes two lines no longer runs under the buttons in a team game or with several correct answers. In projector mode on 600 px high windows a question with a clip keeps eight names above the bottom button.
- On the Host screen an open question that takes two lines, or has such answers, no longer scrolls on a 720p screen or a television (it did from two Players on, and cut the second row of names behind the bottom buttons), and on a laptop a result shows a label of up to three short lines whole. In **Practice** on a 360x640 phone **Next question** is whole after a missed answer with long texts.
- On a phone with its browser bars a buzzer question with several correct answers keeps the whole buzzer on screen, and after buzzing in all four tiles are on screen under a question of three lines.
- In projector mode on a small laptop or 720p window a result beside a picture no longer breaks the names of two to four Players into single letters, and on a 1024x600 window without projector mode the fourth Player is no longer behind the bottom buttons.
- On a phone with its browser bars the fourth of several correct answers is no longer partly hidden under **Send answer** when the question takes three lines.
- In the browser window of a 720p projector or small laptop (about 600 px high) the lobby shows all six Players again (it showed one and a half rows above empty space), and in projector mode on 1024x600 the judge's link button stays inside its panel.
- In **Practice** on a phone with its browser bars a music quiz shows all four answers under the clip, and several correct answers with a picture or a recording stay above **Send answer**.
- In **Practice** on a phone with its browser bars a question with a picture shows all four answers without scrolling, the Polish way out is one word (**Zakończ**) so an ordering keeps its buttons on screen, and after a miss in a laptop's window **Next question** is no longer cut off.
- In the editor **Replace file** no longer carries the old recording's Start and End over to a different file, as dropping a file or pasting a link already did not. The same file picked again keeps them.
- On a phone with its browser bars the fourth item of an ordering question is no longer hidden under the two bottom buttons.
- In **Practice** on a phone the fourth of several correct answers is no longer hidden under **Send answer**, and both buttons of an ordering question stay on screen.
- With projector mode on, a team lobby of a quiz with spoken answers fits a laptop window (the judge's link takes one row).
- On a 720p projector with the browser bars a team result beside a picture and a result of two Players stand above the bottom buttons, and the right answer beside a picture is no longer cut to "C · Władysław…" on a laptop.
- In the AI helper on a laptop **Copy prompt** and **Use in the editor** no longer start below the edge of the window, and a checked reply shows what was found in it next to the button that uses it, on a phone too.
- In the editor a clip's fragment is set on a line as long as the recording: drag its two handles, or the fragment itself. It takes the place of the Start here and End here buttons and the Length field, and on a phone the save bar no longer lets the form show through. An upright video is no longer taller than the screen, and a start past the end of the recording is pointed out.
- **Join a game** can scan the Host's QR code with the camera, on devices that have one. Pasting the link works as before. On a phone held sideways the camera picture takes the height of the screen.
- In the browser window of a small laptop (1366x768, about 650 px high) a result with two Players no longer hides the second one under the bottom buttons.
- In a browser window on a laptop (about 650px high: a 1366x768 or 1280x720 screen with its tabs and bars) the lobby, a result, an ordering or slider question with hearts and a 720p projector's long questions no longer scroll, and the final podium stands above **Play again** instead of under it.
- On a phone held sideways the name field on the Join screen is no longer hidden under **Join Room** (it was, with the new **Scan QR code** button).
- A long lobby list, for example with hardware buttons, no longer adds empty space to scroll into; a queue of Players waiting at a team lobby leaves it on the screen; ordinary names are read whole in the bars of a result beside a picture.
- On a 1024x600 window an open question and a result with few Players no longer scroll (they did from five Players on), neither does a team result beside a picture with four to six teams; a 960x700 window (half of a wide monitor) holds the lobby and a result, seven or more names fit 720p with hearts, and names beside a big picture no longer break in the middle of a word on a laptop or projector.
- With texts near the editor's limits the right order in a result takes one item to a row, so it stays above the bottom buttons on a television, and an open question fits a 720p screen.
- Questions added with AI to a quiz without a title no longer name it "untitled": the assistant is asked for a title, and its translation comes with it.
- On the Host screen short answers in a result and long nicknames beside a picture are read whole, long answers beside a picture or a clip and thirteen names under a short question no longer push anything off the screen, and the zoom badge of a very tall picture is not cut.
- On a 1024x600 window a team lobby no longer scrolls, also with a Player waiting for approval; a panel of who has the floor and a long right order stay above the bottom buttons.
- Pasting a quiz from an AI no longer rejects spoken-answer parts that have a weight, such as a quiz copied from the built-in buzzer round.
- A question's result with a big Room and hearts no longer scrolls on a 720p or 1024x768 screen, and pictures on the Host are no longer tiny there or on a 1024x600 screen while free space is left unused.
- A question with a picture and a sound shows both on a phone and in a narrow window: the picture no longer shrinks to a thumbnail (or disappears above an uploaded sound), and the sound strip stays readable. The page scrolls there instead.
- A Room that has reached its player limit says so in the lobby only; during the game the note pushed a question with a picture below the fold.
- **Practice** with a picture no longer scrolls into an empty page under a question with several correct answers, and a long ordering fits a 1024x768 screen.
- A question's result fits the Host screen in the cases where answers slid behind the bottom buttons: a picture with longer texts and six or more Players, a picture in a team game, long nicknames, a big Room, and projector type on a 720p or 1024x768 screen. The big picture layout now takes answers of up to 30 characters and up to twelve Players.
- With teams and connected buttons the lobby no longer scrolls on a 720p screen, a cut rules summary ends with "…", and a phone held sideways buzzes in and picks its tile without scrolling.
- The Host screen fits 720p and televisions again with a clip or a picture on: a YouTube or film question no longer hides the last answer and the names under the bottom bar (with long names too), a long or mid-length question beside a picture no longer makes the page scroll, a result fits a 1024x600 window, and a picture with a video no longer shrinks to thumbnails in a small window.
- On an iPhone the slider could ignore a dragging finger right after a new question opened. A new screen is now scrolled to its top only when the screen before was scrolled far enough to hide something.
- Pictures and films are much bigger on a wide screen. On an open question with short answers their column is as wide as the screen's height allows; on the result the picture takes the left side (beside a short ranking) or stands under the question and the correct answer (beside a longer one); Practice gives it two thirds of the width.
- A question's result with a picture fits the Host screen with up to five Players: the picture stands above the ranking, so long answers no longer hide behind the bottom buttons.
- On the Host screen the "Everyone has answered" note takes the answered counter's place in the bottom bar. Under a picture it slid behind that bar and made a 720p screen scroll.
- A question's result fits a 720p screen with three Players too (two under a long question): the ranking stands beside the answer.
- When four to six share a podium place, a phone shows them three to a row instead of on top of each other.
- On a phone a new screen now starts at its top. It used to keep the scroll of the screen before, so a Practice question opened with its number and clock already scrolled away, and a result opened halfway down.
- In a team lobby, or one with a judge link, the roster takes the height left on the screen before it cuts anybody off.
- **Fix in quiz editor** in the lobby now leads back to the lobby, with the corrected quiz: **Save & use in Room** or **Back to the Room**. Before, the editor ended in the library, the fix never reached the open Room, and **Resume Room** left the phones on a connection that no longer played.
- **Close Room** on a saved Room, after the Host screen was reloaded, now tells the phones: they show **Game over** instead of looking for the Host for good.
- On a 4K screen a control reached with **Tab** no longer stops behind the pinned **Create Room**, **Start practice** or other bottom button.
- After leaving a closed Room, pressing Back in the library no longer brings the old invitation back to the address, so **Join a game** asks for a new link instead of offering the Room that is gone.
- The Join screen's decoration no longer covers its heading; on a short screen the sound strip beside a picture shows its note and wave whole.
- A clip cut by YouTube before it began now starts by itself in the next session after the Host has pressed for it (autoplay is off after a reload). On a 720p screen a picture with a sound-only clip no longer pushes the last answer and the names behind the bottom bar.
- When YouTube cuts a clip past the first minute, the Host is told after the first cut and can play a part from the first minute at once, while other sessions are still being tried.
- A Wikimedia link pasted into the editor without internet now gets the copy that plays once the connection is back, or when the quiz is next opened in the editor. SoundCloud on a slow connection is given longer to load, so it no longer fails again and again.
- A film from a Wikimedia file page in an AI answer now plays: the editor takes the copy Wikimedia offers for playing instead of the original file, which some browsers cannot show. Offline, the **Listen and trim** button of a YouTube clip no longer covers the text above it.
- The Player limit and join approval you set now also stay on the **Room setup** screen, when the quiz brings its own rules or you pick a ready-made set. An AI answer with a link to a Jamendo track or a Wikimedia file page plays it, like the same link in the editor, and a linked `.mov`, `.m4v` or `.ogv` film is shown instead of only heard.
- SoundCloud on Android: a clip that starts later in a track no longer lets a moment of the track’s beginning be heard first. In the editor, a clip that cannot be played for lack of internet says so, instead of blaming the link, and loads once you are back online.
- The coloured bar of a message or a question (red before something is deleted) shows again. **Change rules** in the lobby fits a narrow phone, and Tab stays in a question asked over that dialog. A pasted AI answer has its SoundCloud links checked too, the key of a private track is kept, and a link SoundCloud does not answer about is no longer called a wrong link.

- **Another game without scanning again**: the lobby has **Change quiz** and **Change rules** (also teams, scoring and language), and the connected phones stay in the Room. **Play again** and **End** stay pinned to the bottom of the podium instead of hiding under the standings. A quiz that brings its own rules leaves the Room’s Player limit and join approval as you set them.
- Full Rooms fit the Host screen better: with many long names and lives, the hearts stand beside the names, a team lobby no longer scrolls into empty space, and the buttons of **Change rules** stay on screen.

- Music and video clips start almost at once: the Host screen loads the clip behind the 3-2-1, and a YouTube clip buffers its beginning without sound, so it plays the moment the question opens.
- YouTube clips past the first minute: when YouTube sends a browser only the first minute of a video (seen since December 2026), the clip now starts again by itself in a session without cookies and goes on from where it stopped. If that fails too, the Host can play a part of the same length from the first minute.
- **Generate with AI**: the check of the links in a pasted answer no longer starts over when something else changes in the app, for example a quiz saved in another tab. An answer with typographic quotes and a comment right after a text is imported.
- Editor: the question list names every type in full also in Polish on a narrow column, a long points multiplier no longer spills off the picture, and **Several correct** questions have a coloured picture. A choice list opened near the foot of a touch screen no longer covers its button or runs off the screen, and a long explanation stays on screen with large text. A hand-written quiz file whose question ids are words such as `__proto__` no longer crashes the library on import.
- A phone that has lost the Host no longer offers what it cannot send: the reactions on the final podium are hidden and the team picker in the lobby is greyed out until the connection is back.
- Large text on a phone: every screen keeps its words whole. Spacing no longer grows with the letters, so answer tiles, the correct answer, names in the lobby and on the scoreboard, the editor’s question list and the buzzer stay readable, and buttons over a clip no longer cover each other. A long list of judged answers in **Fix the result** is no longer squeezed to nothing, and very long answers in Practice stay inside their tiles.
- The results file (JSON) lists the teams that played, like the podium and the statistics: a team nobody joined is no longer in it.

- Games with lives and teams: **Balance teams** or **Shuffle teams** into a team nobody was in no longer leaves its members with different numbers of lives. The judge’s phone offers no verdict while the “get ready” countdown runs, and the podium picture keeps a quiz title that mentions results in its file name.
- Practice: a clip answered from its start that is cut between seconds no longer puts a fraction such as “42.599999999999994s” on the clock; the time limit is rounded up to whole seconds.

- Pasting an AI answer with a question that cannot be imported: the report about its links now counts questions as the answer does, and one **Copy fix request** button asks for both the broken question and the working links. A YouTube link the answer gives as a plain recording is read as a YouTube clip.

- **Generate with AI** now asks the assistant to find pictures, videos and song clips itself (turn on its web search), with rules for good clips (a recognisable fragment, never quoted lyrics) and for a polished quiz. You can also limit it to your own links or to text only. A pasted reply has its links checked: the videos found are named, and links that do not work can be sent back to the assistant for new ones.
- Ordering items that read the same (the digits of 1991) can be picked in either order: a correct answer no longer counts as wrong because of which of the two was tapped first. A clip question added as **Audio / video question** answers from the start of the clip, like a clip added to any other question.

- **Share podium image** saves the picture to a file when the browser refuses to open its share sheet, instead of only showing an error.

- On a very slow network a phone that has already reached the Host waits longer for its own connection to open, instead of giving up with “No Host answered in this Room”.

- With manual approval, a request still waiting when the game starts (in a Room closed after its start) or when the last question is scored is refused right away: the phone says the game has started instead of waiting for a Host who could no longer let it in.

- The **TapQuiz** logo now asks before leaving unsaved work: in the editor it behaves like **Back to library**, and in a Practice run like the Back button. A template put into a saved quiz that was emptied saves over that quiz without reporting a change in another tab.

- Editor: saving a quiz that was saved meanwhile, for example in another tab, asks whether to overwrite it or keep a copy instead of silently replacing it. A picture link saved from the keyboard is copied into the quiz, **Ctrl+A** and **Ctrl+C** work in the link field, and **Alt+↓** on the quiz details opens the first question. The question list follows the question picked above it, keeps its text readable on a tablet, and the question counter stays on one line on the narrowest phones.

- A clip question answered from the start of the clip keeps everybody's answer time when the Host reloads and the clip plays again, and an answer still on its way at that moment is sent once the clip runs, not refused as too late. Practice now also warns about a typed answer that is not sent before the time runs out.
- In the editor the arrows above a question now open the previous and the next question instead of moving it, and two quick taps count as two. The order is changed in the question list, where every question has its own up and down arrows.

- Cinema mode no longer covers a picture question: the picture starts under the bar with the question (Host) or the top line (Practice), and the switch back to the answers keeps clear of it.

- A phone whose clock is set wrong now shows the buzzer shut, open and locked after a false start at the same moments as everybody else, and a phone that only watches a question says when the Host has paused it.

- A question with a picture and a clip fits the Host and Practice screens: the two share the height. After a mouse click **Space** pauses the clip again, and a clip that failed to load can be tried again.

- A Player who keeps tapping **BUZZ** on a small phone gets through: the button shifting with the message above it no longer makes the following taps count as a double tap.

- A double click or double tap now counts once everywhere, not only between screens: it no longer removes two Players from the lobby or turns away two who wait for approval, and a held **Enter** presses a button once. Tiles ticked but never sent are not carried into the next game by a phone that was offline in between.

- The second press of a double click or double tap no longer lands on the next screen, and a Player still tapping **BUZZ** no longer answers by accident. An answer lost on a dead link is sent when the Host resumes. The physical button lights whoever won the question, also after corrections. A held number key no longer flips a tick, **P** does nothing behind a dialog, and a nomination is dropped when both Players end up in one team.

- A phone reloaded on the result of the last round follows the Host to the final podium again.
- Games with lives: somebody new who joins a game under way gets as many lives as the weakest Player still in it, instead of a full set.
- Once a game is decided it stays decided: a correction after the other side has left no longer reopens it, teams can no longer be changed, and a Player who left at the podium is not carried into **Play again**. The judge's phone says when the Room is closed, the Host's notices about another tab follow the chosen language, and a held **P** no longer flips the pause. With reduced motion turned on, the answers no longer jump for a moment when a picture arrives.
- Games with lives: leaving and joining again no longer brings a full set back. A Player (recognised by phone or name) has the lives they left with, and a team that everybody left keeps its own.
- Games with lives: a question keeps the way it was opened (one Player asked, or the buzzer) when somebody joins or is removed; a Player who joins an eliminated team only watches, and new Players are no longer seated in one; **Balance teams** leaves eliminated teams alone, and **Host picks** no longer offers Players without lives.
- A pause now gives back exactly the time that was left, also after a Player is removed or a clip ends during it. A phone says when an answer arrived too late.
- Editor: the fixed **True** / **False** answers are written in the quiz's language, not the app's, and follow a change of the quiz language. Duplicating a quiz keeps the room rules it suggests, a duplicated question still asks for its missing file, a quiz replaced by the AI helper keeps its place in the library, and questions it adds land in the quiz's own language when the reply has it.
- A 360px phone with a larger default font fits the screen. In Windows High Contrast the time and progress bars stay visible, and the countdown title and the language badges can be read.
- The shared podium picture of a game with lives now shows each entry's lives, which decide the places before points do.
- In a game with lives, removing a Player from the final podium no longer gives two Players with the same points a shared place on phones when their lives differ.
- Games with lives: somebody who joins while a question is open is no longer out before playing, and a Player moved to another team takes that team's lives, so a move cannot bring an eliminated team back. Somebody removed or moved to another Room no longer has their last answer sent for them, and after a typed answer the next question's countdown vibrates again.
- Windows High Contrast now shows which option is chosen: toggles, tabs, the correct answer in the editor, the game mode and the highlighted row of a list; rows pinned to the bottom of a phone no longer let the page show through. A phone browser with a larger default font no longer scrolls sideways.
- Editor: judged parts of a spoken answer keep their own translations after parts are removed and added again, and a type change no longer brings back the vanishing wrong tile where there are no tiles. A ZIP export says when a clip the quiz still waits for is not in it.
- After **Play again** (or in another Room) a phone's buzzer no longer looks already pressed on the same question number, and an answer the Host never received is not sent into the new game. A buzz, or the pick of the Player who has the floor, lost with a dead connection can be given again once the phone is back.
- A phone that opened the final podium now stays on it after a reload or a reconnect, instead of going back to the last round's result.
- A phone that was offline when the Host removed it now comes back to the join form instead of staying on a lobby that no longer exists. **Escape** and **Tab** work in a dialog again after a click on its text (or after the focused button disappeared). In a team game, correcting or cancelling a question after the Host screen was reloaded no longer counts that question's team points twice.
- Clips from online videos no longer flash their thumbnail, title or buttons while loading, starting, seeking or buffering: they stay covered until they play, the picture shows with only those places masked, and subtitles are off by default. A clip that does not start within a few seconds gets the bare player, so an ad can be skipped. Sound-only clips have a new cover.
- A new final podium: players stand on gold, silver and bronze steps, their scores count up, the winner gets turning light and confetti from both corners. Emoji reactions now also work on round results: phones show the row under the result and the emoji float over the Host screen.
- **Fix the result** now tries corrections out first: **Save changes**, **Undo changes** or **Leave without changes**. A typed answer the app accepted can be rejected too.
- Auctions show a draining bar with the seconds left to bid or outbid, on phones and the Host screen.
- Physical buttons: the Host can blink a player's button and rename a button-only player by tapping the name. During a game the Host's Player list no longer carries a remove icon on every name; tap a name for its menu.
- Teams are named by colour and animal (Red Foxes, Blue Sharks, …).
- Editor: a picture, recording or link can be dropped or pasted anywhere on the page, a linked picture is copied into the quiz where its site allows it, and a fragment of a clip is marked by listening to it (**Start here**, **End here**). YouTube links keep the moment they point at, and times can be typed as 1:30.
- Editor: the keyboard shortcuts button is no longer shown on touch screens.
- Phones: true-or-false tiles show a large mark and word; the BUZZ button is a round dome that keeps its size in every state; time limits (the question's and the answering time) drain smoothly and turn red in the last seconds; the clip in cinema mode on an upright phone keeps the question at the top and its buttons at the bottom; the editor's keyboard shortcuts are easier to read.
- Fixed by checking every screen: on a 720p TV the team lobby and a revealed picture fit without scrolling; dialogs are easier to read; long names no longer push the team lobby or the order rows off a small phone; an answer is no longer cut to "B · Czt…" on the Host's phone; a Player's initial is visible on the waiting screen; touch targets are at least 44px; screen readers get a heading on the countdown and names that match what is written on the buttons.
- Editor: each question with a picture or film can say whether it opens in cinema mode by itself (on by default for films only, so sound-only clips no longer take the whole screen), and a zoomed-in picture can stay zoomed after the answer instead of zooming out.
- A partly correct answer to a "Multiple answers" question is now marked with a neutral tick instead of the sliders icon, which read as a settings button.
- Exported results now show what was answered on buzzer questions; a Player asked alone sees that their answer was sent; the send button of a multiple-answer question is dimmed when there is nothing to send; switching the language on a phone mid-game now switches the questions too.
- Editor: translated answers now come back with their answers when you look at another question type and return (before, they were lost).
- Team games: teams that show the same score now share a place (before, three teams on 949 points could be ranked 1, 1, 3).
- Host lobby on a phone: the QR code and link come first, and **Start game** stays pinned to the bottom of the screen with the number of Players who joined.
- New question type "Multiple answers": several options are correct and Players tick all of them. Part of the correct ones earns part of the points; one wrong pick earns nothing.
- Team games: the correct order no longer breaks into single letters next to the ranking, the lobby's team buttons no longer sit on top of the teams, a phone held sideways shows the team picker beside the name, long wrong answers on a wide Host screen take more lines before being cut, and the narrowest phones keep the team's points and the podium place on one line.
- A duplicated phone tab no longer fights with the original for the same seat: the older tab says the game is open elsewhere and offers **Play in this tab**. A judge link pasted into the join field opens the judge's page instead of joining as a player, and after a round with more than eight Players the Host's ranking takes two columns, so it fits the screen.
- A phone or tablet used as the Host screen now pauses the open question when you leave the app or lock it (a call comes in), instead of letting the clock run while Players cannot answer.
- Found by playing on phones: the app follows the system's light or dark mode until you pick a theme; the "new version" offer waits until a game is over instead of covering "Leave Room".
- Editor and settings: a YouTube ID that never existed is now reported; files for a quiz's missing clips are matched by the names it asks for (not only `q1-`, `q2-`), and the ones left over are named; spoken-answer parts can be translated; asking one Player keeps "Answer from the start of the clip"; the arrows of an item to order keep the focus on the moved item and have their own labels; AI links without `https://` are left out of the prompt, and "Set per type" with no numbers says what will be asked. A browser with full storage no longer reports a draft or a picture as saved when it only lives in memory.
- A clip that cannot be loaded no longer holds the question: phones can answer and the clock runs. Seeking a paused clip leaves it paused, and seeking to its end finishes it instead of starting it over.
- A phone whose game was left a while ago is offered it from the library instead of rejoining by itself. When the browser refuses the clipboard, **Copy link** now leaves the room link selected.
- Joining: a connection attempt can now be given up (Back to library or the browser Back button); a team picked in a team game is no longer cleared when somebody else joins it; a refused name after a pasted link no longer asks for the link again; a Player waiting for approval keeps looking for a Host who reloads, and the reloaded Room no longer holds their name against them. Practice: the browser or Android Back button in a run asks before dropping it.
- Phones: names in the Host's ranking and the final standings are no longer broken letter by letter, the waiting BUZZ button keeps its size (verdict buttons too), answer words no longer split on 320px screens, and a phone used as the Host has a smaller buzzer panel and, held sideways, no headline.
- Host lobby: the judge's link moved under Start game (its explanation behind "i", with "Copied" feedback), so the lobby fits a TV screen again; long nicknames are shown whole.
- Editor and AI helper: the browser or Android Back button closes an open dialog instead of leaving the editor (on the offer to restore a draft it used to delete that draft); a pasted reply and a hand-edited prompt are kept when you switch tabs or close the helper; a found draft is offered before the helper opens; every quiz of a reply that holds several is used; typed counts replace the old number; two copies of one quiz get different titles.
- Game screens fit better: at 720p the Host's buzzer screen keeps the whole Player list in view, and after a round with four or more Players the ranking sits beside the answer. On phones "Send order" stays on screen and the round result needs less scrolling.
- Fixes: the post-game summary counts everybody who played (not just one when players are asked one at a time), a team is no longer shown as #1 while nobody has scored, a paused countdown says so on phones, the time of a spoken answer survives a Host reload, and the results CSV drops the language column when everybody played in one language.
- Physical buttons: when a Player takes the floor on a phone, the buttons now just close instead of all showing that time ran out.
- Physical buttons: they keep working after a Player is released or the roster is cleared on the Master, and after RESET or START on the Master during a question. They are reset when the Host reloads, disconnects them or closes the Room, and a press just before the buzzer opens counts like the same tap on a phone.
- A phone used as the Host screen no longer cuts off "Next question" after a round; the Host's points list shows full names and orders "Player 2" before "Player 10"; Practice says when a slider pays for being close; the pause note on the Host screen is shorter.
- After a slider question that pays for closeness, the Host screen shows near misses as their own "Close" bar, between "Correct" and "Wrong".
- Host's own points: in **Fix the result** the Host can add or take points from a Player, 100 at a time. They count for the ranking, the team and the target score, survive other corrections, and the results export lists them.
- The Host can take a call back ("Fix the result", beside "Next question"): count a rejected text answer as correct, turn a verdict on a spoken answer or a buzzer go around (the judge's phone can too), or cancel a whole question. The round is scored again and the phones get the corrected result. "Name that tune" is now documented with its real penalty of 50%.
- Slider questions can give points for being close: turn it on in the question and set from how far off there are none. A near miss earns a share of what a hit would, is not penalised, and the phone and Practice say "Close!". It still counts as a miss for lives and streaks.
- Quiz editor: the templates of a new quiz no longer disappear when the untouched question is switched to True / False. They do go away once you have typed an accepted answer or a spoken-answer part, or attached media, and AI "add questions" no longer drops such a question as empty.


- Team game rules: for each question a team now scores the average of the members who played it (before: the average of all its Players' totals), so a bigger team is no longer pushed down when questions go to one Player at a time or to the buzzer. Whoever answers correctly can pick only a Player of another team to be asked next.
- When the Host screen is reloaded (or the Room resumed or taken over) in the middle of a question, the question now comes back paused with the time that was left. The Host resumes it once the phones are back. The same holds for a bidding and for the time of whoever has the floor.

- Keyboard and Safari: Escape closes an open list or tip inside the AI helper without closing the helper, focus returns to the button that opened a dialog, the shortcut list keeps Tab inside, in Safari a field reached with Tab no longer stays under the editor's save bar, an imported quiz is shown even while a library search would hide it, and on an iPhone or iPad Host a linked clip is no longer reported as failed to load just because Safari waits for playback before buffering it.
- A judge phone that was cut off for a while now gets back over a slow network too: each new attempt has the full time to connect instead of being dropped after 3 seconds.

- "Close Room" pressed in a second tab now closes the Room in the tab that hosts it and tells the Players, instead of leaving it running and saved again.

- Reloads and lost networks: a phone that reloads while waiting for the Host to accept it (or while picking a team) goes on waiting instead of being dropped, and waiting can now be given up with the back button. A phone that reloads on the podium follows "Play again". Ending the Room from the podium keeps the podium on the phones and tells them the Room is closed. A judge's phone that loses the network keeps trying instead of calling its link invalid, and a second Host tab that cannot connect no longer takes the Room away from the first.

- Teams on screen: long nicknames stay inside their team's tile in the lobby, a team nobody joined is left out of the round standings, and the Host and phones show the team of whoever is asked, has the floor or can be picked. The judge's phone keeps the answering Player next to the verdict buttons, however long the answer is.

- The judge's phone now also shows the answer and takes the verdict when a Player without a phone is asked a short-answer, slider or ordering question alone. It also works on questions the Room's rules turn into buzzer questions, where it showed nothing before.
- Post-game statistics: the summary tiles stay in even rows, an answer nobody chose has an empty bar, the "most common wrong answer" line is left out when there was none, and ordering answers use arrows like the rest of the app. In the round ranking the points of the round stand apart from the lives. The Practice setup lost its double spacing. The Player lobby on a sideways phone centres its two columns, so the waiting dots no longer sit on the text.

- Teams may now differ in size: a Player can pick any team when joining, not only one that keeps them balanced. So a bigger team is not punished for it, a team on shared lives loses one only when more than half of those who played were wrong (on the buzzer one wrong answer still costs it), and with one Player asked at a time the teams take turns.
- Looks and comfort: a small Room's nicknames are shown whole during a question, a podium with one or two places no longer stretches them across the screen, on touch screens a label with an "i" tip no longer opens a gap above its field, and Practice writes the score's maximum as "of 4000 pts". Putting items in order on a phone no longer moves the list while you tap, and the editor's preview is centred on a phone.
- Removing the last Player who could still buzz in now ends the round instead of waiting for nobody. In the lobby, a Player with a button keeps a readable name. Long answers on the Host screen all use one size, so they fit a 720p TV together.
- Removing a Player in the middle of a question no longer leaves it waiting for them: the buzzer arms again if they had the floor, their winning bid is withdrawn, and if they were the one asked, the next Player answers with the whole time limit.
- With manual approval on, the people who ask to join during a game wait in one row in the Host's heading instead of pushing the answers off the TV, and a question of two lines fits a 1280x720 screen.

- Physical buttons: the lobby says which button is low on battery or stopped answering, the Host is told during a game when the Master's cable comes out, and the buttons count 3-2-1 with the screen (needs the newer Master firmware). Team tiles with button players keep the names readable.

- A Host on a phone no longer scrolls sideways: the range of a slider with long numbers follows the width of the screen, and in the round ranking a long name breaks instead of pushing the points off the screen.

- Game screens, checked with the longest texts the editor allows and on a phone held sideways: a long question and long answers stay on the Host screen together, a long answer no longer spills over the buzzer button on a phone, the buzz button and the team room's Join button are on screen sideways without scrolling, a slider's Send button too, and after a game that ended early the phone shows the right round number.
- Quiz editor keeps what you typed: a decimal comma ("1,5") no longer turns into 15 in a browser that is not set to Polish, looking at another question type and coming back keeps the answers, the correct one and who answers, and text in an ordering row can be selected with the mouse. "Undo" in a message ends with the next edit, so it can no longer put one quiz into another. A picture question opens with the picture card, a new answer row takes the focus, and fields reached with the keyboard stop above the save bar. Adding a question no longer shows a message: the new question is already on screen.

- Room setup with a Room still open shows only "Resume" and "Close" instead of settings that would not apply; after closing it, the rules the quiz suggests are selected. Library cards keep their links and menu in one row on tablets.

- Game flow, played through from the lobby to the podium: with one Player asked at a time everybody now gets the same number of questions (the turn used to follow the ranking), and the buzzer final of a "1 of 10" game ends as soon as one Player is left. Rankings and the podium show the lives that decide the order. After a buzzer question everyone sees the correct answer, and whoever did not buzz in no longer hears "wrong". The Host shows the items to order and the range of a slider; a Player who only watches sees who is answering; the judge's phone explains what it waits for. Joining, the lobby and ordering need no scrolling on a phone held sideways. Statistics count buzzer answers.
- A wrong answer on the buzzer now costs half of the question's points by default, and in a clip auction the cost grows with the bid's multiplier, so buzzing or bidding blindly no longer pays. The Room has its own setting for it and a question can override it. A team on shared lives loses at most one life per question, however many of its members were wrong.
- Practice: the page uses the width of a computer screen, points look the same as in a game, and a slider's correct answer names its tolerance.

- No more scrolling on two screens: a phone held sideways shows the round result in two columns (headline beside the answers and points), and a long question with a picture and four answers fits a 1280x720 or 1366x768 Host.
- Quiz editor: the "More question types" menu is no longer cut off by the sidebar, the starting-zoom slider keeps a usable width, every question type has a coloured thumbnail, and question types and "Who answers" stay in even rows at any window width. Switching the type no longer flags its empty answers, an unfinished part of a spoken answer is reported next to the answers, the buzzer hint matches how that type is answered, and a YouTube address pasted as a media link moves to the YouTube source. Library cards and Room setup get even spacing, and long choices in Room setup wrap instead of being cut. The "more" menu button uses a drawn icon, so it looks the same on every system.

- Buzzer questions: the question clock now stops while a Player has the floor, so buzzing first and thinking later no longer pays. The Host screen, the Player's phone and the judge's phone show the time to answer (when it runs out, a tile or typed answer is wrong automatically, while a spoken one still waits for the Host or judge), and after a wrong answer the clock runs on from where it stopped. A clip that is already over no longer starts playing again after a wrong answer when the question is set to go on from the pause.

- Room setup on a narrow window: the explanation no longer stays pinned over the settings when the screen has one column, both now sit in one centred column, and on a window too short to show the whole explanation it scrolls with the page.

- Physical buzzer buttons in the Host lobby (Chrome, Edge or Firefox on a computer): connect the Master over USB, add players by pressing a button, or assign a button to a player with a phone. In the game the buttons claim the floor on buzzer questions next to the phones, a press while the question is read is a false start, and a player with only a button answers out loud: the Host taps the tile they name, or judges a typed or slider answer. Not yet tested with real hardware.

- Design consistency, second pass: cinema mode on a 4K Host scales the question, timer and buttons like the rest of the screen; the judge's Correct and Wrong buttons stay on screen on a phone held sideways; the connection toast no longer shouts in capitals; in the round ranking a zero is muted and a penalty is red instead of green; after an auction the panel shows one headline instead of two.

- No more scrolling on two screens: a phone held sideways shows the round result in two columns (headline beside the answers and points), and a long question with a picture and four answers fits a 1280x720 or 1366x768 Host.

- Small controls share one corner radius (12 px), the team picker is the same dropdown with a team colour dot everywhere (join, Player lobby, Host), and a toast's action button sits before its close button on wide screens.

- Answer tiles no longer move while question media loads, plays or fails (Practice and Host): the row under a clip keeps its height, a failed clip leaves a frame of the same size, and a picture holds a 16:9 place until it arrives.

- Design consistency: headings without their own style use the display face (quiz statistics, editor sidebar and preview), the Quit practice and Leave Room buttons no longer take the mono face of the status line above them, and on screens 360 px wide or narrower the Host's answer distribution is one column, so answer texts are not cut off. The design system previews now match the current top bar, quiz card, player row, statistics, editor and clip controls, and have a new card for radio cards, chips and check rows.

- After a Host reload during a clip auction, the clip starts by itself once the bidding closes; a clip the reload cut off still waits for "Enable sound".

- Round results come alive: Players see how many places they moved, how many points they are from the next place (or their lead) and a streak of correct answers; the Host list shows movement and streaks, and the Player's own row is marked on the final podium. After the podium the Host can press **Play again** to return to the lobby with the same Players and clean scores.

- The Host lobby fits one 1080p or 4K TV screen again: the QR code on large screens is 18 rem instead of 20 rem, so the page no longer scrolls (the size-matrix test is green again; visual baselines refreshed for the demo quizzes and the new lobby).

- A phone whose Host stays away longer than the quick retries (for example a slow Host reload) keeps looking for it every 12 seconds while the tab is visible, instead of stopping at "Connection lost" until the Player taps Retry. The quiz title in the editor's translation mode no longer widens the page on a phone.

- Keyboard regression tests for the card menu, Select, game-mode radio cards, the editor's question types and focus hand-over between screens (the controls already worked; they are now guarded).

- One page grid: "Back to library" always starts on the top bar's left edge (Practice, Setup, Join, editor), the top bar follows the editor's width, library cards share one height per row with actions pinned to the bottom and an unchanged box when selected, the first-visit banner is slimmer, and the Room setup column explains what happens next (visual baselines refreshed).

- Stylesheets are one explicit cascade with no visual change: `src/styles/index.css` declares the layers (tokens, base, components, screens, overrides) and is the single import order; the `*-polish.css` and `ux-final.css` patch files are merged into the stylesheets of the components they adjusted (rules that never applied were dropped), most `!important` is gone, and every type size, corner radius, animation time and quiz artwork colour now comes from `tokens.css` (`styleTokens.test.ts` enforces it).

- CI is faster: the end-to-end suite runs in four parallel shards with 4 workers each (was one runner with 2 workers, about 11 minutes), the required `check` waits for the fast static gate plus all shards, the WebKit desktop and iPad cross-browser jobs are split in two, failing tests are retried once and reported as flaky, and the Pages deployment no longer repeats the tests that the pull request already passed. The set of tests is unchanged (344 end-to-end, 659 unit).

- All CSS lengths and media queries are now `rem` (about 1,100 values, the same layout at the default 16 px font): spacing, radii, sizes and breakpoints follow the browser font size. The only `px` left is the `--hairline` token for borders; a test rejects new `px` values.

- Join screen and spacing pass: the Join card is one left-aligned column (header block, room info with an accent edge, one gap between fields), scales up on TV and 4K like the other pages, and its styles live in `join.css`; every padding, margin and gap in the app now uses the `--space-*` tokens (new half steps 2, 14, 20 and 28 px, see the design system page) instead of literal pixel values.

- Motion and glass polish: library, Setup, AI, Practice and join pages fade their sections in once when they open (opacity only, never on live screens); toasts use the same glass as menus and dialogs with a denser tint; editor spacing uses the spacing tokens; cross-browser tests wait up to 10 s per assertion.

- Copy review (PL and EN): one term per thing (Polish "klip" for clips, "Oceniający" for the phone judge, "oryginał" instead of "wersja fabryczna", "Extra notes" instead of "Extra wishes"), "Everyone" everywhere, no gendered forms addressed to Players, shorter hints and error texts, first-person "Czekam/Łączę" replaced by "Czekamy/Łączenie"; nine unused texts removed.

- Polish: the person who rates spoken answers from a phone is now "Oceniający" (was "sędzia"); "Prowadzący" stays for the person at the Host.

- Copy and tips: every setting that needs explaining (Room rules, Setup, Practice, AI, editor) has an "i" with a short explanation on hover, focus and tap instead of grey text under it; import and editor messages for delivery, buzzer, answer parts and translations are now translated (they were English); Polish and English use "name" for what a Player types.

- Editor: "Who answers" is a three-way switch, time and points have their custom value next to the label, questions in the list show a buzzer or picked-player badge, and the quiz details page offers the suggested Room rules as chips with a summary of what they do plus an at-a-glance overview of the quiz. Fixed checkboxes in the buzzer settings that were stretched across the card. One shared "Back to library" link on the editor, AI, Setup, Practice and Join screens.

- AI quiz generation covers the whole app: the prompt can ask for spoken (buzzer) questions, a suggested set of Room rules, buzzer or picked-player questions, name-that-tune clips from YouTube, and an icon and colour; import repairs common slips in rules, delivery, buzzer settings and answer parts. New docs example for a name-that-tune quiz.

- Practice plays by the Room's rules where they make sense for one Player: Lesson, Sprint and Elimination presets, time per question, lives, a penalty for wrong answers and a goal score; the rules a quiz suggests are used, and the last ones are remembered.

- Design: one elevation scale (four shadow levels), glass on menus, dialogs and the editor save bar, one page-width scale, shared page spacing and hover/press elevation on buttons; Setup lines up with the top bar; the library, Setup and AI pages scale up on 4K screens like the Host.

- Design: one checkbox look, one chip style and radio cards for the game mode across the app; Room rules in Setup are grouped (Players, Questions, Points and lives).

- Touch devices: the picture zoom reset button and the media source tabs in the editor now have 44 px touch targets.

## 1.2.0 (2026-12-11)

This release also contains the changes of 1.0.3, 1.1.0 and 1.1.1, which were not listed separately.

- Resilience: blocked, disabled or full Web Storage (private mode, strict browser settings) no longer breaks the app; settings and sessions fall back to memory.
- Start screen: the app opens in the library; a Player who left a Room sees a "Back to the Room" card, and a link to a Room that no longer exists is handled quietly.
- Host display: projector mode (high contrast, calmer motion) and consistent animations; visible answer bars in the dark and projector themes; team results fit one TV screen; readable nicknames with a long player list; toasts no longer cover "Close Room"; scale and safe zone for TVs, 44 px touch targets, and phones in landscape.
- Fonts are sized in rem, so browser font settings are respected; Practice feedback fits without scrolling; the new-version toast is detected after every check and stays out of the way while a question is open.
- A custom 404 page for the deployed site; the editor shows the points multiplier with the language's decimal separator (x0,5 in Polish).
- Images: zoom and pan with a focus point, alt text, cinema mode, retry on error and preloading of the next image; YouTube clips can play picture and sound, sound only, or picture only, and the Practice timer pauses during a YouTube ad.
- Cross-browser CI: WebKit, Firefox, Android and TV profiles, and a real WebRTC test; a load test with 14 players.

- Podium and lobby: the final standings and the export buttons come first and the statistics are two collapsed sections; the team lobby shows one tile per team with its players (move or remove from the tile); no "Enable sound" button for a picture-only YouTube clip; toasts sit at the bottom on phones; screens show a quiet skeleton while they load, empty states look alike, and a failing picture store is reported once.
- Look: the Host question screen fills a TV with a big question and tall answer tiles; the round summary shows each answer's share as a bar in its colour; bigger lobby QR; the library hides its welcome banner after the first own quiz and puts "Set up a Room" on the selected card, with a colour cover on each card; sound and vibration share one menu on phones; the podium has stronger steps and its actions sit under the standings; Practice uses a 2x2 grid on wide screens; on the Player phone answers you did not pick fade to a neutral dark tile.
- Import: when several quizzes in one file cannot be imported, the message says how many more were skipped, not only the first problem.
- Library: deleting quizzes while a search was active could leave the list filtered with no search box to clear it; the filter now applies only while the search box is shown.
- Import and AI paste: problems with True / False, ordering, slider and short-answer questions are named precisely (for example "A True / False question needs exactly two answers") instead of the generic "Use between 2 and 4 answers".
- Editor: slider problems now say which field is wrong (correct value off the step, tolerance wider than the slider) instead of one generic range message.
- Library and Practice: a very long unbroken title or description (for example a pasted URL) no longer widens the page on a phone.
- Docs: keyboard shortcuts of the quiz studio; note about blank translations. A fuzz test feeds thousands of mangled quizzes through import, AI clean-up and validation to make sure none of them can crash the app.
- Library: the quiz marked "Up next" is remembered across reloads (it used to fall back to the first demo quiz).
- Editor: typing in a quiz with many embedded pictures is about four times faster (picture validation is remembered, the unsaved-changes check is computed once per edit).
- Editor: keyboard shortcuts no longer act behind an open dialog; a blank new quiz shows "New quiz" instead of a list of problems; answer tiles in the Host preview no longer break words.
- Library: importing a quiz whose title already exists numbers it ("Title (2)"), selects it and scrolls to it. AI builder: the question count can be typed digit by digit, and the tabs follow the arrow keys.
- After the first saved quiz the app quietly asks the browser for persistent storage (`navigator.storage.persist()`), so the library is not evicted under storage pressure. No banner; missing API or a refusal changes nothing.
- Host screens keep the display awake during a Room (Screen Wake Lock, silent, re-acquired when the tab returns); the button after the game is now simply "End" and clears the saved Host session.
- Host and Practice: bigger question media in a two-column layout, plus cinema mode (button or F key) that gives a playing clip the whole stage.
- Phones vibrate with the countdown ticks in the last five seconds (Player and Practice, when haptics are on).
- Player notices a silently dead Host connection and recovers; text drafts that were not sent trigger a warning shortly before time runs out (no auto-send).
- Questions end as soon as every connected Player has answered (Room rule, on by default); team standings are ranked by average points per Player.
- Editor drafts and the saved Host session keep their pictures in IndexedDB too (inline fallback when it is unavailable).
- The whole quiz library (with pictures) is stored in IndexedDB instead of localStorage, so it no longer runs into the ~5 MB limit. Older libraries migrate once and automatically; the old copy is removed only after the new one is read back and verified, and if IndexedDB is unavailable or the move fails the library stays in localStorage with a message.
- YouTube, audio and video clips: replay button, finished state, clip-only seek bar and time, volume, speed and captions for YouTube, shortcuts (Space, R, M, arrows), and masks that hide YouTube's title and logo overlays.
- AI quiz generation: the prompt describes and mixes all five question types with a ready example for each, optional image/audio/YouTube links, and import infers media sources.
- Documentation site no longer loads fonts from Google (self-hosted, shared with the app).

## 1.0.2

- Host and Player hardening: double-click guards, ordered transport messages, stale connection handling, Room id normalisation, auto-resume of a Player session after reload, nicknames without invisible characters, NaN-safe scoring.
- Practice mode: text answers accepted in every language like a live Room, no speed-bonus loss while the exit dialog is open.
- Editor, library and import/export fixes (media, AI import, drafts, crop dialog, library focus handling).
- Fonts bundled with the app and precached by the PWA; design tokens in a single CSS file; architecture documentation (PL + EN).
- Release automation: Prepare release workflow and publishing from the GitHub Releases UI.

## 1.0.1

- Fixed the Content-Security-Policy (no inline script), 404 on assets after a deploy, and the `mobile-web-app-capable` meta tag; Release workflow works for an already existing release.

## 1.0.0

- First tagged version: live Host/Player quizzes over WebRTC, quiz creator and editor with media, import/export (JSON and ZIP), team play and scoring options, practice mode, AI quiz generation, English and Polish UI, installable PWA, MkDocs documentation.
