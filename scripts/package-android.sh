#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME}"
: "${JAVA_HOME:?Set JAVA_HOME to JDK 21}"
: "${QUBIT_KEYSTORE:?Set QUBIT_KEYSTORE to the private signing keystore path}"
: "${QUBIT_STORE_PASS_FILE:?Set QUBIT_STORE_PASS_FILE outside the repository}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/build-tools/36.0.0:$PATH"
mkdir -p dist/release
npm run native
npx --no-install cap sync android
(cd android && bash gradlew assembleRelease --max-workers=4)
zipalign -f -P 16 4 android/app/build/outputs/apk/release/app-release-unsigned.apk dist/aligned.apk
apk=dist/release/Qubit-0.1.0.apk
apksigner sign --v4-signing-enabled false --ks "$QUBIT_KEYSTORE" --ks-pass "file:$QUBIT_STORE_PASS_FILE" --out "$apk" dist/aligned.apk
apksigner verify --verbose "$apk"
