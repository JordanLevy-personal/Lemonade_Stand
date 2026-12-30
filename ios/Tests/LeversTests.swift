import XCTest
@testable import MarketWeek

// Noon calls, flyers, new cold storage and ants, played the way the phone does.
final class LeversTests: XCTestCase {
    private var folder: URL!
    private var defaults: UserDefaults!
    override func setUp() {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defaults = UserDefaults(suiteName:UUID().uuidString)!
    }
    override func tearDown() { try? FileManager.default.removeItem(at:folder) }
    @MainActor private func open() -> Store { Store(folder:folder,defaults:defaults) }

    @MainActor
    func testANoonCallSurvivesClosingTheAppAndCarriesOnTheSameStreet() throws {
        let store = open()
        store.setup = Setup(seed:2,variant:"classic",days:7,rivals:["bargain","premium"])
        XCTAssertEqual(store.setup.rules,4)
        store.start()
        store.edit { $0.price = 2.6; $0.resize(to:6) }
        store.open()
        XCTAssertTrue(store.playing)
        let half = try XCTUnwrap(store.game)
        let noon = try XCTUnwrap(half.noon)
        let morning = Promenade(try XCTUnwrap(half.closed))
        XCTAssertFalse(half.receipt)
        XCTAssertEqual(morning.clock(at:0),"8:00 AM")
        XCTAssertEqual(morning.clock(at:morning.duration),"12:00 PM")
        XCTAssertEqual(noon.stands.map(\.name),["You","Pip","Bea"])
        XCTAssertEqual(noon.cash,half.stands[0].cash)
        XCTAssertEqual(noon.waiting + half.closed!.visits.count,half.market.visitors)
        for (i,row) in noon.stands.enumerated() { XCTAssertEqual(morning.sold(at:morning.duration,seat:i),row.sold) }

        // The order is placed. Nothing but a call moves the day along.
        store.finish()
        XCTAssertTrue(store.playing)
        store.edit { $0.price = 1 }
        store.open()
        XCTAssertEqual(store.game?.plan.price,2.6)
        XCTAssertNotNil(store.game?.noon)

        let again = open()
        XCTAssertFalse(again.playing)
        XCTAssertEqual(again.game?.noon?.waiting,noon.waiting)
        XCTAssertEqual(again.game?.noon?.cash,noon.cash)
        again.call(["kind":"price","price":1.8])
        XCTAssertTrue(again.playing)
        let done = try XCTUnwrap(again.game)
        let close = try XCTUnwrap(done.closed)
        XCTAssertNil(done.noon)
        let day = Promenade(close)
        XCTAssertEqual(day.noon,morning.duration)
        XCTAssertEqual(day.clock(at:morning.duration),"12:00 PM")
        XCTAssertEqual(day.clock(at:day.duration),"6:00 PM")
        XCTAssertEqual(day.walks.prefix(morning.walks.count).map(\.handoff),morning.walks.map(\.handoff))
        XCTAssertTrue(day.walks.dropFirst(morning.walks.count).allSatisfy { $0.start >= morning.duration - 0.001 })
        let me = close.results[0]
        XCTAssertGreaterThan(me.sold,noon.stands[0].sold)
        XCTAssertEqual(me.sale.price,1.8)
        XCTAssertEqual(me.posted,"$2.60 → $1.80")
        XCTAssertEqual(me.till.count,me.sold + 1)
        XCTAssertEqual(try XCTUnwrap(me.till.last),me.revenue,accuracy:0.001)
        // The till at noon matches the cash on the noon panel.
        XCTAssertEqual(done.stands[0].cash - me.revenue + me.till[noon.stands[0].sold],noon.cash,accuracy:0.001)
        XCTAssertEqual(close.after?.noon?.title,"You cut the price to $1.80")
        again.finish()
        again.next()
        XCTAssertEqual(again.game?.market.day,2)
        XCTAssertNil(again.error)
    }

    @MainActor
    func testEveryLeverAcrossFourteenDays() throws {
        var store = open()
        store.setup = Setup(seed:30004,variant:"draft",days:14,rivals:["bargain","premium","seasonal"])
        store.start()
        var kinds = Set<String>(), guests = 0
        for i in 1...14 {
            if store.game?.decided == false { store.choose(nil) }
            let board = try XCTUnwrap(store.game?.board.levers)
            XCTAssertEqual(board.flyer == nil,i == 14)
            let buy = [1:"pitcher",3:"fridge",6:"jars",9:"chest"][i]
            store.edit { $0.price = 2.2; $0.resize(to:i == 1 ? 6 : 8) }
            let funds = try XCTUnwrap(store.game).left
            if let buy, let gear = store.game?.board.gear.first(where:{ $0.key == buy }), funds > gear.price { store.edit { $0.equip(buy) } }
            if let unit = store.game?.board.levers?.cold.last, store.game!.left > unit.power { store.edit { $0.cold = unit.key } }
            if i % 3 == 1, i < 14, store.game!.left > 3 { store.edit { $0.flyer = "mint" } }
            if store.game?.bill.affordable == false { store.send("fit") }
            store.open()
            XCTAssertNil(store.error)
            // Half the days are finished after reopening the app at noon.
            if i % 2 == 0 { store = open() }
            guard let noon = store.game?.noon else { return XCTFail("Day \(i) had no noon call.") }
            if i % 3 == 0, let batch = noon.more.first, !batch.costs.isEmpty {
                let cups = min(2,batch.costs.count), sold = noon.stands[0].left
                store.call(["kind":"more","flavor":batch.flavor,"cups":cups])
                kinds.insert("more")
                let me = try XCTUnwrap(store.game?.closed?.results[0])
                XCTAssertEqual(me.quote.available,me.plan.cups + cups)
                XCTAssertEqual(me.noon?.spend,batch.costs[cups-1])
                XCTAssertGreaterThanOrEqual(sold + cups,0)
            } else if i % 3 == 1 {
                store.call(["kind":"price","price":(noon.price * 20 - 6).rounded() / 20]); kinds.insert("price")
            } else { store.call(["kind":"hold"]); kinds.insert("hold") }
            let close = try XCTUnwrap(store.game?.closed)
            let street = Promenade(close)
            for seat in close.results.indices {
                XCTAssertEqual(street.sold(at:street.duration,seat:seat),close.results[seat].sold)
                XCTAssertEqual(try XCTUnwrap(close.results[seat].till.last),close.results[seat].revenue,accuracy:0.001)
            }
            let invited = street.walks.filter(\.flyer)
            guests += invited.count
            XCTAssertEqual(invited.isEmpty,(close.after?.flyers ?? "").isEmpty)
            for walk in invited {
                XCTAssertEqual(walk.at(walk.start + 0.1)?.flyer,true)
                XCTAssertEqual(walk.at(walk.handoff + 0.1)?.flyer,false)
            }
            store.finish()
            if i < 14 { store.next() }
        }
        XCTAssertEqual(kinds,["more","price","hold"])
        XCTAssertGreaterThan(guests,0)
        let report = try store.finalReport()
        XCTAssertEqual(report.rules,4)
        XCTAssertTrue(report.matches(try XCTUnwrap(store.snapshot?.records.last)))
        for seat in 0..<4 {
            XCTAssertEqual(report.daysPlayed.reduce(0) { $0 + $1.stands[seat].profit },
                           report.finish.stands[seat].stand.cash - 20,accuracy:0.005)
        }
        let review = try XCTUnwrap(report.review)
        XCTAssertEqual(review.books.map(\.name),report.finish.stands.map(\.stand.name))
        for (books,finish) in zip(review.books,report.finish.stands) {
            let spent = books.stock + books.gear + books.upgrades + books.flyers + books.scouting + books.power
            XCTAssertEqual(books.start + books.sales - spent,finish.stand.cash,accuracy:0.005)
        }
        XCTAssertEqual(report.highlight,review.why)
        XCTAssertTrue(review.choices.contains { $0.title == "Noon calls" })
        XCTAssertEqual(store.game?.ledger.map(\.posted),report.daysPlayed.map(\.me.posted))
        XCTAssertNil(store.error)
    }

    @MainActor
    func testAMarketFromTheLastVersionKeepsItsRules() throws {
        let store = open()
        store.setup = Setup(seed:2,variant:"draft",days:7,rivals:["premium"],rules:nil)
        store.start()
        store.choose(nil)
        store.edit { $0.equip("cooler"); $0.chill = true; $0.resize(to:4) }
        store.open()
        XCTAssertNil(store.game?.noon)
        XCTAssertEqual(store.game?.receipt,true)
        store.finish()
        store.next()
        let resumed = open()
        XCTAssertNil(resumed.game?.config.rules)
        XCTAssertNil(resumed.game?.board.levers)
        XCTAssertEqual(resumed.game?.board.cooler,true)
        XCTAssertEqual(resumed.game?.plan.edition,3)
        // The next market is a new one.
        resumed.returnHome()
        XCTAssertFalse(try XCTUnwrap(resumed.game).config.matches(resumed.setup))
        resumed.start()
        XCTAssertEqual(resumed.game?.plan.edition,4)
        XCTAssertNotNil(resumed.game?.board.levers)
        XCTAssertNil(resumed.error)
    }

    @MainActor
    func testChangingGearDropsOnlyItsOwnPower() throws {
        let store = open()
        store.setup = Setup(seed:2,variant:"invest",days:7,rivals:[])
        store.start()
        store.choose(nil)
        store.edit { $0.equip("fridge"); $0.cold = "fridge"; $0.resize(to:4) }
        XCTAssertEqual(store.game?.board.levers?.cold.map(\.key),["fridge"])
        XCTAssertEqual(store.game?.plan.keepsIce,false)
        store.edit { $0.equip("chest") }
        XCTAssertNil(store.game?.plan.cold)
        store.edit { $0.cold = "chest" }
        XCTAssertEqual(store.game?.plan.keepsIce,true)
        store.edit { $0.equip(nil); $0.flyer = "mint" }
        XCTAssertEqual(store.game?.available,17)
        store.edit { $0.flyer = nil }
        XCTAssertEqual(store.game?.available,20)
        XCTAssertNil(store.error)
    }

    func testReportScalesAndGraphChoices() {
        XCTAssertEqual(reportScale([0,103]),[0,50,100,150])
        XCTAssertEqual(reportScale([-3.9,8]),[-5,0,5,10])
        XCTAssertEqual(reportScale([1.02,2.75]),[1,2,3])
        XCTAssertEqual(reportScale([2,2]).count,2)
        // Close ratings get a close scale, in whole points.
        XCTAssertEqual(reputationScale([51,66,68,61]),[50,60,70])
        XCTAssertEqual(reputationScale([50,50]),[47,48,49,50])
        XCTAssertEqual(ReportPanel.chosen(""),ReportPanel.allCases)
        let two = ReportPanel.toggled(.cash,in:ReportPanel.toggled(.reputation,in:ReportPanel.everything))
        XCTAssertEqual(ReportPanel.chosen(two),[.price,.cups,.profit])
        let one = ReportPanel.toggled(.cups,in:ReportPanel.toggled(.price,in:two))
        XCTAssertEqual(ReportPanel.toggled(.profit,in:one),one)
    }
}
