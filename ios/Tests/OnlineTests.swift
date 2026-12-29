import XCTest
@testable import MarketWeek

@MainActor
private final class Wire: RoomTransport {
    var sent: [[String:Any]] = []
    func send(_ message: [String:Any]) -> Bool { sent.append(message); return true }
    func wake() {}
    func close() {}
    func last(_ type: String) -> [String:Any]? { sent.last { $0["type"] as? String == type } }
}

// rooms.json holds what the room service sends one person. The web tests
// write it, so a change to the contract shows up here.
@MainActor
final class OnlineTests: XCTestCase {
    private var folder: URL!
    private var defaults: UserDefaults!
    private var solo: Store!
    private var wire: Wire!
    private var views: [String:Any]!

    override func setUp() async throws {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defaults = UserDefaults(suiteName:UUID().uuidString)!
        solo = Store(folder:folder,defaults:defaults)
        wire = Wire()
        let url = try XCTUnwrap(Bundle(for:Self.self).url(forResource:"rooms",withExtension:"json"))
        views = try XCTUnwrap(JSONSerialization.jsonObject(with:Data(contentsOf:url)) as? [String:Any])
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at:folder) }

    private func say(_ store: OnlineStore, _ message: [String:Any]) throws {
        store.hear(try JSONSerialization.data(withJSONObject:message))
    }
    private func show(_ store: OnlineStore, _ name: String, _ change: (inout [String:Any]) -> Void = { _ in }) throws {
        var view = try XCTUnwrap(views[name] as? [String:Any])
        change(&view)
        try say(store,["type":"room","room":view])
    }
    private func seated() throws -> OnlineStore {
        let store = OnlineStore(sharing:solo,defaults:defaults,transport:wire)
        try say(store,["type":"seated","code":"KMNPQR","key":"secret"])
        return store
    }

    func testPlansLocksAndScoutsWithoutTouchingTheSoloSave() throws {
        solo.setup = Setup(seed:2,variant:"draft",days:7,rivals:["premium"])
        solo.start()
        let save = try Data(contentsOf:solo.saveURL)
        let store = try seated()
        try show(store,"morning")
        XCTAssertEqual(store.game?.board.scouting.open,false)
        try show(store,"planning")
        var g = try XCTUnwrap(store.game)
        XCTAssertEqual(g.stands.map(\.name),["You","Sam"])
        XCTAssertEqual(g.stands.map(\.portrait),["Lou","Pip"])
        XCTAssertEqual(g.offers.count,3)
        XCTAssertFalse(g.canOpen)
        XCTAssertEqual(store.waiting,"Sam is still planning.")
        store.scout(1)
        XCTAssertEqual(wire.last("scout")?["seat"] as? Int,0)
        store.choose(nil)
        store.edit { $0.resize(to:3); $0.price = 2.1 }
        g = try XCTUnwrap(store.game)
        XCTAssertTrue(g.canOpen)
        store.open()
        XCTAssertFalse(store.playing)
        let order = try XCTUnwrap(wire.last("lock"))
        XCTAssertEqual(order["day"] as? Int,4)
        let move = try XCTUnwrap(order["move"] as? [String:Any])
        XCTAssertTrue(move["pick"] is NSNull)
        XCTAssertEqual((move["plan"] as? [String:Any])?["cups"] as? Int,3)
        XCTAssertEqual(try Data(contentsOf:solo.saveURL),save)
        XCTAssertNil(store.error)
    }

    func testEditsSurviveClosingTheAppAndUpdatesFromTheRoom() throws {
        let first = try seated()
        try show(first,"planning")
        first.choose(nil)
        first.edit { $0.resize(to:2) }
        try show(first,"planning")
        XCTAssertEqual(first.game?.plan.cups,2)
        XCTAssertEqual(OnlineStore.seated(defaults),"KMNPQR")
        let second = OnlineStore(sharing:solo,defaults:defaults,transport:wire)
        XCTAssertEqual(second.arrival()?["type"] as? String,"resume")
        XCTAssertEqual(second.arrival()?["key"] as? String,"secret")
        try show(second,"planning")
        XCTAssertEqual(second.game?.plan.cups,2)
        XCTAssertEqual(second.game?.decided,true)
        // The locked order wins, and taking it back keeps its numbers.
        try show(second,"locked")
        XCTAssertNotNil(second.room?.order)
        XCTAssertEqual(second.game?.plan.cups,4)
        second.unlock()
        try show(second,"planning")
        XCTAssertEqual(second.game?.plan.cups,4)
    }

    func testServiceFollowsSharedTimeAndNeverReplays() throws {
        let store = try seated()
        try show(store,"receipt")
        XCTAssertTrue(store.playing)
        XCTAssertEqual(Date().timeIntervalSince(store.opened),4,accuracy:0.5)
        let opened = store.opened
        // Somebody else pressing Ready must not restart the clock.
        try show(store,"receipt") { $0["elapsed"] = 9000 }
        XCTAssertEqual(store.opened,opened)
        // Coming back after a lost connection lands on the current minute.
        _ = store.arrival()
        try show(store,"receipt") { $0["elapsed"] = 9000 }
        XCTAssertEqual(Date().timeIntervalSince(store.opened),9,accuracy:0.5)
        XCTAssertTrue(store.playing)
        store.finish()
        _ = store.arrival()
        try show(store,"receipt")
        XCTAssertFalse(store.playing)
        store.next()
        XCTAssertEqual(wire.last("ready")?["day"] as? Int,3)
        let late = try seated()
        try show(late,"receipt") { $0["elapsed"] = 600_000 }
        XCTAssertFalse(late.playing)
    }

    func testFinalReportComesFromThisSideOfTheRoom() throws {
        let store = try seated()
        try show(store,"finished") { $0["elapsed"] = 600_000 }
        let g = try XCTUnwrap(store.game)
        XCTAssertTrue(g.completed)
        let report = try store.finalReport()
        XCTAssertEqual(report.daysPlayed.count,7)
        XCTAssertEqual(report.finish.stands.map(\.stand.name),["You","Sam"])
        XCTAssertEqual(report.me.cash,g.stands[0].cash)
        XCTAssertEqual(report.seed,4242)
        XCTAssertNil(OnlineStore.seated(defaults))
        store.next()
        XCTAssertNil(store.game)
        XCTAssertEqual(store.tickets.first?.finished,true)
        XCTAssertEqual(store.tickets.first?.label,"With Sam · Finished")
    }

    func testLosingASeatAndReadingInvitations() throws {
        let store = try seated()
        try show(store,"planning")
        try say(store,["type":"error","code":"moved","message":"Playing elsewhere."])
        XCTAssertNil(store.room)
        XCTAssertNil(store.game)
        XCTAssertTrue(store.tickets.isEmpty)
        XCTAssertEqual(store.notice,"Playing elsewhere.")
        let other = try seated()
        try show(other,"planning")
        try say(other,["type":"error","code":"replaced","message":"Open in another window."])
        XCTAssertTrue(other.stopped)
        XCTAssertEqual(other.tickets.count,1)
        XCTAssertEqual(roomCode("km npqr"),"KMNPQR")
        XCTAssertEqual(roomCode(roomLink("KMNPQR").absoluteString),"KMNPQR")
        XCTAssertEqual(roomCode("Play Market Week with me. Room KMNPQR " + roomLink("KMNPQR").absoluteString),"KMNPQR")
    }
}
