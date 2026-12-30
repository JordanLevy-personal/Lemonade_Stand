import SwiftUI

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
    @State private var seat = 0
    // A player's own choice of graphs, kept between runs.
    @AppStorage("reportGraphs") private var chosen = ReportPanel.everything
    private var panels: [ReportPanel] { ReportPanel.chosen(chosen) }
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
                }.phoneClock().safeAreaInset(edge:.bottom,spacing:0) { buttons }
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
            if let review = report.review {
                ReportBooks(review:review)
                Divider()
            }
            HStack {
                Text("Market #\(String(report.seed))").font(face(19,.black))
                Spacer()
                Text("\(report.days) days · \(catalog.variants[report.variant]?.name ?? report.variant)")
                    .font(face(14))
            }.lineLimit(1).minimumScaleFactor(0.75)
            HStack(spacing:5) {
                ForEach(ReportPanel.allCases,id:\.self) { panel in
                    let shown = panels.contains(panel)
                    Button { chosen = ReportPanel.toggled(panel,in:chosen) } label: {
                        Text(panel.rawValue).frame(maxWidth:.infinity)
                    }.buttonStyle(Press(active:shown,compact:true))
                        .accessibilityHint(shown ? "Hides this graph" : "Shows this graph")
                        .accessibilityAddTraits(shown ? .isSelected : [])
                }
            }.lineLimit(1).minimumScaleFactor(0.75)
            HStack {
                Button { selected = day.market.day - 1 } label: { Image(systemName:"chevron.left") }
                    .disabled(day.market.day == 1).accessibilityLabel("Previous day")
                Spacer()
                VStack(spacing:0) {
                    Text("Day \(day.market.day)" + (day.market.headline.isEmpty ? "" : " · " + day.market.headline)).font(face(17,.heavy))
                    Text(weatherName(day.market.weather)).font(face(13))
                }.lineLimit(1).minimumScaleFactor(0.8)
                Spacer()
                Button { selected = day.market.day + 1 } label: { Image(systemName:"chevron.right") }
                    .disabled(day.market.day == report.days).accessibilityLabel("Next day")
            }.buttonStyle(Press())
            HStack(spacing:5) {
                ForEach(day.stands.indices,id:\.self) { i in
                    Button { seat = i } label: {
                        HStack(spacing:5) {
                            RoundedRectangle(cornerRadius:2).fill(ReportCharts.inks[i]).frame(width:11,height:11)
                                .overlay { RoundedRectangle(cornerRadius:2).stroke(.white,lineWidth:seat == i ? 1.5 : 0) }
                            Text(day.stands[i].stand.name)
                        }.frame(maxWidth:.infinity)
                    }.buttonStyle(Press(active:seat == i,compact:true))
                        .accessibilityHint("Shows this stand’s day and graphs")
                        .accessibilityAddTraits(seat == i ? .isSelected : [])
                }
            }.lineLimit(1).minimumScaleFactor(0.75)
            DayDetail(result:day.stands[seat],catalog:catalog)
            ReportCharts(report:report,panels:panels,seat:seat,selection:$selected)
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
        Text("Your \(report.days) days").font(face(21,.black))
        if report.review == nil {
            let sales = days.reduce(0) { $0 + $1.me.revenue }
            row("Sales",dollars(sales))
            row("Everything you spent",dollars(sales - report.profit))
            row("Net profit",delta(report.profit)).foregroundStyle(earningsColor(report.profit))
        }
        row("Best cash day","Day \(report.best.market.day) · \(delta(report.best.me.cashChange))")
        row("Customer satisfaction",report.sold == 0 ? "No sales" : "\(Int((report.satisfaction * 100).rounded()))%")
        row("Returning purchases",String(days.reduce(0) { $0 + $1.me.returning }))
        row("Came after you sold out",String(days.reduce(0) { $0 + $1.me.soldOut }))
        row("Chose another stand",String(days.reduce(0) { $0 + $1.me.lostToRival }))
        row("Found you too pricey",String(days.reduce(0) { $0 + $1.me.tooPricey }))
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
                        supply ? counted(uses,"cup") + " discounted" : counted(uses,"qualifying sale"))
                }
            }
        }
    }
}

/// Every stand's money, side by side, and what each of your choices did.
struct ReportBooks: View {
    typealias Books = RunReport.Review.Books
    let review: RunReport.Review
    private struct Row { let label: String; let show: Bool; let text: (Books) -> String }
    private var rows: [Row] {
        func spent(_ label: String, _ key: KeyPath<Books,Double>) -> Row {
            Row(label:label,show:review.books.contains { $0[keyPath:key] > 0 }) { dollars(-$0[keyPath:key]) }
        }
        return [
            Row(label:"Cups sold",show:true) { String($0.sold) },
            Row(label:"Cups made",show:true) { String($0.made) },
            Row(label:"Average price",show:true) { $0.price.map(dollars) ?? "—" },
            Row(label:"Starting cash",show:true) { dollars($0.start) },
            Row(label:"Sales",show:true) { dollars($0.sales) },
            spent("Ingredients",\.stock), spent("Gear",\.gear), spent("Upgrades",\.upgrades), spent("Flyers",\.flyers),
            spent("Scouting",\.scouting), spent("Electricity",\.power),
        ]
    }

    var body: some View {
        VStack(alignment:.leading,spacing:12) {
            Text("Where the money went").font(face(21,.black)).accessibilityAddTraits(.isHeader)
            Grid(alignment:.trailing,horizontalSpacing:5,verticalSpacing:6) {
                GridRow {
                    Text("").gridColumnAlignment(.leading)
                    ForEach(review.books.indices,id:\.self) { i in
                        HStack(spacing:4) {
                            RoundedRectangle(cornerRadius:2).fill(ReportCharts.inks[i]).frame(width:9,height:9)
                            Text(review.books[i].name)
                        }.font(face(15,.heavy))
                    }
                }
                ForEach(rows.filter(\.show),id:\.label) { row in line(row.label,row.text,.semibold) }
                Divider()
                line("Final cash",{ dollars($0.cash) },.heavy)
            }.font(face(14,.medium))
            if !review.choices.isEmpty {
                Divider()
                VStack(alignment:.leading,spacing:3) {
                    Text("What your choices did").font(face(21,.black)).accessibilityAddTraits(.isHeader)
                    Text("Each day played again without that choice, with the same people walking by.").font(face(14,.medium))
                }.fixedSize(horizontal:false,vertical:true)
                ForEach(review.choices,id:\.title) { choice in
                    VStack(alignment:.leading,spacing:1) {
                        HStack {
                            Text(choice.title)
                            Spacer()
                            if let value = choice.value { Text(delta(value)).foregroundStyle(earningsColor(value)) }
                        }.font(face(16,.heavy))
                        Text(choice.detail).font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
                    }.accessibilityElement(children:.combine)
                }
            }
        }
    }
    private func line(_ label: String, _ text: @escaping (Books) -> String, _ weight: Font.Weight) -> some View {
        GridRow {
            Text(label).font(face(14,weight == .heavy ? .heavy : .medium)).lineLimit(1).minimumScaleFactor(0.8)
            ForEach(review.books.indices,id:\.self) { i in
                Text(text(review.books[i])).font(face(13,weight)).lineLimit(1).minimumScaleFactor(0.7)
            }
        }.accessibilityElement(children:.combine)
    }
}

/// What a stand did on one day. The market is over, so nothing is held back.
struct DayDetail: View {
    let result: RunReport.Result
    let catalog: Catalog
    private static let gear = ["cooler":"Refrigerator","fridge":"Fridge","chest":"Freezer","jars":"Sealed jars",
                               "pitcher":"Second pitcher","tasting":"Tasting kit"]

    var body: some View {
        let plan = result.plan
        VStack(alignment:.leading,spacing:3) {
            HStack {
                Text(plan.cups == 0 ? "Closed" : "\(result.sold)/\(result.quote.available) \(plan.drinkNames)")
                Spacer(minLength:4)
                if plan.cups > 0 { Text(result.posted) }
            }.font(face(16,.heavy)).lineLimit(1).minimumScaleFactor(0.75)
            Group {
                if plan.cups > 0 {
                    Text("Mix \(amount(plan.recipe.lemons)) lemons, \(amount(plan.recipe.sugar)) sugar, \(amount(plan.recipe.ice)) ice · \(dollars(result.cost)) a cup" +
                         (result.sold > 0 ? " · \(Int((result.satisfaction * 100).rounded()))% happy" : ""))
                    Text("\(result.lostToRival) chose another stand · \(result.tooPricey) found it too pricey · \(result.soldOut) came after it sold out")
                }
                let bought = [plan.equipment.flatMap { Self.gear[$0] },plan.flyer.map { "\($0.capitalized) flyers" }].compactMap { $0 }
                if !bought.isEmpty { Text("Bought \(bought.joined(separator:" and "))") }
                if let perks = result.stand.perks, !perks.isEmpty {
                    Text("Upgrades: " + perks.map { catalog.perks[$0]?.name ?? $0 }.joined(separator:", "))
                }
            }.font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
        }
        .frame(maxWidth:.infinity,alignment:.leading).padding(.horizontal,12).padding(.vertical,9)
        .background(Color.mintWash,in:RoundedRectangle(cornerRadius:12))
        .accessibilityElement(children:.combine)
    }
}
