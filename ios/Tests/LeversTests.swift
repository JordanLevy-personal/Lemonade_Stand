import XCTest
@testable import MarketWeek

// Live prices, noon, flyers, cold storage and ants, played the way the phone does.
final class LeversTests: XCTestCase {
    private var folder: URL!
    private var defaults: UserDefaults!
    override func setUp() {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defaults = UserDefaults(suiteName:UUID().uuidString)!
    }
    override func tearDown() { try? FileManager.default.removeItem(at:folder) }
    @MainActor private func open() -> Store { Store(folder:folder,defaults:defaults) }

    /// Every line on the receipt adds up to the totals under it.
    @MainActor private func checkReceipt(_ store: Store) throws {
        let g = try XCTUnwrap(store.game), day = try XCTUnwrap(g.closed)
        let money = try XCTUnwrap(DayMoney(g,day))
        XCTAssertEqual(money.lines.reduce(0) { $0 + $1.value },money.cash,accuracy:0.005)
        XCTAssertEqual(money.cash + money.pantry,money.profit,accuracy:0.011)
        XCTAssertEqual(money.cash,try XCTUnwrap(g.ledger.last).change,accuracy:0.005)
    }

    @MainActor
    func testEveryBuyerPaysWhatTheSignSaysAndEveryMomentIsKept() throws {
        var store = open()
        store.setup = Setup(seed:36,variant:"draft",days:7,rivals:["bargain","premium"])
        XCTAssertEqual(store.setup.rules,6)
        store.start()
        store.choose(nil)
        store.edit { $0.price = 2.6; $0.resize(to:6) }
        store.open()
        let opening = try XCTUnwrap(store.game)
        XCTAssertEqual(opening.open?.live,true)
        XCTAssertEqual(opening.open?.clock,0)
        let before = Promenade(try XCTUnwrap(opening.closed))
        XCTAssertEqual(before.clock(at:0),"8:00 AM")
        XCTAssertEqual(before.clock(at:before.duration),"12:00 PM")

        // Eight seconds in, the sign changes while people are walking up to it.
        let served = before.served(at:8), seen = before.walks.filter { $0.start <= 8 }.count
        XCTAssertGreaterThan(served,0)
        XCTAssertTrue(store.charge(2.2,at:8))
        let morning = try XCTUnwrap(store.game?.closed)
        let street = Promenade(morning)
        XCTAssertEqual(morning.results[0].sale.price,2.2)
        XCTAssertTrue(morning.visits[served..<seen].contains { $0.winner == 0 })
        for (i,visit) in morning.visits.enumerated() {
            XCTAssertEqual(visit.paid == nil,visit.winner == nil)
            if visit.winner == 0 { XCTAssertEqual(visit.paid,i < served ? 2.6 : 2.2) }
        }
        // Nobody in view jumps, and the clock carries on from the same moment.
        for (was,now) in zip(before.walks,street.walks).prefix(seen) {
            XCTAssertEqual(now.start,was.start,accuracy:1e-9)
            XCTAssertEqual(now.handoff,was.handoff,accuracy:1e-9)
            XCTAssertEqual(now.seat,was.seat)
            XCTAssertEqual(now.direction,was.direction)
        }
        XCTAssertTrue(street.walks.dropFirst(seen).allSatisfy { $0.start >= 8 })
        XCTAssertEqual(street.clock(at:8),before.clock(at:8))
        store.edit { $0.price = 1 }
        store.choose("local")
        XCTAssertEqual(store.game?.plan.price,2.6)
        XCTAssertNil(store.game?.pick)

        // Leave in the middle of the morning, and come back to it.
        store.keep(20)
        store = open()
        XCTAssertFalse(store.playing)
        XCTAssertEqual(store.game?.open?.clock,20)
        XCTAssertEqual(Promenade(try XCTUnwrap(store.game?.closed)).walks.map(\.handoff),street.walks.map(\.handoff))
        store.finish()
        let noon = try XCTUnwrap(store.game?.noon), batch = try XCTUnwrap(noon.more.first)
        let early = try XCTUnwrap(store.game?.closed).results[0].sold
        XCTAssertEqual(batch.left,6 - early)

        // At noon the price works as it does all day, and you can make more.
        XCTAssertTrue(store.charge(2.4,at:street.duration))
        XCTAssertEqual(store.game?.closed?.results[0].sale.price,2.4)
        XCTAssertNotNil(store.game?.noon)
        store.carryOn(making:2,of:batch.flavor)
        XCTAssertTrue(store.playing)
        let half = try XCTUnwrap(store.game)
        let afternoon = Promenade(try XCTUnwrap(half.closed))
        let twelve = try XCTUnwrap(afternoon.noon)
        XCTAssertNil(half.noon)
        XCTAssertFalse(half.receipt)
        XCTAssertEqual(try XCTUnwrap(half.open?.clock),twelve,accuracy:0.001)
        XCTAssertEqual(afternoon.clock(at:twelve),"12:00 PM")
        store.charge(2,at:twelve + 12)
        store.keep(twelve + 15)
        store = open()
        XCTAssertEqual(try XCTUnwrap(store.game?.open?.clock),twelve + 15,accuracy:0.001)
        let g = try XCTUnwrap(store.game)
        let day = try XCTUnwrap(g.closed), me = day.results[0]
        XCTAssertEqual(me.posted,"$2.60 → $2.00 · 3 changes")
        XCTAssertEqual(me.quote.available,8)
        XCTAssertEqual(me.sale.cups,8)
        // The till counts what each buyer paid, and the cart starts from the noon cash.
        let paid = day.visits.filter { $0.winner == 0 }.compactMap(\.paid)
        XCTAssertEqual(me.till.count,paid.count + 1)
        for (i,price) in paid.enumerated() { XCTAssertEqual(me.till[i+1] - me.till[i],price,accuracy:0.001) }
        let late = try XCTUnwrap(me.noon).spend
        XCTAssertEqual(g.stands[0].cash - me.revenue + me.till[early],noon.cash - late,accuracy:0.001)

        // Whatever changes, the clock only moves forward.
        let whole = Promenade(day)
        var last = -1.0
        for t in stride(from:0,through:whole.duration,by:0.2) {
            XCTAssertGreaterThanOrEqual(whole.progress(at:t),last)
            last = whole.progress(at:t)
        }
        XCTAssertEqual(whole.clock(at:whole.duration),"6:00 PM")
        store.finish()
        XCTAssertEqual(store.game?.receipt,true)
        XCTAssertNil(store.game?.open)
        XCTAssertFalse(store.playing)
        let after = try XCTUnwrap(store.game?.closed?.after)
        XCTAssertEqual(after.prices?.title,"You changed the price 3 times")
        XCTAssertEqual(after.noon?.title.hasPrefix("You made 2 more"),true)
        XCTAssertEqual(after.mix?.crowd,day.visits.count)
        XCTAssertTrue(after.profit.contains("Each cup cost"))
        try checkReceipt(store)
        store.next()
        XCTAssertEqual(store.game?.market.day,2)
        XCTAssertFalse(store.charge(1,at:0))
        XCTAssertNil(store.error)
    }

    @MainActor
    func testAMarketFromBuildElevenKeepsItsOneNoonCall() throws {
        let store = open()
        store.setup = Setup(seed:2,variant:"classic",days:7,rivals:["bargain","premium"],rules:4)
        store.start()
        store.edit { $0.price = 2.6; $0.resize(to:6) }
        store.open()
        XCTAssertTrue(store.playing)
        let half = try XCTUnwrap(store.game)
        let noon = try XCTUnwrap(half.noon)
        let morning = Promenade(try XCTUnwrap(half.closed))
        XCTAssertFalse(half.receipt)
        XCTAssertEqual(half.open?.live,false)
        XCTAssertFalse(store.charge(1,at:3))
        XCTAssertEqual(morning.clock(at:0),"8:00 AM")
        XCTAssertEqual(morning.clock(at:morning.duration),"12:00 PM")
        XCTAssertEqual(noon.cash,half.stands[0].cash)
        let early = try XCTUnwrap(half.closed).results[0].sold
        XCTAssertEqual(noon.more.map(\.left),[6 - early])
        XCTAssertFalse(noon.passed.isEmpty)

        // The order is placed. Nothing but a call moves the day along.
        store.finish()
        XCTAssertTrue(store.playing)
        store.edit { $0.price = 1 }
        store.open()
        XCTAssertEqual(store.game?.plan.price,2.6)
        XCTAssertNotNil(store.game?.noon)

        let again = open()
        XCTAssertFalse(again.playing)
        XCTAssertEqual(again.game?.noon?.passed,noon.passed)
        XCTAssertEqual(again.game?.noon?.cash,noon.cash)
        again.carryOn(making:1,of:"classic")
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
        XCTAssertGreaterThanOrEqual(me.sold,early)
        XCTAssertEqual(me.quote.available,7)
        XCTAssertEqual(me.posted,"$2.60")
        XCTAssertEqual(me.till.count,me.sold + 1)
        XCTAssertEqual(try XCTUnwrap(me.till.last),me.revenue,accuracy:0.001)
        // The till at noon matches the cash on the noon panel.
        XCTAssertEqual(done.stands[0].cash - me.revenue + me.till[early],noon.cash - (try XCTUnwrap(noon.more.first).costs[0]),accuracy:0.001)
        XCTAssertEqual(close.after?.noon?.title.hasPrefix("You made 1 more"),true)
        try checkReceipt(again)
        again.finish()
        again.next()
        XCTAssertEqual(again.game?.market.day,2)
        XCTAssertNil(again.error)
    }

    @MainActor
    func testEveryLeverAcrossFourteenDays() throws {
        var store = open()
        store.setup = Setup(seed:30005,variant:"draft",days:14,rivals:["bargain","premium","seasonal"])
        store.start()
        var tried = Set<String>(), guests = 0
        for i in 1...14 {
            if store.game?.decided == false { store.choose(nil) }
            let board = try XCTUnwrap(store.game?.board.levers)
            XCTAssertEqual(board.flyer == nil,i == 14)
            store.edit { $0.price = 2.2; $0.resize(to:i == 1 ? 6 : 8) }
            // Buy the next thing on the list as soon as there is cash for it.
            let morning = try XCTUnwrap(store.game)
            let wanted = ["fridge","chest","pitcher","jars"].compactMap { key in morning.board.gear.first { $0.key == key && !$0.owned } }.first
            if i < 14, let wanted, morning.left > wanted.price { store.edit { $0.equip(wanted.key,on:wanted.power != nil) } }
            for unit in store.game?.board.levers?.cold ?? [] where store.game!.left > unit.power { store.edit { $0.plug(unit.key,true) } }
            if store.game?.plan.cold == "both" { tried.insert("both cold") }
            if i % 3 == 1, i < 14, store.game!.left > 3 { store.edit { $0.flyer = "mint" } }
            if store.game?.bill.affordable == false { store.send("fit") }
            let running = try XCTUnwrap(store.game).plan.running
            store.open()
            XCTAssertNil(store.error)
            if i % 4 == 1, store.charge(2,at:6) { tried.insert("morning price") }
            // Half the days are finished after reopening the app at noon.
            if i % 2 == 0 { store = open() }
            guard let noon = store.game?.noon else { return XCTFail("Day \(i) had no noon call.") }
            let batch = try XCTUnwrap(noon.more.first)
            let cups = i % 3 == 0 ? min(2,batch.costs.count) : 0
            if i % 3 == 1, let half = store.game?.closed {
                XCTAssertTrue(store.charge(stepped(half.results[0].sale.price,-6,ceiling:store.game?.open?.ceiling),at:half.street.duration))
            }
            store.carryOn(making:cups,of:batch.flavor)
            if cups > 0 {
                tried.insert("more")
                let me = try XCTUnwrap(store.game?.closed?.results[0])
                XCTAssertEqual(me.quote.available,me.plan.cups + cups)
                XCTAssertEqual(me.noon?.spend,batch.costs[cups-1])
            }
            if i % 5 == 0 {
                let twelve = try XCTUnwrap(store.game?.closed?.street.noon)
                if store.charge(1.9,at:twelve + 5) { tried.insert("afternoon price") }
                store.keep(twelve + 9)
                store = open()
            }
            store.finish()
            try checkReceipt(store)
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
            if i < 14 {
                // Whatever you left plugged in is still plugged in tomorrow, unless
                // you can't pay for it or tomorrow is the last day.
                store.next()
                let next = try XCTUnwrap(store.game)
                let power = (next.board.levers?.cold ?? []).filter { running.contains($0.key) }.reduce(0) { $0 + $1.power }
                XCTAssertEqual(next.plan.running,i == 13 || next.stands[0].cash < power ? [] : running)
            }
        }
        XCTAssertEqual(tried,["both cold","morning price","more","afternoon price"])
        XCTAssertGreaterThan(guests,0)
        let report = try store.finalReport()
        XCTAssertEqual(report.rules,6)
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
        for title in ["Price changes","Extra cups at noon","Recipe","Reading the news","Fridge","Freezer"] {
            XCTAssertTrue(review.choices.contains { $0.title == title },title)
        }
        XCTAssertEqual(report.finish.me.cost,report.finish.me.balance?.cup)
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
        XCTAssertEqual(resumed.game?.plan.edition,6)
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
        // A new one switches itself on beside the one you have, and sending it
        // back leaves the other on.
        var plan = try XCTUnwrap(store.game).plan
        plan.plug("fridge",true)
        plan.equip("chest",on:true)
        XCTAssertEqual(plan.cold,"both")
        XCTAssertEqual(plan.running,["fridge","chest"])
        plan.equip(nil)
        XCTAssertEqual(plan.cold,"fridge")
        plan.plug("fridge",false)
        XCTAssertNil(plan.cold)
        // Only one could run in builds 10 and 11.
        plan.edition = 4
        plan.plug("fridge",true)
        plan.plug("chest",true)
        XCTAssertEqual(plan.running,["chest"])
    }

    func testPricesInTheReportReadTheSameAsOnTheReceipt() throws {
        func posted(_ more: String) throws -> RunReport.Result {
            let json = """
            {"quote":{"unitCost":0.9,"available":6},"starting":{"name":"You","cash":20,"reputation":50,"inventory":{"lemons":0,"sugar":0,"ice":0}},
             "stand":{"name":"You","cash":22,"reputation":50,"inventory":{"lemons":0,"sugar":0,"ice":0}},
             "plan":{"flavor":"classic","recipe":{"lemons":2,"sugar":2,"ice":2},"price":2.5,"cups":6},"sold":1,"soldOut":0,"tooPricey":0,
             "returning":0,"lostToRival":0,"revenue":2.5,"satisfaction":0.8,"effects":{}\(more)}
            """
            return try JSONDecoder().decode(RunReport.Result.self,from:Data(json.utf8))
        }
        // A ledger from an earlier build has no history of prices or costs.
        XCTAssertEqual(try posted("").posted,"$2.50")
        XCTAssertEqual(try posted("").cost,0.9)
        XCTAssertEqual(try posted(#","noon":{"price":2.2}"#).posted,"$2.50 → $2.20")
        XCTAssertEqual(try posted(#","noon":{"price":2.5}"#).posted,"$2.50")
        XCTAssertEqual(try posted(#","noon":{"price":2.2},"prices":[{"price":2.4},{"price":2.2}]"#).posted,"$2.50 → $2.40 → $2.20")
        XCTAssertEqual(try posted(#","prices":[{"price":2.4},{"price":2.2},{"price":2.3}]"#).posted,"$2.50 → $2.30 · 3 changes")
        XCTAssertEqual(stepped(1.83,1,ceiling:1.85),1.85)
        XCTAssertEqual(stepped(0.05,-2,ceiling:nil),0)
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
