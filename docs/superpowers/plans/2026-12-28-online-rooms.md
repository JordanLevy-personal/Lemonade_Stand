# Online Market Week Rooms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two to four people on web and iPhone play one live Market Week game, and can stop and resume it later.

**Architecture:** The server owns each room, resolves every day with the shared engine and saves it before broadcasting. It sends each person a *sealed season*: an ordinary `Season` with their stand first, rivals' secrets blanked, and the values that depend on the hidden market number supplied by the server. Existing screens keep treating seat 0 as "you".

**Tech Stack:** TypeScript, React 19, Node 22 with `ws` and `node:sqlite`, Vitest, SwiftUI with JavaScriptCore and `URLSessionWebSocketTask`.

**Spec:** `docs/superpowers/specs/2026-12-28-online-rooms-design.md`

## Global Constraints

- Solo runs, solo saves (`lemonade.market-week.v1`, `MarketWeek-v1.json`), the Mac app and Classic `/ws` keep their current behavior.
- One set of rules. No copy of the engine in the server, web client or Swift.
- New orders use edition 3.
- Rooms hold 2 to 4 people. Defaults are 7 days and Free picks (`draft`). No computer rivals.
- Codes are six characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, from `node:crypto`.
- Scouting a person costs 50¢, once a day, shows yesterday's full order, unavailable on day one.
- Rooms are deleted after 30 days without activity.
- An outdated app sees "Update Market Week to play online".
- CSS only in `src/season/App.css`. No inline styles or Tailwind.
- Same iPhone bundle ID, `xyz.jordanlevy.marketweek`.

## Decisions made while planning

- **The market number stays secret until the last day closes.** Typing it into a solo run would reveal the whole week's weather, prices and picks. The server sends today's market, picks and tasting panel instead.
- **`service` is not a stored state.** The room saves when the day opened. Each device plays the day from that moment, so a restart needs no timer. Stored phases are lobby, planning, receipt and finished.
- **One extra message, `look`,** so the join screen can show free sellers and away seats before joining.
- **Names** are 1 to 12 characters, unique in the room, and cannot be "You". Standings on both platforms look stands up by name.
- **The default seller is called Lou** where people choose a character. The artwork is unchanged.

## Review Focus

1. A tap that arrives late or twice (lock or ready for a day already played) must do nothing. Task 3.
2. The last missing person reconnects after everyone has locked: the day opens at that moment. Task 3.
3. The same seat open in two tabs: the newest wins, and the old one stops instead of fighting to reconnect. Task 4.
4. Yesterday's unfinished edits must not be restored into today's order. Task 2.
5. An iPhone locked during service returns to the current moment or the receipt, not where it paused. Task 8.

---

### Task 1: Any seat can be a person

**Files:** Modify `src/game/season/{types,season,market,insights}.ts`. Test: `src/game/season/people.test.ts`, `src/game/season/golden.test.ts`.

**Interfaces, produced:**
- `Stand.seller?: Seller`, `sellers = ['Lou','Pip','Bea','Sol'] as const`, `type Seller`
- `createSeason(config: Config, people?: { name: string; seller: Seller }[]): Season`. Solo omits `people`.
- `openDay(run: Season, moves: Move[]): Season`. People hold the first `moves.length` seats, computer rivals the rest.
- `checkMove(run: Season, move: Move, seat: number): Stand` returns the paid-up stand or throws a readable error.
- `playDay(run, move)` becomes `openDay(run, [move])`.
- `Season.sealed?: { market: Market; offers: Perk[]; panel: Recipe[]; notes: string[] }`, honored by `today`, `offersFor`, `morning` and `feedback`.
- `feedback(run, day, seat = 0)`; `resolveDay(..., mode, lastDay, seat = 0)`.
- `morning()` adds `scouting: { open: boolean; hint: string; subject: string }`.

- [x] Before editing the engine, write `golden.test.ts`: play 6 solo configurations (0 to 3 rivals, all three variants, 7 and 14 days) with picks, gear, split batches and scouting; assert an FNV-1a hash of each final season plus every `morning` and `feedback`. Record hashes from the unmodified engine. Run: PASS.
- [x] Write `people.test.ts`:
  - two people play 7 days through `openDay`, each with their own picks and purchases
  - identical orders over 300 seeds sell within 3% of each other by seat
  - `checkMove` rejects an unoffered pick, an unaffordable batch, scouting yourself, and scouting a person on day one
  - seat 1 can scout seat 0 on day two, pays $0.50, and `morning` shows yesterday's mix
  - 1 or 5 people for a room, duplicate names: `createSeason` throws
- [x] Run it: FAIL. Implement. Run both files plus the existing season tests: PASS.
- [x] Commit.

### Task 2: The sealed view and messages

**Files:** Create `src/game/season/online.ts`. Test: `src/game/season/online.test.ts`.

**Interfaces, produced:**
- `PROTOCOL = 1`
- `RoomView { version; code; phase: 'lobby'|'planning'|'receipt'|'finished'; days; variant; people: RoomSeat[]; run?: Season; order?: Move; scout?: number; elapsed?: number }`, `RoomSeat { seat; name; seller; host; here; locked; ready }`, viewer first
- `sealSeason(run: Season, viewer: number, open: boolean, scout?: number): Season`
- `readMove(input: unknown): Move` copies only known, correctly typed fields
- `seatSession(view: RoomView, saved?: { day: number; draft: Draft }): Session`
- `ClientMessage`, `ServerMessage` unions

- [x] Tests, each on a real two and three person game:
  - viewer is seat 0, named "You"; winners, stockouts and scout targets point at the same people as the room's own record
  - before the finish, `JSON.stringify(view)` lacks the seed and each rival recipe is zeros; a rival's locked order is nowhere in it
  - the scouted rival's previous order is complete, other rivals' stay blank
  - untested tastes are zero, and present for days the viewer owned a tasting kit
  - after the last day everything is revealed
  - `morning`, `quote`, `accounts`, `promenade`, `reputationTrail` give the viewer's correct numbers from the view
  - `readMove` drops unknown keys and rejects numeric strings, arrays and missing recipes
  - `seatSession` ignores a draft saved on another day and repairs an unaffordable one
- [x] FAIL, implement, PASS, commit.

### Task 3: Rooms that survive a restart

**Files:** Create `server/market/store.ts`, `server/market/rooms.ts`. Test: `server/market/rooms.test.ts`.

**Interfaces, produced:**
- `RoomStore(path)`: `load(code)`, `save(room, now)`, `expire(before)`, `remove(code)`, `close()`. Table `rooms(code TEXT PRIMARY KEY, state TEXT, active INTEGER)`.
- `Rooms(store, now)`: `create`, `look`, `join`, `take`, `resume`, `start`, `lock`, `unlock`, `scout`, `ready`, `leave`, `away`, `view(code, seat)`. Mutations save first and then replace the in-memory room.
- Seat keys are 32 random bytes; only a SHA-256 hash is stored.
- `RoomError(code, message)` with codes `update`, `gone`, `moved`, `replaced`, `limit`, `invalid`.

- [x] Tests: full week for two and for four; everyone locking in any order; unlock before the last lock; day waits for an away person and opens on return; next morning waits the same way; reopening the database in each phase; late and repeated `lock`/`ready` are ignored; seat takeover invalidates the old key; taking a seat that is present is refused; wrong key; duplicate name and seller; fifth person; joining after the start; host leaving the lobby; a failing save changes nothing; 30-day expiry.
- [x] FAIL, implement, PASS, commit.

### Task 4: The `/ws/market` service

**Files:** Create `server/market/service.ts`. Modify `server/socket-server.ts` (route upgrades by path), `server/index.ts`, `server/ws-shim.d.ts`. Test: `server/market/service.test.ts`.

**Interfaces, produced:** `createMarketService({ path, now, heartbeatMs, logger }): { accept(request, socket, head); close() }`. `createLanServer` accepts `marketDatabasePath`, defaulting to `./data/market-rooms.sqlite` or `MARKET_DB_PATH`.

- [x] Tests over real sockets: create, look, join, play a day; a rival never receives the locked order; server stopped and restarted on the same file mid-game; an old protocol gets the update message; malformed and oversized messages leave others playing; five wrong codes close the socket; a second tab replaces the first with close code 4001; a silent connection is marked away; Classic still works on `/ws` and `/`.
- [x] FAIL, implement, PASS, commit.

### Task 5: Shared day screen on the web

**Files:** Create `src/season/MarketDay.tsx`. Modify `Season.tsx`, `Counter.tsx`, `Receipt.tsx`, `Park.tsx`, `StaffedCart.tsx`, `Setup.tsx`.

**Interfaces, produced:** `MarketDay({ session, elapsed, street, title, openMenu, description, counter, transport, receipt })`. `Counter` takes optional `action` and `scout`. `Receipt` takes optional `action`. Art uses `stand.seller ?? stand.name`.

- [x] Existing `Season.test.tsx` passes unchanged. Commit.

### Task 6: Playing with a friend on the web

**Files:** Create `src/season/online/{link.ts,rooms.ts,Online.tsx,Lobby.tsx}`. Modify `Season.tsx`, `src/season/App.css`. Test: `src/season/online/Online.test.tsx`.

**Interfaces, produced:** `openLink(handlers)` reconnects after 0.5, 1, 2, 4, then 8 seconds, checks a silent connection every 20 seconds, and stops on `moved`, `replaced`, `gone` and `update`. Remembered rooms live in `lemonade.market-rooms.v1`. Links use `?play=market&room=CODE`.

- [x] Tests with a fake socket: create, lobby, start; lock, waiting and take back; reconnect banner; drafts survive a reload and never leave the device; solo save bytes unchanged after an online week; missing server on the standalone build hides the button.
- [x] FAIL, implement, PASS. Look at it at 390×844 and 1280×800. Commit.

### Task 7: iPhone connection and state

**Files:** Modify `mac/bridge.ts`, `mac/Market.swift`, `mac/Park.swift`, `ios/MarketWeek/RunReport.swift`. Create `ios/MarketWeek/Online.swift`. Test: `ios/Tests/OnlineTests.swift`, `src/game/season/bridge.test.ts`.

**Interfaces, produced:** bridge action `{ kind: 'room', data: { view, saved? } }` seats the session so `draft`, `fit` and `exportRun` work as in solo. `OnlineStore: Store` shares audio, never writes the solo save, and overrides `open`, `next`, `scout`, `returnHome`.

- [x] Bridge test: a sealed view produces a `game` whose bill, offers and closed day match the web's. Swift test: decode, edit, receipt and report from a recorded view. Commit.

### Task 8: iPhone screens

**Files:** Create `ios/MarketWeek/PhoneOnline.swift`. Modify `PhoneApp.swift`, `PhoneWelcome.swift`, `PhoneService.swift`, `PhoneReceipt.swift`, `PhoneCounter.swift`, `PhonePanel.swift`, `PhoneFinale.swift`, `Investments.swift`, `ios/project.yml` (build 9).

- [x] Online start, lobby with share link, waiting, reconnecting. Service has no pause or speed and follows real time through backgrounding. Portrait and landscape. Existing and new iOS tests PASS; `npm run test:mac` PASS. Commit.

### Task 9: Play it for real

- [x] Two browsers play a week with a server restart mid-planning and mid-service.
- [x] The iPhone simulator and a browser play a week together, including backgrounding the app.
- [x] Fix what turns up, with a test for each fix.

### Task 10: Finish

- [x] Run `playtest-telemetry-review` and apply it. Update `README.md`, `AGENTS.md` guidance, `docs/deployment/hetzner-vps.md` and `docs/market-week-decisions.md`.
- [x] Full suite, lint, web build at `/games/lemonade-stand/play/`, standalone build. Open a pull request.
