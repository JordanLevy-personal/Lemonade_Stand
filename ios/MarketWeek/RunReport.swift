import Foundation

// Read the same resolved ledger the player can export. A report never
// advances a day or re-simulates a historical market using newer rules.
struct RunReport: Decodable {
    // Every dollar a stand took or spent, and what each choice was worth.
    // Worked out by the game, so web and phone always agree. Ledgers saved
    // before build 11 don't have one.
    struct Review: Decodable {
        struct Books: Decodable {
            let name: String
            let sold, made: Int
            let price: Double?
            let start, sales, stock, gear, upgrades, flyers, scouting, power, cash: Double
        }
        struct Finding: Decodable { let title, detail: String; let value: Double? }
        let books: [Books]
        let why: String
        let choices: [Finding]
    }
    struct Result: Decodable {
        struct Cost: Decodable { let unitCost: Double; let available: Int }
        struct Noon: Decodable { let price: Double }
        struct Posted: Decodable { let price: Double }
        let balance: Balance?
        let quote: Cost
        let noon: Noon?
        // Every price posted after opening. Older ledgers have at most one, at noon.
        let prices: [Posted]?
        let starting, stand: Stand
        let plan: Plan
        let pick: String?
        let sold, soldOut, tooPricey, returning, lostToRival: Int
        let revenue, satisfaction: Double
        let effects: [String:Int]
        let sales: [String:Int]?
        func sold(_ flavor: String) -> Int {
            if let sales { return sales[flavor,default:0] }
            return plan.flavor == flavor ? sold : 0
        }
        var left: Int { quote.available - sold }
        var cashChange: Double { stand.cash - starting.cash }
        var profit: Double { balance?.profit ?? (cashChange * 100).rounded() / 100 }
        // What a cup really went for, whatever the price was at the time.
        var averagePrice: Double? { plan.cups == 0 ? nil : sold > 0 ? revenue / Double(sold) : plan.price }
        // What it cost at the prices paid for the ingredients. Ledgers saved
        // before build 12 only know what a fresh cup cost that morning.
        var cost: Double { balance?.cup ?? quote.unitCost }
        // Every price of the day, or the first and last when there were many.
        var posted: String {
            var all = [plan.price]
            for price in prices?.map(\.price) ?? noon.map({ [$0.price] }) ?? [] where price != all.last { all.append(price) }
            return all.count > 3 ? "\(dollars(all[0])) → \(dollars(all[all.count - 1])) · \(all.count - 1) changes" :
                all.map(dollars).joined(separator:" → ")
        }
    }
    struct Day: Decodable {
        let market: Market
        let stands: [Result]
        var me: Result { stands[0] }
    }
    let version, seed, days: Int
    let variant: String
    let rivals: [String]
    let rules: Int?
    let daysPlayed: [Day]
    let review: Review?
    var setup: Setup { Setup(seed:seed, variant:variant, days:days, rivals:rivals, rules:rules) }
    var finish: Day { daysPlayed[daysPlayed.count - 1] }
    var standings: [Stand] {
        finish.stands.map(\.stand).sorted {
            $0.cash == $1.cash ? $0.reputation > $1.reputation : $0.cash > $1.cash
        }
    }
    var me: Stand { finish.me.stand }
    var bestRival: Stand? { standings.first { $0.name != me.name } }
    var sold: Int { daysPlayed.reduce(0) { $0 + $1.me.sold } }
    var satisfaction: Double {
        guard sold > 0 else { return 0 }
        return daysPlayed.reduce(0) { $0 + $1.me.satisfaction * Double($1.me.sold) } / Double(sold)
    }
    var profit: Double { me.cash - daysPlayed[0].me.starting.cash }
    var best: Day { daysPlayed.max { $0.me.cashChange < $1.me.cashChange }! }
    var won: Bool {
        guard let rival = bestRival else { return false }
        return me.cash > rival.cash || (me.cash == rival.cash && me.reputation > rival.reputation)
    }
    var title: String {
        guard let rival = bestRival else { return "Market complete!" }
        if won { return "You won!" }
        if standings[0].cash == standings[1].cash && standings[0].reputation == standings[1].reputation {
            return "Tie for first!"
        }
        return "\(rival.name) won"
    }
    var margin: String {
        guard let rival = bestRival else { return "\(delta(profit)) over \(days) days" }
        if me.cash == rival.cash {
            if me.reputation == rival.reputation { return "Level with \(rival.name) on cash and reputation" }
            return "\(won ? "Won" : "Lost") on reputation, \(Int(me.reputation)) to \(Int(rival.reputation))"
        }
        return "\(dollars(abs(me.cash - rival.cash))) \(won ? "ahead of" : "behind") \(rival.name)"
    }
    var highlight: String {
        if let why = review?.why, !why.isEmpty { return why }
        if let rival = bestRival, let other = finish.stands.first(where: { $0.stand.name == rival.name }) {
            let gap = finish.me.starting.cash - other.starting.cash
            if gap < 0 && won {
                return "You started the last day \(dollars(-gap)) behind \(rival.name) and sold \(counted(finish.me.sold,"cup")) to take the lead."
            }
            if gap > 0 && !won && rival.cash > me.cash {
                return "\(rival.name) overtook you on day \(days) with \(delta(other.cashChange)) in net cash."
            }
        }
        if sold == 0 { return "No cups sold. Check your stock and price against the daily demand." }
        return "Best day for cash was day \(best.market.day). You sold \(counted(best.me.sold,"cup")) from your \(best.me.plan.drinkNames) menu for \(delta(best.me.cashChange)) net."
    }

    static func read(_ data: Data) throws -> RunReport {
        let report = try JSONDecoder().decode(Self.self, from:data)
        // People in a room are not listed as rivals, so a room has more stands.
        let stands = report.daysPlayed.first?.stands.count ?? 0
        guard report.version == 1, [7,14,30].contains(report.days), report.daysPlayed.count == report.days,
              (1...4).contains(stands), report.rivals.isEmpty || stands == report.rivals.count + 1,
              report.daysPlayed.enumerated().allSatisfy({ index, day in
                  day.market.day == index + 1 && day.stands.count == stands
              }) else { throw GameError("This ledger is incomplete.") }
        return report
    }
}
