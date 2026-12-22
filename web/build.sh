#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
test -s static/selfie.tflite && test -s static/face.tflite || bash prepare-assets.sh
mkdir -p dist
cp -Rf index.html static licenses dist/
node web/camera-static.mjs
cp web/sw.js web/app.webmanifest web/icon-*.png dist/
bash web/client-assets.sh
cp static/{v5.js,runner.js,nacl.js,live-e2ee.js} dist/static/
