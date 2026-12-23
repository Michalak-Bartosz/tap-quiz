#!/usr/bin/env bash
# Boots an iPhone simulator and starts Appium (XCUITest) for the device tests (CI, macOS).
set -euo pipefail
APPIUM=4.1.0
XCUITEST=13.13.0
npm install --global --no-fund --no-audit "appium@$APPIUM"
appium driver install "xcuitest@$XCUITEST"
# The agent Appium drives the phone with, as released for this driver: building it takes several minutes.
appium driver run xcuitest download-wda -- --outdir="$RUNNER_TEMP/wda" --kind=sim --platform=ios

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
# The first keyboard of a new phone covers itself with a lesson on swipe typing.
xcrun simctl spawn "$UDID" defaults write com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
# A first visit puts a tip about the toolbar over the bottom of the page: have it before the tests, not in their pictures.
# Cosmetic, and a simulator that has just booted can refuse: the tests go on either way.
xcrun simctl launch "$UDID" com.apple.mobilesafari || true
sleep 20
xcrun simctl terminate "$UDID" com.apple.mobilesafari || true

nohup appium --port 4723 --log-timestamp --log-no-colors > appium.log 2>&1 &
# macOS has no `timeout`: curl's own retries stand in for a waiting loop.
curl -sf --retry 60 --retry-delay 2 --retry-connrefused http://127.0.0.1:4723/status > /dev/null || { cat appium.log; exit 1; }
{
  echo "IOS_UDID=$UDID"
  echo "WDA_APP=$RUNNER_TEMP/wda/WebDriverAgentRunner-Runner.app"
} >> "$GITHUB_ENV"
