#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm ci --prefix dependencies --no-audit --no-fund
mkdir -p static
a=dependencies/node_modules
cp "$a"/@mediapipe/tasks-vision/wasm/* static/
cp "$a"/@sapphi-red/web-noise-suppressor/dist/{rnnoise.wasm,rnnoise/workletProcessor.js} static/
cp "$a"/livekit-client/dist/livekit-client.umd.js static/live.js
for f in n v qr; do
  "$a"/.bin/esbuild "dependencies/$f.js" --bundle --format=iife --global-name="rm$f" --minify --outfile="static/$f.js"
done
curl -fsSL --retry 3 https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite -o static/selfie.tflite
echo '191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b  static/selfie.tflite' | sha256sum --check
curl -fsSL --retry 3 https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite -o static/face.tflite
echo 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f  static/face.tflite' | sha256sum --check
bash web/client-assets.sh
