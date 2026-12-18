#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
apk=$(realpath "$1")
out=$(mkdir -p "$(dirname "$2")" && cd "$(dirname "$2")" && pwd)/$(basename "$2")
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:?Android SDK is required}}"
tools="$sdk/build-tools/35.0.0"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/res/drawable"
unzip -p "$apk" res/drawable/icon.png > "$tmp/res/drawable/icon.png"
unzip -p "$apk" classes.dex > "$tmp/classes.dex"
"$tools/aapt" package -f -M Android/AndroidManifest.xml -S "$tmp/res" -A Smenlo/Web -I "$sdk/platforms/android-35/android.jar" -F "$tmp/base.apk"
(cd "$tmp" && zip -q base.apk classes.dex)
"$tools/zipalign" -f -p 4 "$tmp/base.apk" "$tmp/aligned.apk"
pass=$(openssl rand -hex 24)
keytool -genkeypair -keystore "$tmp/preview.jks" -storepass "$pass" -keypass "$pass" -alias smenlo-test -keyalg RSA -keysize 3072 -validity 365 -dname 'CN=Smenlo Preview' >/dev/null 2>&1
"$tools/apksigner" sign --ks "$tmp/preview.jks" --ks-pass "pass:$pass" --out "$out" "$tmp/aligned.apk"
"$tools/apksigner" verify --verbose "$out"
"$tools/aapt" dump badging "$out" | head -8
unzip -tq "$out"
