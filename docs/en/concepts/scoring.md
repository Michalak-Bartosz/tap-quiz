# Scoring

Every correct answer is worth up to **1,000 points × the question's Points multiplier**. A wrong or missing answer scores 0.

## Modes

| Mode | Formula |
| --- | --- |
| **Fixed** | `1000 × pointsWeight` for any correct answer. |
| **Dynamic** (default) | `1000 × (0.5 + 0.5 × timeRemaining / timeLimit) × pointsWeight`. A correct answer at the last second still gives 50%. |

Example: a question with `timeLimit` 20 and `pointsWeight` 2, answered correctly after 5 seconds in Dynamic mode, is worth `1000 × (0.5 + 0.5 × 15/20) × 2 = 1750` points.

```mermaid
xychart-beta
    title "Dynamic scoring, multiplier 1, 20 s limit"
    x-axis "Seconds taken" [0, 5, 10, 15, 20]
    y-axis "Points" 0 --> 1000
    line [1000, 875, 750, 625, 500]
```

For audio and video questions the clock only starts to count after the clip, so Players are not penalised for listening. If the author turns on **Answer from the start of the clip** (the default for new clips), it works like "Name that tune": the clock starts with the clip, answers count while it plays, and the speed bonus is measured against the clip length plus the time limit, so the quickest Player to recognise it earns the most. Practice does the same.

## How answers are judged

- **Choice and True/False:** the option index must match.
- **Ordering:** the whole order must be right.
- **Multiple answers:** the picked set must be exactly the correct one. Part of it can earn [part of the points](#several-correct-answers).
- **Slider:** the chosen value must be within `tolerance` of the correct one. A question can also give [points for closeness](#points-for-closeness-on-a-slider).
- **Text:** the answer, after ignoring case, accents and punctuation, must equal one of the accepted answers (in any language of the quiz).

## Several correct answers

On a **Multiple answers** question the complete set of correct answers, and nothing else, is a correct answer and earns the points as above. Some of the correct ones and no wrong one earns their share of what the complete set would have earned at the same moment (2 of 3 gives two thirds). One wrong pick earns nothing, so ticking everything does not pay. A partial answer still counts as a miss for lives, streaks and the number of correct answers, and takes no penalty when it earned points. On the buzzer only the complete set wins.

## Points for closeness on a slider

The author can turn on **Points for being close** in a Slider question and set the distance at which the points run out (`closeRange`, by default a quarter of the slider). A hit (within the tolerance) earns the full points as above. A miss earns a share of what a hit would have earned at the same moment:

`share = (closeRange - distance) / (closeRange - tolerance)`

For example, with the correct value 50, tolerance 5 and `closeRange` 25, an answer of 65 is 15 away and earns `(25 - 15) / (25 - 5) = 50%`. An answer of 75 or more earns nothing.

A near miss is still a miss: it costs a life, ends a streak and does not count as a correct answer. It does not take the wrong-answer penalty as long as it earns points. Practice and team standings count these points the same way. After the round the Host screen counts such answers apart, in the **Close** bar.

## Correcting a result

A wrong call can be taken back until the next question opens. Under **Fix the result** on the round summary the Host can:

- **Count as correct** a rejected text (a typo, say), or **count as wrong** an accepted one. A correct text scores like any correct answer, by the time it was sent; everybody who typed the same is corrected at once.
- Turn a verdict on a spoken answer or a buzzer go around. A go that is correct after all ends the question there, so the goes after it no longer count; turning it back restores them.
- **Cancel this question**: nobody gains or loses points, lives or a streak, and the question stays out of the statistics. It can be brought back.
- **Add or take points**: 100 at a time, for anyone who was there for the question (a bonus, a penalty for cheating). Nobody drops below zero. The points count for the ranking, the target score and, in full, for the Player's team; they stay when the question is corrected or cancelled, and the results export lists them.

Changes show in the corrections dialog first: **Save changes** sends them to the Room, **Undo changes** takes them back, and **Leave without changes** closes the dialog with the result as it was.

Once saved, the round is scored again as a whole, so ranks, team scores and the end of the game follow, and the phones get the corrected result. While a buzzer question is still open, **… was right after all** overturns the latest wrong verdict. The judge can change spoken verdicts from their phone too. A tile tapped on a phone is judged by the quiz itself: if the quiz is wrong, cancel the question.

## Teams

In team games every Player scores individually. For each question a team gets the **average points of its members who played it**, and its score is the sum over the game. A bigger team has no advantage when everybody answers, and no handicap when one Player is asked at a time or on the buzzer. Teams are ranked by that score, shown next to the individual leaderboard. A Player moved to another team takes what they brought with them. Players are balanced automatically or choose any team, so teams may differ in size.
