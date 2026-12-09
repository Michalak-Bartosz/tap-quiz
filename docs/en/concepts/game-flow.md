# Game flow

A game runs on the Host device, which is the single source of truth. Players send their answers; the Host judges them, keeps the scores and tells everyone what happens next.

## Room phases

```mermaid
stateDiagram-v2
    [*] --> LOBBY: Host creates Room
    LOBBY --> QUESTION_ACTIVE: Host starts game
    QUESTION_ACTIVE --> ROUND_SUMMARY: timer ends or every connected Player answered (Room rule)
    ROUND_SUMMARY --> QUESTION_ACTIVE: next question
    ROUND_SUMMARY --> FINAL_PODIUM: last question done
    FINAL_PODIUM --> [*]: Host closes the Room
```

## One round, step by step

```mermaid
sequenceDiagram
    autonumber
    participant H as Host (big screen)
    participant P as Player (phone)
    H->>P: Question (text, options, time limit)
    Note over H,P: Timer runs. Media plays on the Host.
    P->>H: Answer (can be changed until time is up)
    H->>H: Judge answers, score, rank
    H->>P: Round result (correct answer, points, rank)
    H->>H: Show summary, wait for the Host to continue
```

## What each side sees

| Moment | Host | Player |
| --- | --- | --- |
| Lobby | QR code, link, list of Players | "Keep your eyes on the big screen" |
| Question | Question, media, countdown ring, answers count | Answer tiles A-D (or slider / text / ordering) |
| Summary | Correct answer, answer distribution, leaderboard | Correct or not, points, speed bonus, rank |
| Podium | Top 3, MVP, statistics, results export | Final score and place |

## Joining and reconnecting

```mermaid
flowchart LR
    A[Scan QR or open link] --> B[Enter name, pick team]
    B --> C{Host answers?}
    C -- yes --> D[Lobby]
    C -- no --> E[Error with a retry button]
    D --> F[Game]
    F -- connection drops --> G[Automatic reconnect with a session token]
    G --> F
```

A Player is identified by a private session token, so a reload or a short disconnect returns them to the same place with the same score. If the Host is opened in a second tab, the newer tab can take over the Room (a warning is shown first).
