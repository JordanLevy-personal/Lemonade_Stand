import SwiftUI

/// Rooms, invitations and the lobby. Once a game starts, the solo screens
/// take over and read the same store.
struct PhoneOnline: View {
    @ObservedObject var store: OnlineStore
    let exit: () -> Void
    @Environment(\.phoneLandscape) private var wide
    @State private var code = ""
    @State private var making = false
    @State private var name = ""
    @State private var seller = "Lou"
    @State private var days = 7
    @State private var variant = "draft"
    private let sellers = ["Lou","Pip","Bea","Sol"]

    private var taken: [String] { store.door?.people.map(\.seller) ?? [] }
    private var plainName: String { name.trimmingCharacters(in:.whitespaces) }
    private var usable: Bool {
        let plain = plainName.lowercased()
        return !plain.isEmpty && plain != "you" && !(store.door?.people.contains { $0.name.lowercased() == plain } ?? false)
    }
    private var joinable: Bool { store.door.map { $0.phase == "lobby" && $0.people.count < 4 } ?? false }

    var body: some View {
        GeometryReader { geo in
            if wide {
                HStack(spacing:0) {
                    MarketTitle().clipped().frame(width:geo.size.width * 0.42)
                    VStack(spacing:0) {
                        ScrollView { page }.scrollBounceBehavior(.basedOnSize)
                        actions
                    }.background(Color.cream)
                }
            } else {
                ScrollView {
                    VStack(spacing:0) {
                        MarketTitle().frame(height:max(150,min(230,geo.size.height - 470)))
                        page
                    }
                }
                .scrollBounceBehavior(.basedOnSize).scrollDismissesKeyboard(.interactively)
                .background(Color.cream)
                .safeAreaInset(edge:.bottom,spacing:0) { actions }
            }
        }
        .onAppear { name = store.name }
        .onChange(of:store.door?.code) { _,code in
            // Start on a character nobody has.
            if code != nil { seller = sellers.first { !taken.contains($0) } ?? "Lou" }
        }
        .onChange(of:store.ticket?.code) { _,_ in making = false; code = "" }
    }

    private var page: some View {
        VStack(alignment:.leading,spacing:12) {
            if let room = store.room { lobby(room) }
            else if let ticket = store.ticket { Text("Finding room \(ticket.code)…") }
            else if let door = store.door { doorway(door) }
            else if making { rules }
            else { entrance }
        }.padding(16).frame(maxWidth:.infinity,alignment:.leading)
    }

    private func heading(_ text: String) -> some View {
        Text(text).font(face(18,.heavy)).accessibilityAddTraits(.isHeader)
    }

    @ViewBuilder private var entrance: some View {
        if !store.tickets.isEmpty {
            heading("Your rooms")
            ForEach(store.tickets) { ticket in
                HStack {
                    VStack(alignment:.leading,spacing:1) {
                        Text(ticket.code).font(face(17,.heavy))
                        Text(ticket.label).font(face(14,.medium))
                    }.accessibilityElement(children:.combine)
                    Spacer()
                    Button(ticket.finished ? "Results" : "Resume") { store.resume(ticket) }
                        .buttonStyle(Press()).disabled(!store.connected)
                        .accessibilityLabel((ticket.finished ? "See results for room " : "Resume room ") + ticket.code)
                }
            }
        }
        heading("Join a friend")
        HStack(spacing:10) {
            TextField("Code or link",text:$code)
                .textInputAutocapitalization(.characters).autocorrectionDisabled()
                .submitLabel(.go).onSubmit(find).phoneField()
                .onChange(of:code) { _,text in
                    let clean = roomCode(text)
                    if clean != text { code = clean }
                }
                .accessibilityLabel("Room code")
            Button("Find room",action:find).buttonStyle(Press())
                .disabled(!store.connected || code.count < codeLength)
        }
        heading("Start a new game")
        Text("You’ll get a code and a link to send. Two to four people can play, on any phone or computer.")
            .font(face(15,.medium)).fixedSize(horizontal:false,vertical:true)
    }
    private func find() {
        if store.connected && code.count == codeLength { store.look(code) }
    }

    @ViewBuilder private var player: some View {
        HStack {
            heading("Your name")
            Spacer()
            TextField("Shown to friends",text:$name)
                .textContentType(.nickname).autocorrectionDisabled().submitLabel(.done).phoneField()
                .frame(maxWidth:200)
                .onChange(of:name) { _,text in if text.count > 12 { name = String(text.prefix(12)) } }
                .accessibilityLabel("Your name")
        }
        heading("Your character")
        HStack(spacing:8) {
            ForEach(sellers,id:\.self) { key in
                let gone = taken.contains(key)
                Button {
                    seller = key
                    store.audio.effect("pop")
                } label: {
                    VStack(spacing:2) {
                        sellerPortrait(key).resizable().scaledToFit().frame(height:wide ? 44 : 56).accessibilityHidden(true)
                        Text(gone ? "Taken" : key).font(face(15,.heavy)).lineLimit(1).minimumScaleFactor(0.8)
                    }.frame(maxWidth:.infinity)
                }
                .buttonStyle(Choice(selected:seller == key && !gone)).disabled(gone)
                .accessibilityLabel(key + (gone ? ", taken" : ""))
                .accessibilityAddTraits(seller == key && !gone ? .isSelected : [])
            }
        }
    }

    @ViewBuilder private var rules: some View {
        player
        heading("Rules for the room")
        HStack(spacing:7) {
            ForEach([7,14,30],id:\.self) { count in
                option("\(count) days",days == count) { days = count }
            }
        }
        HStack(spacing:7) {
            ForEach(["classic","draft","invest"],id:\.self) { key in
                option(key == "classic" ? "No upgrades" : store.catalog.variants[key]?.name ?? key,variant == key) { variant = key }
            }
        }
        Text(store.catalog.variants[variant]?.description ?? "").font(face(14,.medium))
            .fixedSize(horizontal:false,vertical:true)
    }
    private func option(_ title: String, _ active: Bool, _ choose: @escaping () -> Void) -> some View {
        Button {
            choose()
            store.audio.effect("select")
        } label: { Text(title).lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity) }
            .buttonStyle(Press(active:active)).accessibilityAddTraits(active ? .isSelected : [])
    }

    private func about(_ room: Room) -> String {
        "\(room.days) days · " + (store.catalog.variants[room.variant]?.name ?? room.variant)
    }

    @ViewBuilder private func doorway(_ door: Room) -> some View {
        let away = door.people.filter { !$0.here }
        HStack(alignment:.firstTextBaseline) {
            Text("Room " + door.code).font(face(22,.heavy)).accessibilityAddTraits(.isHeader)
            Spacer()
            Text(about(door)).font(face(14,.medium))
        }
        if !away.isEmpty {
            Text("Already playing? Take your seat back on this phone.")
            ForEach(away,id:\.seat) { person in
                Button("I’m " + person.name) { store.take(seat:person.seat) }
                    .buttonStyle(Press()).disabled(!store.connected)
            }
        }
        if joinable { player }
        else if away.isEmpty {
            Text(door.phase == "lobby" ? "This room is full." : "This game has started and every seat is in use.")
        }
    }

    @ViewBuilder private func lobby(_ room: Room) -> some View {
        let missing = room.people.filter { !$0.here }
        HStack(alignment:.center) {
            VStack(alignment:.leading,spacing:0) {
                Text("Room code").font(face(14,.medium))
                Text(room.code).font(.system(size:38,weight:.black,design:.monospaced)).tracking(2)
                    .lineLimit(1).minimumScaleFactor(0.6).textSelection(.enabled)
                    .accessibilityLabel("Room code " + room.code.map(String.init).joined(separator:" "))
            }
            Spacer(minLength:8)
            ShareLink(item:roomLink(room.code),message:Text("Play Market Week with me. Room " + room.code)) {
                Label("Invite",systemImage:"square.and.arrow.up")
            }.buttonStyle(Press())
        }
        HStack(alignment:.firstTextBaseline) {
            heading("Players")
            Spacer()
            Text(about(room)).font(face(14,.medium))
        }
        Seats(people:room.people) { !$0.here ? "Away" : $0.host ? "Host" : "Ready" }
        Text(room.people.count < 2 ? "Waiting for a friend to join." :
             !missing.isEmpty ? missing.map(\.name).joined(separator:", ") + " stepped away. Wait for them, or have them rejoin with the code." :
             store.me?.host == true ? "Everyone here? Start when you’re ready." : "Waiting for the host to start.")
            .fixedSize(horizontal:false,vertical:true)
    }

    @ViewBuilder private var actions: some View {
        HStack(spacing:12) {
            if let room = store.room {
                Button("Leave room") { store.leave() }.buttonStyle(Press())
                Spacer(minLength:0)
                if store.me?.host == true {
                    PhoneAction(title:"Start game") { store.startGame() }
                        .disabled(!store.connected || room.people.count < 2 || room.people.contains { !$0.here })
                }
            } else if store.ticket != nil {
                Button("Back") { store.leave() }.buttonStyle(Press())
                Spacer()
            } else if store.door != nil {
                Button("Back") { store.closeDoor() }.buttonStyle(Press())
                Spacer(minLength:0)
                if joinable {
                    PhoneAction(title:"Join room") {
                        store.name = plainName
                        store.join(name:plainName,seller:seller)
                    }.disabled(!store.connected || !usable || taken.contains(seller))
                }
            } else {
                Button("Back") { if making { making = false } else { exit() } }.buttonStyle(Press())
                Spacer(minLength:0)
                PhoneAction(title:"Create a room") {
                    guard making else { making = true; return }
                    store.name = plainName
                    store.create(name:plainName,seller:seller,days:days,variant:variant)
                }.disabled(making && (!store.connected || !usable))
            }
        }.phoneCheckout(wide:wide)
    }
}

struct Seats: View {
    let people: [Person]
    let status: (Person) -> String
    var body: some View {
        LazyVGrid(columns:[GridItem(.flexible(),spacing:9),GridItem(.flexible())],spacing:9) {
            ForEach(people,id:\.seat) { person in
                HStack(spacing:8) {
                    sellerPortrait(person.seller).resizable().scaledToFit().frame(height:42).accessibilityHidden(true)
                    VStack(alignment:.leading,spacing:1) {
                        Text(person.name + (person.seat == people.first?.seat ? " (you)" : "")).font(face(15,.heavy))
                        Text(status(person)).font(face(13,.medium))
                    }.lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength:0)
                }
                .padding(8).background(Color.mintWash,in:RoundedRectangle(cornerRadius:12))
                .opacity(person.here ? 1 : 0.6)
                .accessibilityElement(children:.combine)
            }
        }
    }
}

/// The counter after locking in, while the others finish.
struct PhoneLocked: View {
    @ObservedObject var store: OnlineStore
    let g: Game
    let room: Room
    let menu: () -> Void
    @Environment(\.phoneLandscape) private var wide

    var body: some View {
        VStack(spacing:0) {
            if wide {
                HStack(spacing:0) {
                    ParkView(game:g).clipped().accessibilityHidden(true)
                    ScrollView { order.padding(.vertical,10) }
                }
            } else {
                ScrollView {
                    VStack(spacing:14) {
                        ParkView(game:g).frame(height:220).clipped().accessibilityHidden(true)
                        order
                    }.padding(.bottom,16)
                }
            }
            HStack(spacing:12) {
                MarketMenuButton(show:menu)
                Text("The day opens when everyone locks in.").font(face(14,.semibold)).foregroundStyle(.white)
                    .fixedSize(horizontal:false,vertical:true)
                Spacer(minLength:0)
                Button("Change order") { store.unlock() }.buttonStyle(Press()).fixedSize().disabled(!store.connected)
            }.phoneCheckout(wide:wide)
        }.background(Color.pine)
    }

    private var order: some View {
        VStack(alignment:.leading,spacing:10) {
            HStack(alignment:.firstTextBaseline) {
                Label("Order locked in",systemImage:"lock.fill").font(face(15,.heavy))
                Spacer()
                Text("Day \(g.market.day) of \(g.config.days)")
            }
            Text(g.plan.cups > 0 ? counted(g.plan.cups,"cup") + " at " + dollars(g.plan.price) : "Closed today").font(face(25,.heavy))
            if g.plan.cups > 0 { Text(g.plan.drinkNames + " · " + dollars(g.bill.spend) + " in supplies") }
            Seats(people:room.people) { !$0.here ? "Away" : $0.locked ? "Locked in" : "Planning" }
            if !store.waiting.isEmpty { Text(store.waiting).fixedSize(horizontal:false,vertical:true) }
            Text("Only you can see this order.").font(face(14,.medium))
        }.phonePaper(wide:wide)
    }
}

/// Connection trouble, and who the room is waiting for.
struct RoomStatus: View {
    @ObservedObject var store: OnlineStore
    private var line: String {
        if store.stopped { return "" }
        if !store.connected {
            return store.ticket == nil ? "Connecting…" : "Reconnecting. Everything you locked in is safe."
        }
        guard let room = store.room, let me = store.me, !store.playing else { return "" }
        switch room.phase {
        // The locked order already lists who is left.
        case "planning": return me.locked ? "" : store.waiting.isEmpty ? "Everyone else is locked in." : store.waiting
        case "receipt": return me.ready ? store.waiting : ""
        default: return ""
        }
    }
    var body: some View {
        if !store.notice.isEmpty {
            HStack(spacing:10) {
                Text(store.notice).fixedSize(horizontal:false,vertical:true)
                Spacer(minLength:0)
                if store.stopped { Button("Try again here") { store.again() }.buttonStyle(Press()).fixedSize() }
                else {
                    Button { store.notice = "" } label: { Image(systemName:"xmark").frame(width:20) }
                        .buttonStyle(Press()).accessibilityLabel("Dismiss")
                }
            }.font(face(15,.heavy)).foregroundStyle(Color.darkPine)
                .padding(.horizontal,16).padding(.vertical,7).background(Color.lemon)
        } else if !line.isEmpty {
            Text(line).font(face(14,.heavy)).foregroundStyle(Color.lemon)
                .lineLimit(2).minimumScaleFactor(0.85).multilineTextAlignment(.center)
                .frame(maxWidth:.infinity).padding(.horizontal,14).padding(.vertical,5)
                .background(Color.darkPine)
        }
    }
}

private extension View {
    func phoneField() -> some View {
        font(face(17,.heavy)).padding(.horizontal,12).frame(minHeight:44)
            .background(.white,in:RoundedRectangle(cornerRadius:10))
            .overlay(RoundedRectangle(cornerRadius:10).stroke(Color(rgb:0xe8dcb7),lineWidth:2))
    }
}
