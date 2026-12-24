Temporary harness for round 6 on claude-sandbox. Delete before opening a PR.

1. `npx playwright test -c playwright.live.config.ts <specs>`: e2e specs on the real transport and public relays (builds to node_modules/.cache/dist-live).
2. Chaos games and specs that need `__tapquizMockNet` (drop, blackhole, hold): copy the build and add the shim, then use the chaos config:
   `cp -r node_modules/.cache/dist-live node_modules/.cache/dist-shim && cp tests/live-tmp/netshim.js node_modules/.cache/dist-shim/ && sed -i 's#<head>#<head><script src="/tap-quiz/netshim.js"></script>#' node_modules/.cache/dist-shim/index.html`
   `CHAOS_FROM=1 CHAOS_GAMES=8 npx playwright test -c playwright.live-chaos.config.ts`
