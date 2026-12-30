# Roguelike Lemonade Stand

Run a lemonade stand, adjust your recipe for the weather, stock ingredients and set a price before the crowd arrives. Play Market Week alone or live with friends on the web, iPhone and Android, or play the classic game.

## Run locally

Use Node 22.12+ and npm 10+. The project pins the Node 22 line in `.nvmrc`.

- `npm ci` installs dependencies.
- `npm run dev:lan` starts the client and the room server. Open the client URL and use the lobby for classic solo or multiplayer.
- `npm run dev` is sufficient for solo Market Week. Select **Try Market Week** in the lobby or add `?play=market` to the client URL.
- `npm run build:season` creates a self-contained `output/market-week.html` that plays offline. Open that file in a browser.

## Play Market Week online

Two to four people can share a market on the web, iPhone and Android. Choose **Play online**, then **Create a room**, and send the code or link. Everyone plans in private and locks in an order. The day opens when the last order is in, and everyone watches it on the same clock. The next day starts when everyone is ready.

- Leaving, losing signal or closing the app keeps your seat. The game waits. Reopen the app or link, or pick the game under **Your rooms**.
- On a new device, enter the code and choose **I’m <name>**. This works while that seat is away, and it moves the seat.
- In a room, scouting shows what someone stocked yesterday, including their mix. It opens on day two.
- The market number stays hidden until the last day closes, because replaying it alone would show the week ahead.
- A room is deleted 30 days after anyone last used it.

The room service checks and resolves every order. A device receives only what its player may see. The solo run is separate and still works offline.

To test locally, run `npm run dev:lan`. A debug iPhone build connects to a local service with the launch arguments `-roomServer ws://127.0.0.1:3001/ws/market`. For Android, run `adb reverse tcp:3001 tcp:3001` and build with `./gradlew assembleDebug -ProomServer=ws://127.0.0.1:3001/ws/market`.

## Market Week for iPhone

Solo Market Week runs offline on iOS 17 or later. **Play online** opens live rooms. **Classic** on the setup screen opens the deployed original game, including solo play and multiplayer rooms. It needs a connection. Its web storage is separate from Safari and the native save. Use the market menu and **Back to setup** to switch without replacing a run.

Open tomorrow’s forecast to see the odds, expected foot traffic and overnight lemon losses. Tap **Stock up** on the phone or open the web shopping list. Unprotected ice melts. Ants may take sugar above 20 a night, or 100 with jars. Exposed lemons lose 10–25% overnight depending on tomorrow’s weather. Unused stock is written off after the final day.

**Gear & scouting** offers one equipment purchase per morning in the two draft modes. Change your mind until opening. Equipment lasts for the run. A $7 fridge keeps 40 lemons and a $7 freezer keeps 60 ice, for 50¢ a night each. You can own both, and each has its own switch. A new one comes switched on, and they stay how you left them. A $7 second pitcher lets you split a batch between two flavors at one price. A $4 tasting kit measures the closing crowd and samples eight local tastes on future mornings. Confirming a 50¢ scouting report commits the fee for that day. You get the actual menu, price and quantity plus the previous mix when available.

Change **Your price** at any moment while the stand is open. The sign changes at once, the day carries on, and everybody pays what the sign says when they reach your stand. Only you can pause the street. The day stops once, at noon, when you can make more cups with supplies at 25% extra. The panel says why people passed you by that morning. The receipt runs from sales to cash to profit, including stock used up from earlier days. It shows what your price changes, extra cups and recipe were worth by playing the day again without them. **Flyers** cost $3 and bring people tomorrow who prefer the drink you print. More come when the weather draws a crowd. They try you first and leave an unhappy rating if you’ve sold out. Closing the app keeps the stand open at the same moment.

About one day in three brings an event. The receipt tells you the evening before that a carnival, a fun run, a town fair or road works are coming, and the counter says it again. The news is about who will be there. What they like, how many come and what they can spend is yours to work out, and the receipt explains it afterwards. You hear about a tour bus at noon, two hours ahead. A sudden shower comes without warning. The street carries on through both.

Read reactions and use **Past mixes** to recall your own recipes in this weather. Only measured days contribute exact taste readings. A drink loses appeal on its third consecutive day. Rest it for a day or draft **House special** to specialize in your lead flavor. Watch for a rival's next move at closing. The receipts also compare sales with the same visitors without your demand boosts. Pair counts can overlap. Daily profit includes changes in pantry value at weighted cost. Markets started before these rules finish with the old ones.

Rotate either way during service. The street extends to the screen edges and the controls clear the camera. The clock runs from 8 AM to 6 PM through sunshine, heat, cloud or rain. Your draft, pause state and speed carry across rotation. Each device keeps its own saves and scores. In the market menu choose **Automatic** for weather and event music, or select any song to keep it across days and launches. A previous song choice stays pinned. The game respects Silent mode.

Try market **2** with **Free picks** and **Bea**. Choose **Ice house** and **Strawberry**, then try four ice per cup. In portrait, swipe up to set the batch size and price. In landscape, scroll the forecast and recipe columns independently. The bottom bar shows how much cash will remain. After opening, tap pause to read reactions or **See receipt** to skip ahead. The menu pauses service and offers sound settings and a deliberate return to setup. The corner star shows projected closing reputation from ratings so far, with the change since opening. People who buy elsewhere do not rate your lemonade. An open stand that sells nothing takes its usual penalty at close.

The last day opens the run report. Cash, price and cost per cup, daily profit and reputation stack over the same days. Tap or drag sideways to read them all on one day, and hide the ones you don’t need. Scroll down for cost, flavor, customer and upgrade totals. Opening a stand commits the day, so interruption returns to the same moment on the street, the receipt or the final report. Use **Daily ledger** from the menu or report to share the current JSON. The trophy on the setup screen opens **Compare runs**. Replay the same number, length and rivals to compare strategies. **View graphs and results** opens a saved finish when a matching ledger is available.

### Local iPhone playtests

The app saves the active run as decisions and replays them with the bundled rules. Replacing a run stores its played days in a separate JSON ledger under `Library/Application Support/MarketWeek-History`, even if you stopped early. Starting a blank run adds no sample. Replays of the same market count separately. Archived runs are for analysis and cannot be resumed. Completed scores remain in Compare runs. Nothing is uploaded.

On a Mac with Xcode and a paired development phone, use `npm run playtests:ios -- --device "<device name or ID>"`. This copies the app’s Application Support directory into a fresh, ignored `data/phone-*` directory and writes a private `report.json` there. Use `npm run playtests:ios -- --folder "<copied Application Support directory>"` to reanalyze an existing snapshot. Use the game revision installed on the phone to replay the active save. Archived results come directly from the retained ledgers.

Analyze one snapshot at a time. It includes the active run and earlier ledgers. The report keeps scores from old versions that have no ledger separate from the count of detailed runs. Check which upgrades were owned, active and had an effect alongside prices, stockouts, satisfaction and rival results. Uninstalling the app removes local history, so copy it first.

### Building the iPhone app

With Xcode, the iOS SDK and XcodeGen installed, run `npm ci` and `npm run prepare:ios`. This generates `ios/MarketWeek.xcodeproj` and bundles the rules, images and audio. Regenerate after changes to project membership, assets or the TypeScript simulation. Keep signing settings local.

- `npm run build:ios` builds the simulator app.
- In Xcode, choose the **MarketWeek** scheme and an iPhone simulator, then use **Product → Test** for the native scenarios. They exercise save recovery, 7/14/30-day runs, visitor outcomes and the packaged audio.
- For a device, choose your development team and an attached iPhone, then use **Product → Run**. Reinstall over the same bundle identifier to retain the local run. A development installation depends on its provisioning profile.

## Market Week for Android

The Android app has the iPhone app’s solo play offline, live rooms, Classic, both orientations, art and music. Its solo markets still use the edition 3 rules, without events, noon calls, flyers or the new cold storage. It needs Android 8 or later. Saves, scores and ledgers stay on the phone. Share a ledger from the market menu or the report. It is distributed as an APK, not through Google Play, so the phone asks to allow installs from wherever the file was opened.

### Building the Android app

Install JDK 21 and the Android SDK with platform 37.2. Set `JAVA_HOME`, and put `sdk.dir` in `android/local.properties` or set `ANDROID_HOME`.

- `npm run test:android` prepares the shared engine, art and sound, then runs the native tests against the same engine file and room fixture as the iPhone.
- `npm run build:android` builds `android/app/build/outputs/apk/release/app-release.apk`. Without a signing key it is unsigned and will not install.
- Raise `versionCode` in `android/app/build.gradle.kts` for every version you hand out. Use the same signing key each time. Android refuses an update signed with another key, and removing the app first deletes its saves.
- The key is read from `~/.marketweek/signing.properties`, with `storeFile`, `password` and `alias`. Keep that folder backed up and out of Git.

Some emulators draw icons as flat squares with their OpenGL driver. `adb shell setprop debug.hwui.renderer skiavk` and restarting the app fixes that.

## Market Week for Mac

On macOS 14 or later with the Xcode command line tools, run `npm ci` and `npm run build:mac`. Open **output/Market Week.app**. The build targets the Mac running Node and is locally signed. It runs offline. The app uses SwiftUI and Canvas for the window and animation, AVAudioEngine for playback and JavaScriptCore for the shared Market Week rules. Classic rooms and multiplayer remain in the web game.

For a quick look, enter market **2**, keep **Free picks** and **Bea**, then pick **Ice house** and **Strawberry** with four ice per cup. Stock three cups for a quick sellout. Watch a customer take a sip and carry the cup away. A customer who misses the last cup may try another stand. Press Space to pause or use **2×**, **4×** or **See receipt**.

Use the music menu to follow weather and events or pin a song. The Mac and iPhone players have separate music and effect levels. Shift-Command-M toggles mute on Mac. **Loose Change** (Cuecraft) and **Penny Pier** (Sound) are in `mac/Music`. The new Sound recordings **Rain Check**, **High Tide**, **Berry Parade** and **Freewheel** share the MP3s in `src/season/music` with the browser player. The five short effects and their synthesizer are in `mac/Effects`.

The app saves the current run and scores under `~/Library/Application Support/Market Week/MarketWeek-v1.json`, independent of the browser. Opening a stand commits the day's results before playback. If you quit mid-sale you return to the receipt. Use **Ledger → Export run data** to save a local JSON copy. Audio settings stay on this Mac.

`npm run test:mac` builds an isolated test app, exercises the shared rules, save recovery, visitor paths, ledger and audio, and writes stills and a short mixer capture to `output/verification`. This check plays sound through the current output device.

## Compare the rules

Try **market 2 against Bea**. The first morning is hot with a berry festival. Try drafting Ice house or saving cash for a second pitcher. Specialty flavoring is paid upfront for every cup assigned to that flavor. Each pitcher can sell out independently. The highest final cash wins, with reputation breaking ties.

Choose **Compare runs** at the end. Keep the same number, length and rivals to see comparable results. Change only the upgrade rule. Both draft modes offer the same opening choices, available to all stands. Weather, prices and simulated visitors use independent random streams. Competition changes who wins each sale.

| Rule | Upgrade decision |
| --- | --- |
| No upgrades | Price, product, inventory and reputation only |
| Free picks | Take one of three or pass |
| Paid picks | Take one of the same three for $2 or pass |

In seven days the offers appear on days 1 and 4. Fourteen days give four offers, and thirty days give six. Picks expire at the end of the run. Select up to three rivals or turn them all off. Pip competes on price, Bea sells specialty drinks and Sol responds to the local favorite. They can buy gear and react to the last receipt. Changing today's order cannot change the plan they announced.

The browser stores one current run and completed scores under `lemonade.market-week.v1`. Closing during service restores the committed receipt. Storage is separate for each browser and origin and can be unavailable in restricted viewers. Use **Daily ledger → Download run data** before replacing a run to keep its complete JSON record. The export is local and does not contact the room server. See [the playtest catalog](docs/playtest-data-catalog.json).

## Implementation and checks

Classic sessions run through `src/App.tsx`, `src/game/engine.ts` and the WebSocket room service in `server/`. Market Week shares the weather profiles, business clock, recipe checks, crowd sizes and RNG. Its local controller, reputation rules, rivals and save replay are in `src/game/season/`. `online.ts` there defines the room protocol and each player’s view, and `server/market/` runs the rooms. The client and standalone entry live in `src/season/`. See [the design choices and matched games](docs/market-week-decisions.md) for the tradeoffs, limitations and reproduction commands.

- `npm run test:run` runs Vitest.
- `npm run build` type-checks and bundles the client.
- `npm run lint` runs ESLint.
- `npm run compare:decisions -- 31001 200 14 oldClassic,newClassic,oldBasic,newBasic` runs paired 14-day markets with the review strategies and writes newline-delimited results. Omit the last two arguments for the full 7/14/30-day suite.
- `npm exec -- tsx scripts/compare-seasons.ts` reports seven-day results by style over 100 seeds, with each strategy playing both alternatives.
- `npm exec -- tsx scripts/compare-picks.ts` compares a single opening perk with passing, holding the same seed and opponent. The test seat passes on day four. Individual perk rows force that one perk even when it was absent from the draw. The policy row uses only choices the rival strategy would make from the actual draw, including passes. These experiments measure outcomes under scripted play.
