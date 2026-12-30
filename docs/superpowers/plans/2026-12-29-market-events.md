# Market events implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. Jordan approved building it straight through on December 29, 2026.

**Goal:** Six events in new Market Week games on web and iPhone.

**Architecture:** Edition 6. `today(run)` attaches `market.event` from a calendar made from the market number. The crowd generator applies news, and a separate step changes the line for a surprise. Clients read names, words and results from the engine.

**Tech stack:** TypeScript, React, Vitest, SwiftUI, JavaScriptCore.

**Spec:** `docs/superpowers/specs/2026-12-29-market-events-design.md`

## Global constraints

- Editions 2 to 5 replay exactly. Existing hashes in `golden.test.ts` do not change.
- `Config.rules` is `4`, `5`, `6` or absent. Absent means edition 3.
- News says who is coming, never what they want.
- `market.visitors` is always the ordinary count.
- CSS only in the season stylesheet, keyframes for motion. Phone data stays out of Git.

## Fixed names

- `EventKind = 'carnival' | 'run' | 'fair' | 'works' | 'bus' | 'shower'`, `Market.event?: EventKind`.
- `events: Record<EventKind, { name, news, crowd, taste, budget }>`, `announced(kind)`, `newsFor(market)`.
- `calendar(seed): (EventKind | undefined)[]`, 30 days long, day 1 first.
- `Resolution.turn?: { at: number; expected: number }`. `at` is the first place in line after the surprise starts. `expected` is how long the line would have been.
- `Street.turn?: { kind, time, share, at, expected, stop? }` and `Street.calls: { time, words, kind }[]`, in street seconds. `share` is how far through the business day the surprise starts. `stop` is where the street waits for an answer, missing when you have nothing left to sell. `stillToCome(day, street, time)`.
- `publicMarket(market)` leaves out a surprise. Every screen draws that market until `turn.time`.
- `aftermath().event?: { title, detail }`, and `mix.yardstick` for the label of the middle row. The bridge adds `bulletin` (today's news), `closed.bulletin` (tomorrow's), `noon.news` and `closed.shower` (its light and song).

## Review focus

1. The app closes during a surprise. It must come back to the same moment with the price still on offer.
2. The player taps "See receipt" before a surprise. The street must stop there once, and not again.
3. The stand is closed or sold out when the surprise comes. Nothing should ask for a price.
4. Flyer guests arrive on a news day or after a shower. Counts must still add up.
5. Solo practice has one stand and as few as 8 people. Every event must still make sense.

Each has a test in the task that owns the code.

### Task 1: Pin editions 4 and 5

- [ ] Add hashes of full runs with flyers, noon calls, price changes and cold storage to `golden.test.ts`, recorded before the engine changes. Commit.

### Task 2: Events in the engine

**Files:** new `events.ts`, `calendar.ts`, `events.test.ts`; `types.ts`, `market.ts`, `season.ts`, `storage.ts`, `book.ts`, `rivals.ts`, `soundtrack.ts` in `src/game/season/`.

- [ ] Tests: the calendar's counts, gaps, deck and dry showers over many seeds. Each event's crowd, tastes and budgets against the same day without it. The morning is identical with and without a surprise. The bus and the shower change the line as described. Rivals each change one thing. The starter order comes from the last ordinary day. Save, reopen and replay.
- [ ] Implement, run `npx vitest run src/game/season`, commit.

### Task 3: Balance

**Files:** `scripts/compare-decisions.ts`, `docs/market-week-decisions.md`.

- [ ] Policies that ignore, half read, fully read and over-read the news, that react to surprises or not, and that repeat one answer. Whole matched markets, overall and per event. Change or drop what fails, record the numbers, commit.

### Task 4: Street and words

**Files:** `street.ts`, `insights.ts`, `review.ts`, `mac/bridge.ts` and their tests.

- [ ] Tests: later people set out after the surprise. The clock keeps an ordinary pace until it. Counts do not leak. Callouts for the bus, the shower and rivals selling out. Event notes, the recipe yardstick, past mixes, and "Reading the news" in the final report.
- [ ] Implement and commit.

### Task 5: Web

**Files:** `src/season/*`.

- [ ] News on the receipt and counter, the bus at noon, the stop, callouts, rain and the bus on the street, event notes and report. Component tests, then commit.

### Task 6: iPhone

**Files:** `mac/Market.swift`, `mac/Promenade.swift`, `mac/Park.swift`, `mac/Daylight.swift`, `ios/`.

- [ ] The same in SwiftUI, build 13. Tests including matching ledgers with web, then commit.

### Task 7: Finish

- [ ] Telemetry review, eyes on web and on iPhone in portrait and landscape, full suite once, pull request stacked on PR #48, back up the phone, install, compare saves.
