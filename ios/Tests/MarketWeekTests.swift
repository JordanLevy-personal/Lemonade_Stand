import XCTest
@testable import MarketWeek

final class MarketWeekTests: XCTestCase {
    @MainActor
    func testMarketTwoAndInterruptedSale() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let store = Store(folder: folder, defaults: defaults)
        store.setup.seed = 2
        store.start()
        XCTAssertEqual(store.game?.market.visitors, 50)
        XCTAssertFalse(try XCTUnwrap(store.game).canOpen)
        store.choose("freezer")
        store.send("weather")
        store.edit { $0.flavor = "strawberry"; $0.price = 2.25; $0.cups = 99 }
        store.open()
        XCTAssertFalse(store.playing)
        store.edit { $0.cups = 10 }
        XCTAssertEqual(store.game?.bill.spend, 16.64)
        let staged = Store(folder: folder, defaults: defaults)
        XCTAssertEqual(staged.game?.pick, "freezer")
        XCTAssertEqual(staged.game?.plan.price, 2.25)
        staged.open()
        XCTAssertTrue(staged.playing)
        let restored = Store(folder: folder, defaults: defaults)
        XCTAssertFalse(restored.playing)
        let g = try XCTUnwrap(restored.game)
        XCTAssertTrue(g.receipt)
        XCTAssertEqual(g.stands[0].cash, 25.86)
        let file = folder.appendingPathComponent("ledger.json")
        try restored.writeLedger(to: file)
        let ledger = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
        let days = try XCTUnwrap(ledger["daysPlayed"] as? [[String: Any]])
        let visitors = try XCTUnwrap(days.first?["visitors"] as? [[String: Any]])
        XCTAssertEqual(visitors.count, 50)
        XCTAssertEqual(visitors.filter { $0["winner"] as? Int == 0 }.count, 10)
        restored.next()
        XCTAssertEqual(restored.game?.market.day, 2)
        XCTAssertEqual(restored.game?.plan.flavor, "strawberry")
    }

    @MainActor
    func testCompleteRunsIncludingFourStandsAndSolo() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let store = Store(folder: folder, defaults: defaults)
        let setups: [(String, Int, [String])] = [
            ("draft", 7, ["premium"]), ("invest", 14, []), ("classic", 30, ["bargain","premium","seasonal"])
        ]
        for (variant, length, rivals) in setups {
            store.setup = Setup(seed: 2, variant: variant, days: length, rivals: rivals)
            store.start()
            for i in 1...length {
                let morning = try XCTUnwrap(store.game)
                XCTAssertEqual(morning.market.day, i)
                if !morning.decided { store.choose(morning.available >= morning.fee ? morning.offers.first : nil) }
                if store.game?.bill.affordable == false { store.send("fit") }
                store.open()
                let close = try XCTUnwrap(store.game?.closed)
                let street = Promenade(close)
                XCTAssertEqual(street.walks.count, morning.market.visitors)
                if rivals.count == 3 && i == 1 { XCTAssertEqual(street.walks.count, 100) }
                for seat in close.results.indices {
                    XCTAssertEqual(street.sold(at: street.duration, seat: seat), close.results[seat].sold)
                }
                for w in street.walks {
                    if let winner = w.visit.winner {
                        XCTAssertEqual(w.seat, winner)
                        XCTAssertEqual(w.at(w.end - 0.01)?.cup, close.results[winner].plan.flavor)
                    }
                    XCTAssertNotNil(w.at(w.handoff + 0.75)?.words)
                    XCTAssertNil(w.at(w.end + 0.1))
                }
                store.finish()
                XCTAssertEqual(store.game?.completed, i == length)
                store.next()
            }
            XCTAssertTrue(store.home)
        }
        let restored = Store(folder: folder, defaults: defaults)
        XCTAssertNil(restored.error)
        XCTAssertEqual(restored.snapshot?.records.count, 3)
        XCTAssertEqual(restored.game?.ledger.count, 30)
        let history = folder.appendingPathComponent("MarketWeek-History")
        let archived = try FileManager.default.contentsOfDirectory(at: history, includingPropertiesForKeys: nil)
        XCTAssertEqual(archived.count, 2) // 7 and 14 days. Day 30 is still the active receipt.
        let lengths = try archived.map { url in
            let run = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
            return try XCTUnwrap(run["daysPlayed"] as? [Any]).count
        }
        XCTAssertEqual(lengths.sorted(), [7, 14])
    }

    @MainActor
    func testLocalHistorySurvivesReplayAndDoesNotCountUnopenedRuns() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let history = folder.appendingPathComponent("MarketWeek-History")
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let store = Store(folder: folder, defaults: defaults)
        store.setup = Setup(seed: 2, variant: "classic", days: 7, rivals: ["premium"])
        store.start()
        store.start()
        XCTAssertFalse(FileManager.default.fileExists(atPath: history.path))
        store.open()
        store.finish()
        store.next()
        store.edit { $0.cups = 8 }

        // Reload the v1 save. Only the committed first day should be retained.
        let restored = Store(folder: folder, defaults: defaults)
        XCTAssertEqual(restored.game?.plan.cups, 8)
        XCTAssertFalse(FileManager.default.fileExists(atPath: history.path))
        restored.start()
        restored.open()
        restored.returnHome()
        restored.start()
        XCTAssertNil(restored.error)
        let files = try FileManager.default.contentsOfDirectory(at: history, includingPropertiesForKeys: nil)
        XCTAssertEqual(files.count, 2)
        for file in files {
            let run = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
            let days = try XCTUnwrap(run["daysPlayed"] as? [[String: Any]])
            XCTAssertEqual(days.count, 1)
            XCTAssertEqual((days[0]["visitors"] as? [Any])?.count, 50)
            XCTAssertEqual((days[0]["stands"] as? [Any])?.count, 2)
        }
        XCTAssertEqual(restored.snapshot?.records.count, 0)
        XCTAssertEqual(restored.game?.ledger.count, 0)
    }

    @MainActor
    func testArchiveFailurePreservesTheRun() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let store = Store(folder: folder, defaults: UserDefaults(suiteName: UUID().uuidString)!)
        store.setup = Setup(seed: 2, variant: "classic", days: 7, rivals: [])
        store.start()
        store.open()
        store.returnHome()
        let prior = try Data(contentsOf: store.saveURL)
        try Data().write(to: folder.appendingPathComponent("MarketWeek-History"))
        store.start()
        XCTAssertNotNil(store.error)
        XCTAssertEqual(store.game?.ledger.count, 1)
        XCTAssertEqual(try Data(contentsOf: store.saveURL), prior)
    }

    @MainActor
    func testPackagedSoundsAndSavedSettings() {
        let key = "test-" + UUID().uuidString
        let defaults = UserDefaults(suiteName: key)!
        defer { defaults.removePersistentDomain(forName: key) }
        let desk = SoundDesk(defaults: defaults)
        XCTAssertNil(desk.issue)
        desk.muted = true
        desk.music = 0.21
        desk.effects = 0.53
        desk.choose(.sound)
        XCTAssertTrue(desk.running)
        desk.suspend()
        let next = SoundDesk(defaults: defaults)
        XCTAssertEqual(next.track, .sound)
        XCTAssertTrue(next.muted)
        XCTAssertEqual(next.music, 0.21, accuracy: 0.001)
        XCTAssertEqual(next.effects, 0.53, accuracy: 0.001)
    }
}
