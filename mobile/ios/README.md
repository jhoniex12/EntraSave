# EntraSave for iPhone

Native SwiftUI app (iOS 17+, iPhone only) for the same `/api` the website uses.
It signs in with a bearer token kept in the iOS Keychain
(`/api/auth/mobile/*`, see [SECURITY.md](../../SECURITY.md)), never cookies.

```text
EntraSave/
  App/            entry point, root/tab views, AppConfig
  Core/API/       APIClient (envelope, bearer token), Endpoints, Models (DTO mirrors)
  Core/Auth/      SessionStore, Keychain, WebSignIn (Google/Facebook sheet)
  Core/Demo/      DemoTransport: sample data for debug builds launched with -demo
  Core/           AppData (shared lists + revision), Money/WallClock helpers
  DesignSystem/   colour tokens (light/dark, from client/src/index.css), cards
  Features/       Auth, Home, Transactions (Activity), Accounts, More
scripts/
  asc.mjs         App Store Connect API helper (EntraSave's own key)
  testflight.sh   archive, sign and upload (run on the Mac)
```

The project uses Xcode's folder-synced groups: add a Swift file under
`EntraSave/` and it is built, with no project-file edit.

## Rules

- All money stays a decimal string; `Money` parses to `Decimal` only to display.
- Times follow the website's wall-clock model (`WallClock`): the picked local
  time is sent as the UTC instant with the same digits.
- After any change, call `AppData.didChange()` so every screen reloads.
- Colours come from `Theme.swift` tokens; never hard-code a colour in a view.
- `-demo`, `-tab` and `-signedOut` launch arguments exist in debug builds only.

## Build and test (Mac mini, `ssh bbrmac`)

EntraSave has its own folder and signing there, separate from BBR:
`~/entrasave/mobile/ios` (code) and `~/entrasave/signing` (keys, keychain,
profile; never in this repo).

```bash
# from the repository root on the PC
tar -C mobile -cf - ios | ssh bbrmac 'tar -xf - -C ~/entrasave/mobile'

# on the Mac, in ~/entrasave/mobile/ios: simulator build with sample data
xcodebuild -project EntraSave.xcodeproj -scheme EntraSave -configuration Debug \
  -destination 'id=502AE3F6-901D-49C6-8970-5F38E2B8421E' -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO build
xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/EntraSave.app
xcrun simctl launch booted com.entrasave.app -demo -tab activity
```

## TestFlight

```bash
ssh bbrmac 'cd ~/entrasave/mobile/ios && bash scripts/testflight.sh'
```

The build number is the UTC time (`yyMMddHHmm`); bump `MARKETING_VERSION` in
the project for a new App Store version. App Store Connect app id 6847110497,
bundle id `com.entrasave.app`.
