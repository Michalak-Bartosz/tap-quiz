# Connection problems

TapQuiz has no game server: phones connect to the Host's browser directly (see [Connectivity and TURN](concepts/connectivity.md)). Almost every failed join comes down to one of four causes. Find the message you see below.

```mermaid
flowchart TD
    A[Join fails] --> B{Message?}
    B -->|You seem to be offline| C[Fix the phone's internet, it retries by itself]
    B -->|Could not reach the signaling relays| D[Switch network or turn off VPN]
    B -->|No Host answered| E[Is the Room still open on the Host?]
    B -->|Host found, connection blocked| F[Use Wi-Fi, or the Host adds a TURN relay]
```

## What the messages mean

| Message | Cause | What to try |
| --- | --- | --- |
| “You seem to be offline” | The phone has no internet. | Turn Wi-Fi or mobile data on. TapQuiz resumes as soon as the network is back. |
| “Could not reach the signaling relays” | The public relays that introduce the devices are blocked or down (school or company filter, VPN, ad blocker, flaky signal). | Switch between Wi-Fi and mobile data, turn off the VPN or a DNS-filtering app, reload the page. |
| “No Host answered in this Room” | The relays work but the Host is not in the Room: closed, reloading, or the link is old. | Ask the Host to check that the Room is open and to share the link again. A Host that is reloading is found again within seconds. |
| “A direct connection is blocked” | The Host was found but the network (often mobile data, a guest Wi-Fi or a VPN) blocks direct WebRTC. | Join the same Wi-Fi as the Host, or turn off the VPN. A Host who runs the app with a TURN relay fixes this for everyone. |

## For Players

- Reconnecting is automatic: after a short break TapQuiz retries by itself, quickly at first and then every few seconds, and again the moment the phone is back online or the page is visible. Your score is kept.
- If you see **Retry connection**, tap it to try right away.
- Keep the screen on and the tab open. Phones that lock the screen drop the connection and recover when unlocked.
- Do not open the invitation link in an in-app browser that blocks WebRTC (some chat apps). Open it in Chrome or Safari.

## For Hosts

- Use a normal Wi-Fi or wired connection for the Host and keep the tab in the foreground.
- If the Host's own connection fails, press **Retry hosting**. The Room, its code and the game state are kept, and Players return on their own.
- Public relays can be slow at busy times. Players on a bad network may need up to half a minute to join.
- For a venue where many phones fail, set up a TURN relay: see [Connectivity and TURN](concepts/connectivity.md).

- A YouTube clip that does not get past the first minute: YouTube does this to some browsers. TapQuiz tries again by itself (this can take up to a minute before it gives up) and then offers **Play a part from the first minute**. To avoid it, use another browser, turn off a VPN, or pick a fragment that ends before 1:00.

## Weak networks

TapQuiz is built for shaky venue Wi-Fi: a late answer is accepted within a small grace window based on the measured delay, and a Player whose connection dropped keeps their answer and score. If phones keep dropping, ask people to move closer to the access point and keep the Room under about 40 Players.
