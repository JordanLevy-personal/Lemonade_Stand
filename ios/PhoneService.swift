import SwiftUI
import UIKit

struct PhoneService: View {
    @ObservedObject var store: Store
    let g: Game
    let day: Closed
    private let street: Promenade
    private let still: Double?
    // Playback is banked seconds plus the time since the last start. Frame
    // drops never slow the market, and time away from the app never counts.
    @State private var banked = 0.0
    @State private var started: Date?
    @State private var paused = false
    @State private var speed = 1.0
    @Environment(\.scenePhase) private var phase

    init(store: Store, g: Game, day: Closed, still: Double? = nil) {
        self.store = store
        self.g = g
        self.day = day
        self.still = still
        street = Promenade(day)
    }

    private func time(at date: Date) -> Double {
        if let still { return still }
        let run = started.map { max(0,date.timeIntervalSince($0)) * speed } ?? 0
        return min(street.duration,banked + run)
    }
    // Bank time at the old speed before changing playback.
    private func playback(_ change: () -> Void = {}) {
        let now = Date()
        banked = time(at:now)
        change()
        sync(now,active:phase == .active)
    }
    private func sync(_ now: Date, active: Bool) {
        let running = active && !paused && still == nil
        started = running ? now : nil
        UIApplication.shared.isIdleTimerDisabled = running
    }
    private func soldThrough(_ time: Double) -> Bool {
        day.results.contains { $0.plan.cups > 0 } && day.results.indices.allSatisfy {
            street.sold(at:time,seat:$0) == day.results[$0].plan.cups
        }
    }

    var body: some View {
        TimelineView(.animation(minimumInterval:1/60,paused:started == nil)) { tick in
            let now = time(at:tick.date)
            let served = street.served(at:now)
            VStack(spacing:0) {
                progress(now,served:served)
                ParkView(game:g,street:street,time:now)
                    .frame(maxWidth:.infinity,minHeight:200,maxHeight:.infinity)
                    .overlay {
                        if paused {
                            Label("Paused",systemImage:"pause.fill").font(face(18,.heavy))
                                .foregroundStyle(Color.darkPine)
                                .padding(.horizontal,18).padding(.vertical,11)
                                .background(Color.cream,in:Capsule())
                        }
                    }
                    .accessibilityElement(children:.ignore)
                    .accessibilityLabel(paused ? "Market street, paused" : "Market street, customers visiting")
                totals(now)
                controls
            }
            .onChange(of:served) { before,after in
                guard before < after, day.visits[before..<after].contains(where:{ $0.winner == 0 }) else { return }
                store.audio.effect("coin")
            }
            .onChange(of:now >= street.duration) { _,done in
                if done && still == nil { store.finish() }
            }
        }
        .monospacedDigit()
        .background(Color.pine)
        .onAppear { sync(Date(),active:phase == .active) }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .onChange(of:phase) { _,phase in
            let now = Date()
            banked = time(at:now)
            sync(now,active:phase == .active)
        }
    }

    private func progress(_ now: Double, served: Int) -> some View {
        VStack(spacing:7) {
            HStack(spacing:8) {
                Text("Day \(g.market.day)").foregroundStyle(Color.lemon).fixedSize()
                if soldThrough(now) {
                    Label("All stock sold",systemImage:"checkmark.circle.fill")
                } else {
                    Text(g.market.headline)
                }
                Spacer(minLength:4)
                Text("Sales " + dollars(Double(street.sold(at:now,seat:0)) * day.results[0].plan.price))
                    .foregroundStyle(Color.lemon).fixedSize()
            }.font(face(16,.heavy)).lineLimit(1).minimumScaleFactor(0.7)
            HStack(spacing:12) {
                GeometryReader { geo in
                    Capsule().fill(.white.opacity(0.2))
                    Capsule().fill(Color.lemon)
                        .frame(width:geo.size.width * min(1,now/max(0.1,street.duration)))
                }.frame(height:8).accessibilityHidden(true)
                Text("\(served) of \(g.market.visitors) visitors").font(face(13)).fixedSize()
            }
        }.foregroundStyle(.white).padding(.horizontal,16).padding(.vertical,9)
    }

    private func totals(_ now: Double) -> some View {
        // Give the player the full first line when three stands trade.
        let rows = g.stands.count == 3 ? [[0],[1,2]] : g.stands.count == 4 ? [[0,1],[2,3]] : [Array(g.stands.indices)]
        return VStack(spacing:8) {
            ForEach(rows,id:\.self) { row in
                HStack(spacing:22) {
                    ForEach(row,id:\.self) { stand($0,now) }
                }
            }
        }.padding(.horizontal,14).padding(.vertical,10)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:16))
            .padding(.horizontal,10).padding(.top,8)
    }

    private func stand(_ i: Int, _ now: Double) -> some View {
        let result = day.results[i]
        let sold = street.sold(at:now,seat:i)
        // The saved close already holds the day's takings. Remove later sales.
        let cash = g.stands[i].cash - Double(result.sold - sold) * result.plan.price
        let empty = result.plan.cups > 0 && sold == result.plan.cups
        return VStack(spacing:2) {
            HStack(spacing:6) {
                Text(g.stands[i].name)
                Spacer(minLength:2)
                Text(dollars(cash))
            }.font(face(16,.heavy)).foregroundStyle(Color.darkPine)
            HStack(spacing:6) {
                Text(result.plan.flavor.capitalized)
                Spacer(minLength:2)
                Text(result.plan.cups == 0 ? "Closed" : empty ? "Sold out" : "\(sold)/\(result.plan.cups) sold")
                    .foregroundStyle(empty ? Color.berry : .pine)
            }.font(face(13)).foregroundStyle(Color.pine)
        }.lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
            .accessibilityElement(children:.combine)
    }

    private var controls: some View {
        HStack(spacing:8) {
            Button { playback { paused.toggle() } } label: {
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
            Button { store.finish() } label: {
                Text("See receipt").lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
            }.buttonStyle(Press(primary:true))
        }.padding(.horizontal,14).padding(.top,12).padding(.bottom,10)
    }
}
