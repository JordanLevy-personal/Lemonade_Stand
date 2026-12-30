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
    var flyer = false
    // What they dressed up as for the day's event.
    var wear: String? = nil
}

struct Walk {
    let visit: Visit
    let seat: Int
    let handoff, direction, speed, target, lane: Double
    let drink: String?
    let mood, words: String
    let firstMiss: Double?
    let pause: Double
    let flyer: Bool
    let wear: String?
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
            cup: age >= 0 ? drink : nil, sip: sipping, flyer: flyer && age < 0, wear: wear)
        if age > (drink == nil ? 0.04 : 0.65) && age < pause + 1.06 { person.words = words }
        if disappointed { person.words = "Sold out?" }
        return person
    }
}

// The JS engine schedules every sip once. Both layouts use the same timing
// and the actual drink sold, including substitutions when a pitcher runs dry.
struct ServiceTimeline: Decodable {
    struct Timing: Decodable {
        let seat: Int
        let handoff, direction, speed, target, lane, pause: Double
        let drink: String?
        let mood, words: String
        let firstMiss: Double?
        let flyer: Bool?
        let wear: String?
    }
    // A bus or a shower in the middle of the day. The street stops by itself at
    // `stop` so you can answer it. That is missing once you have, or when you
    // have nothing left to sell.
    struct Turn: Decodable {
        let kind: String
        let time, share: Double
        let at, expected: Int
        let stop: Double?
    }
    // A line worth reading out as the day goes by.
    struct Call: Decodable, Equatable {
        let time: Double
        let words, kind: String
    }
    let walks: [Timing]
    let duration: Double
    let noon: Double?
    let turn: Turn?
    let calls: [Call]
    let startMinutes, endMinutes: Int
}

struct Promenade {
    let walks: [Walk]
    let duration: Double
    let noon: Double?
    let turn: ServiceTimeline.Turn?
    let calls: [ServiceTimeline.Call]
    let startMinutes, endMinutes: Int
    init(_ close: Closed) {
        let schedule = close.street
        walks = zip(close.visits,schedule.walks).map { visit,w in
            Walk(visit:visit,seat:w.seat,handoff:w.handoff,direction:w.direction,
                 speed:w.speed,target:w.target,lane:w.lane,drink:w.drink,
                 mood:w.mood,words:w.words,firstMiss:w.firstMiss,pause:w.pause,flyer:w.flyer == true,wear:w.wear)
        }
        duration = schedule.duration
        noon = schedule.noon
        turn = schedule.turn
        calls = schedule.calls
        startMinutes = schedule.startMinutes
        endMinutes = schedule.endMinutes
    }
    // When the day stops at noon, the crowd carries the clock. Each person
    // moves it on by the same amount between coming into view and leaving the
    // counter, so a price decided later can't turn it back. Noon is 40% of the
    // way from 8 AM to 6 PM, and a surprise falls where it would have in the
    // line you expected. The shared `dayProgress` does this for the web.
    func progress(at time: Double) -> Double {
        let t = min(duration,max(0,time))
        var marks = [(time:Double,share:Double)]()
        if let noon { marks.append((noon,0.4)) }
        if let turn { marks.append((turn.time,turn.share)) }
        guard !marks.isEmpty else { return duration > 0 ? t / duration : 0 }
        let from = marks.last { $0.time < t } ?? (0,0), to = marks.first { t <= $0.time } ?? (.infinity,1)
        let part = walks.filter { $0.handoff >= from.time && $0.handoff < to.time }
        let passed = part.reduce(0.0) { $0 + max(0,min(1,(t - $1.start) / ($1.handoff + 1.7 - $1.start))) } / Double(max(1,part.count))
        return from.share + (to.share - from.share) * passed
    }
    // How many have come into view. Everybody after them sees a new price.
    func arrived(at time: Double) -> Int { (walks.lastIndex { $0.start <= time } ?? -1) + 1 }
    // Everybody still on their way, with those `waiting` for the afternoon. A
    // surprise changes the number only once it has started.
    func coming(at time: Double, waiting: Int = 0) -> Int {
        if let turn, time < turn.time { return turn.expected - arrived(at:time) }
        return walks.count + waiting - arrived(at:time)
    }
    // The next moment the street stops by itself.
    func stop(after time: Double) -> Double {
        if let stop = turn?.stop, time < stop { return stop }
        return duration
    }
    func call(at time: Double) -> ServiceTimeline.Call? { calls.last { $0.time <= time && time < $0.time + 5 } }
    // How far a sudden shower has set in, from 0 to 1.
    func rain(at time: Double) -> Double {
        guard let turn, turn.kind == "shower" else { return 0 }
        return max(0,min(1,(time - turn.time) / 1.2))
    }
    func clock(at time: Double) -> String {
        let minutes = startMinutes + Int(progress(at:time) * Double(endMinutes - startMinutes) + 1e-6)
        let hour = minutes / 60
        return String(format:"%d:%02d %@",(hour + 11) % 12 + 1,minutes % 60,hour < 12 ? "AM" : "PM")
    }
    func serving(at time: Double, seat: Int) -> Bool {
        walks.contains { $0.visit.winner == seat && (-0.34...0.38).contains(time - $0.handoff) }
    }
    func served(at time: Double) -> Int { walks.prefix { $0.handoff <= time }.count }
    func sold(at time: Double, seat: Int, flavor: String? = nil) -> Int {
        walks.prefix { $0.handoff <= time }.filter { $0.visit.winner == seat && (flavor == nil || $0.drink == flavor) }.count
    }
    func crowd(at time: Double) -> [Pedestrian] {
        walks.compactMap { $0.at(time) }.sorted { $0.depth < $1.depth }
    }
}
