#!/usr/bin/env bash
# Installs Playwright browsers and their system packages on a CI runner. Two things go wrong there: the runner's own
# background apt job still holds the dpkg lock for a while after the job starts (the install then fails at once with
# "Could not get lock"), and the apt mirror sometimes stalls for ever (a 20 minute job timeout). So wait for the lock,
# give every attempt 4 minutes and try a stalled or failed one again.
set -u
wait_for_dpkg_lock() {
  command -v fuser >/dev/null 2>&1 || return 0
  for _ in $(seq 1 60); do
    sudo fuser /var/lib/dpkg/lock-frontend /var/lib/apt/lists/lock >/dev/null 2>&1 || return 0
    sleep 3
  done
}
for attempt in 1 2 3; do
  wait_for_dpkg_lock
  if timeout 240 npx playwright install --with-deps "$@"; then exit 0; fi
  echo "Browser install attempt $attempt failed or stalled; retrying." >&2
  sleep 15
done
exit 1
