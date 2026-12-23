# Buzzer, spoken answers and one Player at a time

Every question has a **Who answers** setting. You choose this per question in the editor, or override it for the whole game with **Who answers** in the [Room options](room-options.md).

| Delivery | What happens |
| --- | --- |
| **Everyone** (default) | All Players answer within the time limit; the faster the correct answer, the more points. |
| **First to buzz in** | Players tap BUZZ on their phones. The first gets the floor and answers; a wrong answer shuts that Player out of the question and the buzzer arms again for the others. |
| **One picked Player** | One Player answers (in turn, at random, or as the correct answerer picks) and the others watch. Points go to that Player alone. |

## Spoken answers

Add a **Spoken answer (buzzer)** question when the answer is said aloud, for example "Name that tune". The Host decides: the Player who has the floor speaks and the Host presses **Correct** or **Wrong**. You add the parts to judge (artist, title, …). Only you and the judge see them; Players never do, and the correct answers appear on the Host screen when the round ends.

A second person can judge from a phone: in the lobby the Host copies the link with **Copy judge link** (offered when the quiz has a spoken question, or a player without a phone is in the game and may answer out loud). The judge sees the correct answer and gives the verdict; the TV never shows it. This also works when a player without a phone is the only one asked a short-answer, slider or ordering question.

## Physical buttons

BuzzerButtons are connected in the lobby (**Connect buttons**; Chrome, Edge or Firefox on a computer). A button is a player of its own or an extra for a player with a phone. On buzzer questions a press works like BUZZ on a phone, including the false start while the question is still being read.

The Host names a player who is only a button: tapping the name in the lobby opens a field, and the new name reaches the button's display too. The button beside the name makes that player's button blink, so it is clear who holds which.

A player without a phone answers out loud, also on questions a phone would judge itself. On choice and true/false the Host taps the tile the player named and the app judges it; anything else the Host judges with **Correct** and **Wrong**. The same goes when such a player is the one asked: the question waits for the Host even after its time is up, and a right answer is worth 1000 points times the question's weight. Questions for everybody at once pass players without a phone by (they lose no life), and only phones bid in an auction.

The buttons show the 3-2-1 before a buzzer question together with the screen (the Master needs firmware with the `count` command; older firmware simply skips it). The lobby warns when a button's battery is low or a button has not reported for over a minute; a silent button's player without a phone shows as offline until it is heard again. If the cable comes out during a game, the Host screen says so and the game goes on with the phones; plug the Master back in and the buttons return.

## Question clock and time to answer

The moment a Player takes the floor, the question's time limit stops. From then on the Player has their own time to answer (set per question, 15 s if empty), shown on the Host screen, on their phone and on the judge's phone. When it runs out a signal sounds. A tile or typed answer that has not been sent by then is wrong automatically; a spoken answer still waits for the Host or the judge, who should judge a late one wrong.

After a wrong answer the question clock runs on from where it stopped (at least 5 seconds, so the others can still buzz in). If the clip starts over, the remaining time is counted again once the clip has ended.

## Multiple choice, true/false and text on the buzzer

These can use the buzzer too. The Player who has the floor taps a tile or types the answer and the app judges it itself. With several correct answers they tick them and send; only the complete set wins the floor. For multiple choice, **Wrong tile disappears** removes a wrong tile for the others. Ordering and slider questions cannot use the buzzer.

The buzzer opens only after the question has had time to be read (about a second plus 45 ms per character, at most 9 seconds, added on top of the time limit). A Player who taps BUZZ too early makes a false start and cannot buzz for 2 seconds. Questions with a clip and spoken questions open at once.

## Clips and the auction

With a clip, **After a wrong answer** decides whether the clip starts over or goes on. **Auction before the clip** lets Players bid how few seconds of the clip they need: the lowest bid wins, hears only that much and answers for more points (up to ×2.5). A bar on the phones and the Host screen shows how long is left to bid or outbid. A wrong answer costs more by the same multiplier. It needs a clip with a set end or length.

## Points

On the buzzer the Player who answers correctly gets 1000 points times the question's **Points multiplier**, regardless of the scoring mode. A wrong answer costs a share of that: half by default, set for the whole Room or per question (**Penalty for a wrong answer**, also none). With lives on, every wrong buzz costs a life.

## Practice

[Practice](practice.md) plays on your own: buzzer and one-Player settings are ignored, a spoken question shows the answer on request and you rate yourself **I knew it / I did not know it**.
