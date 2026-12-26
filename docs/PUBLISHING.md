# Publishing: what is free and what is not
Checked on 25 December 2026. Prices and rules change, so check the official page before paying anything.

| Way | Cost | State |
|---|---|---|
| **Web**, GitHub Pages | Free for public repositories | Live since 25 December 2026. Every push to `main` is tested, then published by `.github/workflows/web.yml` |
| **Android test build**, APK from GitHub Releases | Free | `.github/workflows/android.yml` builds it, `.github/workflows/android-emulator.yml` tries it in an emulator. Released as [v1.0.0](https://github.com/Ariful1slamArif/ekul-okul/releases/tag/v1.0.0) |
| **Google Play** | US$25 once ([Google](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en)), and new personal accounts need 12 testers for 14 days in a row first | Not started |
| **iPhone, web version** | Free: open the site in Safari, Share, Add to Home Screen | The site is live. Tested in Safari's engine and in Safari on a simulated iPhone, not on a real one |
| **iPhone, own device** | Free: an Apple Account and a Mac with Xcode 27. The app stops after 7 days and must be installed again; at most 3 devices | Builds without signing and starts in a simulator (`.github/workflows/ios.yml`) |
| **TestFlight and App Store** | US$99 a year ([Apple](https://developer.apple.com/programs/)). No fee waiver for students or single persons | Not started |

## Android: installing by hand is changing
Read on Google's own pages on 25 December 2026: [overview](https://developer.android.com/developer-verification), [questions](https://developer.android.com/developer-verification/guides/faq), [limited account](https://developer.android.com/developer-verification/guides/limited-distribution).

- **Now:** the rule covers seven app stores in Brazil, Indonesia, Singapore and Thailand. Google says it does not yet apply to apps installed by hand.
- **2027:** it goes world-wide, for every download source. Google gives no month, and Bangladesh is not named. The "January 2027" in earlier notes came from news reports.
- **Without an account, after that:** installing with `adb` still works. Others must turn on Google's "advanced flow" once, which includes waiting one day.
- **Free limited account:** no fee, no government ID, up to 50 devices that agree by link or QR code. Needs a Google account with 2-step verification, a payments profile and a contact email.
- **Full account:** US$25 once, with an identity check, no device limit.
- An account registers the package name `io.github.ariful1slamarif.ekulokul` and the fingerprint of the **signing key**, so the key has to stay the same.

**Signing key:** made on 25 December 2026 and kept outside the repository. GitHub signs with it through the secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD`. SHA-256 fingerprint: `52:11:91:58:6A:6F:15:8E:4D:A0:0F:37:6E:52:D7:25:16:65:4D:48:86:BE:92:5F:C8:DE:B0:13:D2:29:26:11`.

## iPhone: what is free
Read on Apple's own pages on 26 December 2026: [memberships](https://developer.apple.com/support/compare-memberships/), [program](https://developer.apple.com/programs/), [fee waivers](https://developer.apple.com/help/account/membership/fee-waivers/).

- **Free for everyone, today:** the web version. In Safari: Share, Add to Home Screen, turn on Open as Web App, Add. It opens full screen and works offline.
- **Free, for your own iPhone only:** needs a Mac. Apps made with a free account run out after 7 days.
- **US$99 a year:** TestFlight for testers, and the App Store. The waiver is for non-profit organisations, schools and government bodies, not for one person.
- There is no iPhone file to hand out like the Android APK.

## Before the first store release
1. Keep two copies of the signing key outside the repository. Losing it means losing the app.
2. Build an app bundle: `cd android`, then `./gradlew bundleRelease`.
3. Store pictures are in `docs/store` and `docs/screenshots` (1080 by 1920).
4. Privacy policy: `https://ariful1slamarif.github.io/ekul-okul/privacy.html`. Data safety form: no data collected, no data shared.

## Store text
**Short (80):** One bank breaks, the other builds. A river tactics puzzle from Bangladesh.

**Long:** Every year the river shows you what it will do. Red stripes: this land will go. Gold dots: here new land will come. You have a few hands. Set bamboo to hold a bank, and the force runs on to the next bend. Plant grass that roots for good. Cut a bend and turn it into a lake full of fish. Or carry the house away and let the river have its way.

30 levels on five rivers. An endless river that grows wilder. One river a day, the same for everyone. English and Bangla. Works offline. No ads, no accounts, nothing to buy.

**বাংলা, ছোট:** এক কূল ভাঙে, আরেক কূল গড়ে। নদীর সঙ্গে বাঁচার এক ধাঁধার খেলা।
