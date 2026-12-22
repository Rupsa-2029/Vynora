#!/bin/bash
set -eu
SDK=${SDK:-../sdk}
BT="$SDK/android-15"
JAR="$SDK/android-35/android.jar"
out=${OUT:-../build}
mkdir -p "$out"/{assets,classes,dex}
origin=${VYNORA_ORIGIN:-}
if [[ -z "$origin" && "${UNSIGNED_ONLY:-0}" = 1 ]]; then origin=https://vynora.invalid; fi
if [[ ! "$origin" =~ ^https://[a-zA-Z0-9.-]+$ ]]; then echo 'Set VYNORA_ORIGIN to the verified deployment HTTPS origin without a trailing slash.' >&2;exit 1; fi
printf 'package online.pairview.meet; final class BuildOrigin {static final String URL="%s";}\n' "$origin" > "$out/BuildOrigin.java"
cp index.html "$out/assets/"
cp -r static "$out/assets/"
cp -Rf licenses "$out/assets/"
"$BT/aapt2" compile --dir res -o "$out/res.zip"
"$BT/aapt2" link -o "$out/base.apk" --manifest AndroidManifest.xml -I "$JAR" -A "$out/assets" "$out/res.zip"
java -jar "$SDK/ecj.jar" -1.8 -nowarn -proc:none -bootclasspath "$JAR:$BT/core-lambda-stubs.jar" -d "$out/classes" "$out/BuildOrigin.java" MainActivity.java ProjectionService.java CallListener.java RingActivity.java
"$BT/d8" --lib "$JAR" --min-api 28 --output "$out/dex" "$out"/classes/online/pairview/meet/*.class
(cd "$out/dex"; zip -q -j ../base.apk classes.dex)
"$BT/zipalign" -f -p 4 "$out/base.apk" "$out/aligned.apk"
if [ "${UNSIGNED_ONLY:-0}" = 1 ]; then echo "Unsigned Android build ready"; exit 0; fi
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KSPASS --out "$out/Vynora.apk" "$out/aligned.apk"
"$BT/apksigner" verify --verbose "$out/Vynora.apk"
if [ "${ANDROID_ONLY:-0}" = 1 ]; then exit 0; fi
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags="-H windowsgui -s -w -X main.origin=$origin" -o "$out/Vynora.exe" .
