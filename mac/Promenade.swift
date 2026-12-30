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
            cup: age >= 0 ? drink : nil, sip: sipping, flyer: flyer && age < 0)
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
    }
    let walks: [Timing]
    let duration: Double
    let noon: Double?
    let startMinutes, endMinutes: Int
}

struct Promenade {
    let walks: [Walk]
    let duration: Double
    let noon: Double?
    let startMinutes, endMinutes: Int
    init(_ close: Closed) {
        let schedule = close.street
        walks = zip(close.visits,schedule.walks).map { visit,w in
            Walk(visit:visit,seat:w.seat,handoff:w.handoff,direction:w.direction,
                 speed:w.speed,target:w.target,lane:w.lane,drink:w.drink,
                 mood:w.mood,words:w.words,firstMiss:w.firstMiss,pause:w.pause,flyer:w.flyer == true)
        }
        duration = schedule.duration
        noon = schedule.noon
        startMinutes = schedule.startMinutes
        endMinutes = schedule.endMinutes
    }
    // When the day stops at noon, the crowd carries the clock. Each person
    // moves it on by the same amount between coming into view and leaving the
    // counter, so a price decided later can't turn it back. Noon is 40% of the
    // way from 8 AM to 6 PM. The shared `dayProgress` does this for the web.
    func progress(at time: Double) -> Double {
        let t = min(duration,max(0,time))
        guard let noon else { return duration > 0 ? t / duration : 0 }
        let split = walks.firstIndex { $0.handoff >= noon } ?? walks.count
        let half = t <= noon ? walks[..<split] : walks[split...]
        let passed = half.reduce(0.0) { $0 + max(0,min(1,(t - $1.start) / ($1.handoff + 1.7 - $1.start))) } / Double(max(1,half.count))
        return t <= noon ? 0.4 * passed : 0.4 + 0.6 * passed
    }
    // How many have come into view. Everybody after them sees a new price.
    func arrived(at time: Double) -> Int { (walks.lastIndex { $0.start <= time } ?? -1) + 1 }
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
