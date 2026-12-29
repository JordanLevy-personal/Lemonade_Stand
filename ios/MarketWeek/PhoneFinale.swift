import SwiftUI
import Charts

struct PhoneFinale: View {
    @ObservedObject var store: Store
    let receipt: () -> Void
    let show: (PhoneSheet) -> Void
    @State private var report: RunReport?
    @State private var failed = false

    var body: some View {
        Group {
            if let report {
                ReportPage(report: report, catalog:store.catalog) {
                    if (store.snapshot?.records.count ?? 0) > 1 {
                        Button("Compare runs") { show(.scores) }.buttonStyle(Press())
                    } else {
                        Button("Final receipt",action:receipt).buttonStyle(Press())
                    }
                    Button(store.online == nil ? "New run" : "Back to rooms") { store.returnHome() }.buttonStyle(Press(primary:true))
                } extras: {
                    if (store.snapshot?.records.count ?? 0) > 1 { Button("Final receipt",action:receipt) }
                    Button("Daily ledger") { show(.ledger) }
                    Button("Sound") { show(.music) }
                }
            } else if failed {
                VStack(spacing:16) {
                    Text("Couldn’t open the report. Your score is saved.").foregroundStyle(.white)
                    Button("Final receipt",action:receipt)
                    Button(store.online == nil ? "Back to setup" : "Back to rooms") { store.returnHome() }
                }.buttonStyle(Press())
            } else { ProgressView().tint(.lemon) }
        }
        .task {
            do { report = try store.finalReport() }
            catch { failed = true }
        }
    }
}

struct ReportPage<Actions: View, Extras: View>: View {
    let report: RunReport
    let catalog: Catalog
    @ViewBuilder let actions: () -> Actions
    @ViewBuilder let extras: () -> Extras
    @Environment(\.verticalSizeClass) private var sizeClass
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var arrived = false
    @State private var selected: Int?
    @State private var metric = RaceMetric.cash
    private var wide: Bool { sizeClass == .compact }
    private var day: RunReport.Day { report.daysPlayed[(selected ?? report.days) - 1] }

    var body: some View {
        GeometryReader { geo in
            if wide {
                HStack(spacing:0) {
                    VStack(spacing:0) {
                        ScrollView {
                            prize.frame(minHeight:max(0,geo.size.height - 70),alignment:.top).background(Color.pine)
                        }.scrollBounceBehavior(.basedOnSize)
                        buttons
                    }.frame(width:geo.size.width * 0.425)
                    ScrollView { details }.background(Color.cream)
                }
            } else {
                ScrollView {
                    VStack(spacing:0) {
                        prize
                        details.background(Color.cream)
                    }
                }.safeAreaInset(edge:.bottom,spacing:0) { buttons }
            }
        }
        .foregroundStyle(Color.darkPine).font(face(15,.semibold)).monospacedDigit()
        .background(Color.darkPine.ignoresSafeArea())
        .onAppear {
            withAnimation(reduceMotion ? nil : .spring(duration:0.65,bounce:0.4)) { arrived = true }
        }
    }

    private var buttons: some View {
        HStack(spacing:10) { actions() }
            .lineLimit(1).minimumScaleFactor(0.75)
            .frame(maxWidth:.infinity).padding(.vertical,10).padding(.horizontal,6)
            .background(Color.darkPine)
    }

    private var prize: some View {
        VStack(spacing:5) {
            HStack(spacing:0) {
                ForEach(0..<13,id:\.self) { i in
                    UnevenRoundedRectangle(bottomLeadingRadius:13,bottomTrailingRadius:13)
                        .fill(i.isMultiple(of:2) ? Color.lemon : .cream)
                }
            }.frame(height:21)
            HStack(spacing:10) {
                Image(systemName:report.won ? "trophy.fill" : "flag.checkered.2.crossed")
                    .font(face(36,.black)).rotationEffect(.degrees(-9))
                    .scaleEffect(arrived ? 1 : 0.65)
                Text(report.title).font(face(33,.black)).lineLimit(1).minimumScaleFactor(0.72)
            }.foregroundStyle(Color.lemon).padding(.top,9)
            Text(dollars(report.me.cash)).font(face(50,.black)).tracking(-1)
                .lineLimit(1).minimumScaleFactor(0.65)
            Text(report.margin).font(face(17,.heavy))
            HStack(spacing:18) {
                Label("\(report.sold) sold",systemImage:"cup.and.saucer.fill")
                Label("\(Int(report.me.reputation)) rep",systemImage:"star.fill")
            }.font(face(15,.heavy)).foregroundStyle(Color.lemon).padding(.vertical,5)
            Text(report.highlight).font(face(15,.medium)).lineSpacing(2)
                .multilineTextAlignment(.center).fixedSize(horizontal:false,vertical:true)
                .padding(.horizontal,18)
        }
        .foregroundStyle(Color.cream).padding(.bottom,14).frame(maxWidth:.infinity)
        .background(alignment:.top) {
            Canvas { ctx, size in
                for i in 0..<22 {
                    let x = CGFloat(8 + i * 13 % 32)
                    let y = CGFloat(35 + i * 73 % 125)
                    var brush = ctx
                    brush.translateBy(x:i.isMultiple(of:2) ? x : size.width - x,y:y)
                    brush.rotate(by:.degrees(Double(i*41)))
                    brush.fill(Path(roundedRect:CGRect(x:-1.6,y:-4,width:3.2,height:8),cornerRadius:1),
                               with:.color([Color.lemon,.mint,.pink,.orange][i%4]))
                }
            }.opacity(report.won ? 1 : 0).accessibilityHidden(true)
        }
        .background(Color.pine)
    }

    private var details: some View {
        VStack(alignment:.leading,spacing:12) {
            HStack {
                Text("Market #\(String(report.seed))").font(face(19,.black))
                Spacer()
                Text("\(report.days) days · \(catalog.variants[report.variant]?.name ?? report.variant)")
                    .font(face(14))
            }.lineLimit(1).minimumScaleFactor(0.75)
            HStack(spacing:5) {
                ForEach(RaceMetric.allCases,id:\.self) { kind in
                    let label = kind == .profit && report.finish.me.balance == nil ? "Cash Δ" : kind.rawValue
                    Button {
                        metric = kind
                    } label: {
                        Text(label).frame(maxWidth:.infinity)
                    }.buttonStyle(Press(active:metric == kind,compact:true))
                        .accessibilityLabel(kind == .reputation ? "Reputation" : label)
                        .accessibilityAddTraits(metric == kind ? .isSelected : [])
                }
            }
            RaceChart(report:report,metric:metric,selection:$selected)
                .frame(height:wide ? 139 : 165)
            HStack {
                Button { selected = day.market.day - 1 } label: { Image(systemName:"chevron.left") }
                    .disabled(day.market.day == 1).accessibilityLabel("Previous day")
                Spacer()
                Text("Day \(day.market.day) · \(day.market.headline)").font(face(17,.heavy))
                    .lineLimit(1).minimumScaleFactor(0.8)
                Spacer()
                Button { selected = day.market.day + 1 } label: { Image(systemName:"chevron.right") }
                    .disabled(day.market.day == report.days).accessibilityLabel("Next day")
            }.buttonStyle(Press())
            ForEach(day.stands.indices,id:\.self) { i in
                let result = day.stands[i]
                HStack(spacing:8) {
                    Image(systemName:RaceChart.shapes[i]).foregroundStyle(RaceChart.inks[i])
                        .font(face(12)).frame(width:14)
                    Text(result.stand.name).font(face(16,.heavy))
                    Text(result.plan.cups == 0 ? "Closed" : "\(result.sold)/\(result.plan.cups) \(result.plan.drinkNames) · \(dollars(result.plan.price))")
                        .font(face(14,.medium))
                    Spacer(minLength:1)
                    Text(metric.label(metric.value(result))).font(face(17,.heavy))
                        .foregroundStyle(metric == .profit ? earningsColor(metric.value(result)) : Color.darkPine)
                }.lineLimit(1).minimumScaleFactor(0.7).accessibilityElement(children:.combine)
            }
            Divider()
            breakdown
            HStack { extras() }.buttonStyle(Press(compact:true))
                .lineLimit(1).minimumScaleFactor(0.75)
        }.padding(.horizontal,16).padding(.top,14).padding(.bottom,20)
    }

    private func row(_ title: String, _ value: String) -> some View {
        HStack {
            Text(title)
            Spacer()
            Text(value).fontWeight(.heavy)
        }.accessibilityElement(children:.combine)
    }

    @ViewBuilder private var breakdown: some View {
        let days = report.daysPlayed
        let sales = days.reduce(0) { $0 + $1.me.revenue }
        Text("Your \(report.days) days").font(face(21,.black))
        row("Sales",dollars(sales))
        row("Supplies, gear & fees",dollars(sales - report.profit))
        let power = days.reduce(0.0) { $0 + ($1.me.balance?.power ?? 0) }
        let spoilage = days.reduce(0.0) { $0 + ($1.me.balance?.spoiled ?? 0) }
        if power > 0 { row("Of that, refrigeration",dollars(power)) }
        if spoilage > 0 { row("Of that, spoiled stock",dollars(spoilage)) }
        row("Net profit",delta(report.profit)).foregroundStyle(earningsColor(report.profit))
        row("Best cash day","Day \(report.best.market.day) · \(delta(report.best.me.cashChange))")
        row("Customer satisfaction",report.sold == 0 ? "No sales" : "\(Int((report.satisfaction * 100).rounded()))%")
        row("Returning purchases",String(days.reduce(0) { $0 + $1.me.returning }))
        row("Missed after sellout",String(days.reduce(0) { $0 + $1.me.soldOut }))
        row("Chose a rival",String(days.reduce(0) { $0 + $1.me.lostToRival }))
        row("Price too high",String(days.reduce(0) { $0 + $1.me.tooPricey }))
        Divider()
        Text("Cups sold by flavor").font(face(19,.heavy))
        ForEach(["classic","strawberry","mint"],id:\.self) { flavor in
            let count = days.reduce(0) { $0 + $1.me.sold(flavor) }
            HStack {
                Text(flavor.capitalized).frame(width:94,alignment:.leading)
                ProgressView(value:Double(count),total:Double(max(1,report.sold)))
                    .tint(flavor == "classic" ? Color.orange : flavor == "mint" ? Color.pine : Color.berry)
                Text("\(count)").frame(minWidth:38,alignment:.trailing)
            }
        }
        if days.contains(where:{ $0.me.pick != nil }) {
            Divider()
            Text("Upgrades in action").font(face(19,.heavy))
            ForEach(days,id:\.market.day) { d in
                if let pick = d.me.pick {
                    let uses = days.reduce(0) { $0 + ($1.me.effects[pick] ?? 0) }
                    let supply = ["freezer", "press", "value", "tour"].contains(pick)
                    row("Day \(d.market.day) · \(catalog.perks[pick]?.name ?? pick)",
                        supply ? "\(uses) cups discounted" : "\(uses) qualifying sales")
                }
            }
        }
    }
}

struct RaceChart: View {
    let report: RunReport
    let metric: RaceMetric
    @Binding var selection: Int?
    static let inks = [Color(rgb:0x007864),Color(rgb:0xcb3b58),Color(rgb:0x5556bb),Color(rgb:0xb45508)]
    static let shapes = ["circle.fill","square.fill","diamond.fill","triangle.fill"]
    private let symbols: [BasicChartSymbolShape] = [.circle,.square,.diamond,.triangle]

    var body: some View {
        Chart {
            ForEach(report.finish.stands.indices,id:\.self) { seat in
                ForEach(report.daysPlayed,id:\.market.day) { day in
                    let r = day.stands[seat]
                    LineMark(x:.value("Day",day.market.day),y:.value(metric.rawValue,metric.value(r)),
                             series:.value("Stand",r.stand.name))
                        .foregroundStyle(Self.inks[seat])
                        .lineStyle(StrokeStyle(lineWidth:seat == 0 ? 3.5 : 2.5,lineCap:.round,lineJoin:.round))
                        .symbol(symbols[seat]).symbolSize(day.market.day == (selection ?? report.days) ? 82 : report.days > 14 ? 9 : 32)
                        .accessibilityLabel("Day \(day.market.day), \(r.stand.name)")
                        .accessibilityValue(metric.label(metric.value(r)))
                }
            }
            RuleMark(x:.value("Selected day",selection ?? report.days))
                .lineStyle(StrokeStyle(lineWidth:1,dash:[3,3])).foregroundStyle(Color.pine.opacity(0.45))
        }
        .chartYScale(domain:.automatic(includesZero:metric != .reputation))
        .chartXScale(domain:1...report.days, range:.plotDimension(startPadding:8,endPadding:8))
        .chartXAxis {
            AxisMarks(preset:.aligned,values:report.days == 7 ? [1,2,3,4,5,6,7] : report.days == 14 ? [1,3,5,7,9,11,14] : [1,5,10,15,20,25,30]) { tick in
                if let day = tick.as(Int.self) {
                    AxisValueLabel(centered:false,anchor:.top,collisionResolution:.disabled) {
                        Text("\(day)").foregroundStyle(Color.darkPine).font(face(12))
                    }
                }
            }
        }
        .chartYAxis {
            AxisMarks(position:.leading,values:.automatic(desiredCount:4)) { tick in
                AxisGridLine().foregroundStyle(Color.pine.opacity(0.18))
                if let n = tick.as(Double.self) {
                    AxisValueLabel {
                        Text((n < 0 ? "−" : "") + (metric == .cash || metric == .profit ? "$" : "") + abs(n).formatted(.number.precision(.fractionLength(0...2))))
                            .font(face(11)).foregroundStyle(Color.pine)
                    }
                }
            }
        }
        .chartGesture { proxy in
            DragGesture(minimumDistance:0).onChanged { drag in
                if let x: Double = proxy.value(atX:drag.location.x) {
                    selection = max(1,min(report.days,Int(x.rounded())))
                }
            }
        }
    }
}
