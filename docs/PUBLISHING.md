# Publishing: what is free and what is not
Checked on 25 December 2026. Prices and rules change, so check the official page before paying anything.

| Way | Cost | State |
|---|---|---|
| **Web**, GitHub Pages | Free for public repositories | Live since 25 December 2026. Every push to `main` is tested, then published by `.github/workflows/web.yml` |
| **Android test build**, APK from GitHub Releases | Free | Workflow ready: `.github/workflows/android.yml`. Not run yet |
| **Google Play** | US$25 once ([Google](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en)), and new personal accounts need 12 testers for 14 days in a row first | Not started |
| **iPhone, web version** | Free: open the site in Safari, Share, Add to Home Screen | The site is live; not tested in Safari |
| **iPhone, own device** | Free Apple ID and a Mac; the app stops after a short time and must be installed again | Project ready, not built |
| **TestFlight and App Store** | US$99 a year ([overview](https://magora-systems.com/apple-developer-fee/)) | Not started |

## Android: installing by hand is changing
Google has started to require that apps on certified Android phones come from a registered developer. Reports say the world-wide rollout begins in January 2027 and will come to include APKs installed by hand. Students and hobbyists can register for a free limited account, up to 50 devices, without a government ID. [Summary](https://blog.ostorlab.co/android-requires-developer-verification-starting-from-2026.html), [details](https://appmama.app/blog/android-developer-verification). For a test build this account is the one to get. The package name to register is `io.github.ariful1slamarif.ekulokul`.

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
