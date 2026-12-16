#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
npm run native
stage="$(mktemp -d)"
app="$stage/Qubit.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources" dist/release
cp -R dist/web "$app/Resources/"
cp src-tauri/icons/icon.icns "$app/Resources/"
cat > "$app/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Qubit</string>
<key>CFBundleIdentifier</key><string>ru.qubit.omsk</string>
<key>CFBundleExecutable</key><string>Qubit</string>
<key>CFBundleIconFile</key><string>icon.icns</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
xcrun clang -fobjc-arc -arch arm64 -arch x86_64 -mmacosx-version-min=14.0 -framework Cocoa -framework WebKit packaging/macos/Qubit.m -o "$app/MacOS/Qubit"
codesign --force --sign - "$stage/Qubit.app"
codesign --verify --strict "$stage/Qubit.app"
"$app/MacOS/Qubit" --smoke-test
ln -s /Applications "$stage/Applications"
dmg=dist/release/Qubit-0.1.0-universal.dmg
hdiutil create -ov -volname Qubit -srcfolder "$stage" -format UDZO "$dmg"
hdiutil verify "$dmg"
