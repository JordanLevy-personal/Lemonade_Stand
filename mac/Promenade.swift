import Foundation

func station(_ seat: Int, count: Int) -> Double {
    guard count > 1 else { return 0.5 }
    let width = [0.0, 0, 0.38, 0.56, 0.68][count]
    return 0.5 - width / 2 + width * Double(seat) / Double(count - 1)
}

struct Pedestrian {
    let id: Int
    var x: Double
    let depth, direction, walking: Double
    let mood: String
    var cup: String? = nil
    var sip: Double = 0
    var words: String? = nil
}

struct Walk {
    let visit: Visit
    let seat: Int
    let handoff, direction, speed, target, lane: Double
    let drink: String?
    let mood, words: String
    let firstMiss: Double?
    let pause: Double
    var start: Double { handoff - (0.59 + direction * (target - 0.5)) / speed }
    var end: Double { handoff + pause + (0.59 - direction * (target - 0.5)) / speed }

    // Positions are fractions of the street width. A customer starts and ends
    // beyond the frame. Their feet stop while the cup travels to their mouth.
    func at(_ time: Double) -> Pedestrian? {
        guard time >= start && time <= end else { return nil }
        let age = time - handoff
        let moving = age < 0 || age > pause
        let distance = min(age, 0) + max(age - pause, 0)
        let x = target + direction * distance * speed
        // Slow drift towards the counter along the pavement, separate from
        // the short stride wind-down. Don't make a customer jump lanes.
        let approach = max(0, min(1, 1 + min(age, pause - age) / 1.1))
        let depth = 0.83 + lane * 0.14 - approach * approach * (3 - 2 * approach) * (0.05 + lane * 0.09)
        let stop = max(0, min(1, 1 + min(age, pause - age) / 0.18))
        let sipping = max(0, min(1, min(age / 0.32, (1.04 - age) / 0.34)))
        let disappointed = firstMiss.map { age < -0.42 && abs(x - $0) < 0.045 } ?? false
        var person = Pedestrian(id: visit.id, x:x, depth:depth, direction:direction,
            walking: moving ? 1 - stop : 0,
            mood: age >= 0 ? mood : (disappointed ? "sad" : (age > -0.45 ? "unsure" : "neutral")),
            cup: age >= 0 ? drink : nil, sip: sipping)
        if age > (drink == nil ? 0.04 : 0.65) && age < pause + 1.06 { person.words = words }
        if disappointed { person.words = "Sold out?" }
        return person
    }
}

struct Promenade {
    let walks: [Walk]
    let duration: Double
    init(_ close: Closed) {
        let count = close.results.count
        var line: [Walk] = []
        var next = 0.0
        var recentAt = [Int:Double]()
        for (index,v) in close.visits.enumerated() {
            let trading = close.results.indices.filter { close.results[$0].plan.cups > 0 }
            let passing = trading.isEmpty ? v.id % count : trading[v.id % trading.count]
            let seat = v.winner ?? v.outOfStock.first ?? passing
            let center = station(seat, count:count)
            let miss = v.winner != nil ? v.outOfStock.first.map { station($0,count:count) } : nil
            let direction: Double
            if let miss { direction = miss < center ? 1 : -1 }
            else if index < 3 { direction = center > 0.5 ? -1 : 1 }
            else { direction = (v.id + index) % 2 == 0 ? 1 : -1 }
            let target = center - direction * 0.048
            let speed = 0.127 + Double(v.id % 5) * 0.006
            let entryTime = (0.59 + direction * (target - 0.5)) / speed
            next = max(next, entryTime, (recentAt[seat] ?? -2) + 1.6)
            let flavor = v.winner.map { close.results[$0].plan.flavor }
            let reaction: (String,String)
            if let flavor {
                if v.satisfaction >= 0.81 {
                    let favorite = flavor == "strawberry" ? "Love berries!" : flavor == "mint" ? "Minty!" : "So lemony!"
                    let praise = flavor == v.preferred ? ["My favorite!", favorite, "Just right!", "Yum!"] : ["So good!", "Ahh!", "Perfect!", "Wow!"]
                    reaction = ("delight", v.regular ? "Still great!" : praise[v.id % praise.count])
                } else if v.satisfaction >= 0.65 {
                    reaction = ("happy", ["Mmm!","Nice!","Ahh!","Refreshing!"][v.id % 4])
                } else { reaction = ("unsure", "Hmm…") }
            } else if !v.outOfStock.isEmpty { reaction = ("sad", ["All gone!","Sold out?","Too late!","Aw, man!"][v.id % 4]) }
            else if close.results.allSatisfy({ $0.plan.cups == 0 }) { reaction = ("sad","Closed?") }
            else { reaction = ("unsure", v.id % 2 == 0 ? "Too pricey!" : "Too much…") }
            let lane = (Double(index % 3) + (direction == 1 ? 0 : 0.5)) / 2.5
            line.append(Walk(visit:v, seat:seat, handoff:next, direction:direction, speed:speed,
                target:target, lane:lane, drink:flavor, mood:reaction.0, words:reaction.1,
                firstMiss:miss, pause:flavor == nil ? 0.48 : 1.32))
            recentAt[seat] = next
            next += 1.05 + 0.08 * Double(v.id % 4)
        }
        walks = line
        duration = (line.map(\.end).max() ?? 0) + 0.12
    }
    func serving(at time: Double, seat: Int) -> Bool {
        walks.contains { $0.visit.winner == seat && (-0.34...0.38).contains(time - $0.handoff) }
    }
    func served(at time: Double) -> Int { walks.prefix { $0.handoff <= time }.count }
    func sold(at time: Double, seat: Int) -> Int {
        walks.prefix { $0.handoff <= time }.filter { $0.visit.winner == seat }.count
    }
    func crowd(at time: Double) -> [Pedestrian] {
        walks.compactMap { $0.at(time) }.sorted { $0.depth < $1.depth }
    }
}
