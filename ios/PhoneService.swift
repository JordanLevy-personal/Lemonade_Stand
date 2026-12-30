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
    @State private var call = NoonDraft()
    // A price still being chosen. The street waits for it.
    @State private var asking: Double?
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
        return min(street.stop(after:banked),banked + run)
    }
    // The morning plays up to noon, then the street waits for a call. The
    // afternoon carries on from the same moment.
    private func calling(_ now: Double) -> Bool { g.noon != nil && now >= street.duration }
    // A surprise is worth an answer, even to a player who is skipping ahead.
    private func ask(at stop: Double) {
        banked = stop
        asking = day.results[0].sale.price
        paused = false
        sync(Date(),active:phase == .active)
        store.keep(stop)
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
        let running = active && (opened != nil || !paused && !covered && asking == nil) && still == nil && !calling(banked)
        started = running ? now : nil
        UIApplication.shared.isIdleTimerDisabled = running
    }
    private func soldThrough(_ time: Double) -> Bool {
        day.results.contains { $0.plan.cups > 0 } && day.results.indices.allSatisfy {
            street.sold(at:time,seat:$0) == day.results[$0].sale.cups
        }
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
                        progress(now)
                        reputation(now)
                    }.padding(.horizontal,10).padding(.vertical,6)
                    waterfront(now)
                    if calling(now), let noon = g.noon {
                        PhoneNoon(store:store,noon:noon,either:g.open?.live != true,draft:$call)
                            .padding(.horizontal,10).padding(.top,8).padding(.bottom,10).layoutPriority(1)
                    } else {
                        totals(now)
                        HStack(spacing:8) {
                            if let asking { decide(asking) } else {
                                if opened == nil { transport }
                                receipt
                            }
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
            .onChange(of:reached(street.turn?.stop,now)) { _,due in
                // Coming back to a later moment has nothing left to answer.
                guard due, let stop = street.turn?.stop, banked < stop else { return }
                ask(at:stop)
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
                if open.asking { asking = day.results[0].sale.price }
                if g.noon == nil && banked >= street.duration { store.finish() }
            }
            sync(Date(),active:phase == .active)
        }
        .onChange(of:g.noon == nil) { _,called in
            guard called else { return }
            call = NoonDraft()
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
            .accessibilityLabel(paused ? "Market street, paused" : asking != nil ? "Market street, waiting for your price" : "Market street, customers visiting")
            // Two rows of carts fill the sky with price signs, which you need to
            // see to answer. There the callout goes down beside your own price.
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
                        Text("Noon · " + people(noon.waiting) + " to come").font(face(18,.heavy)).foregroundStyle(Color.lemon)
                        if !noon.news.isEmpty { Text(noon.news).font(face(14,.heavy)).foregroundStyle(.white) }
                    }
                    Spacer(minLength:0)
                }.lineLimit(1).minimumScaleFactor(0.8)
                PhoneNoon(store:store,noon:noon,either:g.open?.live != true,draft:$call)
            }.padding(.horizontal,8).padding(.top,6).padding(.bottom,10).frame(width:328)
        } else { live(now) }
    }

    private func live(_ now: Double) -> some View {
        VStack(spacing:5) {
            HStack(spacing:8) {
                MarketMenuButton(show:menu)
                reputation(now)
            }
            VStack(spacing:4) {
                HStack {
                    Text("Day \(g.market.day)").foregroundStyle(Color.lemon)
                    Spacer(minLength:4)
                    conditions(now)
                }.font(face(16,.heavy))
                HStack {
                    sales(now)
                    Spacer(minLength:4)
                    clock(now)
                }.font(face(14))
                meter(now).frame(height:5)
            }.foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)

            pricing(now)
            // Keep the transport pinned even on the shortest screens.
            // The price row leaves each stand a single line.
            let brief = g.open?.live == true
            let snug = brief || g.stands.count == 4
            ScrollView {
                VStack(spacing:snug ? 2 : 8) {
                    ForEach(g.stands.indices,id:\.self) { i in
                        if brief { line(i,now) } else { stand(i,now) }
                    }
                }.padding(.horizontal,10).padding(.vertical,snug ? 4 : 8)
                    .background(Color.cream,in:RoundedRectangle(cornerRadius:14))
            }.scrollBounceBehavior(.basedOnSize)

            if let asking { VStack(spacing:7) { decide(asking) } } else {
                if opened == nil { HStack(spacing:7) { transport } }
                receipt
            }
        }.padding(.horizontal,10).padding(.top,6).padding(.bottom,10).frame(width:g.open?.live == true ? 236 : 222)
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

    private func sales(_ now: Double) -> some View {
        Text("Sales " + dollars(day.results[0].till[street.sold(at:now,seat:0)]))
            .foregroundStyle(Color.lemon)
    }

    private func meter(_ now: Double) -> some View {
        GeometryReader { geo in
            Capsule().fill(.white.opacity(0.2))
            Capsule().fill(Color.lemon)
                .frame(width:geo.size.width * street.progress(at:now))
        }.accessibilityHidden(true)
    }

    private func conditions(_ now: Double) -> some View {
        let wet = street.rain(at:now) > 0
        return Label(wet ? "Shower" : g.weathertype,systemImage:wet ? "cloud.heavyrain.fill" : weatherSymbol(g.market.weather))
            .symbolRenderingMode(.multicolor)
    }
    private func clock(_ now: Double) -> some View {
        HStack(spacing:4) {
            if paused || asking != nil { Image(systemName:"pause.fill").accessibilityLabel(paused ? "Paused" : "Waiting") }
            else if soldThrough(now) { Image(systemName:"checkmark.circle.fill").accessibilityLabel("All stock sold") }
            Text(street.clock(at:now))
        }
    }

    private func progress(_ now: Double) -> some View {
        VStack(spacing:7) {
            HStack(spacing:8) {
                Text("Day \(g.market.day)").foregroundStyle(Color.lemon).fixedSize()
                Spacer(minLength:0)
                conditions(now)
            }.font(face(16,.heavy)).lineLimit(1).minimumScaleFactor(0.7)
            HStack(spacing:4) {
                sales(now).font(face(13))
                Spacer(minLength:0)
                clock(now).font(face(14,.heavy))
            }
            meter(now).frame(height:5)
        }.foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.75)
    }

    private func totals(_ now: Double) -> some View {
        // Give the player the full first line when three stands trade.
        let rows = g.stands.count == 3 ? [[0],[1,2]] : g.stands.count == 4 ? [[0,1],[2,3]] : [Array(g.stands.indices)]
        return VStack(spacing:8) {
            pricing(now)
            ForEach(rows,id:\.self) { row in
                HStack(spacing:22) {
                    ForEach(row,id:\.self) { stand($0,now) }
                }
            }
        }.padding(.horizontal,14).padding(.vertical,10)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:16))
            .padding(.horizontal,10).padding(.top,8)
    }

    @ViewBuilder private func pricing(_ now: Double) -> some View {
        if let open = g.open, open.live {
            let cart = day.results[0].sale
            // Everybody heard at noon that a bus is due.
            let bus = street.turn.map { $0.kind == "bus" && now < $0.time } == true
            PhonePricing(price:asking ?? cart.price,ceiling:open.ceiling,left:cart.cups - street.sold(at:now,seat:0),
                         coming:street.coming(at:now,waiting:g.noon?.waiting ?? 0),bus:bus) { price in
                playback { asking = price }
            }
        }
    }

    /// Keep the price on the cart, or post the new one and start the street again.
    @ViewBuilder private func decide(_ price: Double) -> some View {
        let posted = day.results[0].sale.price
        Button { playback { asking = nil } } label: {
            Text("Keep " + dollars(posted)).lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
        }.buttonStyle(Press())
        Button {
            playback {
                guard store.charge(price,at:banked) else { return }
                asking = nil
                paused = false
            }
        } label: {
            Text("Charge " + dollars(price)).lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
        }.buttonStyle(Press(primary:true)).disabled(abs(price - posted) < 0.001)
    }

    // The stand already holds the day's takings. Remove later sales.
    private func cash(_ i: Int, _ now: Double) -> Double {
        let result = day.results[i]
        return g.stands[i].cash - result.till[result.sold] + result.till[street.sold(at:now,seat:i)]
    }

    private func line(_ i: Int, _ now: Double) -> some View {
        let sale = day.results[i].sale
        return HStack(spacing:6) {
            Text(g.stands[i].name).font(face(14,.heavy)).foregroundStyle(Color.darkPine).layoutPriority(1)
            ForEach(sale.menu,id:\.flavor) { drink in
                let count = street.sold(at:now,seat:i,flavor:drink.flavor)
                HStack(spacing:3) {
                    Circle().fill(drinkColor(drink.flavor)).frame(width:8,height:8)
                    Text(drink.cups == 0 ? "Closed" : count == drink.cups ? "Gone" : "\(count)/\(drink.cups)")
                        .foregroundStyle(drink.cups > 0 && count == drink.cups ? Color.berry : .pine)
                }.accessibilityElement(children:.ignore)
                    .accessibilityLabel(drink.cups == 0 ? "Closed" : "\(drink.flavor), \(count) of \(drink.cups) sold")
            }
            Spacer(minLength:0)
            Text(dollars(cash(i,now))).font(face(14,.heavy)).foregroundStyle(Color.darkPine).layoutPriority(1)
        }.font(face(13)).lineLimit(1).minimumScaleFactor(0.75)
            .accessibilityElement(children:.combine)
    }

    private func stand(_ i: Int, _ now: Double) -> some View {
        let result = day.results[i]
        let sold = street.sold(at:now,seat:i)
        let empty = result.sale.cups > 0 && sold == result.sale.cups
        let compact = landscape && g.stands.count == 4
        return VStack(spacing:compact ? 0 : 2) {
            HStack(spacing:6) {
                Text(g.stands[i].name)
                Spacer(minLength:2)
                Text(dollars(cash(i,now)))
            }.font(face(compact ? 14 : 16,.heavy)).foregroundStyle(Color.darkPine)
            ForEach(result.sale.menu,id:\.flavor) { drink in
                let count = street.sold(at:now,seat:i,flavor:drink.flavor)
                let gone = empty || count == drink.cups
                HStack(spacing:4) {
                    Circle().fill(drinkColor(drink.flavor)).frame(width:9,height:9)
                    Text(drink.flavor.capitalized)
                    Spacer(minLength:2)
                    Text(drink.cups == 0 ? "Closed" : gone ? "Sold out" : "\(count)/\(drink.cups) sold")
                        .foregroundStyle(gone ? Color.berry : .pine)
                }.font(face(compact ? 12 : 13)).foregroundStyle(Color.pine)
            }
        }.lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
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
            if let stop = street.turn?.stop, time(at:Date()) < stop { ask(at:stop) }
            else if g.noon != nil { banked = street.duration; sync(Date(),active:phase == .active) } else { store.finish() }
        } label: {
            Text(g.noon != nil ? "Skip to noon" : g.market.day == g.config.days ? "See results" : "See receipt").lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
        }.buttonStyle(Press(primary:true))
    }
}
