import SwiftUI
import UIKit

struct PhoneService: View {
    @ObservedObject var store: Store
    let g: Game
    let day: Closed
    let covered: Bool
    let menu: () -> Void
    private let street: Promenade
    private let still: Double?
    // A room plays every day on shared time, even while this phone is away.
    private let opened: Date?
    // Playback is banked seconds plus the time since the last start. Frame
    // drops never slow the market, and time away from the app never counts.
    @State private var banked = 0.0
    @State private var started: Date?
    @State private var paused = false
    @State private var speed = 1.0
    @State private var draft = NoonDraft()
    @Environment(\.scenePhase) private var phase
    @Environment(\.phoneLandscape) private var landscape
    @Environment(\.phoneEdges) private var edges
    @Environment(\.accessibilityReduceMotion) private var reduced

    init(store: Store, g: Game, day: Closed, still: Double? = nil, covered: Bool, menu: @escaping () -> Void) {
        self.covered = covered
        self.menu = menu
        self.store = store
        self.g = g
        self.day = day
        self.still = still
        opened = store.online?.opened
        street = Promenade(day)
    }

    private func time(at date: Date) -> Double {
        if let still { return still }
        if let opened { return min(street.duration,max(0,date.timeIntervalSince(opened))) }
        let run = started.map { max(0,date.timeIntervalSince($0)) * speed } ?? 0
        return min(street.duration,banked + run)
    }
    // The morning plays up to noon, then the street waits for you to carry on.
    // The afternoon starts from the same moment.
    private func calling(_ now: Double) -> Bool { g.noon != nil && now >= street.duration }
    // Somebody will still read a new price.
    private func waiting(_ now: Double) -> Bool { g.noon != nil || street.served(at:now) < day.visits.count }
    // The day carries on while you change your price. The last person may have
    // been served since the button was drawn.
    private func charge(_ price: Double) {
        let now = time(at:Date())
        if waiting(now) { store.charge(price,at:now) }
    }
    private func reached(_ moment: Double?, _ now: Double) -> Bool { moment.map { now >= $0 } == true }
    // Bank time at the old speed before changing playback.
    private func playback(_ change: () -> Void = {}) {
        let now = Date()
        banked = time(at:now)
        change()
        sync(now,active:phase == .active)
    }
    private func sync(_ now: Date, active: Bool) {
        let running = active && (opened != nil || !paused && !covered) && still == nil && !calling(banked)
        started = running ? now : nil
        UIApplication.shared.isIdleTimerDisabled = running
    }

    var body: some View {
        TimelineView(.animation(minimumInterval:1/60,paused:started == nil)) { tick in
            let now = time(at:tick.date)
            let served = street.served(at:now)
            // Rotate the layout inside the live timeline. The clock, pause
            // state and sale observers belong to the service in either pose.
            VStack(spacing:0) {
                if landscape {
                    HStack(spacing:0) {
                        waterfront(now).ignoresSafeArea(.container,edges:.bottom)
                        sidebar(now).padding(.trailing,edges.trailing)
                    }
                } else {
                    HStack(spacing:8) {
                        MarketMenuButton(show:menu)
                        moment(now)
                        reputation(now)
                    }.padding(.horizontal,10).padding(.vertical,6)
                    waterfront(now)
                    if calling(now), let noon = g.noon {
                        PhoneNoon(store:store,noon:noon,draft:$draft,pricing:pricing)
                            .padding(.horizontal,10).padding(.top,8).padding(.bottom,10).layoutPriority(1)
                    } else {
                        panel(now)
                        HStack(spacing:8) {
                            if opened == nil { transport }
                            receipt
                        }.padding(.horizontal,14).padding(.top,12).padding(.bottom,10)
                    }
                }
            }
            .onChange(of:served) { before,after in
                guard before < after, day.visits[before..<after].contains(where:{ $0.winner == 0 }) else { return }
                store.audio.effect("coin")
            }
            .onChange(of:reached(street.turn?.time,now)) { _,begun in
                if begun, let shower = day.shower { store.audio.suggest(shower.soundtrack) }
            }
            .onChange(of:street.call(at:now)) { _,call in
                if let call { AccessibilityNotification.Announcement(call.words).post() }
            }
            .onChange(of:now >= street.duration) { _,done in
                guard done && still == nil else { return }
                guard g.noon != nil else { return store.finish() }
                playback()
                store.keep(banked)
            }
        }
        .monospacedDigit()
        .background(Color.pine.ignoresSafeArea())
        .onAppear {
            // Have the bus ready. Nobody knows yet if there will be one.
            _ = eventArt("bus")
            // Coming back to an open stand carries on from the moment it was left.
            if let open = g.open, !store.playing {
                banked = min(street.duration,open.clock ?? street.duration)
                if g.noon == nil && banked >= street.duration { store.finish() }
            }
            sync(Date(),active:phase == .active)
        }
        .onChange(of:g.noon == nil) { _,called in
            guard called else { return }
            draft = NoonDraft()
            playback { paused = false }
        }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .onChange(of:covered) { _,covered in
            playback()
            // The menu can leave for the setup screen.
            if covered { store.keep(banked) }
        }
        .onChange(of:phase) { _,phase in
            let now = Date()
            banked = time(at:now)
            sync(now,active:phase == .active)
            if phase != .active { store.keep(banked) }
        }
    }

    private func waterfront(_ now: Double) -> some View {
        ParkView(game:g,street:street,time:now)
            .frame(maxWidth:.infinity,minHeight:g.noon == nil ? 200 : 150,maxHeight:.infinity)
            .accessibilityElement(children:.ignore)
            .accessibilityLabel(paused ? "Market street, paused" : "Market street, customers visiting")
            // Two rows of carts fill the sky with price signs. There the
            // callout goes down beside your own price.
            .overlay(alignment:!landscape && g.stands.count > 2 ? .bottom : .top) {
                let call = street.call(at:now)
                ZStack {
                    if let call { PhoneCallout(call:call).transition(.scale(scale:0.8).combined(with:.opacity)) }
                }.padding(.vertical,8).padding(.leading,landscape ? edges.leading : 0)
                    .animation(reduced ? nil : .spring(duration:0.35),value:call)
            }
    }

    @ViewBuilder private func sidebar(_ now: Double) -> some View {
        if calling(now), let noon = g.noon {
            VStack(spacing:5) {
                HStack(spacing:10) {
                    MarketMenuButton(show:menu)
                    VStack(alignment:.leading,spacing:0) {
                        Text("Noon").font(face(18,.heavy)).foregroundStyle(Color.lemon)
                        if !noon.news.isEmpty { Text(noon.news).font(face(14,.heavy)).foregroundStyle(.white) }
                    }
                    Spacer(minLength:0)
                }.lineLimit(1).minimumScaleFactor(0.8)
                PhoneNoon(store:store,noon:noon,draft:$draft,pricing:pricing)
            }.padding(.horizontal,8).padding(.top,6).padding(.bottom,10).frame(width:300)
        } else { live(now) }
    }

    private func live(_ now: Double) -> some View {
        VStack(spacing:6) {
            HStack(spacing:8) {
                MarketMenuButton(show:menu)
                reputation(now)
            }
            moment(now)
            pricing(sellable(now))
            // Keep the transport pinned even on the shortest screens.
            ScrollView {
                VStack(spacing:2) {
                    ForEach(g.stands.indices,id:\.self) { purse($0,now) }
                }.padding(.horizontal,10).padding(.vertical,6)
                    .background(Color.cream,in:RoundedRectangle(cornerRadius:12))
            }.scrollBounceBehavior(.basedOnSize)
            if opened == nil { HStack(spacing:7) { transport } }
            receipt
        }.padding(.horizontal,10).padding(.top,6).padding(.bottom,10).frame(width:236)
    }

    private func reputation(_ now: Double) -> some View {
        // Match the sip animation rather than crediting a sale on approach.
        let count = street.served(at:now - 0.65)
        let opening = Int(day.results[0].repBefore)
        let score = count == 0 ? opening : Int(day.reputation[count-1])
        let difference = score - opening
        return HStack(spacing:7) {
            Image(systemName:"star.fill").font(face(18)).foregroundStyle(Color.lemon)
                .symbolEffect(.bounce, value:score)
            VStack(alignment:.leading,spacing:0) {
                Text("Reputation").font(face(12,.heavy)).lineLimit(1).minimumScaleFactor(0.85)
                HStack(spacing:6) {
                    Text("\(score)").font(face(21,.black)).contentTransition(.numericText())
                    if difference != 0 {
                        Text(String(format:"%+d",difference)).font(face(15,.heavy))
                            .foregroundStyle(difference > 0 ? Color.mintWash : Color(rgb:0xffab99))
                    }
                }
            }
            if landscape { Spacer(minLength:0) }
        }.frame(maxWidth:landscape ? .infinity : 110,minHeight:44)
            .padding(.horizontal,10).foregroundStyle(Color.white)
            .background(Color.darkPine,in:RoundedRectangle(cornerRadius:14))
            .animation(.easeOut(duration:0.18),value:score)
            .accessibilityElement(children:.ignore)
            .accessibilityLabel("Reputation \(score), change today \(difference)")
    }

    // The day, the sky and the time. Everything else is on the street itself.
    private func moment(_ now: Double) -> some View {
        let wet = street.rain(at:now) > 0
        return HStack(spacing:6) {
            VStack(alignment:.leading,spacing:1) {
                Text("Day \(g.market.day)").foregroundStyle(Color.lemon)
                Label(wet ? "Shower" : g.weathertype,systemImage:wet ? "cloud.heavyrain.fill" : weatherSymbol(g.market.weather))
                    .symbolRenderingMode(.multicolor)
            }.font(face(15,.heavy))
            Spacer(minLength:0)
            Text(street.clock(at:now)).font(face(21,.heavy))
        }.foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
    }

    // Your price, and what everybody has in the till.
    private func panel(_ now: Double) -> some View {
        // Give the player the full first line when three stands trade.
        let rows = g.stands.count == 3 ? [[0],[1,2]] : g.stands.count == 4 ? [[0,1],[2,3]] : [Array(g.stands.indices)]
        return VStack(spacing:9) {
            pricing(sellable(now))
            VStack(spacing:5) {
                ForEach(rows,id:\.self) { row in
                    HStack(spacing:26) {
                        ForEach(row,id:\.self) { purse($0,now) }
                    }
                }
            }.padding(.horizontal,6)
        }.padding(10)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:16))
            .padding(.horizontal,10).padding(.top,8)
    }

    private func sellable(_ now: Double) -> Bool {
        waiting(now) && street.sold(at:now,seat:0) < day.results[0].sale.cups
    }
    @ViewBuilder private func pricing(_ open: Bool) -> some View {
        if let stand = g.open, stand.live {
            PhonePricing(price:day.results[0].sale.price,ceiling:stand.ceiling,open:open,charge:charge)
        }
    }

    private func purse(_ i: Int, _ now: Double) -> some View {
        // The stand already holds the day's takings. Remove later sales.
        let result = day.results[i]
        let cash = g.stands[i].cash - result.till[result.sold] + result.till[street.sold(at:now,seat:i)]
        return HStack(spacing:6) {
            Text(g.stands[i].name)
            Spacer(minLength:2)
            Text(dollars(cash))
        }.font(face(16,.heavy)).foregroundStyle(Color.darkPine).lineLimit(1).minimumScaleFactor(0.75)
            .accessibilityElement(children:.combine)
    }

    @ViewBuilder private var transport: some View {
        Button {
            playback { paused.toggle() }
            if paused { store.keep(banked) }
        } label: {
            Image(systemName:paused ? "play.fill" : "pause.fill").frame(width:20)
        }.buttonStyle(Press(active:paused)).accessibilityLabel(paused ? "Resume" : "Pause")
        ForEach([1,2,4],id:\.self) { rate in
            Button { playback { speed = Double(rate) } } label: {
                Text("\(rate)×").fixedSize().frame(minWidth:20)
            }.buttonStyle(Press(active:Double(rate) == speed))
                .overlay {
                    if Double(rate) == speed {
                        RoundedRectangle(cornerRadius:10).stroke(Color.lemon,lineWidth:2)
                    }
                }
                .accessibilityLabel("\(rate) times speed")
                .accessibilityAddTraits(Double(rate) == speed ? .isSelected : [])
        }
    }

    private var receipt: some View {
        Button {
            guard g.noon != nil else { return store.finish() }
            banked = street.duration
            sync(Date(),active:phase == .active)
        } label: {
            Text(g.noon != nil ? "Skip to noon" : g.market.day == g.config.days ? "See results" : "See receipt").lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
        }.buttonStyle(Press(primary:true))
    }
}
