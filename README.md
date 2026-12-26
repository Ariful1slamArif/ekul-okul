<p align="center"><img src="docs/logo.png" width="560" alt="Ekul Okul"></p>

**One bank breaks, the other builds.** Ekul Okul (এ কূল ও কূল, "this bank, that bank") is a free turn-based river tactics game from Bangladesh, in English and Bangla.

**[Play it in the browser](https://ariful1slamarif.github.io/ekul-okul/play/)** · [Website](https://ariful1slamarif.github.io/ekul-okul/) · [Android test build](https://github.com/Ariful1slamArif/ekul-okul/releases)

<p align="center"><img src="docs/media/demo.gif" width="270" alt="A level being played"> <img src="docs/screenshots/2-plan.png" width="225" alt="Planning a year"> <img src="docs/screenshots/8-bangla.png" width="225" alt="A level in Bangla"></p>

## The game
Every year the river shows you which land the next flood will take (red stripes) and which it will give back (gold dots). You have a few hands to answer with:

- **Bamboo** holds a bank. But a bank that holds hands its force to the next bend.
- **Grass** takes a year to root and then holds for good.
- **Digging** cuts a bend off. The old bend becomes a lake that feeds the houses beside it.
- **Moving a house** gets it out of danger, or closer to rich new silt.

Nothing is random once you see the board. The preview is exact.

30 levels on five rivers, an endless mode with skills to choose, a daily river that is the same for everyone, 18 awards, hints, undo. No ads, accounts or trackers. Works offline.

## Run it
Needs Node.js 24 or newer.

```
npm ci
npm run dev          # play while you change the code
npm run build        # type check and production build in dist/
npm test             # rules, levels, saving
npx playwright install chromium
npm run test:e2e     # plays the built game in a real browser
```

| Command | What it does |
|---|---|
| `npm run levels` | searches for new campaign levels and proves each one can be won with three stars |
| `npm run site` | landing page and game together in `_site/` |
| `npm run single` | the whole game in one HTML file |
| `npm run art`, `npm run media` | all icons, screenshots and the demo clip, made from code |
| `npm run perf` | frame times with a slowed-down processor |
| `npm run android:sync`, `npm run ios:sync` | copy the build into the native projects |

**Android:** open `android/` in Android Studio 2026.1.4 or newer, or run the "Android test build" workflow on GitHub.
**iOS:** needs a Mac with Xcode 27. Open `ios/App/App.xcodeproj`, or run the "Check on iPhone (simulator)" workflow on GitHub.

## How it is built
TypeScript, Canvas 2D and Vite, with no game engine and no runtime libraries except Capacitor for the phone apps. The code of the web version is about 55 KB compressed, plus fonts. All pictures and sounds are drawn or synthesised in code.

| Folder | Contents |
|---|---|
| `src/core` | the rules: pure functions, no drawing, no clock. River, floods, levels, endless, computer players |
| `src/view` | the board renderer and every picture |
| `src/ui` | menus, dialogs and the play screen |
| `src/save.ts`, `src/audio.ts`, `src/platform.ts` | saving, sound, and the few things that differ on phones |
| `tests`, `e2e` | unit tests and browser tests |

Design, research and test reports: [docs/GDD.md](docs/GDD.md), [docs/RESEARCH.md](docs/RESEARCH.md), [docs/QA.md](docs/QA.md), [docs/PUBLISHING.md](docs/PUBLISHING.md).

## Known limits
- The Android app was tried in emulators and on one phone (iQOO Z9 Turbo). Speed on phones is not measured. Safari and the iOS app were tried in simulators only, not on a real iPhone; sound on iPhone is not confirmed. The app needs Android 8 and an up-to-date Android System WebView (99 or newer). See [docs/QA.md](docs/QA.md) for what was tested and how.
- Difficulty was tuned with computer players, not yet with people.
- Progress stays on one device. There is no cloud save.

## Licence
Code: MIT. Fonts: Atma and Hind Siliguri, SIL Open Font License.
