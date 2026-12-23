#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
app="dist/Ниже крыш.app/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
swiftc -parse-as-library -O -target arm64-apple-macosx14.0 -module-cache-path "${TMPDIR:-/private/tmp}/kaskad-swift" mac/Kaskad.swift -o "$app/MacOS/Kaskad"
cp mac/Info.plist "$app/"
node build.mjs --mac
cp *LICENSE.txt "$app/Resources/"
if [[ -f mac/Kaskad.icns ]]; then cp mac/Kaskad.icns "$app/Resources/"; fi
codesign --force --sign - --identifier studio.kaskad.survival "$app/.."
codesign --verify --deep --strict "$app/.."
