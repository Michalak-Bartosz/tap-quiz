# Room options

The Room setup screen has the big choices (solo or teams, scoring mode, language) and an **Advanced** panel with rules for the Room. TapQuiz remembers your last settings for the next game.

{{shot:setup-advanced|The Advanced panel in the Room setup}}

## Presets

| Preset | What it changes |
| --- | --- |
| **Lesson** | Filters offensive nicknames, shuffles answers, hides the ranking between questions, locks joining after the start. |
| **Party** | Shuffles questions and answers, shows the ranking after every question, lets latecomers join between questions. |

Pick a preset and then adjust single options; the label switches to **Custom**.

## Advanced rules

| Option | Effect |
| --- | --- |
| Player limit | 10 to 60 Players (about 40 recommended; see [Connectivity](concepts/connectivity.md)). Players beyond the limit see "Player limit reached". |
| Time per question | Use each question's own limit, or one limit for the whole quiz. |
| End the question when everyone has answered | On by default. Closes the question as soon as every connected Player has answered; disconnected Players are not waited for, and the timer still applies. |
| Lock joining after the game starts | Off lets latecomers join between questions. |
| Shuffle question order / answer order | Different order each game. Answer shuffling applies to Choice questions only. |
| Show ranking after each question | Turn off to keep suspense until the podium. |
| Require unique nicknames | Players cannot take a name that is already used. |
| Filter offensive nicknames | Blocks rude names at the join screen. |
| Approve each Player manually | New Players wait until you press **Accept** in the lobby (or **Decline**). |

!!! tip "Teaching a class"
    Use **Lesson**, switch on **Approve each Player manually** and show the QR code or link only to your class. See also [Security model](concepts/security.md).

## Teams

Choose **Team up**, then the number of teams and whether Players are balanced automatically or choose a team when they join. The podium shows both the individual and the team standings; a team's score is the average points per Player.
