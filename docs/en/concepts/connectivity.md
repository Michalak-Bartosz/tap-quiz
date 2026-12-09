# Connectivity and TURN

TapQuiz has no game server. Devices talk to each other directly (peer-to-peer, WebRTC). Public relays are only used briefly to introduce the devices to each other.

```mermaid
flowchart TB
    subgraph Host["Host (laptop)"]
        HA[TapQuiz app]
    end
    subgraph Player["Player (phone)"]
        PA[TapQuiz app]
    end
    R[("Public signalling relays<br/>Nostr, MQTT fallback")]
    S[("STUN server")]
    T[("Optional TURN relay")]
    HA -. "1. find each other (encrypted)" .-> R
    PA -. "1. find each other (encrypted)" .-> R
    HA -. "2. discover public address" .-> S
    PA -. "2. discover public address" .-> S
    HA <== "3. direct data channel (private room)" ==> PA
    HA -. "3b. if direct fails" .-> T
    T -.-> PA
```

1. **Signalling.** The Host and Players meet through public Nostr relays (Trystero). The Room secret is part of the invitation link, so relays only see encrypted blobs. If the relays are down, public MQTT brokers are used as a fallback.
2. **STUN** reveals each device's public address so the data channel can be opened through home routers.
3. **Data channel.** After that, all game messages travel directly between the Host and each Player.

## Star topology: reception and private rooms

Players only ever talk to the Host, never to each other. A plain Trystero room connects every device to every other device (a full mesh), which would mean up to 1,770 connections for 60 phones. TapQuiz therefore uses a **star**:

```mermaid
sequenceDiagram
    autonumber
    participant P as Player (phone)
    participant R as Reception room (shared)
    participant H as Host
    participant D as Private room (Host and one Player)
    P->>R: Join and ring the doorbell
    H->>P: Door: name of a private room for you
    P->>D: Join the private room
    H->>D: Join the private room
    P--xR: Leave reception
    Note over H,D: From now on the game runs only over the private room
```

- The shared **reception** room exists only to introduce a Player to the Host. The Host answers with a private room for that single Player, the Player moves there and leaves reception.
- In steady state every connection is **Host to Player**: 60 Players means 60 connections, not 1,770.
- The trade-off is that a join takes two handshakes, and a Room-wide drop (everyone reconnects at once) has to go through reception again. Phones therefore wait a random moment of up to 3 seconds before reconnecting. An unused private room is closed after 30 seconds.
- Reception and private rooms use the same encryption key from the invitation link.

## Star topology

Every Player connects only to the Host. A Player rings a "doorbell" in the shared reception room and the Host answers with a private 1:1 room, so there are no Player-to-Player connections (the earlier design was a full mesh). This keeps the number of connections linear in the number of Players. Reconnects after a network drop are jittered by up to 3 seconds to keep the reception room calm when many Players return at once.

## When TURN is needed

Most home and mobile networks work with STUN alone. Some corporate, school or carrier networks block direct connections; Players then see a "could not reach the Host" error. A **TURN relay** forwards traffic for such cases.

## Configuring a TURN relay

TapQuiz reads three build-time variables:

| Variable | Meaning |
| --- | --- |
| `VITE_TURN_URLS` | Comma-separated URLs, e.g. `turn:a.relay.metered.ca:80,turns:a.relay.metered.ca:443` |
| `VITE_TURN_USERNAME` | Relay username |
| `VITE_TURN_CREDENTIAL` | Relay credential |

On GitHub Pages set them under *Settings > Secrets and variables > Actions > Variables*; the deploy workflow passes them to the build. Locally, put them in `.env.local`.

!!! warning "These values are public"
    They are compiled into the page, so anyone can read them. Use a free-tier relay account (such as Metered Open Relay) whose quota abuse is harmless, never a private credential.

## Limits

A Room holds up to **60 Players**. We recommend **about 40** when a mass reconnect is likely, for example on shaky venue Wi-Fi: in load tests with one shared 4-core machine, joining and answering stayed fast up to 60, but after a Room-wide drop 40 phones needed about 18 seconds to return and 60 did not all return within 40 seconds. The Host must stay online; if it disconnects, Players show a reconnecting banner and resume when it returns.
