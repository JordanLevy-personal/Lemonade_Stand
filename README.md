# Roguelike Lemonade Stand

Run a lemonade stand, adjust your recipe for the weather, stock ingredients and set a price before the crowd arrives. Play classic solo, host a multiplayer room or try the local Market Week experiment.

## Run locally

Use Node 22.12+ and npm 10+. The project pins the Node 22 line in `.nvmrc`.

- `npm ci` installs dependencies.
- `npm run dev:lan` starts the client and the room server. Open the client URL and use the lobby for classic solo or multiplayer.
- `npm run dev` is sufficient for Market Week. Select **Try Market Week** in the lobby or add `?play=market` to the client URL.
- `npm run build:season` creates a self-contained `output/market-week.html` that plays offline. Open that file in a browser.

## Market Week for iPhone

Market Week runs offline on iOS 17 or later. **Classic · Online** on the setup screen opens the deployed original game, including solo play and multiplayer rooms. It needs a connection. Its web storage is separate from Safari and the native save. Use the market menu and **Back to setup** to switch without replacing a run.

On iPhone and web, ingredient prices show the market range and the change since yesterday. Tap **Stock up** on the phone to buy extra supplies. **Gear & scouting** lets you reserve equipment until opening or pay to reveal a rival's planned flavor and last recipe. Scouting is final after confirmation. A purchase lasts for the run and cannot duplicate an upgrade you drafted. The no-upgrade comparison excludes equipment.

Compare your recipe to the crowd after service. **Past mixes** brings back your own recipes in that weather. The market number influences local tastes. Drafts still arrive on the usual days, with an available complement included when possible. Receipts compare sales with the same visitors without your demand boosts. Pair counts can overlap. Daily profit includes changes in pantry value at weighted cost, and all stock is written off at the end. Earlier resolved mornings retain their original rules and older archived graphs show cash changes.

Rotate to either side for landscape play. Turn off Portrait Orientation Lock if it stays upright. Your draft, pause state and playback speed carry across rotation. It shares the Mac version's simulation, music, art, upgrades and rivals. Saves and scores live on each device separately. Music follows Silent mode. Tap the music notes to change tracks or adjust the mix. The speaker toggles mute.

Try market **2** with **Free picks** and **Bea**. Choose **Ice house** and **Strawberry**, then try four ice per cup. In portrait, swipe up to set the batch size and price. In landscape, scroll the forecast and recipe columns independently. The bottom bar shows how much cash will remain. After opening, tap pause to read reactions or **See receipt** to skip ahead. The menu pauses service and offers sound settings and a deliberate return to setup. The corner star shows projected closing reputation from ratings so far, with the change since opening. People who buy elsewhere do not rate your lemonade. An open stand that sells nothing takes its usual penalty at close.

The last day opens the run report. Switch between cash, daily profit, cups and reputation. Tap or drag across the graph to inspect each stand on a given day. Scroll down for cost, flavor, customer and upgrade totals. Opening a stand commits the day, so interruption returns to the receipt or final report. Use **Daily ledger** from the menu or report to share the current JSON. The trophy on the setup screen opens **Compare runs**. Replay the same number, length and rivals to compare strategies. **View graphs and results** opens a saved finish when a matching ledger is available.

### Local iPhone playtests

The app saves the active run as decisions and replays them with the bundled rules. Replacing a run stores its played days in a separate JSON ledger under `Library/Application Support/MarketWeek-History`, even if you stopped early. Starting a blank run adds no sample. Replays of the same market count separately. Archived runs are for analysis and cannot be resumed. Completed scores remain in Compare runs. Nothing is uploaded.

On a Mac with Xcode and a paired development phone, use `npm run playtests:ios -- --device "<device name or ID>"`. This copies the app’s Application Support directory into a fresh, ignored `data/phone-*` directory and writes a private `report.json` there. Use `npm run playtests:ios -- --folder "<copied Application Support directory>"` to reanalyze an existing snapshot. Use the game revision installed on the phone to replay the active save. Archived results come directly from the retained ledgers.

Analyze one snapshot at a time. It includes the active run and earlier ledgers. The report keeps scores from old versions that have no ledger separate from the count of detailed runs. Check which upgrades were owned, active and had an effect alongside prices, stockouts, satisfaction and rival results. Uninstalling the app removes local history, so copy it first.

### Building the iPhone app

With Xcode, the iOS SDK and XcodeGen installed, run `npm ci` and `npm run prepare:ios`. This generates `ios/MarketWeek.xcodeproj` and bundles the rules, images and audio. Regenerate after changes to project membership, assets or the TypeScript simulation. Keep signing settings local.

- `npm run build:ios` builds the simulator app.
- In Xcode, choose the **MarketWeek** scheme and an iPhone simulator, then use **Product → Test** for the native scenarios. They exercise save recovery, 7/14/30-day runs, visitor outcomes and the packaged audio.
- For a device, choose your development team and an attached iPhone, then use **Product → Run**. Reinstall over the same bundle identifier to retain the local run. A development installation depends on its provisioning profile.

## Market Week for Mac

On macOS 14 or later with the Xcode command line tools, run `npm ci` and `npm run build:mac`. Open **output/Market Week.app**. The build targets the Mac running Node and is locally signed. It runs offline. The app uses SwiftUI and Canvas for the window and animation, AVAudioEngine for playback and JavaScriptCore for the shared Market Week rules. Classic rooms and multiplayer remain in the web game.

For a quick look, enter market **2**, keep **Free picks** and **Bea**, then pick **Ice house** and **Strawberry** with four ice per cup. Stock three cups for a quick sellout. Watch a customer take a sip and carry the cup away. A customer who misses the last cup may try another stand. Press Space to pause or use **2×**, **4×** or **See receipt**.

Click the song title to switch between **Loose Change** (composed in Cuecraft) and **Penny Pier** (generated with Sound). Use the sliders for separate music and effects levels. Shift-Command-M toggles mute. The two original loops are bundled in `mac/Music`. The five short effects and their synthesizer are in `mac/Effects`.

The app saves the current run and scores under `~/Library/Application Support/Market Week/MarketWeek-v1.json`, independent of the browser. Opening a stand commits the day's results before playback. If you quit mid-sale you return to the receipt. Use **Ledger → Export run data** to save a local JSON copy. Audio settings stay on this Mac.

`npm run test:mac` builds an isolated test app, exercises the shared rules, save recovery, visitor paths, ledger and audio, and writes stills and a short mixer capture to `output/verification`. This check plays sound through the current output device.

## Compare the rules

Try **seven days against Bea on market 2**. The first morning is hot with a berry festival. Consider whether to buy an ice house, play for repeat orders or prepare for more expensive lemons later. Pick one flavor each morning. Specialty flavoring is paid upfront for the whole batch. Unused lemons, sugar and ice carry over. The highest final cash wins, with reputation breaking ties.

Choose **Compare runs** at the end. Keep the same number, length and rivals to see comparable results. Change only the upgrade rule. Both draft modes offer the same opening choices, available to all stands. Weather, prices and simulated visitors use independent random streams. Competition changes who wins each sale.

| Rule | Upgrade decision |
| --- | --- |
| No upgrades | Price, product, inventory and reputation only |
| Free picks | Take one of three or pass |
| Paid picks | Take one of the same three for $2 or pass |

In seven days the offers appear on days 1 and 4. Fourteen days give four offers, and thirty days give six. Picks expire at the end of the run. Select up to three rivals or turn them all off. Pip competes on price, Bea sells specialty drinks and Sol responds to the local favorite. Their orders depend on public conditions, their own stock and previous receipts.

The browser stores one current run and completed scores under `lemonade.market-week.v1`. Closing during service restores the committed receipt. Storage is separate for each browser and origin and can be unavailable in restricted viewers. Use **Daily ledger → Download run data** before replacing a run to keep its complete JSON record. The export is local and does not contact the room server. See [the playtest catalog](docs/playtest-data-catalog.json).

## Implementation and checks

Classic sessions run through `src/App.tsx`, `src/game/engine.ts` and the WebSocket room service in `server/`. Market Week uses the same balance data, recipe checks, customer counts, reputation helpers and RNG. The local controller, market rules, rivals and save replay are in `src/game/season/`. The client and standalone entry live in `src/season/`.

- `npm run test:run` runs Vitest.
- `npm run build` type-checks and bundles the client.
- `npm run lint` runs ESLint.
- `npm exec -- tsx scripts/compare-seasons.ts` reports seven-day results by style over 100 seeds, with each strategy playing both alternatives.
- `npm exec -- tsx scripts/compare-picks.ts` compares a single opening perk with passing, holding the same seed and opponent. The test seat passes on day four. Individual perk rows force that one perk even when it was absent from the draw. The policy row uses only choices the rival strategy would make from the actual draw, including passes. These experiments measure outcomes under scripted play.
