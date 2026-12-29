import Combine
import SwiftUI

struct Service: View {
    @ObservedObject var store: Store
    let g: Game
    let day: Closed
    let street: Promenade
    let still: Double?
    @State private var elapsed = 0.0
    @State private var lastTick = ProcessInfo.processInfo.systemUptime
    @State private var paused = false
    @State private var speed = 1.0
    @Environment(\.scenePhase) private var phase
    private let timer = Timer.publish(every:1/40,on:.main,in:.common).autoconnect()
    private var time: Double { still ?? elapsed }
    private var soldThrough: Bool {
        day.results.contains { $0.plan.cups > 0 } && day.results.indices.allSatisfy {
            street.sold(at:time,seat:$0) == day.results[$0].plan.cups
        }
    }
    private func step() {
        let now = ProcessInfo.processInfo.systemUptime
        defer { lastTick = now }
        guard still == nil, !paused, phase == .active else { return }
        let before = street.served(at:elapsed)
        elapsed += (now-lastTick) * speed
        let after = street.served(at:elapsed)
        if day.visits[before..<after].contains(where: { $0.winner == 0 }) { store.audio.effect("coin") }
        if elapsed >= street.duration { store.finish() }
    }
    var body: some View {
        VStack(spacing:0) {
            HStack {
                Text("Day \(g.market.day)   ·   \(g.market.headline)").font(face(19,.heavy))
                Spacer()
                Label(g.weathertype,systemImage:weatherSymbol(g.market.weather))
                Text(street.clock(at:time)).monospacedDigit().foregroundStyle(Color.lemon)
                Capsule().fill(.white.opacity(0.18))
                    .overlay(alignment:.leading) {
                        Capsule().fill(Color.lemon).frame(width:175 * min(1,time/street.duration))
                    }
                    .frame(width:175,height:8)
                    .accessibilityHidden(true)
            }.padding(.horizontal,24).frame(height:43).foregroundStyle(.white)
            ParkView(game:g,street:street,time:time)
                .overlay(alignment:.top) {
                    if paused { Text("Paused").padding(10).background(Color.cream,in:Capsule()).padding(10) }
                }
            HStack(spacing:16) {
                ForEach(g.stands.indices,id:\.self) { i in
                    let result = day.results[i]
                    let sold = street.sold(at:time,seat:i)
                    let cash = g.stands[i].cash - Double(result.sold - sold)*result.plan.price
                    VStack(alignment:.leading,spacing:7) {
                        HStack {
                            Text(g.stands[i].name)
                            Spacer()
                            Text(dollars(cash))
                        }.font(face(18,.heavy))
                        HStack {
                            Text(result.plan.drinkNames)
                            Spacer()
                            Text(result.plan.cups == 0 ? "Closed" : sold == result.plan.cups ? "Sold out" : "\(sold) / \(result.plan.cups) sold")
                        }
                    }.frame(maxWidth:.infinity)
                    if i < g.stands.count-1 { Divider() }
                }
            }.frame(height:53).counterPaper()
            HStack(spacing:14) {
                Button(paused ? "Resume" : "Pause") { paused.toggle() }.buttonStyle(Press()).keyboardShortcut(.space,modifiers:[])
                ForEach([1,2,4],id:\.self) { rate in
                    Button("\(rate)×") { speed = Double(rate) }.buttonStyle(Press(active:Double(rate)==speed))
                }
                Spacer()
                if soldThrough {
                    Label("All open stands sold out",systemImage:"checkmark.circle.fill")
                        .font(face(14)).foregroundStyle(Color.lemon)
                }
                Text("Sales  " + dollars(Double(street.sold(at:time,seat:0)) * g.plan.price)).font(face(18,.bold)).foregroundStyle(.white)
                Button("See receipt") { store.finish() }.buttonStyle(Press(primary:true))
            }.padding(.horizontal,24).frame(height:74)
        }.onReceive(timer) { _ in step() }
            .onChange(of:phase) { _,_ in lastTick = ProcessInfo.processInfo.systemUptime }
    }
}
