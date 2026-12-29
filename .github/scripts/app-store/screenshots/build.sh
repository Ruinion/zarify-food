#!/bin/bash
# Builds the app for the iPhone simulator, from the Xcode project that `expo prebuild` generated:
#   build.sh <folder for ShaeenAdolt.app>
# It talks to the API that mac.sh runs next to the simulator.
set -euo pipefail
out=$1
cd "$(dirname "$0")/../../../../apps/mobile/ios"
export EXPO_PUBLIC_API_URL=http://localhost:3100/v1 EXPO_PUBLIC_WEB_URL=https://shaeen-adolt.online NODE_ENV=production
work=$(mktemp -d)
if ! xcodebuild build -workspace ShaeenAdolt.xcworkspace -scheme ShaeenAdolt -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$work/dd" \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=YES > "$work/log" 2>&1; then
  grep -nE "error:|fatal|\*\* " "$work/log" | head -40 || true
  tail -40 "$work/log"
  exit 1
fi
mkdir -p "$out"
ditto "$work/dd/Build/Products/Release-iphonesimulator/ShaeenAdolt.app" "$out/ShaeenAdolt.app"
