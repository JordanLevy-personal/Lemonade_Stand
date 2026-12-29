import Foundation

struct Person: Decodable, Equatable {
    let seat: Int
    let name, seller: String
    let host, here, locked, ready: Bool
}
// What the phone needs from a room. The engine reads the season inside it.
struct Room: Decodable {
    struct Order: Decodable {}
    let code, phase, variant: String
    let days: Int
    let people: [Person]
    let order: Order?
    let elapsed: Double?
}
// A seat this phone holds. The key is the only proof of it.
struct Ticket: Codable, Identifiable {
    struct Edits: Codable {
        let day: Int
        let plan: Plan
        let decided: Bool
        let pick: String?
        var data: [String:Any] {
            var draft: [String:Any] = ["plan":plan.dictionary()]
            if decided { draft["pick"] = pick as Any? ?? NSNull() }
            return ["day":day, "draft":draft]
        }
    }
    let code, key: String
    var label = ""
    var finished = false
    var edits: Edits?
    var id: String { code }
}

private let codeLetters = Set("23456789ABCDEFGHJKMNPQRSTUVWXYZ")
let codeLength = 6
/// Reads a typed code, or the code inside a pasted invitation.
func roomCode(_ text: String) -> String {
    let text = text.uppercased()
    let code = text.range(of:"ROOM=").map { text[$0.upperBound...] } ?? text[...]
    return String(code.filter { codeLetters.contains($0) }.prefix(codeLength))
}
func roomLink(_ code: String) -> URL {
    URL(string:"https://jordanlevy.xyz/games/lemonade-stand/play/?play=market&room=" + code)!
}

@MainActor
protocol RoomTransport: AnyObject {
    @discardableResult func send(_ message: [String:Any]) -> Bool
    func wake()
    func close()
}

/// A connection that comes back by itself. Nothing is queued while it is down.
/// The room answers every arrival with its current state, and that is enough.
@MainActor
final class RoomLink: RoomTransport {
    private let url: URL
    private let session = URLSession(configuration:.ephemeral)
    private let arrive: () -> [String:Any]?
    private let hear: (Data) -> Void
    private let status: (Bool) -> Void
    private var socket: URLSessionWebSocketTask?
    private var live = false
    private var stopped = false
    private var failures = 0
    private var retry: Task<Void,Never>?
    private var check: Task<Void,Never>?
    private let waits = [0.5,1,2,4,8]
    private let quiet = 20.0
    private let patience = 8.0

    nonisolated static var server: URL {
        #if DEBUG
        // Point a test build at a local room service with a launch argument.
        if let local = UserDefaults.standard.string(forKey:"roomServer"), let url = URL(string:local) { return url }
        #endif
        return URL(string:"wss://jordanlevy.xyz/ws/market")!
    }

    init(url: URL = RoomLink.server, arrive: @escaping () -> [String:Any]?, hear: @escaping (Data) -> Void, status: @escaping (Bool) -> Void) {
        self.url = url
        self.arrive = arrive
        self.hear = hear
        self.status = status
        connect()
    }

    private func after(_ seconds: Double, _ act: @escaping @MainActor (RoomLink) -> Void) -> Task<Void,Never> {
        Task { [weak self] in
            try? await Task.sleep(for:.seconds(seconds))
            if !Task.isCancelled, let self { act(self) }
        }
    }
    private func connect() {
        retry?.cancel()
        guard !stopped else { return }
        let next = session.webSocketTask(with:url)
        next.maximumMessageSize = 4 * 1024 * 1024
        socket = next
        next.resume()
        // The first answer proves the connection, so always ask something.
        post(arrive() ?? ["type":"ping"],on:next)
        check?.cancel()
        check = after(patience) { $0.drop() }
        Task { [weak self] in
            while true {
                do {
                    let message = try await next.receive()
                    guard let self, self.socket === next else { return }
                    self.receive(message)
                } catch {
                    if let self, self.socket === next { self.drop() }
                    return
                }
            }
        }
    }
    private func post(_ message: [String:Any], on socket: URLSessionWebSocketTask) {
        let text = String(decoding:try! JSONSerialization.data(withJSONObject:message),as:UTF8.self)
        // A failed send also ends the receive loop, which reconnects.
        socket.send(.string(text)) { _ in }
    }
    private func receive(_ message: URLSessionWebSocketTask.Message) {
        failures = 0
        if !live { live = true; status(true) }
        listen(quiet)
        switch message {
        case .string(let text): hear(Data(text.utf8))
        case .data(let data): hear(data)
        @unknown default: break
        }
    }
    private func listen(_ delay: Double) {
        check?.cancel()
        check = after(delay) { link in
            guard let socket = link.socket else { return }
            link.post(["type":"ping"],on:socket)
            // A phone can hold a dead socket open for minutes after losing signal.
            link.check = link.after(link.patience) { $0.drop() }
        }
    }
    private func drop() {
        let old = socket
        socket = nil
        live = false
        check?.cancel()
        old?.cancel(with:.goingAway,reason:nil)
        guard !stopped else { return }
        status(false)
        retry?.cancel()
        retry = after(waits[min(failures,waits.count - 1)]) { $0.connect() }
        failures += 1
    }

    @discardableResult
    func send(_ message: [String:Any]) -> Bool {
        guard live, let socket else { return false }
        post(message,on:socket)
        return true
    }
    func wake() {
        guard !stopped else { return }
        if socket == nil { connect() } else { listen(0) }
    }
    func close() {
        stopped = true
        retry?.cancel()
        drop()
        session.finishTasksAndInvalidate()
    }
}

extension Store {
    var online: OnlineStore? { self as? OnlineStore }
}

/// One person's place in a room. The room decides every day. This prices the
/// counter, plays the day on shared time and remembers unfinished orders.
@MainActor
final class OnlineStore: Store {
    static let version = 1
    @Published private(set) var room: Room?
    @Published private(set) var door: Room?
    @Published private(set) var ticket: Ticket?
    @Published private(set) var tickets: [Ticket]
    @Published private(set) var connected = false
    /// Another device or window took over, or this app is out of date.
    @Published private(set) var stopped = false
    @Published private(set) var waiting = ""
    @Published var notice = ""
    /// When the latest day opened, on this phone's own clock.
    private(set) var opened = Date.distantPast
    private let defaults: UserDefaults
    private var link: RoomTransport?
    private var pending: [String:Any]?
    // Arrivals clear the count, so a new connection always sets the clock.
    private var day = -1
    private var skipped = ""

    var name: String {
        get { defaults.string(forKey:"playerName") ?? "" }
        set { defaults.set(newValue,forKey:"playerName") }
    }
    var me: Person? { room?.people.first }

    /// The room this phone was in when the app closed, if the game is not over.
    static func seated(_ defaults: UserDefaults = .standard) -> String? { defaults.string(forKey:"room") }

    init(sharing store: Store, defaults: UserDefaults = .standard, transport: RoomTransport? = nil) {
        self.defaults = defaults
        tickets = (defaults.data(forKey:"rooms")).flatMap { try? JSONDecoder().decode([Ticket].self,from:$0) } ?? []
        super.init(sharing:store)
        ticket = tickets.first { $0.code == Self.seated(defaults) }
        link = transport
        if transport == nil { connect() }
    }
    private func connect() {
        link = RoomLink(arrive:{ [weak self] in self?.arrival() },
                        hear:{ [weak self] in self?.hear($0) },
                        status:{ [weak self] in self?.connected = $0 })
    }

    func arrival() -> [String:Any]? {
        day = -1
        return ticket.map { ["type":"resume","protocol":Self.version,"code":$0.code,"key":$0.key] } ?? pending
    }

    func hear(_ data: Data) {
        struct Kind: Decodable { let type: String; let code, key, message: String? }
        struct Inside: Decodable { let room, door: Room? }
        if !connected { connected = true }
        guard let said = try? JSONDecoder().decode(Kind.self,from:data) else { return }
        switch said.type {
        case "door":
            pending = nil
            door = (try? JSONDecoder().decode(Inside.self,from:data))?.door
        case "seated":
            pending = nil
            guard let code = said.code, let key = said.key else { return }
            let old = tickets.first { $0.code == code }
            sit(Ticket(code:code,key:key,label:old?.label ?? "",edits:old?.edits))
        case "room":
            guard let next = (try? JSONDecoder().decode(Inside.self,from:data))?.room,
                  let raw = (try? JSONSerialization.jsonObject(with:data) as? [String:Any])?["room"] as? [String:Any] else {
                notice = "This room needs a newer version of Market Week."
                return
            }
            if next.code == ticket?.code { show(next,raw) }
        case "error":
            pending = nil
            notice = said.message ?? "The room couldn’t do that."
            switch said.code {
            case "gone", "moved":
                if let code = ticket?.code { forget(code) }
                sit(nil)
            case "replaced", "update", "limit":
                stopped = true
                connected = false
                link?.close()
                link = nil
            default: break
            }
        default: break
        }
    }

    private func show(_ next: Room, _ raw: [String:Any]) {
        if raw["run"] != nil {
            var data: [String:Any] = ["view":raw]
            if let edits = ticket?.edits { data["saved"] = edits.data }
            guard super.send("room",data), let game else { return }
            waiting = snapshot?.waiting ?? ""
            let played = game.receipt ? game.market.day : game.market.day - 1
            if played != day {
                day = played
                opened = next.elapsed.map { Date().addingTimeInterval(-$0 / 1000) } ?? .distantPast
            }
            let running = game.closed.map {
                skipped != place(next.code,game) && Date().timeIntervalSince(opened) < Promenade($0).duration
            } ?? false
            if running && !playing { audio.effect(game.plan.cups > 0 ? "pour" : "select") }
            playing = running
        }
        room = next
        update { $0.label = describe(next); $0.finished = next.phase == "finished" }
        if next.phase == "finished" { defaults.removeObject(forKey:"room") }
    }
    private func place(_ code: String, _ game: Game) -> String { code + " \(game.market.day)" }

    private func describe(_ room: Room) -> String {
        let others = room.people.dropFirst().map(\.name).joined(separator:", ")
        let state = room.phase == "lobby" ? "" : room.phase == "finished" ? " · Finished" : " · Day \(game?.market.day ?? 1) of \(room.days)"
        return (others.isEmpty ? "Waiting for friends" : "With " + others) + state
    }

    // Tickets
    private func keep() { defaults.set(try? JSONEncoder().encode(Array(tickets.prefix(12))),forKey:"rooms") }
    private func forget(_ code: String) {
        tickets.removeAll { $0.code == code }
        keep()
    }
    private func update(_ change: (inout Ticket) -> Void) {
        guard var next = ticket else { return }
        change(&next)
        ticket = next
        tickets.removeAll { $0.code == next.code }
        tickets.insert(next,at:0)
        keep()
    }
    private func sit(_ next: Ticket?) {
        ticket = next
        defaults.set(next?.code,forKey:"room")
        day = -1
        playing = false
        guard next != nil else {
            room = nil
            door = nil
            snapshot = nil
            return
        }
        update { _ in }
    }
    private func remember() {
        guard let game, !game.receipt else { return }
        update { $0.edits = Ticket.Edits(day:game.market.day,plan:game.plan,decided:game.decided,pick:game.pick) }
    }

    // Requests
    private func ask(_ request: [String:Any]) {
        notice = ""
        let message = request.merging(["protocol":Self.version]) { mine,_ in mine }
        pending = message
        link?.send(message)
    }
    func look(_ code: String) { ask(["type":"look","code":code]) }
    func create(name: String, seller: String, days: Int, variant: String) {
        ask(["type":"create","name":name,"seller":seller,"days":days,"variant":variant])
    }
    func join(name: String, seller: String) {
        if let door { ask(["type":"join","code":door.code,"name":name,"seller":seller]) }
    }
    func take(seat: Int) {
        if let door { ask(["type":"join","code":door.code,"seat":seat]) }
    }
    func resume(_ next: Ticket) {
        notice = ""
        sit(next)
        if let hello = arrival() { link?.send(hello) }
    }
    func closeDoor() {
        door = nil
        notice = ""
    }
    private func tell(_ type: String, _ data: [String:Any] = [:]) {
        notice = ""
        link?.send(data.merging(["type":type]) { _,type in type })
    }
    func startGame() { tell("start") }
    func unlock() {
        guard let game else { return }
        // Keep working on the same order.
        remember()
        tell("unlock",["day":game.market.day])
    }
    /// Step away. The seat and its ticket stay, except in the lobby.
    func leave() {
        if let room, room.phase == "lobby" { forget(room.code) }
        tell("leave")
        sit(nil)
    }
    func wake() { link?.wake() }
    func again() {
        notice = ""
        stopped = false
        connect()
    }
    /// Close the connection. The store is finished after this.
    func quit() {
        link?.close()
        link = nil
        defaults.removeObject(forKey:"room")
    }

    // The steps of a day
    @discardableResult
    override func send(_ kind: String, _ data: Any = NSNull()) -> Bool {
        let done = super.send(kind,data)
        if done { remember() }
        return done
    }
    override func scout(_ seat: Int) {
        guard let game, let room, room.people.indices.contains(seat) else { return }
        tell("scout",["day":game.market.day,"seat":room.people[seat].seat])
    }
    override func open() {
        guard let game, game.canOpen, connected else { return }
        audio.effect("select")
        tell("lock",["day":game.market.day,"move":["plan":game.plan.dictionary(),"pick":game.pick as Any? ?? NSNull()] as [String:Any]])
    }
    override func finish() {
        if let room, let game { skipped = place(room.code,game) }
        super.finish()
    }
    override func next() {
        guard let game else { return }
        if game.completed { leave() } else { tell("ready",["day":game.market.day]) }
    }
    override func returnHome() { leave() }
}
