#!/bin/sh
# The app on the real transport, with the network shim (get-ready off, as the specs expect).
set -e
VITE_E2E_GET_READY=off VITE_HOST_DISCOVERY_TIMEOUT_MS=${DISCOVERY_MS:-20000} npx vite build --logLevel error --outDir node_modules/.cache/dist-shim --emptyOutDir
cp tests/live-tmp/netshim.js node_modules/.cache/dist-shim/
sed -i 's#<head>#<head><script src="/tap-quiz/netshim.js"></script>#' node_modules/.cache/dist-shim/index.html
