import XCTest
@testable import MarketWeek

// Events, played the way the phone does. The shared code writes events.json,
// so the phone's own clock and count of people have to match the web's.
final class EventsTests: XCTestCase {
    private struct Surprise: Decodable {
        let kind: String
        let seed, day: Int
        let turn: ServiceTimeline.Turn
        // Seconds into the street, how far the clock is, and who is still to come.
        let samples: [[Double]]
        // Yours, after each close.
        let cash: [Double]
    }
    private var folder: URL!
    private var defaults: UserDefaults!
    override func setUp() {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defaults = UserDefaults(suiteName:UUID().uuidString)!
    }
    override func tearDown() { try? FileManager.default.removeItem(at:folder) }
    @MainActor private func open() -> Store { Store(folder:folder,defaults:defaults) }

    @MainActor
    func testASurpriseStopsTheStreetOnceAndMatchesTheWeb() throws {
        let url = try XCTUnwrap(Bundle(for:Self.self).url(forResource:"events",withExtension:"json"))
        let surprises = try JSONDecoder().decode([Surprise].self,from:Data(contentsOf:url))
        XCTAssertEqual(surprises.map(\.kind),["bus","shower"])
        for expected in surprises {
            var store = open()
            store.setup = Setup(seed:expected.seed,variant:"classic",days:7,rivals:["bargain","premium"])
            store.start()
            for day in 1...expected.day {
                store.open()
                let morning = try XCTUnwrap(store.game), noon = try XCTUnwrap(morning.noon)
                if day == expected.day {
                    XCTAssertNil(morning.market.event)
                    XCTAssertNil(morning.bulletin)
                    XCTAssertNil(morning.closed?.street.turn)
                    XCTAssertEqual(noon.news,expected.kind == "bus" ? "A tour bus is due around two." : "")
                }
                store.answer(price:morning.plan.price)
                if day == expected.day { break }
                store.finish()
                XCTAssertEqual(store.game?.stands[0].cash,expected.cash[day-1])
                XCTAssertNil(store.game?.closed?.bulletin)
                store.next()
            }
            let song = store.audio.track
            let g = try XCTUnwrap(store.game)
            let street = Promenade(try XCTUnwrap(g.closed))
            let turn = try XCTUnwrap(street.turn), stop = try XCTUnwrap(turn.stop)
            XCTAssertEqual(turn.at,expected.turn.at)
            XCTAssertEqual(turn.time,expected.turn.time,accuracy:1e-9)
            for sample in expected.samples {
                XCTAssertEqual(street.progress(at:sample[0]),sample[1],accuracy:1e-9)
                XCTAssertEqual(street.coming(at:sample[0]),Int(sample[2]))
            }
            XCTAssertNil(g.market.event)

            // The street stops by itself, with nobody new in view yet.
            XCTAssertEqual(street.stop(after:0),stop)
            XCTAssertEqual(street.stop(after:stop),street.duration)
            XCTAssertEqual(street.arrived(at:stop),turn.at)
            XCTAssertNil(street.call(at:turn.time - 0.01).flatMap { $0.kind == expected.kind ? $0 : nil })
            XCTAssertEqual(street.call(at:stop)?.kind,expected.kind)
            let wet = expected.kind == "shower"
            XCTAssertEqual([turn.time,stop,street.duration].map(street.rain),wet ? [0,1,1] : [0,0,0])

            // Leave while it is asking. The question, the sky and the song are still there.
            store.keep(stop)
            store = open()
            XCTAssertEqual(store.game?.open?.asking,true)
            XCTAssertEqual(store.game?.market.event,expected.kind)
            XCTAssertEqual(store.audio.track,wet ? .rain : song)
            XCTAssertTrue(store.charge(((g.plan.price*100).rounded() - 30)/100,at:stop))
            XCTAssertEqual(store.game?.open?.asking,false)
            XCTAssertEqual(store.audio.track,wet ? .rain : song)
            let answered = Promenade(try XCTUnwrap(store.game?.closed))
            XCTAssertEqual(answered.stop(after:0),answered.duration)
            XCTAssertEqual(answered.progress(at:stop),street.progress(at:stop),accuracy:1e-9)
            XCTAssertTrue(answered.walks.dropFirst(turn.at).allSatisfy { $0.start > stop })
            var last = -1.0
            for t in stride(from:0,through:answered.duration,by:0.2) {
                XCTAssertGreaterThanOrEqual(answered.progress(at:t),last)
                last = answered.progress(at:t)
            }
            XCTAssertEqual(answered.clock(at:answered.duration),"6:00 PM")

            store.finish()
            XCTAssertEqual(store.game?.stands[0].cash,expected.cash.last)
            XCTAssertEqual(store.game?.closed?.after?.event?.kind,expected.kind)
            XCTAssertEqual(store.game?.ledger.last?.event,wet ? "Sudden shower" : "Tour bus")
            XCTAssertEqual(store.audio.track,wet ? .rain : song)
            XCTAssertNil(store.error)
        }
    }

    @MainActor
    func testTheNewsIsOutTheEveningBeforeAndTheCrowdIsSeenOnTheStreet() throws {
        let store = open()
        // This market has all six in a month.
        store.setup = Setup(seed:1,variant:"classic",days:30,rivals:[])
        store.start()
        var bulletin: News?
        var seen = [String:Int]()
        for day in 1...30 {
            store.edit { $0.resize(to:4); $0.price = 1.8 }
            if store.game?.bill.affordable == false { store.send("fit") }
            let morning = try XCTUnwrap(store.game)
            XCTAssertEqual(morning.bulletin?.title,bulletin?.title)
            XCTAssertEqual(morning.market.event,bulletin?.kind)
            XCTAssertEqual(morning.market.headline,bulletin?.title ?? "")
            store.open()
            if let noon = store.game?.noon { store.answer(price:noon.price) }
            store.finish()
            let g = try XCTUnwrap(store.game), close = try XCTUnwrap(g.closed)
            let event = close.after?.event
            XCTAssertEqual(event?.title,g.ledger.last?.event)
            if let bulletin { XCTAssertEqual(event?.kind,bulletin.kind) }
            if let event {
                seen[event.kind,default:0] += 1
                XCTAssertEqual(eventArt(event.kind) == nil,event.kind == "shower")
                XCTAssertFalse(event.detail.isEmpty)
            }
            // Kids and runners are easy to pick out, and nobody else is.
            let dressed = Promenade(close).walks.filter { $0.wear != nil }
            XCTAssertEqual(Set(dressed.compactMap(\.wear)),event?.kind == "carnival" ? ["kid"] : event?.kind == "run" ? ["bib"] : [])
            if let first = dressed.first { XCTAssertEqual(first.at(first.handoff)?.wear,first.wear) }
            XCTAssertEqual(Daylight(game:g,progress:0.5).flags.isEmpty,!["carnival","run","fair"].contains(event?.kind))
            let usual = g.market.visitors
            switch event?.kind {
            case "carnival", "run", "fair": XCTAssertGreaterThan(close.visits.count,usual)
            case "works": XCTAssertLessThan(close.visits.count,usual)
            case "bus", "shower": break
            default: XCTAssertEqual(close.visits.count,usual)
            }
            if ["carnival","run"].contains(event?.kind) {
                XCTAssertEqual(close.after?.mix?.yardstick.hasPrefix("An ordinary"),true)
            } else if let mix = close.after?.mix { XCTAssertEqual(mix.yardstick,"Plain 2 / 2 / 2") }
            bulletin = close.bulletin
            XCTAssertEqual(day == 30,g.completed)
            if day < 30 { store.next() }
        }
        XCTAssertEqual(Set(seen.keys),["carnival","run","fair","works","bus","shower"])
        let report = try store.finalReport()
        XCTAssertEqual(report.daysPlayed.map(\.market.headline),store.game?.ledger.map { $0.event ?? "" })
        XCTAssertNil(store.error)
    }

    // The books of a closed stand are done at opening time, while the street
    // still has a day to play.
    @MainActor
    func testAClosedStandHearsNothingEarly() throws {
        let store = open()
        // It showers on day two.
        store.setup = Setup(seed:2,variant:"classic",days:7,rivals:[])
        store.start()
        for day in 1...2 {
            store.edit { $0.resize(to:0) }
            let song = store.audio.track
            store.open()
            let g = try XCTUnwrap(store.game)
            XCTAssertTrue(g.receipt)
            XCTAssertTrue(store.playing)
            XCTAssertNil(g.market.event)
            XCTAssertEqual(store.audio.track,song)
            let street = Promenade(try XCTUnwrap(g.closed))
            XCTAssertNil(street.turn?.stop)
            XCTAssertEqual(street.turn?.kind,day == 2 ? "shower" : nil)
            store.finish()
            XCTAssertEqual(store.audio.track,day == 2 ? .rain : song)
            if day == 1 { store.next() }
        }
        XCTAssertEqual(open().audio.track,.rain)
    }
}
