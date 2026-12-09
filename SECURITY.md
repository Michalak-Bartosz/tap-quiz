# Security Policy

## Supported versions

Only the latest release (and the `main` branch deployed to GitHub Pages) receives security fixes.

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Report privately via GitHub: [Report a vulnerability](https://github.com/Michalak-Bartosz/tap-quiz/security/advisories/new). Include:

- a description of the issue and its impact,
- steps to reproduce (a Room code or quiz file if relevant, but never real credentials),
- affected browser/OS and commit or release.

You can expect an acknowledgement within a few days and a status update after triage. Please allow a reasonable time to ship a fix before disclosing publicly; we will credit you in the release notes unless you prefer otherwise.

## Scope notes

TapQuiz is a static, serverless app. Rooms are peer-to-peer (WebRTC) and signalled through public Nostr relays (MQTT as a fallback); payloads are encrypted with a key carried in the Room code (`room-id.key`). See [docs/en/concepts/security.md](docs/en/concepts/security.md) for the threat model.

- `VITE_*` variables (including `VITE_TURN_*`) are compiled into the public bundle and are not secrets. Use throw-away, quota-limited TURN credentials.
- Issues in third-party relays, brokers, or TURN providers should be reported to those operators.
