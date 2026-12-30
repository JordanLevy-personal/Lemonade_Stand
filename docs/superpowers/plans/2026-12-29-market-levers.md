# Market levers implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. Jordan approved building it straight through on December 29, 2026.

**Goal:** Add the noon call, flyers, ants and jars, and a separate fridge and freezer to Market Week on web and iPhone.

**Architecture:** The shared engine gains edition 4. A day still settles in one pass. It can also stop at noon, which gives clients the morning half, and `plan.noon` stores the call so replay stays exact. Web and iPhone read the same facts from `insights.ts`.

**Tech stack:** TypeScript, React, Vitest, SwiftUI, JavaScriptCore.

**Spec:** `docs/superpowers/specs/2026-12-29-market-levers-design.md`

## Global constraints

- Editions 2 and 3 replay exactly. `golden.test.ts` hashes do not change.
- `Config.rules` is `4` or absent. Absent means edition 3. Rooms, Android and Mac leave it out.
- Customer budgets and tastes never reach the noon panel.
- Based on PR #47 (`codex/cup-limit`).
- CSS only in the season stylesheet. No Tailwind. CSS keyframes for motion.
- Phone data stays out of Git.

## Fixed names

- `Equipment` adds `fridge`, `chest` (shown as Freezer) and `jars`. `freezer` stays the Ice house perk.
- `Plan` adds `cold?: 'fridge' | 'chest'`, `flyer?: Flavor`, `noon?: NoonCall`.
- `NoonCall = { kind: 'hold' } | { kind: 'price', price } | { kind: 'more', flavor, cups }`.
- `Stand` adds `fridge`, `chest`, `jars` and `invited?: { flavor, low, high }`.
- `DayResult` adds `noon?: { sold, sales, left, price, purchases, spend }` and `letDown?: number`.
- `Visit` adds `flyer?: number`, the seat that invited them.
- `quote` covers the whole day. `quote.available` is every cup stocked, noon included. `plan.cups` stays the morning order.

## Review focus

1. The app closes between opening and the noon call. It must return to the same noon.
2. A noon restock costs more than the cash on hand. It must be refused without changing the save.
3. A flyer is bought, then the stand stays closed the next day. Guests go to other stands and nothing crashes.
4. A saved edition 3 game opens in the new build. It finishes under the old rules with the old refrigerator.
5. Happy hour discounted the sugar, then the player raises the price at noon. The price stops at $1.85.

Each has a test in the task that owns the code.

### Task 1: Edition 4 rules

**Files:** `types.ts`, `storage.ts`, `market.ts`, `season.ts`, `rivals.ts`, new `levers.test.ts`, all in `src/game/season/`.

**Produces:** `resolveMorning(seed, market, stands, plans)`, `restock(result, market, flavor, cups)`, `guestRange(perStand)`, `openMorning(run, move)`, `gearFor(run)`, `antRisk(sugar, jars, weather)`.

- [ ] Tests: the morning is identical for every call. Guests do not reshuffle neighbors. A let-down guest rates zero. Restock uses the pantry first at 25% above morning prices. The Happy hour cap holds. Ants take half above 20, or above 120 with jars. Fridge and freezer capacities match the spec. An unaffordable restock is refused.
- [ ] Implement, then run `npx vitest run src/game/season`.
- [ ] Commit.

### Task 2: Saving and facts

**Files:** `book.ts`, `insights.ts`, `street.ts`, `levers.test.ts`.

**Produces:** `Session.noon?: Day`, `commitMorning(book)` stopping at noon, `callNoon(book, call)`, `noonView(run, half)`, `noonOutcome(run, day)`, `promenade(day, half)`.

- [ ] Tests: save and reopen at noon. Hold, price and more replay exactly. Ledger profit adds up to final cash. Reputation trail ends at the closing score. The full street starts with the morning street.
- [ ] Implement and commit.

### Task 3: Balance study

**Files:** `scripts/compare-decisions.ts`, `docs/market-week-decisions.md`.

- [ ] Add edition 4 policies, including fixed habits, jars, hoards, two pitchers, solo and one rival.
- [ ] Tune until the spec's targets hold on fresh seeds. Replay Jordan's recent market with the new rules.
- [ ] Record the numbers and commit.

### Task 4: Web

**Files:** `src/season/*`.

- [ ] Morning and afternoon playback, noon panel, flyers, jars and cold choice, receipt lines, stacked report.
- [ ] Component tests in `Season.test.tsx`, then commit.

### Task 5: iPhone

**Files:** `mac/bridge.ts`, `mac/Market.swift`, `mac/Promenade.swift`, `ios/`.

- [ ] The same screens in SwiftUI. Mac keeps edition 3.
- [ ] Tests in `MarketWeekTests.swift`, including matching ledgers with web, then commit.

### Task 6: Finish

- [ ] Telemetry review, Chromium, WebKit, and iPhone in portrait and both landscapes.
- [ ] Full suite once, back up the phone, install, compare saves, open the pull request.
