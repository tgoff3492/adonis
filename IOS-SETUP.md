# Meritum on iPhone (TestFlight)

The iOS app is the same Meritum, packaged with [Capacitor](https://capacitorjs.com) so it installs from TestFlight (and later the App Store). The website on GitHub Pages keeps working exactly as before.

- **Bundle ID:** `com.getmeritum.app`
- **How it's built:** GitHub Actions on a Mac in the cloud (`.github/workflows/ios-testflight.yml`). No Xcode needed on your computer.
- **What's in the app:** a copy of the web app (`scripts/build-www.mjs` → `www/` → `ios/App/App/public`) and `native.js` for the iPhone-specific parts:
  - Save backup opens the iPhone share sheet (Save to Files, Messages, Mail) instead of downloading.
  - Sharing your coach invite links to the website, since the app has no web address of its own.
  - No service worker (the app already carries its files).
- iPhone only, portrait only. Sign-in is email and password, so Apple doesn't require Sign in with Apple.

## One-time setup (about 10 minutes)

The app record (`com.getmeritum.app`) already exists in App Store Connect. What's left:

1. **Add four GitHub secrets** to this repository: github.com/tgoff3492/adonis → Settings → Secrets and variables → Actions → New repository secret. They're the same values as Tomestead's, because one App Store Connect API key and one team cover all your apps.

   | Name | Value |
   |---|---|
   | `APPLE_TEAM_ID` | Team ID (developer.apple.com → Account → Membership details) |
   | `ASC_KEY_ID` | the API key's Key ID |
   | `ASC_ISSUER_ID` | the Issuer ID from App Store Connect → Users and Access → Integrations |
   | `ASC_KEY_P8` | the whole text of the `.p8` file, including the `-----BEGIN PRIVATE KEY-----` lines |

   If you no longer have the `.p8` file, make a new key there (access **Admin**), and use it for both repositories.

## Making a build

GitHub → **Actions** → **iOS → TestFlight** → **Run workflow** (version defaults to 1.0.0). It takes about 15–25 minutes. Apple then processes the build for another 5–30 minutes, and it shows up under App Store Connect → Meritum → TestFlight.

Every run gets a new build number automatically. Changes to the website reach the app only through a new build.

## Getting it to your people

- **Internal testers** (up to 100, no Apple review): App Store Connect → Users and Access → invite each person, then TestFlight → Internal Testing → add them.
- **External testers** (up to 10,000): TestFlight → External Testing → new group. The first build goes through a short Beta App Review, which needs a privacy policy URL and a ready reviewer account (email and password with a few days logged).

## Changing the iOS project locally (optional, needs a Mac with Xcode 26)

```sh
npm install
npm run ios:sync          # copies the web app into ios/ and updates plugins
npx cap open ios          # opens Xcode; pick your team under Signing & Capabilities
```

## Before a public App Store release (not needed for TestFlight)

- A **privacy policy** page and a **support** page (App Store Connect asks for both URLs).
- **App Privacy** answers in App Store Connect, age rating, category (Health & Fitness), description, keywords, and 6.9″ iPhone screenshots.
- A crisp 1024 px icon: the current one is the 512 px icon scaled up.
