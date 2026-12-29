#!/bin/bash
# Looks at a built .app for what App Store Connect's upload checks and App Review stop on:
#   check-app.sh <path to .app> [<entitlements file, for an unsigned build>]
# Writes what it found to the job summary, and fails on a problem.
set -euo pipefail
app=$1
plist="$app/Info.plist"
get() { /usr/libexec/PlistBuddy -c "Print :$1" "$plist" 2> /dev/null || true; }
problems=()
sum() { echo "$1"; echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; }

sum "### iPhone app"
sum "- Bundle ID \`$(get CFBundleIdentifier)\`, version $(get CFBundleShortVersionString) ($(get CFBundleVersion)), iOS $(get MinimumOSVersion) and newer, $(du -sh "$app" | cut -f1 | tr -d ' ') unpacked"
sum "- Built with Xcode $(get DTXcode), SDK $(get DTSDKName)"

sdk=$(get DTPlatformVersion)
[ "${sdk%%.*}" -ge 26 ] || problems+=("built with the iOS $sdk SDK: App Store Connect takes iOS 26 or newer")
[ "$(get ITSAppUsesNonExemptEncryption)" = false ] || problems+=("ITSAppUsesNonExemptEncryption is not set: every upload would wait for the encryption question")

# Permission prompts: every one says what for, in our own words.
prompts=$(plutil -convert json -o - "$plist" | jq -r 'to_entries[] | select(.key | test("UsageDescription")) | "\(.key)\t\(.value)"')
sum "- Permission prompts: $(echo "$prompts" | cut -f1 | tr '\n' ' ')"
if echo "$prompts" | grep -q 'Allow \$(PRODUCT_NAME)\|Allow ShaeenAdolt'; then problems+=("a permission prompt has a stock text: $(echo "$prompts" | grep 'Allow ' | cut -f1 | tr '\n' ' ')"); fi
for l in ru fa uz tg tr en; do [ -f "$app/$l.lproj/InfoPlist.strings" ] || problems+=("no permission texts in $l"); done
sum "- Background modes: $(get UIBackgroundModes | tr -d '{}\n' | xargs)"

# The privacy manifest: ours, merged with the reasons for the system APIs React Native and the pods use.
manifest="$app/PrivacyInfo.xcprivacy"
if [ -f "$manifest" ]; then
  json=$(plutil -convert json -o - "$manifest")
  sum "- Privacy manifest: $(echo "$json" | jq '.NSPrivacyCollectedDataTypes | length') kinds of data; system APIs with a reason: $(echo "$json" | jq -r '[.NSPrivacyAccessedAPITypes[] | .NSPrivacyAccessedAPIType | sub("NSPrivacyAccessedAPICategory"; "")] | join(", ")')"
  [ "$(echo "$json" | jq '.NSPrivacyCollectedDataTypes | length')" -gt 0 ] || problems+=("the privacy manifest names no data the app collects")
  [ "$(echo "$json" | jq '.NSPrivacyAccessedAPITypes | length')" -gt 0 ] || problems+=("the privacy manifest gives no reasons for system APIs")
else
  problems+=("no privacy manifest (PrivacyInfo.xcprivacy)")
fi

# Apple refuses a build whose code can ask for something the Info.plist has no text for (ITMS-90683).
symbols=$(find "$app" -type f \( -perm -u+x -o -name '*.dylib' \) -exec sh -c 'file -b "$1" | grep -q Mach-O && nm -u "$1" 2> /dev/null; strings -a "$1" 2> /dev/null' _ {} \;)
needs() { # <symbol pattern> <Info.plist key>
  if grep -qE "$1" <<< "$symbols" && [ -z "$(get "$2")" ]; then problems+=("the code refers to ${1%%|*} but $2 is missing"); fi
}
needs 'OBJC_CLASS_\$_CMMotionActivityManager|OBJC_CLASS_\$_CMPedometer' NSMotionUsageDescription
needs 'OBJC_CLASS_\$_CNContactStore' NSContactsUsageDescription
needs 'OBJC_CLASS_\$_EKEventStore' NSCalendarsUsageDescription
needs 'OBJC_CLASS_\$_ATTrackingManager' NSUserTrackingUsageDescription
needs 'OBJC_CLASS_\$_CBCentralManager' NSBluetoothAlwaysUsageDescription
needs 'OBJC_CLASS_\$_SFSpeechRecognizer' NSSpeechRecognitionUsageDescription
needs 'OBJC_CLASS_\$_PHPhotoLibrary' NSPhotoLibraryUsageDescription
needs 'OBJC_CLASS_\$_AVCaptureDevice' NSCameraUsageDescription
needs 'OBJC_CLASS_\$_CLLocationManager' NSLocationWhenInUseUsageDescription
grep -qE '^requestRecordPermission' <<< "$symbols" && [ -z "$(get NSMicrophoneUsageDescription)" ] && problems+=("the code can ask for the microphone but NSMicrophoneUsageDescription is missing")

# Push notifications: the entitlement of the signed app, or of the project for an unsigned one.
if [ -n "${2:-}" ]; then ent=$(plutil -convert json -o - "$2"); else ent=$(codesign -d --entitlements - --xml "$app" 2> /dev/null | plutil -convert json -o - -); fi
aps=$(echo "$ent" | jq -r '."aps-environment" // "none"')
sum "- Push notifications: $aps"
[ "$aps" = production ] || problems+=("aps-environment is $aps: push notifications would not reach App Store users")

if [ ${#problems[@]} -gt 0 ]; then
  for p in "${problems[@]}"; do echo "::error::$p"; echo "- **Problem:** $p" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"; done
  exit 1
fi
sum "- No problems found"
