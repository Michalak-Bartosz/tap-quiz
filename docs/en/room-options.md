# Room options

The Room setup screen has the big choices (solo or teams, scoring mode, language) and an **Advanced** panel with rules for the Room. TapQuiz remembers your last settings for the next game. In an open Room, **Change rules** in the lobby shows the same choices, so you can change them between games without anyone joining again.

{{shot:setup-advanced|The Advanced panel in the Room setup}}

## Presets

| Preset | What it changes |
| --- | --- |
| **Lesson** | Filters offensive names, shuffles answers, hides the ranking between questions, locks joining after the start. |
| **Party** | Shuffles questions and answers, shows the ranking after every question, locks each answer after the first choice, lets latecomers join between questions. |
| **Name that tune** | The first to buzz in answers; a wrong answer costs 50% of the points; joining stays open. |
| **Elimination** | One Player at a time, 3 lives, the correct answerer picks the next Player, buzzer showdown from 3 Players (inspired by "1 of 10"). |
| **Duel** | Buzzer and 1 life; whoever gets it wrong is out, the last one standing wins. |
| **Sprint** | Everybody at once, 10 s per question, shuffled questions and answers, no ranking between questions. |

Practice uses the same panel with the rules that make sense for one Player (order, time, lives, penalty, target score) and shares the saved rules.

A one-sentence summary of the current rules is always shown under the presets. Pick a preset and then adjust single options; the label switches to **Custom**.

If you tune the rules yourself, **Save these rules** keeps them under a name next to the presets (on this device only; the little × deletes a saved set). The list holds 12 sets: before one more pushes out the oldest, you are asked. A quiz can also carry **Suggested room rules** (set under *Quiz details* in the editor): they are selected for you when you set up a Room with that quiz, and you can change them.

## Advanced

| Option | Effect |
| --- | --- |
| Player limit | 10 to 60 Players (about 40 recommended; see [Connectivity](concepts/connectivity.md)). Players beyond the limit see "Player limit reached". |
| Time per question | Use each question's own limit, or one limit for the whole quiz. |
| End the question when everyone has answered | On by default. Closes the question as soon as every connected Player has answered; disconnected Players are not waited for, and the timer still applies. |
| Lock joining after the game starts | Off lets latecomers join between questions. |
| Shuffle question order / answer order | Different order each game. Answer shuffling applies to Choice questions only. |
| Show ranking after each question | Turn off to keep suspense until the podium. |
| Require unique names | Players cannot take a name that is already used. |
| Filter offensive names | Blocks rude names at the join screen. |
| Approve each Player manually | New Players wait until you press **Accept** in the lobby (or **Decline**). |

!!! tip "Teaching a class"
    Use **Lesson**, switch on **Approve each Player manually** and show the QR code or link only to your class. See also [Security model](concepts/security.md).

## Who answers, and lives

In **Advanced** you decide how questions are answered and whether mistakes cost lives. These rules can be combined freely; a "1 of 10"-style knockout is just one combination.

- **Who answers**: *As each question says* (the default; the author chooses in the editor), *Everyone at once*, *One Player at a time* or *First to buzz in*. Spoken-answer questions always use the buzzer; ordering and slider questions cannot buzz, so under *First to buzz in* they go to one Player at a time.
- **Penalty for a wrong answer** (none by default): a share of the question's base points is taken away. Points never go below zero.
- **Penalty for a wrong answer on the buzzer** (half by default): the same for questions where Players buzz in, so guessing blindly does not pay. A question's own setting wins over this one.
- **Game ends at**: the last question (default) or as soon as somebody reaches 3000, 5000 or 10 000 points.
- **Lives per Player** (none by default, up to 5): a wrong or missing answer costs a life, a Player with no lives left watches, and the game ends as soon as one Player is left; the ranking is by lives, then by points. Somebody new who joins a game under way gets as many lives as the weakest Player still in it has; joining while a question is open costs nothing for not answering it. Leaving and joining again (also after the Host removed them) gives no lives back: the Player is recognised by their phone or their name and has what they had, and a team that everybody left keeps its lives.
- In a **team game** the lives belong to the team: a question costs it at most one life, and only when more than half of the members who played it were wrong or did not answer, so a bigger team is not out sooner. On the buzzer one wrong answer costs the life, because buzzing in is the team's own choice. The game ends when one team is left. With one Player at a time the teams take turns, whatever their sizes. For each question a team scores the average of the members who played it, and picking who is asked next is limited to Players of other teams. A Player moved to another team takes on that team's lives.
- **The correct answerer picks the next Player** (with one Player at a time): whoever answers correctly chooses on their phone who is asked next; if they do not, the turn simply moves on.
- **Buzzer showdown** (one Player at a time, with lives): when only a few Players are left (choose how many, or "Never"), the questions that can be judged automatically (choice, true/false, text) are fought out on the buzzer. A wrong answer costs a life, a correct one scores points, and not buzzing costs nothing.

For the classic "1 of 10" feel choose *One Player at a time*, 3 lives, the picking option on and the showdown from 3 Players.

## Teams

Choose **Team up**, then the number of teams and whether Players are balanced automatically or choose any team when they join; teams may differ in size. The podium shows both the individual and the team standings; a team's score is, question by question, the average of the members who played it. Teams that show the same score share a place.
