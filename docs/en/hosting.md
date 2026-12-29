# Hosting a game

The **Host** is the device that runs the game, usually a laptop connected to a TV or projector. It keeps the scores, judges the answers and shows the questions. Players only need a phone.

```mermaid
flowchart LR
    A[Pick a quiz] --> B[Set up a Room]
    B --> C[Create Room: QR code and link]
    C --> D[Players join the lobby]
    D --> E[Start game]
    E --> F[Question, then round summary]
    F -- more questions --> E2[Next question]
    E2 --> F
    F -- last question --> G[Podium, statistics, export]
```

## 1. Pick a quiz

Open TapQuiz on the Host device. The **library** lists the [demo quizzes](demo-quizzes.md) and your own quizzes. Select a card, then press **Set up a Room**.

{{shot:library|The quiz library with the Space quiz card}}

## 2. Set up the Room

{{shot:setup|Room setup: game mode, scoring mode and presets}}

- **How do you want to play?** ("Everyone for themselves" or "Team up"). With teams, choose the number of teams and whether Players are balanced automatically or pick a team when joining.
- **Scoring mode.** *Fixed* gives 1,000 points per correct answer; *Dynamic* gives more points for faster answers. See [Scoring](concepts/scoring.md).
- **Presets** and the **Advanced** panel with rules such as a Player limit, one time limit for every question, shuffling, nickname rules and manual approval. See [Room options](room-options.md).
- **Quiz language on the Host screen.** If the quiz has translations, choose the language of the Host screen and whether Players see their own language or the Host's.

## 3. Open the lobby

Press **Create Room**. The lobby shows a **QR code** and a link; Players join with either. Use **Copy link** (or **Share link** where your device offers it) to send the invitation to people who cannot scan.

{{shot:lobby|The lobby with a QR code and three Players}}

You can remove a Player with the button next to their name. Above the list you see what the next game will be: **Change quiz** and **Change rules** (teams, scoring and language too) work right here, and the Players stay connected. A Player limit and join approval you set for this Room stay, even when the new quiz brings its own rules. When everyone is in, press **Start game**.

## 4. Run the questions

Each question has a time limit. The Host screen shows the question, any media, a countdown ring and how many Players have answered. The round ends when the time is up or everybody has answered; you can also press **End question**.

{{shot:host-question|The Host screen during a question}}

After every round the Host sees the correct answer, how the Players answered and the leaderboard. Press **Next question** when you are ready.

{{shot:host-round|Round summary with the answer distribution}}

## Media clips and cinema mode

Questions with a video or audio clip get a compact control bar in the player: play/pause, a seek bar limited to the clip, time, volume, speed and (online videos) captions, plus **Replay clip** once the clip has finished. Keyboard shortcuts: **Space** play/pause, **R** replay, **M** mute, **←/→** seek 5 s. An online video stays covered while it loads, so its thumbnail and title give nothing away; if it has not started after a few seconds, the bare player appears so an ad can be skipped or playback started by hand. With the “Get ready” countdown on, the clip loads behind it, so it starts as soon as the question opens.

**Cinema mode** gives the media the whole screen and the answers wait. While a video plays it starts by itself; sound-only clips and pictures stay beside the answers unless the question's author ticked **Open in cinema mode** (a video can be unticked the same way). Switch with the button or the **F** key at any time; the choice applies to one question. Practice mode has the same controls.

Pictures work the same way: click or tap the picture (or press **F**) to fill the screen, **Esc** returns to the answers. Zoom with **Ctrl/⌘ + wheel** (a plain wheel in cinema mode), a pinch, or the **+** / **-** keys (a picture with a starting zoom opens close up, and **-** or **0** shows the whole picture; on the answer summary it stays on screen and zooms out to the whole frame by itself, unless the author unticked **Zoom out after the answer**, in Practice too); drag or use the arrow keys to move, **0** or the small reset button to start over. A picture that fails to load shows a notice with **Try again**, and the next question's picture is fetched in advance.

## 5. Podium, statistics and export

After the last question the **podium** shows the winners with the full standings. Below it you find the [quiz statistics and the results export](results.md). **Play again** takes the same Players back to the lobby with fresh scores, so nobody has to scan the code again; there you can also [pick another quiz or other rules](#3-open-the-lobby). It stays at the bottom of the screen together with **End**, which closes the Room.

{{shot:podium|The final podium}}

## Tips

- Keep the Host tab open and visible during the game. If the Host reloads, the Room can be resumed from the library banner (state is kept for 24 hours). A question that was open comes back paused with the time that was left: press **Resume** once the phones are back.
- A phone or tablet used as the Host screen suspends the page when you switch to another app, take a call or lock it. The open question pauses on the way out, so nobody loses time: press **Resume** when you are back.
- Connections are peer-to-peer (WebRTC). On very restrictive networks a TURN relay may be needed; see [Connectivity and TURN](concepts/connectivity.md).
- Sounds can be muted with the speaker button in the top bar. Light or dark theme and the interface language are in the same bar.
- Want to check a quiz before the lesson or party? Try [Practice mode](practice.md).
