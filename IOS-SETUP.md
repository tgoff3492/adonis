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

## Apple Health (wearables)

Meritum reads active calories, heart rate and workouts from Apple Health (read only), through `@capgo/capacitor-health`. Anything that syncs to Health works: Apple Watch, Garmin, Whoop, Oura, Fitbit and more. It powers the post-workout summary and "Burned so far today" on the Eat tab (free), and, with Premium, the wearable recalibration: from ~4 weeks of food logs, weigh-ins (and body fat check-ins, for recomps) it learns how far off the watch is for this person and offers a learned maintenance (`S.nutri.calib`), which replaces the activity-level formula and the weigh-in check-ins. Checks: `tests/calibrate-tests.js`.

One-time setup before the first build with it:

1. developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → `com.getmeritum.app` → tick **HealthKit** → Save. (The build signs the app with `ios/App/App/App.entitlements`; if the App ID doesn't allow HealthKit, the upload step fails.)
2. App Store Connect → Meritum → App Privacy: add **Health & Fitness → Health** (used for app functionality, linked to the user if they're signed in, not used for tracking).
3. The privacy policy (`privacy.html`) should say that Meritum reads heart rate, active calories and workouts from Apple Health, only to show them in the app, and never shares or sells them or uses them for ads (Apple requires this for HealthKit apps).

The archive is built unsigned, so the workflow signs it ad hoc with the entitlements before the export re-signs it for the App Store ("Put the app's entitlements (HealthKit) into the archive").

## Meritum Premium (in-app purchases)

Purchases run through Apple's StoreKit 2 with the `@capgo/native-purchases` plugin. There's no server and no third-party account: the app asks StoreKit what this Apple ID owns (`premium.js`).

- **Products** (App Store Connect → Monetization). The ids must match `premium.js` exactly:
  - Subscription group "Meritum Premium": `com.getmeritum.app.premium.annual` ($49.99/year, 7-day free trial for new subscribers) and `com.getmeritum.app.premium.monthly` ($6.99/month)
  - Non-consumable: `com.getmeritum.app.premium.lifetime` ($99.99 founding price, $149.99 after 90 days)
  - Turn on Family Sharing for the annual plan and Lifetime.
- **Before anything can be sold:** the Paid Applications agreement, tax and banking forms (Business section), and enrollment in the App Store Small Business Program (15% commission).
- **What's Premium:** meal plans with grocery and prep lists, every calorie adjustment (weekly weigh-in check-ins and the wearable recalibration), carb cycling, and the muscle vs fat chart. Everything else is free.
- **The Meritum Promise:** profiles with plans or logged days dated before `PREMIUM_FROM` (in `index.html`) keep Premium features free. The flag (`legacyFree`) is saved with the profile and syncs with the account.
- **Coach mode is off for 1.0** (`COACHING_ON` in `index.html`). Apple doesn't allow paid features to unlock with codes (guideline 3.1.1), so sell it through in-app purchase before turning it back on.
- **`PREMIUM_FROM`** covers everyone who started before that date. Testers who join later need it moved, but never past launch day, or new App Store customers get Premium free. The App Review demo account must only have data dated on or after it, or the reviewer sees free Premium instead of the paywall.
- **App Review** checks that the Premium screen shows prices from the App Store (never typed in), the renewal terms, Restore purchases, and working Terms of Use and Privacy Policy links. `PRIVACY_URL` in `index.html` must point to a published page before you submit.
- **Testing:** TestFlight builds use Apple's sandbox, so purchases are free. Settings → App Store → Sandbox Account on the iPhone lets you sign in with a sandbox tester from App Store Connect → Users and Access → Sandbox.
