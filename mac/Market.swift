import Foundation
import JavaScriptCore
import SwiftUI
import UniformTypeIdentifiers

struct Setup: Codable, Equatable {
    var seed = Int.random(in: 1...999999)
    var variant = "draft"
    var days = 7
    var rivals = ["premium"]
    // New phone markets have events and take new prices all day. Mac markets,
    // and any saved before a change, keep the rules they started with.
    var rules = Setup.newest
    #if os(iOS)
    static let newest: Int? = 6
    #else
    static let newest: Int? = nil
    #endif
    func matches(_ other: Setup) -> Bool {
        seed == other.seed && days == other.days && rivals == other.rivals && rules == other.rules
    }
}

struct Ingredients: Codable {
    var lemons: Double
    var sugar: Double
    var ice: Double
    static let empty = Ingredients(lemons: 0, sugar: 0, ice: 0)
}
struct Plan: Codable {
    struct Split: Codable {
        var flavor: String
        var cups: Int
    }
    var flavor: String
    var recipe: Ingredients
    var price: Double
    var cups: Int
    var extra: Ingredients?
    var edition: Int?
    var equipment: String?
    var scout: Int?
    var chill: Bool?
    var cold: String?
    var flyer: String?
    var second: Split?
    // Forecasts, spoilage and one piece of gear a day arrived together.
    var modern: Bool { (edition ?? 0) >= 3 }
    var keepsIce: Bool { chill == true || running.contains("chest") }
    // What is plugged in tonight. The fridge and freezer can both be.
    var running: [String] { cold == "both" ? ["fridge","chest"] : cold.map { [$0] } ?? [] }
    var drinkNames: String { menu.map { $0.flavor.capitalized }.joined(separator:" + ") }
    var menu: [Split] {
        [Split(flavor:flavor,cups:cups - (second?.cups ?? 0))] + (second.map { [$0] } ?? [])
    }
    mutating func resize(to size: Int) {
        cups = size
        if size < 2 { second = nil }
        else if let count = second?.cups, count >= size { second?.cups = size - 1 }
    }
    mutating func lead(with drink: String) {
        if second?.flavor == drink { second?.flavor = flavor }
        flavor = drink
    }
    mutating func plug(_ unit: String, _ on: Bool) {
        let units = ["fridge","chest"].filter { $0 == unit ? on : running.contains($0) }
        cold = units.count == 2 ? "both" : units.first
    }
    mutating func equip(_ key: String?) {
        if equipment == "pitcher" && key != equipment { second = nil }
        if equipment == "cooler" && key != equipment { chill = nil }
        // Leaving a unit out of the order switches off only that one.
        if let equipment, key != equipment { plug(equipment,false) }
        equipment = key
    }
}
struct Visit: Decodable {
    let id: Int
    let winner: Int?
    let satisfaction: Double
    let preferred: String
    let served: String?
    let outOfStock: [Int]
    let regular: Bool
    // What a buyer was charged. The price can change while they walk up.
    let paid: Double?
}
struct Bill: Decodable {
    struct Batch: Decodable {
        let flavor: String
        let cups: Int
        let unitCost: Double
    }
    let batches: [Batch]?
    let spend, unitCost, flavorCost: Double
    let affordable: Bool
    let purchases: Ingredients
    let active: [String]
}
struct Report: Decodable {
    struct Overnight: Decodable {
        let weather: String
        let percent: Int
        let saved, lost: Ingredients
        let power: Double
    }
    struct Noon: Decodable {
        let sold: Int
        let price, spend: Double
    }
    struct Stock: Decodable { let available: Int }
    let overnight: Overnight?
    let sales: [String:Int]?
    let noon: Noon?
    let quote: Stock
    // The order as placed, then the last price and every cup on the cart.
    let plan, sale: Plan
    let posted: String
    // Takings after each cup sold, each at the price that person saw.
    let till: [Double]
    let sold, returning, lostToRival, tooPricey, soldOut: Int
    let opening, revenue, satisfaction, repBefore: Double
    let effects: [String:Int]
    let pick: String?
}
struct Board: Decodable {
    struct Supply: Decodable { let key, band, trend: String; let price: Double }
    struct Gear: Decodable { let key, name, description: String; let price: Double; let owned: Bool }
    struct Recipe: Decodable { let day: Int; let label: String; let recipe: Ingredients }
    struct Combo: Decodable { let a, b, name, detail: String; let active: Bool }
    struct Scouting: Decodable { let open: Bool; let hint, subject: String }
    struct Levers: Decodable {
        struct Storage: Decodable { let key, name, detail: String; let power, value: Double }
        struct Flyer: Decodable {
            struct Turnout: Decodable { let weather: String; let odds, low, high: Int }
            let price: Double
            let ranges: [Turnout]
        }
        let cold: [Storage]
        let sugar, guests: String
        let flyer: Flyer?
    }
    let levers: Levers?
    let scouting: Scouting
    let gear: [Gear]
    let recipes: [Recipe]
    let combos: [Combo]
    let supplies: [Supply]
    let cost, scoutPrice: Double
    let limit, limitReason: String
    let breakEven: Int?
    let taste, intel: String
    let news, risk, reputation, protection: String
    let wear, spoilage: [String:Int]
    let power, protectedValue: Double
    let cooler, pitcher, tasting: Bool
}
struct Balance: Decodable {
    let profit, pantry, waste, expired, purchases: Double
    let power, spoiled: Double?
    // Stock carried in from earlier days, and what a cup cost at the prices
    // paid for it. Ledgers saved before build 12 have neither.
    let brought, cup: Double?
}
// What anybody could count from the boardwalk at noon.
func people(_ n: Int) -> String { n == 1 ? "1 person" : "\(n) people" }
func counted(_ n: Int, _ one: String) -> String { "\(n) \(one)" + (n == 1 ? "" : "s") }

// What to read out about an event, before it or after it.
struct News: Decodable { let kind, title, detail: String }

struct NoonView: Decodable {
    struct Drink: Decodable { let flavor: String; let sold, left: Int }
    struct Row: Decodable { let name: String; let price: Double; let sold, left, cups: Int; let drinks: [Drink] }
    // costs[n-1] is the price of n more cups.
    struct Batch: Decodable { let flavor: String; let costs: [Double] }
    // Something everybody on the boardwalk has heard by now.
    let news: String
    let waiting: Int
    let cash, price: Double
    let ceiling: Double?
    let passed: [String]
    let stands: [Row]
    let more: [Batch]
}
struct Aftermath: Decodable {
    struct Call: Decodable { let title, detail: String; let gain: Double? }
    // How many of the crowd would have paid your price for each mix. The
    // yardstick is a plain mix, or the ordinary one when an event changed tastes.
    struct Mix: Decodable { let crowd, yours, plain, favorite: Int; let yardstick, note: String }
    let prices, noon: Call?
    let event: News?
    let mix: Mix?
    let profit, flyers, ants: String
}
struct Closed: Decodable {
    // The sky and the song for when a sudden shower starts.
    struct Shower: Decodable { let light: [LightFrame]; let soundtrack: Track }
    let shower: Shower?
    let after: Aftermath?
    let street: ServiceTimeline
    let bulletin: News?
    let news: String
    let feedback: [String]
    let reputation: [Double]
    let visits: [Visit]
    let results: [Report]
}
struct Stand: Decodable {
    let name: String
    let cash, reputation: Double
    let inventory: Ingredients
    // Only a ledger lists them.
    let perks: [String]?
    // The character somebody chose in a room. Rivals are drawn by name.
    let seller: String?
    var portrait: String { seller ?? name }
}
struct Market: Decodable {
    struct Forecast: Decodable {
        let likely: String
        let odds: [String:Int]
        let visitors: Int
    }
    let tomorrow: Forecast?
    let day, visitors: Int
    // An event has a name once anybody could know about it. Before then, and
    // on an ordinary day, there is none.
    let event: String?
    let headline, weather, favorite: String
    let demand: [String:Int]
    let prices: Ingredients
}
func weatherSymbol(_ weather: String) -> String {
    switch weather {
    case "hot": "sun.max.trianglebadge.exclamationmark.fill"
    case "cloudy": "cloud.fill"
    case "raining": "cloud.rain.fill"
    default: "sun.max.fill"
    }
}
func weatherName(_ weather: String) -> String {
    weather == "raining" ? "Rainy" : weather.capitalized
}

struct LightFrame: Decodable {
    let top, base: Int
    let at, shade, stars: Double
}
struct LedgerRow: Decodable {
    let balance: Balance
    let day, sold, cups: Int
    let weather, flavor, posted: String
    let price, cash, change: Double
    let pick, event: String?
}
struct Score: Decodable {
    let config: Setup
    let cash: Double
    let margin: Double?
    let picks: [String]
    let sales: Int
    let rep, satisfaction: Double
}
struct LabelInfo: Decodable {
    let name, description: String
}
struct Catalog: Decodable {
    let perks, variants: [String:LabelInfo]
}
struct Game: Decodable {
    // A stand with customers. `clock` is where the street was when somebody
    // last left it, `asking` if it was waiting for an answer to a surprise. A
    // live stand takes new prices until closing.
    struct Open: Decodable { let clock: Double?; let live, asking: Bool; let ceiling: Double? }
    let open: Open?
    let light: [LightFrame]
    let soundtrack: Track
    let board: Board
    let bulletin: News?
    let config: Setup
    let receipt, decided, tie: Bool
    let market: Market
    let weathertype, hint: String
    var plan: Plan
    let pick: String?
    let offers, perks, names: [String]
    let fee, available, saved: Double
    let bill: Bill
    let stands: [Stand]
    let costs: [String:Double]
    // The street so far, once the stand opens. It stops at noon, then runs to
    // closing as if nothing else changes.
    let closed: Closed?
    let noon: NoonView?
    let ledger: [LedgerRow]
    var completed: Bool { receipt && market.day == config.days }
    var left: Double { available - bill.spend }
    var canOpen: Bool { !receipt && decided && bill.affordable }
}

struct Snapshot: Decodable {
    let game: Game?
    let records: [Score]
    let save: String
    let waiting: String?
}

struct GameError: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}

final class Simulation {
    private let js = JSContext()!
    init() {
        let url = Bundle.main.url(forResource: "engine", withExtension: "js")!
        js.evaluateScript(try! String(contentsOf: url, encoding: .utf8))
    }
    func call(_ name: String, _ input: [String:Any]? = nil) throws -> String {
        js.exception = nil
        let api = js.objectForKeyedSubscript("MarketEngine")!
        var parameters = [String]()
        if let input {
            parameters.append(String(decoding: try JSONSerialization.data(withJSONObject: input), as: UTF8.self))
        }
        let value = api.invokeMethod(name, withArguments: parameters)
        if let exception = js.exception {
            // Only the message is meant for the player.
            let message = exception.objectForKeyedSubscript("message")
            throw GameError(message?.isString == true ? message!.toString() : exception.toString())
        }
        guard let result = value?.toString() else { throw GameError("Market data unavailable.") }
        return result
    }
    func change(_ kind: String, _ data: Any = NSNull()) throws -> Snapshot {
        let json = try call("dispatch", ["kind":kind, "data":data])
        return try JSONDecoder().decode(Snapshot.self, from: Data(json.utf8))
    }
    func catalogs() throws -> Catalog {
        try JSONDecoder().decode(Catalog.self, from: Data(call("catalogs").utf8))
    }
}

extension Encodable {
    func dictionary() -> [String:Any] {
        try! JSONSerialization.jsonObject(with: JSONEncoder().encode(self)) as! [String:Any]
    }
}

// OnlineStore on the phone replaces the steps that a room decides.
@MainActor
class Store: ObservableObject {
    private let sim = Simulation()
    let saveURL: URL
    let audio: SoundDesk
    let catalog: Catalog
    @Published var snapshot: Snapshot?
    @Published var setup = Setup()
    @Published var classic = false
    @Published var home = true
    @Published var playing = false
    @Published var error: String?
    private var saveProtected = false
    var game: Game? { snapshot?.game }

    init(folder: URL, defaults: UserDefaults = .standard) {
        self.saveURL = folder.appendingPathComponent("MarketWeek-v1.json")
        self.audio = SoundDesk(defaults: defaults)
        catalog = try! sim.catalogs()
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            if FileManager.default.fileExists(atPath: saveURL.path) {
                snapshot = try sim.change("load", String(contentsOf: saveURL, encoding: .utf8))
                if let game { setup = game.config; home = false }
                tune()
            }
        } catch {
            saveProtected = true
            self.error = "Couldn’t load the last market. Original save preserved. Play continues without saving.\n\(error.localizedDescription)"
        }
    }

    // A second game beside the saved one. It plays the same sounds and never
    // writes to the solo save.
    init(sharing store: Store) {
        saveURL = store.saveURL
        audio = store.audio
        catalog = store.catalog
        saveProtected = true
    }

    @discardableResult
    func send(_ kind: String, _ data: Any = NSNull()) -> Bool {
        do {
            let state = try sim.change(kind, data)
            snapshot = state
            tune()
            if !saveProtected {
                do {
                    try Data(state.save.utf8).write(to: saveURL, options: .atomic)
                } catch {
                    self.error = "Couldn’t save this change. Keep the app open. \(error.localizedDescription)"
                }
            }
            return true
        } catch {
            self.error = error.localizedDescription
            return false
        }
    }
    // A shower changes the song when it starts. Once the day is over, the
    // receipt keeps it.
    func tune() {
        guard let game else { return }
        audio.suggest(game.receipt && !playing ? game.closed?.shower?.soundtrack ?? game.soundtrack : game.soundtrack)
    }
    func start() {
        #if os(iOS)
        // The active save already covers the current run. Preserve its resolved
        // days once, just before a new market would replace those decisions.
        var archived: URL?
        if !saveProtected, let game, !game.ledger.isEmpty {
            do {
                let folder = saveURL.deletingLastPathComponent().appendingPathComponent("MarketWeek-History")
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                let file = folder.appendingPathComponent(UUID().uuidString + ".json")
                try writeLedger(to: file)
                archived = file
            } catch {
                self.error = "Couldn’t keep the ledger. Your current run is still available.\n\(error.localizedDescription)"
                return
            }
        }
        #endif
        guard send("start", setup.dictionary()) else {
            #if os(iOS)
            if let archived { try? FileManager.default.removeItem(at: archived) }
            #endif
            return
        }
        playing = false
        home = false
        audio.effect("pop")
    }
    func returnHome() {
        if let game { setup = game.config }
        setup.rules = Setup.newest
        playing = false
        home = true
    }
    func edit(_ change: (inout Plan) -> Void) {
        guard let g = game, !g.receipt, g.open == nil else { return }
        var plan = g.plan
        change(&plan)
        var data: [String:Any] = ["plan":plan.dictionary()]
        if g.decided { data["pick"] = g.pick as Any? ?? NSNull() }
        send("draft", data)
    }
    func choose(_ perk: String?) {
        guard let g = game, !g.receipt, g.open == nil else { return }
        let data: [String:Any] = ["plan":g.plan.dictionary(), "pick":perk as Any? ?? NSNull()]
        if send("draft", data) { audio.effect("pop") }
    }
    func scout(_ seat: Int) { edit { $0.scout = seat } }
    func open() {
        guard game?.canOpen == true else { return }
        // A closed stand gets its receipt right away. Playing first keeps
        // whatever is on it out of the music until the street gets there.
        playing = true
        guard send("open") else { return playing = false }
        audio.effect((game?.plan.cups ?? 0) > 0 ? "pour" : "select")
    }
    /// A new price reaches whoever comes next. `clock` is seconds into the street.
    @discardableResult
    func charge(_ price: Double, at clock: Double) -> Bool {
        guard game?.open?.live == true, send("price",["price":price,"clock":clock]) else { return false }
        audio.effect("pop")
        return true
    }
    /// Save the moment, so coming back carries on from it.
    func keep(_ clock: Double) {
        if game?.open != nil { send("clock",clock) }
    }
    /// The answer at noon: the price for the afternoon, and any extra cups.
    func answer(price: Double, flavor: String = "", cups: Int = 0) {
        guard let noon = game?.noon else { return }
        var data: [String:Any] = ["price":price]
        if cups > 0 { data["more"] = ["flavor":flavor,"cups":cups] as [String:Any] }
        guard send("noon",data) else { return }
        playing = true
        audio.effect(cups > 0 ? "pour" : noon.waiting > 0 ? "pop" : "select")
    }
    func finish() {
        guard let g = game, g.noon == nil, playing || g.open != nil else { return }
        if g.open != nil && !send("close") { return }
        playing = false
        tune()
        audio.effect("paper")
    }
    func next() {
        if game?.completed == true { returnHome() }
        else if send("continue") { audio.effect("select") }
    }
    #if os(iOS)
    func finalReport() throws -> RunReport {
        try RunReport.read(Data(sim.call("exportRun").utf8))
    }
    #endif
    func writeLedger(to url: URL) throws {
        try sim.call("exportRun").write(to: url, atomically: true, encoding: .utf8)
    }
    #if os(macOS)
    func exportLedger() {
        guard let config = game?.config else { return }
        let dialog = NSSavePanel()
        dialog.allowedContentTypes = [.json]
        dialog.nameFieldStringValue = "Market-\(config.seed)-\(config.variant).json"
        if dialog.runModal() == .OK, let url = dialog.url {
            do { try writeLedger(to: url) }
            catch { self.error = error.localizedDescription }
        }
    }
    #endif
}
