#!/usr/bin/env bash
# Installs Playwright browsers and their system packages on a CI runner. The apt mirror sometimes stalls for ever
# (a 20 minute job timeout, then a re-run), so every attempt gets 4 minutes and a stalled one is simply tried again.
set -u
for attempt in 1 2 3; do
  if timeout 240 npx playwright install --with-deps "$@"; then exit 0; fi
  echo "Browser install attempt $attempt failed or stalled; retrying." >&2
  sleep 5
done
exit 1
