import XCTest
@testable import MarketWeek

final class MarketWeekTests: XCTestCase {
    // Markets started before noon calls keep their rules, so most of these
    // tests play one with `rules:nil`. LeversTests plays the current rules.
    @MainActor
    func testSplitBatchClockAndLedgerAcrossAFullMarket() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at:folder) }
        let defaults = UserDefaults(suiteName:UUID().uuidString)!
        let store = Store(folder:folder,defaults:defaults)
        store.setup = Setup(seed:2,variant:"draft",days:7,rivals:["bargain","premium","seasonal"],rules:nil)
        store.start()
        store.choose(nil)
        store.edit {
            $0.equip("pitcher")
            $0.resize(to:6)
            $0.lead(with:"strawberry")
            $0.second = Plan.Split(flavor:"mint",cups:2)
            $0.price = 2.35
            $0.recipe.ice = 4
        }
        let morning = try XCTUnwrap(store.game)
        XCTAssertEqual(morning.bill.batches?.map(\.cups),[4,2])
        XCTAssertEqual(morning.board.cost,7)
        store.edit { $0.lead(with:"mint") }
        XCTAssertEqual(store.game?.plan.second?.flavor,"strawberry")
        store.edit { $0.lead(with:"strawberry") }
        let resumed = Store(folder:folder,defaults:defaults)
        XCTAssertEqual(resumed.game?.plan.drinkNames,"Strawberry + Mint")
        XCTAssertEqual(resumed.game?.plan.second?.cups,2)
        var stock = ["classic":0,"strawberry":0,"mint":0]
        for i in 1...7 {
            if resumed.game?.decided == false { resumed.choose(nil) }
            if resumed.game?.bill.affordable == false { resumed.send("fit") }
            resumed.open()
            let close = try XCTUnwrap(resumed.game?.closed)
            let street = Promenade(close)
            XCTAssertEqual(street.clock(at:0),"8:00 AM")
            XCTAssertEqual(street.clock(at:street.duration/2),"1:00 PM")
            XCTAssertEqual(street.clock(at:street.duration),"6:00 PM")
            XCTAssertEqual(close.news.isEmpty,i == 7)
            for walk in street.walks where walk.visit.winner == 0 {
                let drink = try XCTUnwrap(walk.visit.served)
                XCTAssertEqual(walk.at(walk.handoff+0.3)?.cup,drink)
                stock[drink,default:0] += 1
            }
            if i == 1 {
                XCTAssertEqual(stock["mint"],2)
                XCTAssertEqual(stock["strawberry"],4)
            }
            resumed.finish()
            if i < 7 {
                resumed.next()
                XCTAssertEqual(resumed.game?.board.news,close.news)
                XCTAssertEqual(resumed.game?.board.pitcher,true)
            }
        }
        let report = try resumed.finalReport()
        for (flavor,actual) in stock {
            XCTAssertEqual(report.daysPlayed.reduce(0) { $0 + $1.me.sold(flavor) },actual)
        }
        XCTAssertEqual(report.sold,stock.values.reduce(0,+))
        XCTAssertNil(resumed.error)
    }

    @MainActor
    func testCounterPromisesTheBatchThatFitsTheBudget() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at:folder) }
        let store = Store(folder:folder,defaults:UserDefaults(suiteName:UUID().uuidString)!)
        store.setup = Setup(seed:2,variant:"draft",days:7,rivals:["bargain"],rules:nil)
        store.start()
        store.choose(nil)
        store.edit { $0.lead(with:"strawberry"); $0.resize(to:99) }
        let limit = try XCTUnwrap(store.game?.board.limit)
        store.send("fit")
        XCTAssertEqual(limit,"You can stock up to \(try XCTUnwrap(store.game).plan.cups) cups")
    }

    @MainActor
    func testStorageCostsForecastAndGearRemoval() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at:folder) }
        let defaults = UserDefaults(suiteName:UUID().uuidString)!
        let store = Store(folder:folder,defaults:defaults)
        for (seed,weather) in [(1,"cloudy"),(2,"hot"),(7,"sunny"),(3,"raining")] {
            store.setup = Setup(seed:seed,variant:"draft",days:7,rivals:["premium"],rules:nil)
            store.start()
            let g = try XCTUnwrap(store.game)
            XCTAssertEqual(g.market.weather,weather)
            XCTAssertEqual(g.market.tomorrow?.odds.values.reduce(0,+),100)
            XCTAssertNotNil(UIImage(systemName:weatherSymbol(weather)))
            XCTAssertEqual(Daylight(game:g,progress:0).stars,0)
            XCTAssertEqual(Daylight(game:g,progress:1).stars,1)
        }
        store.choose(nil)
        store.edit { $0.equip("pitcher"); $0.second = Plan.Split(flavor:"mint",cups:3) }
        store.edit { $0.equip("cooler"); $0.chill = true }
        XCTAssertNil(store.game?.plan.second)
        store.edit { $0.equip(nil) }
        XCTAssertNil(store.game?.plan.chill)
        XCTAssertEqual(store.game?.available,20)
        store.edit {
            $0.equip("cooler")
            $0.chill = true
            $0.resize(to:4)
            $0.extra = Ingredients(lemons:10,sugar:2,ice:4)
        }
        let reloaded = Store(folder:folder,defaults:defaults)
        let start = try XCTUnwrap(reloaded.game)
        XCTAssertEqual(start.available,13.25)
        XCTAssertEqual(start.plan.chill,true)
        reloaded.open()
        let g = try XCTUnwrap(reloaded.game)
        let r = try XCTUnwrap(g.closed?.results.first)
        let night = try XCTUnwrap(r.overnight)
        XCTAssertEqual(g.stands[0].cash,13.25 - g.bill.spend + r.revenue,accuracy:0.001)
        XCTAssertEqual(night.power,0.75)
        XCTAssertEqual(night.lost.lemons,0)
        XCTAssertEqual(night.lost.sugar,0)
        XCTAssertGreaterThanOrEqual(night.saved.ice,4)
        XCTAssertEqual(g.ledger.first?.balance.purchases,6.75)
        XCTAssertEqual(g.ledger.first?.balance.power,0.75)
        reloaded.finish()
        reloaded.next()
        XCTAssertEqual(reloaded.game?.market.weather,night.weather)
        XCTAssertEqual(reloaded.game?.board.cooler,true)
        XCTAssertNil(reloaded.game?.plan.chill)
        reloaded.edit { $0.chill = true }
        XCTAssertEqual(reloaded.game?.board.cost,0.75)
        XCTAssertNil(reloaded.error)
    }

    @MainActor
    func testBuyingAndScoutingSurviveRelaunchAndReportOnlyOnce() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let defaults = UserDefaults(suiteName:UUID().uuidString)!
        let store = Store(folder:folder,defaults:defaults)
        store.setup = Setup(seed:2,variant:"draft",days:7,rivals:["premium"],rules:nil)
        store.start()
        store.choose(nil)
        store.edit { $0.equip("cooler"); $0.cups = 3 }
        XCTAssertEqual(store.game?.available,14)
        store.edit { $0.equipment = nil }
        XCTAssertEqual(store.game?.available,20)
        store.edit { $0.equipment = "tasting"; $0.scout = 1 }
        let restored = Store(folder:folder,defaults:defaults)
        XCTAssertEqual(restored.game?.available,15.50)
        let intel = try XCTUnwrap(restored.game?.board.intel)
        restored.edit { $0.scout = nil }
        XCTAssertNotNil(restored.error)
        XCTAssertEqual(restored.game?.plan.scout,1)
        restored.edit { $0.price = 2.35 }
        restored.open()
        let receipt = try XCTUnwrap(restored.game?.closed)
        XCTAssertTrue(intel.contains(receipt.results[1].plan.flavor))
        XCTAssertTrue(intel.contains("\(receipt.results[1].plan.cups) cups at " + dollars(receipt.results[1].plan.price)))
        XCTAssertTrue(receipt.feedback.contains { $0.contains("Tasting kit") })
        XCTAssertEqual(restored.game?.ledger.first?.balance.purchases,4.50)
        let again = Store(folder:folder,defaults:defaults)
        XCTAssertEqual(again.game?.stands[0].cash,restored.game?.stands[0].cash)
        again.next()
        XCTAssertNil(again.game?.plan.scout)
        XCTAssertEqual(again.game?.board.gear.last?.owned,true)
        XCTAssertEqual(again.game?.board.recipes.first?.day,1)
        XCTAssertFalse(try XCTUnwrap(again.game?.board.taste).isEmpty)
    }

    @MainActor
    func testMarketTwoAndInterruptedSale() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let defaults = UserDefaults(suiteName: UUID().uuidString)!
        let store = Store(folder: folder, defaults: defaults)
        store.setup.seed = 2
        store.setup.rules = nil
        store.start()
        XCTAssertEqual(store.game?.market.visitors, 50)
        XCTAssertFalse(try XCTUnwrap(store.game).canOpen)
        store.choose("freezer")
        store.edit { $0.recipe = Ingredients(lemons:2,sugar:2,ice:4) }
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
            store.setup = Setup(seed: 2, variant: variant, days: length, rivals: rivals,rules:nil)
            store.start()
            for i in 1...length {
                let morning = try XCTUnwrap(store.game)
                XCTAssertEqual(morning.market.day, i)
                if !morning.decided { store.choose(morning.available >= morning.fee ? morning.offers.first : nil) }
                if store.game?.bill.affordable == false { store.send("fit") }
                store.open()
                let close = try XCTUnwrap(store.game?.closed)
                XCTAssertEqual(close.reputation.count, close.visits.count)
                XCTAssertEqual(close.reputation.last, store.game?.stands[0].reputation)
                var score = close.results[0].repBefore
                for (index, visit) in close.visits.enumerated() {
                    if visit.winner != 0 && close.results[0].sold > 0 {
                        XCTAssertEqual(close.reputation[index], score)
                    }
                    score = close.reputation[index]
                }
                let street = Promenade(close)
                XCTAssertEqual(street.walks.count, morning.market.visitors)
                if rivals.count == 3 && i == 1 { XCTAssertEqual(street.walks.count, 100) }
                for seat in close.results.indices {
                    XCTAssertEqual(street.sold(at: street.duration, seat: seat), close.results[seat].sold)
                }
                XCTAssertEqual(walkerCount,16)
                for w in street.walks {
                    XCTAssertEqual(street.serving(at:w.handoff,seat:w.seat),w.visit.winner != nil)
                    XCTAssertFalse(street.serving(at:w.handoff+0.5,seat:w.seat))
                    if let winner = w.visit.winner {
                        XCTAssertEqual(w.seat, winner)
                        XCTAssertEqual(w.at(w.end - 0.01)?.cup, w.visit.served ?? close.results[winner].plan.flavor)
                    }
                    XCTAssertNotNil(w.at(w.handoff + 0.75)?.words)
                    XCTAssertNil(w.at(w.end + 0.1))
                }
                store.finish()
                XCTAssertEqual(store.game?.completed, i == length)
                if i == length {
                    let report = try store.finalReport()
                    XCTAssertTrue(report.matches(try XCTUnwrap(store.snapshot?.records.last)))
                    XCTAssertEqual(report.daysPlayed.count, length)
                    XCTAssertEqual(report.finish.stands.count, rivals.count + 1)
                    XCTAssertEqual(report.profit, report.me.cash - 20, accuracy: 0.001)
                    XCTAssertEqual(report.me.reputation, try XCTUnwrap(close.reputation.last))
                    XCTAssertEqual(report.finish.me.sold, close.results[0].sold)
                }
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
        store.setup = Setup(seed: 2, variant: "classic", days: 7, rivals: ["premium"],rules:nil)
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
        store.setup = Setup(seed: 2, variant: "classic", days: 7, rivals: [],rules:nil)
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
    func testReputationForNobodyServedAndClosedStand() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let store = Store(folder:folder, defaults:UserDefaults(suiteName:UUID().uuidString)!)
        store.setup = Setup(seed:2, variant:"classic", days:7, rivals:[],rules:nil)
        store.start()
        store.edit { $0.price = 10 }
        store.open()
        let unsold = try XCTUnwrap(store.game?.closed)
        XCTAssertEqual(unsold.results[0].sold, 0)
        XCTAssertTrue(unsold.reputation.dropLast().allSatisfy { $0 == 50 })
        XCTAssertEqual(unsold.reputation.last, 49)
        store.finish()
        store.next()
        store.edit { $0.cups = 0 }
        store.open()
        let shut = try XCTUnwrap(store.game?.closed)
        XCTAssertTrue(shut.reputation.allSatisfy { $0 == 49 })
        XCTAssertThrowsError(try store.finalReport())
    }

    @MainActor
    func testArchiveIndexSkipsPartialGamesAndPreservesRepeatedRuns() async throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let store = Store(folder:folder, defaults:UserDefaults(suiteName:UUID().uuidString)!)
        store.setup = Setup(seed:2, variant:"classic", days:7, rivals:["premium"],rules:nil)
        for length in [7, 1, 7] {
            store.setup.rules = nil
            store.start()
            for _ in 0..<length {
                store.edit { $0.cups = 1 }
                store.open()
                store.finish()
                store.next()
            }
        }
        store.start()
        let scores = try XCTUnwrap(store.snapshot?.records)
        let history = folder.appendingPathComponent("MarketWeek-History")
        let index = await RunReport.archiveIndex(folder:history, scores:scores)
        XCTAssertEqual(scores.count,2)
        XCTAssertEqual(Set(index.values).count,2)
        for (i, url) in index {
            XCTAssertTrue(try RunReport.read(Data(contentsOf:url)).matches(scores[i]))
        }
    }

    @MainActor
    func testDailyMusicFollowsTheCalendarAcrossDraftsAndRestarts() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let key = "test-" + UUID().uuidString
        let defaults = UserDefaults(suiteName:key)!
        defer {
            try? FileManager.default.removeItem(at:folder)
            defaults.removePersistentDomain(forName:key)
        }
        let store = Store(folder:folder,defaults:defaults)
        store.setup = Setup(seed:7,variant:"draft",days:30,rivals:["bargain","premium","seasonal"],rules:nil)
        store.start()
        var songs = Set<Track>()
        var previous: Track?
        var purchases = Set<String>()
        for day in 1...30 {
            let morning = try XCTUnwrap(store.game)
            let song = morning.soundtrack
            XCTAssertNotEqual(previous,song)
            XCTAssertEqual(store.audio.track,song)
            if day == 1 { XCTAssertEqual(song,.outing) }
            if day == 2 { XCTAssertEqual(song,.heat) }
            previous = song
            songs.insert(song)
            if !morning.decided { store.choose(nil) }
            if !morning.bill.affordable { store.send("fit") }
            store.open()
            let result = try XCTUnwrap(store.game)
            XCTAssertEqual(result.soundtrack,song)
            let closed = try XCTUnwrap(result.closed)
            for r in closed.results.dropFirst() {
                if let gear = r.plan.equipment { purchases.insert(gear) }
                for drink in r.plan.menu where r.plan.cups > 0 {
                    XCTAssertLessThanOrEqual(r.sales?[drink.flavor] ?? 0,drink.cups)
                }
            }
            if day == 12 {
                let restored = Store(folder:folder,defaults:defaults)
                XCTAssertEqual(restored.audio.track,song)
                XCTAssertEqual(restored.game?.stands[0].cash,result.stands[0].cash)
            }
            store.finish()
            if day < 30 { store.next() }
        }
        XCTAssertEqual(songs,Set(Track.allCases))
        XCTAssertEqual(purchases,["cooler","pitcher","tasting"])
        let report = try store.finalReport()
        for seat in 0..<4 {
            let profit = report.daysPlayed.reduce(0.0) { $0 + $1.stands[seat].profit }
            XCTAssertEqual(profit,report.finish.stands[seat].stand.cash - 20,accuracy:0.005)
        }
    }

    @MainActor
    func testPackagedSoundsAndSavedSettings() {
        let key = "test-" + UUID().uuidString
        let defaults = UserDefaults(suiteName: key)!
        defer { defaults.removePersistentDomain(forName: key) }
        let desk = SoundDesk(defaults: defaults)
        XCTAssertNil(desk.issue)
        XCTAssertNil(desk.favorite)
        desk.suggest(.rain)
        XCTAssertEqual(desk.track,.rain)
        desk.start()
        for track in Track.allCases {
            desk.suggest(track)
            XCTAssertEqual(desk.track,track)
            XCTAssertTrue(desk.running)
            XCTAssertNil(desk.issue)
        }
        desk.muted = true
        desk.music = 0.21
        desk.effects = 0.53
        desk.choose(.sound)
        desk.suggest(.heat)
        XCTAssertEqual(desk.track,.sound)
        XCTAssertTrue(desk.running)
        desk.suspend()
        let next = SoundDesk(defaults: defaults)
        XCTAssertEqual(next.track, .sound)
        XCTAssertTrue(next.muted)
        XCTAssertEqual(next.music, 0.21, accuracy: 0.001)
        XCTAssertEqual(next.effects, 0.53, accuracy: 0.001)
        next.suggest(.festival)
        XCTAssertEqual(next.track,.sound)
        next.choose(nil)
        XCTAssertEqual(next.track,.festival)
        XCTAssertNil(defaults.string(forKey:"song"))
        next.suspend()
    }
}
