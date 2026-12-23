#!/usr/bin/env bash
# Creates and boots a headless Android emulator with Chrome for the device tests (CI; needs KVM and ANDROID_HOME).
set -euo pipefail
IMAGE='system-images;android-35;google_apis;x86_64'
TOOLS="$ANDROID_HOME/cmdline-tools/latest/bin"
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
# Not on PATH on every machine; the tests run adb too.
export PATH="$ANDROID_HOME/platform-tools:$PATH"
[ -z "${GITHUB_PATH:-}" ] || echo "$ANDROID_HOME/platform-tools" >> "$GITHUB_PATH"

(yes || true) | "$TOOLS/sdkmanager" --install "$IMAGE" emulator platform-tools > /dev/null
echo no | "$TOOLS/avdmanager" create avd --force --name ci --package "$IMAGE" --device pixel_6
# Without a hardware keyboard the on-screen one shows, as on a phone.
echo 'hw.keyboard=no' >> "$ANDROID_AVD_HOME/ci.avd/config.ini"

adb start-server
nohup "$ANDROID_HOME/emulator/emulator" -avd ci -no-window -no-audio -no-boot-anim -no-snapshot \
  -gpu swiftshader_indirect -memory 3072 > emulator.log 2>&1 &
timeout 600 bash -c 'adb wait-for-device; until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d "\r")" = 1 ]; do sleep 5; done' \
  || { tail -50 emulator.log; exit 1; }

# The phone also comes up with a mobile network. A first join made while it was still settling between the two
# found the Host but no route to it, so wait for Wi-Fi and leave it as the only network.
timeout 180 bash -c 'until adb shell ip -4 addr show wlan0 2>/dev/null | grep -q "inet "; do sleep 3; done' \
  || { adb shell ip -4 addr; exit 1; }
adb shell svc data disable
sleep 10
adb shell ip -4 addr | grep 'inet '
# An address is not yet a route. Without one to the outside Chrome offered only IPv6 candidates and no join could connect,
# so make sure there is one, starting Wi-Fi again if need be.
timeout 120 bash -c 'until adb shell ip route get 8.8.8.8; do adb shell svc wifi disable; sleep 3; adb shell svc wifi enable; sleep 15; done' \
  || { adb shell ip route show table all; exit 1; }

adb shell settings put global hide_error_dialogs 1
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell svc power stayon true
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
adb shell input keyevent 82
adb shell dumpsys package com.android.chrome | grep -m1 versionName
