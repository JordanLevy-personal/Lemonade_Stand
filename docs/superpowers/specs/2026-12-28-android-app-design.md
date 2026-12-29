# Market Week for Android

Status: draft for Jordan's review, December 28, 2026. "Call" marks a choice made for them.

## Why

Jordan plays Market Week on an iPhone and wants to play it live with a friend who has an Android phone. Jordan asked for a real Android app that matches the iPhone app, not a wrapped website, and for a free way to share it without Google Play. This is part 3 of the work described in `2026-12-28-online-rooms-design.md`.

## Goals

- Everything the iPhone app does, on Android: solo markets, online rooms, Classic, saves, history, sound, the final report, portrait and landscape.
- The same rules, room service, drawings and recordings as the iPhone app.
- One file a friend can install, and install again to update without losing progress.

It would be a failure if the same market gave different numbers on Android, if updating the app wiped somebody's run, or if it felt like an iPhone app pasted onto Android.

## Not in this part

Google Play, automatic updates, tablet layouts, widgets, moving a solo save between phones, or any change to the rules or the room service.

## Approaches

**Screens**

1. **Kotlin with Jetpack Compose (chosen).** Its layout model and canvas are close to the SwiftUI and Canvas code in the iPhone app, so each screen and drawing has a direct counterpart.
2. Classic Android views. More code for the same result and no closer to the iPhone app.
3. A shared toolkit for both phones. This means replacing the finished iPhone app.

**Rules**

1. **Run the existing `engine.js` in QuickJS, a small JavaScript engine shipped inside the app (chosen).** The iPhone does the same with Apple's engine. A trial run on the Mac compared QuickJS with the engine Node uses: 252 days in 36 markets, 1,071 calls, no differences, about 2 ms per call. Phones will be slower, so measure it on one.
2. Google's `androidx.javascriptengine`. It runs in a separate process through the phone's own WebView, so behavior depends on what each phone has installed.
3. Rewrite the rules in Kotlin. Two copies would drift apart.

The library is `io.github.dokar3:quickjs-kt` 1.1.4 (Apache 2.0). It supports Android 6 and up and the newer 16 KB memory page phones. It is a small open-source project. It sits behind one class, so it can be replaced without touching the screens.

## How it fits together

New folder `android/` beside `ios/`. Kotlin files follow the iPhone files so the two are easy to compare.

| Part | Counterpart | Job |
| --- | --- | --- |
| Engine | `Simulation` in `mac/Market.swift` | Load `engine.js`, send an action, return a snapshot |
| Store | `Store` | Solo run, save file, history |
| Online store | `Online.swift` | Room connection, reconnecting, seat keys |
| Park | `Park`, `Walker`, `Daylight`, `Promenade` | Draw the boardwalk and everyone on it |
| Sound | `Sound.swift` | Music that follows the weather, effects, volume trims |
| Screens | `Phone*.swift`, `RunReport`, `RunHistory` | Welcome, counter, service, receipt, report, rooms |

- `npm run prepare:android` builds the engine, art and sound with the existing `mac/assets.mjs`. Nothing is copied by hand or edited for Android.
- Engine calls run off the main thread, one at a time and in order.
- The save has the same contents as the iPhone save. Write it to a temporary file and swap it in, so a crash cannot leave half a save. A save that cannot be read is kept and never overwritten.
- Online play uses the live service at `/ws/market` with the same messages and protocol number. No server change is expected. It never writes to the solo save.
- A friend who started in the browser can enter the room code in the app and take over their seat, which the room service already supports.
- Classic opens the public Classic page inside the app, as on iPhone.

## Where Android should differ

- The system Back button and gesture close a sheet, then leave the screen. They ask before leaving a live room. Leaving never gives up the seat.
- Sharing an invitation uses Android's share sheet.
- Lettering: the iPhone app uses Apple's rounded system font, which cannot ship on Android. Bundle Nunito, a free rounded font (call).
- Text and controls stay clear of cameras, rounded corners and navigation bars in every rotation.
- Music stops when the app is in the background and gives way to calls and other audio.
- Respect Android's text size, TalkBack and "remove animations" settings.
- Supports Android 8 and newer (call).

## Sharing it

- One signed APK. Expect about 25 MB, because the soundtrack is about 12 MB.
- Post it as a release on the game's public GitHub repository, so the friend gets a link to download (call). Nothing is posted until Jordan says so.
- Android installs an update only if it is signed with the same key. Keep the key out of Git and outside the project, and have Jordan back it up. If it is lost, the friend must uninstall, which deletes their solo progress.
- The friend taps the file and allows installs from that source.
- **Google's new rule.** From 2027 Google plans to require registered developers worldwide on certified Android phones, including for apps installed outside Play. It offers a free account for sharing with up to 50 devices. It needs a Google account with 2-step verification and a payments profile holding a legal name and address, but no government ID. Without it, the friend would have to complete a one-time setup with a one-day wait. Google's pages give no US date beyond "2027". Nothing is needed for the first version. Jordan would need to create the account personally.

## Order of work

1. Engine, save and a plain playable solo day, with results matched to the shared test files.
2. The boardwalk, customers, daylight and service, in both orientations.
3. All solo screens, sound, history and the final report.
4. Online rooms.
5. Signed APK and a trial install.

Each step is playable in the emulator. If time runs short, the friend can already play in their browser.

## Checking it

- The engine in the app returns the same results as `ios/Tests/rooms.json` and the saved solo markets already used in tests.
- Saves survive closing the app, updating it, and a damaged file.
- Side-by-side pictures of each screen on iPhone and Android, in portrait and landscape, including four people with long names.
- A full online week between the emulator and the iPhone simulator, including a server restart and the app being closed by the system.
- Service stays smooth and engine calls stay quick on a real phone. The emulator cannot prove this. The friend's phone is the only Android phone available, so its first install is a real test.
- Run the playtest telemetry review before finishing.

## Left to the builder

File layout inside `android/`, the audio player, animation details, wording for Android-only messages, and which emulator sizes to check.
