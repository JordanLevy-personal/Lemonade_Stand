#if PLAYTEST
import SwiftUI

// Built as a separate executable. Use isolated saves, audio preferences and a
// throwaway window. Test fixtures are never linked into the shipping app.
@main @MainActor
struct Verification {
    static let output = URL(fileURLWithPath: CommandLine.arguments[1],isDirectory:true)
    static func wait(_ seconds: Double) {
        RunLoop.main.run(until:Date().addingTimeInterval(seconds))
    }
    static func capture(_ store: Store, _ name: String, at seconds: Double = 2.7, compact: Bool = false) throws {
        let size = compact ? CGSize(width:935,height:720) : CGSize(width:1070,height:795)
        let window = NSWindow(contentRect:CGRect(origin:CGPoint(x:-4500,y:30),size:size),
                              styleMask:.borderless,backing:.buffered,defer:false)
        window.isReleasedWhenClosed = false
        let view = NSHostingView(rootView:RootView(store:store,still:seconds))
        window.contentView = view
        window.orderBack(nil)
        wait(0.15)
        view.layoutSubtreeIfNeeded()
        let bmp = view.bitmapImageRepForCachingDisplay(in:view.bounds)!
        view.cacheDisplay(in:view.bounds,to:bmp)
        try bmp.representation(using:.png,properties:[:])!.write(to:output.appendingPathComponent(name+".png"))
        window.orderOut(nil)
        window.close()
    }

    static func main() throws {
        _ = NSApplication.shared
        NSApp.setActivationPolicy(.accessory)
        NSApp.finishLaunching()
        try FileManager.default.createDirectory(at:output,withIntermediateDirectories:true)
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let name = "MarketWeek.playtest." + UUID().uuidString
        let defaults = UserDefaults(suiteName:name)!
        defer { defaults.removePersistentDomain(forName:name) }
        let s = Store(folder:folder,defaults:defaults)
        s.setup.seed = 2
        try capture(s,"welcome")
        s.start()
        let g = s.game!
        precondition(g.market.visitors == 50 && !g.canOpen && g.offers.contains("freezer"))
        try capture(s,"offers",compact:true)
        s.choose(nil)
        s.choose("freezer")
        s.edit { $0.recipe = Ingredients(lemons:2,sugar:2,ice:4) }
        s.edit { plan in plan.flavor = "strawberry"; plan.price = 2.45; plan.cups = 99 }
        s.open()
        precondition(!s.playing && !s.game!.bill.affordable)
        s.send("fit")
        precondition(s.game!.canOpen)
        precondition(s.game!.board.limit == "You can stock up to \(s.game!.plan.cups) cups")
        try capture(s,"planning")
        let staged = Store(folder:folder,defaults:defaults)
        precondition(staged.game?.pick == "freezer" && staged.game?.plan.price == 2.45)
        s.open()
        let after = Store(folder:folder,defaults:defaults)
        precondition(after.game?.receipt == true && after.game?.stands[0].cash == s.game!.stands[0].cash && !after.playing)
        let close = s.game!.closed!
        let ledger = folder.appendingPathComponent("ledger.json")
        try after.writeLedger(to:ledger)
        let book = try JSONSerialization.jsonObject(with:Data(contentsOf:ledger)) as! [String:Any]
        let days = book["daysPlayed"] as! [[String:Any]]
        let visits = days.first!["visitors"] as! [[String:Any]]
        precondition(days.count == 1 && visits.count == close.visits.count)
        precondition(zip(visits,close.visits).allSatisfy { ($0["winner"] as? Int) == $1.winner })
        let path = Promenade(close)
        for (k,v) in path.walks.enumerated() {
            precondition(v.at(v.start - 0.1) == nil && v.at(v.end + 0.1) == nil)
            precondition(v.at(v.start+0.01)!.x < 0 || v.at(v.start+0.01)!.x > 1)
            precondition(v.at(v.end-0.01)!.x < 0 || v.at(v.end-0.01)!.x > 1)
            precondition(v.at(v.handoff-0.1)!.cup == nil)
            precondition(path.served(at:v.handoff)==k+1)
            precondition(v.at(v.handoff+0.75)!.words != nil)
            if let seat = v.visit.winner {
                precondition(v.at(v.end-0.1)?.cup == (v.visit.served ?? close.results[seat].plan.flavor))
                precondition(v.at(v.handoff+0.45)!.sip > 0.9)
            }
        }
        for i in close.results.indices { precondition(path.sold(at:path.duration,seat:i)==close.results[i].sold) }
        try capture(s,"sip",at:path.walks[2].handoff+0.8)
        try capture(s,"street",at:path.walks[8].handoff+1.24)
        try capture(s,"sold-out",at:path.walks.last!.handoff+0.25)
        s.finish()
        try capture(s,"receipt")
        for rule in ["draft","classic","invest"] {
            s.setup.variant = rule
            if rule != "draft" { s.start() }
            while s.game?.completed == false {
                if s.game!.receipt { s.next() }
                if !s.game!.decided { s.choose(s.game!.offers.first) }
                if !s.game!.bill.affordable { s.send("fit") }
                s.open()
                precondition(s.playing)
                s.finish()
            }
            print(rule,s.game!.stands[0].cash)
            s.next()
        }
        precondition(s.snapshot!.records.count == 3)
        s.setup.rivals = ["bargain","premium","seasonal"]
        s.setup.days = 30
        s.start()
        s.choose(nil)
        s.open()
        let four = Promenade(s.game!.closed!)
        precondition(four.walks.count == 100)
        try capture(s,"rush",at:four.walks[13].handoff+0.9,compact:true)
        s.finish()
        try capture(s,"four-close",compact:true)
        s.returnHome()
        s.setup.rivals = []
        s.start()
        s.choose(nil)
        s.edit { $0.price = 99 }
        s.open()
        precondition(s.game!.closed!.visits.allSatisfy{$0.winner == nil})
        let single = Promenade(s.game!.closed!)
        try capture(s,"expensive",at:single.walks[3].handoff+0.1)
        // Plenty in the pantry, but only pennies left for flavoring.
        s.returnHome()
        s.start()
        s.choose(nil)
        s.edit { $0.price = 99; $0.cups = 1; $0.recipe = Ingredients(lemons:3,sugar:3,ice:0); $0.extra = Ingredients(lemons:20,sugar:20,ice:0) }
        while s.game!.left >= s.game!.market.prices.sugar { s.edit { $0.extra?.sugar += 1 } }
        s.open()
        s.finish()
        s.next()
        s.edit { $0.lead(with:"strawberry") }
        s.send("fit")
        precondition(s.game!.board.limitReason.contains("Strawberry flavoring costs 18¢"))
        try capture(s,"limited",compact:true)
        s.edit { $0.lead(with:"classic") }
        precondition(s.game!.board.limitReason.isEmpty)
        precondition(s.error == nil)
        print("Passed UI, interruption, queue and comparison checks")
        let desk = s.audio
        try desk.recordMix(to:output.appendingPathComponent("game.caf"))
        desk.start()
        wait(0.6)
        guard desk.running else { throw GameError(desk.issue ?? "Audio unavailable") }
        desk.effect("select")
        wait(0.6)
        desk.effect("pop")
        wait(0.5)
        desk.effect("pour")
        wait(2)
        desk.effect("coin")
        wait(0.6)
        desk.effect("coin")
        wait(0.8)
        desk.choose(.sound)
        wait(2.1)
        desk.effect("paper")
        wait(1)
        desk.choose(nil)
        let expected: [Track:Float] = [.sound:1, .cuecraft:0.74989, .rain:1, .heat:0.89125, .festival:0.50119, .outing:1]
        for song in Track.allCases {
            desk.suggest(song)
            wait(1.7)
            precondition(desk.track == song && desk.running && desk.issue == nil)
            precondition(abs(desk.playingVolume - Float(desk.music) * expected[song]!) < 0.001)
        }
        desk.choose(.festival)
        desk.suggest(.sound)
        wait(1)
        precondition(desk.track == .festival && abs(desk.playingVolume - Float(desk.music) * 0.50119) < 0.001)
        let volume = desk.music
        desk.music = 0.2
        wait(0.5)
        precondition(abs(desk.playingVolume - 0.10024) < 0.001)
        desk.music = volume
        desk.choose(nil)
        wait(1)
        precondition(desk.track == .sound && abs(desk.playingVolume - Float(volume)) < 0.001)
        desk.muted = true
        wait(1)
        desk.muted = false
        wait(1)
        desk.suspend()
        desk.start()
        wait(0.6)
        desk.endRecording()
        precondition(desk.running)
        desk.muted = true
        desk.music = 0
        desk.choose(.cuecraft)
        precondition(desk.muted && desk.music == 0)
        desk.choose(.sound)
        desk.muted = false
        desk.music = 0.32
        desk.suspend()
        let restored = SoundDesk(defaults:defaults)
        precondition(restored.track == .sound && !restored.muted)
        print("Passed all \(Track.allCases.count) soundtracks, auto, mute, effects, resume and settings")
    }
}
#endif
