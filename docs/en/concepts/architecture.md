# Architecture

This page is for contributors: how the code is organised and how a game moves between the Host and the Players. For the user-facing view see [Game flow](game-flow.md) and [Connectivity and TURN](connectivity.md).

## Two roles, one app

TapQuiz is a single React + TypeScript + Vite bundle. The role is chosen by the URL and by what the person does:

- **Host** (laptop or projector). Owns the Room. Runs the timer, judges answers, scores, keeps the only authoritative `RoomSnapshot` and persists it so a refresh can resume the game.
- **Player** (phone). A thin controller. It only holds the `PlayerRoomSnapshot` the Host sent last and the answer being typed or tapped.

There is no game server. The Host is the source of truth; Players never talk to each other.

```mermaid
flowchart LR
    subgraph Host["Host tab"]
        HUI[Host screens]
        HM[useHostRoom + hostMessages]
        HS[(RoomSnapshot)]
        HL[(localStorage: host session)]
        HUI --> HM --> HS
        HS -. persist, coalesced .-> HL
    end
    subgraph Player["Player tab"]
        PUI[Player screens]
        PM[usePlayerRoom + playerMessages]
        PS[(PlayerRoomSnapshot)]
        PSS[(sessionStorage: player session)]
        PUI --> PM --> PS
        PS -.-> PSS
    end
    HM <== "encrypted data channel (WebRTC via Trystero)" ==> PM
```

## Transport

- `src/net/p2p.ts` wraps Trystero. `RoomPeer` and `RoomConnection` hide the signalling details (Nostr relays, MQTT fallback, STUN/TURN). Players first meet the Host in a shared *reception* room and are then moved to a private room, so the topology is a star, not a mesh.
- `src/net/transport.ts` defines the wire protocol. Every message is a zod-validated `Envelope`; the payload is deflate-compressed (`fflate`) and encrypted with AES-GCM using the Room key from the invitation link. `createOrderedReceiver` drops stale or replayed messages; size limits (`MAX_ENVELOPE_PAYLOAD_CHARS`, `MAX_DECOMPRESSED_BYTES`) protect the Host from oversized input.
- `src/net/reconnect.ts` holds the pure retry/back-off rules for Players that lose the connection.
- Host heartbeat: the Host sends `PING`, Players answer with `PONG`; `PRESENCE_POLL_MS` / `PRESENCE_TIMEOUT_MS` (`src/app/constants.ts`) decide when a Player counts as disconnected.

## Room state

- `RoomSnapshot` (`src/domain.ts`) is the full Room: phase (`LOBBY`, `QUESTION_ACTIVE`, `ROUND_SUMMARY`, `FINAL_PODIUM`), quiz, players, teams, answers, options, timer.
- `src/game/roomSnapshots.ts` turns it into the other shapes, all pure functions: `toPlayerSnapshot` (what one Player may see; it never contains other Players' answers or correct answers before the round ends), `toPersistedHostState` / `roomSnapshotFromHostState` (what is saved and restored), counters and `removeRoomPlayer`.
- `src/game/scoring.ts` and the ranking helpers in `src/domain.ts` compute points, speed bonus, streaks, MVP and the podium.
- Updates are **coalesced** (`src/host/hostSync.ts`): a burst of answers causes one broadcast (about 120 ms), one UI update (80 ms) and one persist (500 ms) instead of work per message. Each Player is sent a new snapshot only if its serialised form changed.

## Message flow

```mermaid
sequenceDiagram
    participant P as Player
    participant H as Host
    P->>H: JOIN / RECONNECT (nickname, team or session token)
    H->>H: admitPlayer (limits, duplicate names, approval)
    H-->>P: JOIN_ACK (session token, snapshot) or failure with errorCode
    loop every change of the Room
        H-->>P: STATE (PlayerRoomSnapshot)
    end
    H-->>P: QUESTION_START (time limit, start time for clock offset)
    P->>H: SUBMIT_ANSWER
    H-->>P: TIME_UP, ROUND_SUMMARY (score, rank), then PODIUM_READY
```

Message handlers are pure-ish functions that receive a context object: `src/host/hostMessages.ts` (Host side), `src/player/playerMessages.ts` (Player side), `src/host/hostJoin.ts` (admission rules). The hooks `useHostRoom` and `usePlayerRoom` own the connections, timers and effects, and `useAppModel` combines them with `useQuizLibrary` (library, import, drafts) into one object for `App.tsx`. The state they share is split by domain in `src/app/state/` (settings, library, editor, navigation, room setup, Host, Player, media preload) and composed in `useAppState`; each controller declares the slice it uses as a `Pick<AppState, …>` type. `useQuizLibrary` wires `src/app/library/` (`useLibraryPersistence`, `useEditorSession`, `quizImport`, `quizExport`), and the pure steps of joining a Room (`resolveJoinInput`, `peerFailureAction`) live in `src/player/connect/` with unit tests.

## Source layout

| Path | Contents |
|---|---|
| `src/domain.ts` (barrel), `src/quiz/` (`quizSchema`, `questionTypes`, `translations`, `quizStats`, icons), `src/game/` (`roomSchema`, `scoring`) | Zod schemas, types and pure game logic (no React) |
| `src/game/roomSnapshots.ts`, `gameResults.ts`, `quizStats.ts`, `roomOptions.ts` | Room projections, results, statistics, Room options |
| `src/net/p2p.ts`, `transport.ts`, `reconnect.ts` | Networking and wire protocol |
| `src/media/`, `src/demo/` | Clip/image players and media helpers; built-in demo quizzes |
| `src/app/` | Application model: hooks, storage, message handlers, screen routing, constants |
| `src/screens/` | One component per screen (Host, Player, library, setup, editor, AI, practice) |
| `src/components/` | Reusable UI pieces such as `AnswerOption`, `Podium`, `CountdownRing` |
| `src/editor/`, `src/practice/`, `src/ai/` | Lazy-loaded feature areas, each with its own CSS |
| `src/ui/` | Primitives: `Select`, `ActionMenu`, `Icon`, notifications (toasts and confirm dialogs) |
| `src/i18n/` | EN and PL strings; `translate` and formatting helpers |
| `src/audio/` | WebAudio synthesised sounds (no audio files) |
| `src/styles/` | Global CSS: `tokens.css` (design tokens, see the design system) first, then fonts and feature files |
| `pwa/` | Service worker template and the Vite plugin that fills in the precache list |
| `tests/` | `e2e` (Playwright, mock transport), `visual` (screenshots and axe), `docs-screenshots` |

The editor, AI quiz and practice screens and the P2P library are separate chunks loaded on demand, so the first paint of the library stays light.

## Persistence

| Data | Where | Notes |
|---|---|---|
| Quiz library | IndexedDB (`tapquiz_library_v1`) | Validated with zod when read; migrated once from the older `localStorage` copy, which is removed only after verification; unreadable data is kept, never overwritten |
| Settings, Room options | `localStorage` (`tapquiz_*_v1` keys) | Validated with zod when read |
| Active Host session | `localStorage` | Valid for 24 hours, lets the Host resume after a refresh |
| Player session | `sessionStorage` | One per tab; allows reconnecting with the session token |
| Uploaded media | IndexedDB | Never sent to a server |

## Testing

- `npm test`: unit tests (Vitest) for domain, transport, snapshots and storage.
- `npm run test:e2e`: Playwright with a mock transport, so Host and Players run in one browser without a network.
- `npm run test:visual`: every screen and state at phone, desktop and TV sizes (layout and accessibility rules) and reference pictures of the key screens. Required on pull requests that change the look (see `tests/visual/README.md`).
