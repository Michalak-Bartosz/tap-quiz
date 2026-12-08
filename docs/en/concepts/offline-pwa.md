# Offline and PWA

TapQuiz is a Progressive Web App. After the first visit the app shell is cached by a service worker, so the library, the quiz editor and **practice mode** work without internet. Hosting a live game still needs a connection for the Players to reach the Host.

```mermaid
flowchart TD
    V[Visit the app] --> I[Service worker installs]
    I --> C[(Precache: app shell and assets)]
    C --> O{Offline?}
    O -- yes --> L[Library, editor, practice work]
    O -- no --> G[Hosting and joining also work]
    N[New version deployed] --> W[Update waits in the background]
    W --> B[Banner: A new version is ready]
    B --> R[You press Reload, no game is interrupted]
```

- **Install:** use your browser's *Install app* option (or the in-app *Install app* button where offered) to get an icon and a full-screen window.
- **Updates:** a new version never replaces a running game. A banner appears and the update applies when you press **Reload**.
- **Documentation:** this documentation site is separate from the app. The service worker deliberately leaves `/docs/` alone so it always loads from the network.
