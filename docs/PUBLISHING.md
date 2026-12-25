# Publishing: what is free and what is not
Checked on 25 December 2026. Prices and rules change, so check the official page before paying anything.

| Way | Cost | State |
|---|---|---|
| **Web**, GitHub Pages | Free for public repositories | Live since 25 December 2026. Every push to `main` is tested, then published by `.github/workflows/web.yml` |
| **Android test build**, APK from GitHub Releases | Free | `.github/workflows/android.yml` builds it, `.github/workflows/android-emulator.yml` tries it in an emulator. Not released yet |
| **Google Play** | US$25 once ([Google](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en)), and new personal accounts need 12 testers for 14 days in a row first | Not started |
| **iPhone, web version** | Free: open the site in Safari, Share, Add to Home Screen | The site is live; not tested in Safari |
| **iPhone, own device** | Free Apple ID and a Mac; the app stops after a short time and must be installed again | Project ready, not built |
| **TestFlight and App Store** | US$99 a year ([overview](https://magora-systems.com/apple-developer-fee/)) | Not started |

## Android: installing by hand is changing
Read on Google's own pages on 25 December 2026: [overview](https://developer.android.com/developer-verification), [questions](https://developer.android.com/developer-verification/guides/faq), [limited account](https://developer.android.com/developer-verification/guides/limited-distribution).

- **Now:** the rule covers seven app stores in Brazil, Indonesia, Singapore and Thailand. Google says it does not yet apply to apps installed by hand.
- **2027:** it goes world-wide, for every download source. Google gives no month, and Bangladesh is not named. The "January 2027" in earlier notes came from news reports.
- **Without an account, after that:** installing with `adb` still works. Others must turn on Google's "advanced flow" once, which includes waiting one day.
- **Free limited account:** no fee, no government ID, up to 50 devices that agree by link or QR code. Needs a Google account with 2-step verification, a payments profile and a contact email.
- **Full account:** US$25 once, with an identity check, no device limit.
- An account registers the package name `io.github.ariful1slamarif.ekulokul` and the fingerprint of the **signing key**, so the key has to stay the same.

**Open:** test builds are signed with a new key on every GitHub run (two builds had two different fingerprints). A newer APK then cannot be installed over an older one, and removing the old one deletes the progress.

## Before the first store release
1. Make a release key and keep two copies outside the repository. Losing it means losing the app.
2. Build an app bundle: `cd android`, then `./gradlew bundleRelease`.
3. Store pictures are in `docs/store` and `docs/screenshots` (1080 by 1920).
4. Privacy policy: `https://ariful1slamarif.github.io/ekul-okul/privacy.html`. Data safety form: no data collected, no data shared.

## Store text
**Short (80):** One bank breaks, the other builds. A river tactics puzzle from Bangladesh.

**Long:** Every year the river shows you what it will do. Red stripes: this land will go. Gold dots: here new land will come. You have a few hands. Set bamboo to hold a bank, and the force runs on to the next bend. Plant grass that roots for good. Cut a bend and turn it into a lake full of fish. Or carry the house away and let the river have its way.

30 levels on five rivers. An endless river that grows wilder. One river a day, the same for everyone. English and Bangla. Works offline. No ads, no accounts, nothing to buy.

**বাংলা, ছোট:** এক কূল ভাঙে, আরেক কূল গড়ে। নদীর সঙ্গে বাঁচার এক ধাঁধার খেলা।
