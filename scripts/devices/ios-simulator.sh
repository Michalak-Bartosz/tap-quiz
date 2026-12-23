#!/usr/bin/env bash
# Boots an iPhone simulator and starts safaridriver for the device tests (CI, macOS).
set -euo pipefail
UDID=$(xcrun simctl list devices available --json | node -e '
  const { devices } = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  const version = (key) => (key.match(/iOS-(\d+)-(\d+)/) ?? []).slice(1).map(Number);
  const [newest] = Object.keys(devices).filter((key) => version(key).length && devices[key].some((d) => d.name.startsWith("iPhone")))
    .sort((a, b) => version(b)[0] - version(a)[0] || version(b)[1] - version(a)[1]);
  const iphones = devices[newest].filter((d) => d.name.startsWith("iPhone"));
  const pick = iphones.find((d) => /^iPhone \d+$/.test(d.name)) ?? iphones[0];
  console.error(`${pick.name} on ${newest}`);
  console.log(pick.udid);
')
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b
# A first visit puts a tip about the toolbar over the bottom of the page: have it before the tests, not in their pictures.
# Cosmetic, and a simulator that has just booted can refuse: the tests go on either way.
xcrun simctl launch "$UDID" com.apple.mobilesafari || true
sleep 20
xcrun simctl terminate "$UDID" com.apple.mobilesafari || true
sudo safaridriver --enable
nohup safaridriver --port 4444 > safaridriver.log 2>&1 &
echo "IOS_UDID=$UDID" >> "$GITHUB_ENV"
