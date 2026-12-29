# Security model

TapQuiz is designed so that nothing about your game lives on a server.

## Data stays on devices

- Quizzes and uploaded media are stored in your browser (IndexedDB). There is no account and no upload.
- The active Host state is kept locally for up to 24 hours so a reload can resume the game. Players keep their session per tab.
- A Player's phone keeps a random identifier and sends it to the Host only, when joining: in a game with lives, leaving and coming back then gives no life back.
- Importing a quiz validates it against a strict schema before anything is stored.

## Encrypted Rooms

```mermaid
flowchart LR
    K[Host generates random Room key] --> L[Key is in the invitation link and QR code]
    L --> P[Players read the key from the link]
    P --> E[All messages: compress, then AES-GCM encrypt]
    E --> W[Relays and the network see only ciphertext]
```

- Every Room has a random secret key. It is part of the invitation (after `#`, so it is never sent to the web server) and is required to join; the short Room ID alone is not enough.
- Messages are compressed and encrypted with **AES-GCM**; the message type and sender are authenticated.
- Message sizes are capped, decompression is bounded, and every incoming message is validated against a schema before use.
- The Host decides everything: Players cannot award themselves points, see correct answers early or control the game. Correct answers and slider tolerances never leave the Host until a round ends.

## Page security

The production build ships a Content-Security-Policy. It allows `wss:` connections (public relays are arbitrary servers) and the YouTube and SoundCloud players, and nothing else beyond the app's own files (fonts are bundled, no external CDN).

## Reporting problems

Open an issue at [github.com/Michalak-Bartosz/tap-quiz](https://github.com/Michalak-Bartosz/tap-quiz/issues).
