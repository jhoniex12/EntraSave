#!/bin/bash
# Build EntraSave for the App Store and send it to TestFlight.
#
# Run ON THE MAC from ~/entrasave/mobile/ios:
#   scripts/testflight.sh            archive, sign and upload
#   scripts/testflight.sh export     archive and sign an .ipa only (no upload)
#
# Signing material stays outside the repo, in ~/entrasave/signing:
#   env                         ES_TEAM_ID, ES_IDENTITY (SHA-1), ES_PROFILE_NAME,
#                               ES_PROFILE_FILE, ES_ASC_KEY_ID, ES_ASC_ISSUER, ES_ASC_KEY_FILE
#   entrasave-build.keychain-db EntraSave's own keychain (password in keychain.pass)
# The build number is the UTC time (yyMMddHHmm) unless BUILD_NUMBER is set.
set -euo pipefail

SIGN="$HOME/entrasave/signing"
# shellcheck disable=SC1091
source "$SIGN/env"
KEYCHAIN="$SIGN/entrasave-build.keychain-db"
MODE="${1:-upload}"
BUILD="${BUILD_NUMBER:-$(date -u +%y%m%d%H%M)}"
cd "$(dirname "$0")/.."

fail() { echo "TESTFLIGHT FAILED: $*" >&2; exit 1; }

security unlock-keychain -p "$(cat "$SIGN/keychain.pass")" "$KEYCHAIN"

# Xcode looks for profiles by UUID in these folders.
UUID=$(security cms -D -i "$ES_PROFILE_FILE" | plutil -extract UUID raw -)
for dir in "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles" "$HOME/Library/MobileDevice/Provisioning Profiles"; do
  mkdir -p "$dir"
  cp "$ES_PROFILE_FILE" "$dir/$UUID.mobileprovision"
done

mkdir -p build
rm -rf build/EntraSave.xcarchive build/export
echo "==> Archiving EntraSave build $BUILD"
if ! xcodebuild -project EntraSave.xcodeproj -scheme EntraSave -configuration Release \
  -destination generic/platform=iOS -archivePath build/EntraSave.xcarchive \
  CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM="$ES_TEAM_ID" CODE_SIGN_IDENTITY="$ES_IDENTITY" \
  PROVISIONING_PROFILE_SPECIFIER="$ES_PROFILE_NAME" CURRENT_PROJECT_VERSION="$BUILD" \
  OTHER_CODE_SIGN_FLAGS="--keychain $KEYCHAIN" archive > build/archive.log 2>&1; then
  grep -E "error:" build/archive.log | head -20 >&2 || tail -30 build/archive.log >&2
  fail "archive (full log: build/archive.log)"
fi

DESTINATION=$([ "$MODE" = "export" ] && echo export || echo upload)
cat > build/ExportOptions.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>$DESTINATION</string>
  <key>teamID</key><string>$ES_TEAM_ID</string>
  <key>signingStyle</key><string>manual</string>
  <key>signingCertificate</key><string>$ES_IDENTITY</string>
  <key>provisioningProfiles</key>
  <dict><key>com.entrasave.app</key><string>$ES_PROFILE_NAME</string></dict>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><true/>
</dict>
</plist>
PLIST

echo "==> Signing and ${DESTINATION}ing"
if ! xcodebuild -exportArchive -archivePath build/EntraSave.xcarchive \
  -exportOptionsPlist build/ExportOptions.plist -exportPath build/export \
  -authenticationKeyPath "$ES_ASC_KEY_FILE" -authenticationKeyID "$ES_ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ES_ASC_ISSUER" > build/export.log 2>&1; then
  grep -iE "error" build/export.log | head -20 >&2 || tail -30 build/export.log >&2
  fail "export/upload (full log: build/export.log)"
fi

VERSION=$(/usr/libexec/PlistBuddy -c "Print :ApplicationProperties:CFBundleShortVersionString" build/EntraSave.xcarchive/Info.plist)
echo "==> Done: EntraSave $VERSION ($BUILD) $([ "$DESTINATION" = upload ] && echo "uploaded to App Store Connect" || echo "exported to build/export")"
