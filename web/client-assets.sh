set -eu
cp web/v5.js static/v5.js
cp dependencies/node_modules/livekit-client/dist/livekit-client.e2ee.worker.js static/live-e2ee.js
cp dependencies/node_modules/tweetnacl/nacl-fast.min.js static/nacl.js
dependencies/node_modules/.bin/esbuild dependencies/runner.js --bundle --external:fs --format=iife --minify --outfile=static/runner.js
