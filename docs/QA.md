# QA report, version 1.0.0
25 December 2026. Linux, Chromium, 2 processor cores, no graphics card. **No real phone, no Safari, no Android emulator and no iOS simulator were available.** Everything below was run; what was not run is listed at the end.

## Automated tests: 167, all passing
| Area | Tests | What they check |
|---|---|---|
| River and flood rules | 18 | 4,000 random years: the river never crosses or touches itself, never leaves the board, no house stands in water; preview equals result; force is handed on; actions cost what they should |
| Levels and texts | 93 | All 30 levels: fair start, three stars possible (stored solution replayed), not winnable by doing nothing. Every text exists in both languages |
| Endless, daily, hints | 7 | Same river for the same day, boons and limits, careful play beats careless play |
| Saving | 9 | Restart, damaged file, both copies damaged, full storage, newer version, erase |
| Playing in a browser | 19 | First level as a new player, every menu button, every tool, undo, five levels with real taps and drags, losing and going back, pause in the middle of a flood, hints, endless, daily, Bangla, keyboard only, back button, crash screen |
| Saving in a browser | 8 | **Browser fully closed and opened again: stars, settings, awards and a half-played level were all still there.** Closed in the middle of a flood, damaged files, blocked storage, erase, offline, background |
| Screens | 11 | Nine sizes from 320 by 568 to 1920 by 1080 in both languages: nothing cut off, buttons at least 44 px |
| Sound | 2 | 22 sounds and the music: audible, no clipping, they end; sound sleeps in the background |

Most browser tests also fail on any script error and on any request that leaves the game's address. There were none.

## Speed
Frames per second in Chromium at 412 by 915, double resolution, drawn **without a graphics card**, which phones do have. "4x" and "6x" mean the processor was slowed down that much.

| Scene | Normal | 4x slower | 6x slower |
|---|---|---|---|
| Menu | 60 | 55 | 43 |
| Board at rest | 60 | 50 | 32 |
| Dragging a house | 60 | 44 | 43 |
| Flood | 60 | 41 | 34 |

Start to menu: 0.3 s normal, 0.8 s at 4x, 1.2 s at 6x. Memory: 4.2 MB at the start of a run, 4.7 MB after 150 floods. Drawn frames while in the background: 0. Raw numbers: `perf-results.json`. **These are not phone results. The 60 FPS target is not confirmed on a phone.**

## Bugs found and fixed
| Found by | Problem | Fix |
|---|---|---|
| Offline test | The game did not start without a network: saved files were refused because of a "Vary" header | The offline worker ignores that header |
| Speed test | The board at rest ran at 28 (4x) and 19 (6x) frames | River body and marks moved to a layer that is painted only on change: 50 and 32 |
| Speed test | Every new level forgot that the phone was slow | The lower drawing resolution is now remembered |
| Screen test | Plots only 30 px on the smallest phone; lesson text cut off | Tighter layout below 660 px height |
| Single-file test | Hints never answered when the page was opened as a file | Different worker type, and a fallback without a worker |
| Checking the texts against the rules | The game said new silt is firm next year; it takes two more floods | Text corrected |
| Looking at it | Six award messages covered the board; a square lake had a hole; locks were drawn beside their circles | Messages wait for each other; lake shape and lock position fixed |
| Bots | Endless never ended: all runs reached the 60-year limit | Houses move 2 plots at most, two hands at the start, floods grow |
| Bots | Teaching level 1-4 was won in only 58% of careless games | Lower target: 96% |

## Not tested, or open
1. Real Android phones, from a cheap one to a new one: speed, touch, vibration, back button, heat.
2. More real phones, above all a cheap one. So far: two emulators and one iQOO Z9 Turbo, see below.
3. A real iPhone or iPad: touch, sound, vibration, speed, heat. So far only simulators, see "iPhone and Safari" below.
4. Sound has been measured, not listened to by a person.
5. Difficulty and fun were judged by computer players and by eye. No person has played it yet.
6. Bangla texts need a check by a native reader.

## Windows check, 25 December 2026
Windows 11, Node 22.20 (the project asks for 24), Chromium 161 from Playwright.

| Test | Expected | Actual |
|---|---|---|
| `npm ci`, `npm run build` | No errors | Passed, with a warning that Node is too old |
| `npm test` | 127 pass | 127 passed |
| `npm run test:e2e` | 40 pass | 40 passed |
| `node tools/build-site.ts`, `node tools/build-single.ts` | Both files are made | Both made |
| `npx cap` (needed for `android:sync`) | Runs | **Fails: needs Node 24 or newer** |
| Levels 1-1, 1-2, 1-3 played by Claude at 390 by 844 | Winnable, flood equals preview | 3, 3 and 2 stars; river and rice matched the preview |
| Reload in the middle of level 1-3 | Progress is there | Year, rice and houses were there |
| Production build offline | Menu opens | Opened in Playwright Chromium |

Changed: `tools/make-media.ts` used `/tmp`, now the system's temporary folder (type-checked, not run: no ffmpeg here). `.gitattributes` keeps Linux line endings, so `gradlew` also runs after a checkout on Windows.

Fixed after playing, with browser tests:
1. After the last flood of a level or run, the line behind the result window still warned about a flood that would not come. It is empty now.
2. "1 rice in 1 floods" is now "1 rice in 1 flood", also in the numbers and the best run.
3. The first run of the web workflow was refused: `${{ github.ref }}` needed quotes inside `{ }`.

## Live website, 25 December 2026
Tested at https://ariful1slamarif.github.io/ekul-okul/ in Playwright Chromium, 390 by 844. GitHub Actions passed before publishing: 127 unit tests and 40 browser tests.

| Test | Expected | Actual |
|---|---|---|
| Landing page | Pictures, clip and links load | No broken pictures, clip plays, "Play now" opens the game, privacy page opens |
| Level 1-1 with a real drag | Three stars | Three stars |
| Reload | Progress is there | "Continue 1-2" |
| Offline, then reload | Menu opens, a level starts | Both worked |
| Errors and outside requests | None | None |
| Repository when signed out | Opens | Repository, README and pictures open |

## Android emulator, 25 December 2026
APK from GitHub Actions run 51786589913 (5.7 MB, SHA-256 `981ad924...b39529`), tried by `tools/android-check.py` in run 51788099444. **An emulator says nothing about speed, sound, vibration, heat or how touch feels.**

| Emulator | Result |
|---|---|
| Android 16 (API 36), WebView 133 | 24 of 24 passed: install, first start, all 7 menu pages and Back, level 1-1 won with a finger drag, home and return, killed and reopened with progress, airplane mode, turned sideways, largest system text, same APK installed again, Back leaves the app, no crash or script error |
| Android 11 (API 30), WebView 83 | 2 of 2 passed: installs, and explains that the phone needs an update. The game itself cannot run there |

| Found | Problem | Fix |
|---|---|---|
| WebView 83 | Blank screen | A message in English and Bangla. The app asks for WebView 99 or newer; versions between 83 and 133 were not tried |
| Largest system text | Lesson text cut off, menu labels overlapped | The app ignores system text larger than normal. People who need larger text do not get it |
| Screenshots | White bars above and below the dark game | Dark bars with light icons |
| Screenshots | Empty box after losing a level with a lesson | Box hidden, with a browser test |

Several emulator runs failed because of mistakes in the check script (wrong positions, wrong words). Those were corrected in the script.

**Signing key, fixed.** Every GitHub build used to be signed with a new key, so a newer APK could not be installed over an older one. Now one permanent key signs them all, the build stops if the key is wrong, and the version number rises with every build. Tested with build 51792117664 in emulator run 51792350966 (25 of 25 on Android 16, 2 of 2 on Android 11): version 1 was updated to version 6 in the middle of a level, and the progress was still there. Builds from before the permanent key must be removed first.

## Real phone: iQOO Z9 Turbo, 25 December 2026
Build 6, installed by hand by Ariful Islam, who reports that it works. The points below without a result were not reported one by one. This phone is faster than the mid-range phone the speed target is meant for.

| Test | Result |
|---|---|
| Install by hand, first start | Works |
| Drag and tap with a finger | |
| Vibration | |
| Sound and music on the phone speaker | |
| Back button and back gesture | |
| Close from recent apps, reopen: progress is there | |
| Airplane mode | |
| Turning the phone, notch, navigation bar | |
| 20 minutes of play: heat, slowdown | |
| Frame times during a flood (target 60 FPS) | Not measured: the phone could not be connected to adb |

## iPhone and Safari, 26 December 2026
No real iPhone was used. **A simulator says nothing about speed, sound, vibration, heat or how touch feels.**

| Test | Result |
|---|---|
| Browser tests in Safari's engine (Playwright WebKit 27.2) | 41 of 41 on a Mac, before the sound change. Since then they run on Linux before every publication. On Windows the 2 sound tests are skipped: WebKit there has no Web Audio |
| iOS app, Xcode 27.1, not signed | Builds |
| App on simulated iPhone 17 Pro and iPad Pro 13, iOS 26.5 | Closed and started three times each, English and Bangla: the menu was drawn every time. The app was not played, only started |
| Safari 26.5 on a simulated iPhone 17 Pro, test build, run 51984612166 | 9 of 9: menu, Awards, level 1-1 and 2-4 with three stars, no scrolling or zooming, no script errors, progress after a reload, offline copy ready |

In Safari the page itself sent the taps and drags. Apple's test driver puts a finger down in the right place, but the simulator never turned it into a tap.

| Found | Fix |
|---|---|
| Sound was started only when a finger touches the screen. Safari allows it when the finger lifts. After a phone call Safari calls the sound "interrupted", and the game did not wake it | Sound now also starts when the finger lifts, and wakes from every state. **Not confirmed on an iPhone:** in the simulator sound stayed off for every kind of touch |
| Publishing waited for a free Mac on GitHub and was cancelled | Safari's engine is tested on Linux; the Mac checks are started by hand |

One iPad picture was blank after 25 seconds. The longer check showed a slow simulator: the first start took up to two minutes there, and the menu always came.
