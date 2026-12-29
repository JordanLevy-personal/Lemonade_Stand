# Android App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A native Android app that matches the iPhone app, solo and online, shared as one signed APK.

**Architecture:** One Gradle module in `android/`. The rules stay in the generated `engine.js`, run by QuickJS on its own thread. Stores hold the state, Compose screens read it, and a Compose canvas draws the boardwalk. The Swift files are the reference for behavior, numbers and wording.

**Tech Stack:** Kotlin 2.5.0, Android Gradle Plugin 9.5.3, Gradle 9.9.4, Compose BOM 2026.12.00, quickjs-kt 1.1.4, OkHttp 5.5.1, Media3 1.11.2, kotlinx.serialization 1.13.0.

**Spec:** `docs/superpowers/specs/2026-12-28-android-app-design.md`

Jordan approved the design and asked to go ahead, so this is built directly in one session.

## Global Constraints

- Application ID `xyz.jordanlevy.marketweek`. `minSdk` 26, `compileSdk` 37.2, `targetSdk` 37.
- No rule, price or wording is decided in Kotlin if the engine already provides it.
- No change to `server/`, `src/` or the room messages. Protocol number 1. Service at `wss://jordanlevy.xyz/ws/market`.
- `engine.js`, art and sound come from `mac/assets.mjs` into `output/android/`, which Git ignores.
- Online play never writes the solo save. Seat keys are never logged.
- The signing key and its password stay outside the repository.

## Review Focus

- **App closed by the system mid-edit or mid-service:** the unfinished order and the current minute come back. Tests: Tasks 1 and 4.
- **Unreadable save:** kept as is and never overwritten. Test: Task 1.
- **Fast slider drags:** edits apply in order and none is lost. Test: Task 1.
- **Long names and large text:** signs never cover each other and buttons stay reachable. Tests: Task 2, plus pictures.
- **A dead connection that looks open:** noticed within 28 seconds and reconnected. Test: Task 4.

### Task 1: Project, engine and store

**Files:** Create `android/` Gradle files, `android/prepare.mjs`, `Engine.kt`, `Model.kt`, `Store.kt`, `StoreTest.kt`. Modify `package.json` and `.gitignore`.

**Interfaces, produces:**
- `class Engine(source: String) { suspend fun call(name: String, input: JsonObject? = null): String }`
- `open class Store(files: File, settings: Settings, engine: Engine, audio: Audio, scope: CoroutineScope)` with `snapshot`, `setup`, `home`, `playing`, `error`, and `edit`, `choose`, `scout`, `open`, `finish`, `next`, `start`, `returnHome`, `finalReport`.
- `interface Audio { suggest(track); effect(name) }`, `interface Settings { get(key); set(key, value) }`

- [x] Write tests: a full seven-day run survives reopening the store, a damaged save is preserved, 60 queued edits all land, starting again archives one ledger. Run `./gradlew testDebugUnitTest` and see them fail
- [x] Implement until they pass, then commit

### Task 2: The boardwalk

**Files:** Create `Promenade.kt`, `Stage.kt`, `Daylight.kt`, `Walker.kt`, `Park.kt`, `StageTest.kt`.

**Interfaces, produces:** `@Composable fun Park(game: Game?, modifier, street: Promenade? = null, time: () -> Double)`, `class Stage(width, height, count, live, landscape, leading, longestName)` in dp with `signWidth(seat)`.

- [x] Test that equal signs in one row never overlap for 1 to 4 stands on 360, 412 and 800 dp screens, and that the clock runs 8:00 AM to 6:00 PM
- [x] Port the drawing, compare with the iPhone in both orientations, commit

### Task 3: Solo screens and sound

**Files:** Create `MainActivity.kt`, `Style.kt`, `Sound.kt`, `Welcome.kt`, `Counter.kt`, `Investments.kt`, `Service.kt`, `Receipt.kt`, `Panel.kt`, `Report.kt`, `Finale.kt`, `History.kt`, `Classic.kt`, `ReportTest.kt`.

- [x] Test report totals and that old scores match their archived ledgers
- [x] Port the screens, play a week in the emulator, compare pictures, commit

### Task 4: Online rooms

**Files:** Create `Online.kt`, `Rooms.kt`, `OnlineTest.kt`.

**Interfaces, produces:** `class RoomLink(url, arrive, hear, status, scope)`, `class OnlineStore(...) : Store`, `fun roomCode(text: String): String`.

- [x] Port all five tests in `ios/Tests/OnlineTests.swift` against the same `rooms.json`, plus one for a silent connection
- [x] Implement, play a full week against the iPhone simulator with a server restart, commit

### Task 5: Release

**Files:** Modify `android/app/build.gradle.kts`, `README.md`, `AGENTS.md`, `docs/playtest-data-catalog.json` if the telemetry review asks for it.

- [x] Create the signing key outside the repository. Build, install and play the shrunken release APK, then install it again over itself and confirm the save is unchanged
- [x] Run the telemetry review and the full web suite once, update the documents, open the PR
