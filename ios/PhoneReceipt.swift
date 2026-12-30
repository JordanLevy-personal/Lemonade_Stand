import SwiftUI

/// A day from sales to cash to profit. Each total is the sum of the lines
/// above it, so a loss on a day with good sales can be followed line by line.
struct DayMoney {
    struct Line { let label: String; let value: Double }
    let lines: [Line]
    let cash, pantry, profit: Double

    init?(_ g: Game, _ day: Closed) {
        guard let balance = g.ledger.last?.balance, let me = day.results.first else { return nil }
        let power = me.overnight?.power ?? 0
        let printed = me.plan.flyer == nil ? 0 : g.board.levers?.flyer?.price ?? 0
        var lines = [Line(label:"Sales",value:me.revenue),Line(label:"Ingredients bought",value:-g.bill.spend)]
        func spent(_ label: String, _ value: Double) {
            if value > 0.004 { lines.append(Line(label:label,value:-value)) }
        }
        spent("Ingredients at noon",me.noon?.spend ?? 0)
        spent("Upgrade",g.pick == nil ? 0 : g.fee)
        spent("Gear & scouting",balance.purchases - power - printed)
        spent("Flyers for tomorrow",printed)
        spent("Electricity",power)
        self.lines = lines
        cash = g.stands[0].cash - me.opening
        // What the pantry gained or gave up, at the prices paid for it.
        pantry = balance.pantry - (balance.brought ?? 0)
        profit = balance.profit
    }
}

struct PhoneReceipt: View {
    @ObservedObject var store: Store
    let g: Game
    let day: Closed
    let menu: () -> Void
    let finale: () -> Void
    @Environment(\.phoneLandscape) private var wide

    private var me: Report { day.results[0] }
    private var summary: String {
        if g.completed {
            if g.stands.count == 1 { return "Market complete" }
            if g.tie { return "Tie for first" }
            return g.names[0] == "You" ? "You won the market!" : g.names[0] + " won the market"
        }
        if me.plan.cups == 0 { return "Closed for the day" }
        if me.soldOut > 0 { return "Sold out, and \(me.soldOut) more wanted a cup" }
        if me.tooPricey > day.visits.count/3 { return g.bulletin == nil ? "Try a closer mix or a lower price" : "Try a mix this crowd likes, or a lower price" }
        if me.lostToRival > me.sold { return "Compare your price with the other stands" }
        return "Closing time"
    }

    var body: some View {
        Group {
            if wide {
                HStack(alignment:.top,spacing:0) {
                    ScrollView {
                        paper.padding(.vertical,10)
                    }
                    VStack(spacing:0) {
                        ScrollView {
                            VStack(alignment:.leading,spacing:14) {
                                scoreboard
                                bulletin
                            }.padding(.horizontal,16).padding(.vertical,12)
                        }
                        checkout
                    }
                }
            } else {
                ScrollView {
                    VStack(spacing:14) {
                        ParkView(game:g).frame(height:112).clipped().accessibilityHidden(true)
                        paper
                    }.padding(.bottom,18)
                }.phoneClock().safeAreaInset(edge:.bottom,spacing:0) { checkout }
            }
        }
        .font(face(15,.semibold)).monospacedDigit()
        .foregroundStyle(Color.darkPine)
        .frame(maxWidth:.infinity,maxHeight:.infinity)
        .background(Color.pine)
    }

    private var checkout: some View {
        HStack(spacing:wide ? 6 : 12) {
            MarketMenuButton(show:menu)
            VStack(alignment:.leading,spacing:1) {
                Text(g.completed ? "Final cash" : "Cash tomorrow").foregroundStyle(.white)
                Text(dollars(g.stands[0].cash)).font(face(21,.heavy)).foregroundStyle(Color.lemon)
            }.lineLimit(1).minimumScaleFactor(0.75).accessibilityElement(children:.combine)
            Spacer(minLength:0)
            let ready = store.online?.me?.ready == true
            PhoneAction(title:g.completed ? "Run report" : ready ? "Waiting…" : "Next day") {
                if g.completed { finale() } else { store.next() }
            }.disabled(!g.completed && (ready || store.online?.connected == false))
        }.phoneCheckout(wide:wide)
    }

    @ViewBuilder private var bulletin: some View {
        if let news = day.bulletin {
            PhoneNews(news:news,evening:true).background(Color.mintWash,in:RoundedRectangle(cornerRadius:12))
        }
    }

    private var paper: some View {
        VStack(alignment:.leading,spacing:wide ? 10 : 16) {
            VStack(alignment:.leading,spacing:5) {
                Label("Day \(g.market.day) of \(g.config.days) · \(g.weathertype) · 6 PM",systemImage:weatherSymbol(g.market.weather))
                Text(summary).font(face(wide ? 22 : 25,.heavy)).fixedSize(horizontal:false,vertical:true)
                    .accessibilityAddTraits(.isHeader)
            }
            if let event = day.after?.event {
                PhoneNews(news:event).background(Color(rgb:0xffe180),in:RoundedRectangle(cornerRadius:12))
            }
            if let money = DayMoney(g,day) { takings(money) }
            if let call = day.after?.prices { verdict(call) }
            if let call = day.after?.noon { verdict(call) }
            if let mix = day.after?.mix { recipe(mix) }
            if !wide { bulletin }
            if !day.news.isEmpty || me.overnight != nil {
                section("Tomorrow") {
                    if !day.news.isEmpty { Label(day.news,systemImage:"megaphone.fill") }
                    if let night = me.overnight {
                        Label("\(weatherName(night.weather)) · \(night.percent)% loss on warm lemons",systemImage:weatherSymbol(night.weather))
                        row("Lost","\(amount(night.lost.lemons)) lemons · \(amount(night.lost.ice)) ice")
                        if night.power > 0 {
                            row("Saved by cold storage","\(amount(night.saved.lemons)) lemons · \(amount(night.saved.ice)) ice")
                        }
                        if let ants = day.after?.ants, !ants.isEmpty {
                            Label(ants,systemImage:"ant.fill").font(face(15,.heavy)).foregroundStyle(Color.berry)
                        }
                        let stock = g.stands[0].inventory
                        Text("On hand · \(amount(stock.lemons)) lemons · \(amount(stock.sugar)) sugar · \(amount(stock.ice)) ice").font(face(14,.medium))
                    }
                }
            }
            if !day.feedback.isEmpty {
                section("What worked") {
                    ForEach(day.feedback,id:\.self) { note in Text(note).fixedSize(horizontal:false,vertical:true) }
                    if g.saved > 0 && g.board.levers == nil { Text("Upgrades saved \(dollars(g.saved)) on supplies.") }
                }
            }
            section("Customers") {
                row("Sold","\(me.sold) of \(me.quote.available)")
                if let sales = me.sales, me.plan.second != nil {
                    ForEach(me.sale.menu,id:\.flavor) { batch in
                        row(batch.flavor.capitalized,"\(sales[batch.flavor,default:0]) of \(batch.cups)")
                    }
                }
                row("Too pricey for the mix",String(me.tooPricey))
                row("Chose another stand",String(me.lostToRival))
                row("Missed after sellout",String(me.soldOut))
                if let flyers = day.after?.flyers, !flyers.isEmpty {
                    Label(flyers,systemImage:"doc.text.fill").font(face(15,.heavy)).fixedSize(horizontal:false,vertical:true)
                }
                row("Satisfaction",me.sold > 0 ? "\(Int(round(me.satisfaction * 100)))%" : "None served")
                row("Returning buyers",String(me.returning))
                row("Flavor fans served",String(day.visits.filter { $0.preferred == ($0.served ?? me.plan.flavor) && $0.winner == 0 }.count))
                row("Reputation",String(format:"%+.0f",g.stands[0].reputation - me.repBefore))
            }
            if !wide { scoreboard }
        }
        .padding(.horizontal,wide ? 14 : 18).padding(.top,wide ? 12 : 18).padding(.bottom,28)
        .frame(maxWidth:.infinity,alignment:.leading)
        .background(Color.cream,in:TornPaper())
        .padding(.horizontal,wide ? 8 : 14)
    }

    private func takings(_ money: DayMoney) -> some View {
        VStack(alignment:.leading,spacing:wide ? 5 : 7) {
            ForEach(money.lines,id:\.label) { row($0.label,dollars($0.value)) }
            total("Cash today",money.cash,18)
            if abs(money.pantry) > 0.004 {
                row(money.pantry < 0 ? "Used up from earlier days" : "Kept for later days",delta(money.pantry))
            }
            total("Profit",money.profit,21)
            if let note = day.after?.profit, !note.isEmpty {
                Text(note).font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
            }
        }
    }

    private func total(_ label: String, _ value: Double, _ size: CGFloat) -> some View {
        VStack(spacing:wide ? 4 : 6) {
            Line().stroke(Color.pine.opacity(0.4),style:StrokeStyle(lineWidth:1,dash:[4,3])).frame(height:1).accessibilityHidden(true)
            row(label,delta(value)).font(face(size,.heavy)).foregroundStyle(earningsColor(value))
        }
    }

    /// What one decision did, beside the same day without it.
    private func verdict(_ call: Aftermath.Call) -> some View {
        VStack(alignment:.leading,spacing:4) {
            HStack(alignment:.firstTextBaseline) {
                Text(call.title).fixedSize(horizontal:false,vertical:true)
                Spacer(minLength:8)
                if let gain = call.gain { Text(delta(gain)).foregroundStyle(earningsColor(gain)) }
            }.font(face(18,.heavy))
            Text(call.detail).font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
        }.padding(12).frame(maxWidth:.infinity,alignment:.leading)
            .background(Color.lemon.opacity(0.3),in:RoundedRectangle(cornerRadius:12))
            .accessibilityElement(children:.combine)
    }

    /// The recipe's own effect on demand. Price and people stay the same.
    private func recipe(_ mix: Aftermath.Mix) -> some View {
        VStack(alignment:.leading,spacing:6) {
            Text("Your recipe").font(face(18,.heavy)).accessibilityAddTraits(.isHeader)
            Text("How many of the \(mix.crowd) people would have paid your price for each mix.").font(face(14,.medium))
            Grid(alignment:.leading,horizontalSpacing:10,verticalSpacing:6) {
                pour("Yours",mix.yours,mix.crowd,.pine)
                pour(mix.yardstick,mix.plain,mix.crowd,Color(rgb:0x8d9d6a))
                pour("Closest to the crowd",mix.favorite,mix.crowd,Color(rgb:0x8d9d6a))
            }
            Text(mix.note).font(face(14,.medium))
        }.fixedSize(horizontal:false,vertical:true)
            .padding(12).frame(maxWidth:.infinity,alignment:.leading)
            .background(Color.seaWash,in:RoundedRectangle(cornerRadius:12))
    }

    private func pour(_ name: String, _ won: Int, _ crowd: Int, _ ink: Color) -> some View {
        GridRow {
            Text(name).lineLimit(1).fixedSize()
            ProgressView(value:Double(won),total:Double(max(1,crowd))).tint(ink)
            Text("\(won)").font(face(16,.heavy)).gridColumnAlignment(.trailing)
        }.accessibilityElement(children:.ignore).accessibilityLabel("\(name), \(won) of \(crowd)")
    }

    @ViewBuilder private var scoreboard: some View {
        section(g.stands.count == 1 ? "Your stand" : "Standings",onPine:wide) {
            ForEach(g.names,id:\.self) { name in
                if let i = g.stands.firstIndex(where:{ $0.name == name }) {
                    stand(name,i).foregroundStyle(wide && i != 0 ? Color.white : Color.darkPine)
                }
            }
        }
        if !g.perks.isEmpty {
            section("Perk uses · may overlap",onPine:wide) {
                ForEach(g.perks,id:\.self) { key in
                    row(store.catalog.perks[key]?.name ?? key,String(me.effects[key] ?? 0))
                        .foregroundStyle(wide ? Color.white : Color.darkPine)
                }
            }
        }
    }

    private func section<Content: View>(_ title: String, onPine: Bool = false, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment:.leading,spacing:wide ? 6 : 8) {
            if !onPine { Rectangle().fill(Color.pine.opacity(0.25)).frame(height:1) }
            Text(title).font(face(18,.heavy)).padding(.top,wide ? 0 : 4)
                .foregroundStyle(onPine ? Color.lemon : Color.darkPine).accessibilityAddTraits(.isHeader)
            content()
        }
    }

    private func row(_ label: String, _ value: String) -> some View {
        HStack(alignment:.firstTextBaseline) {
            Text(label)
            Spacer(minLength:12)
            Text(value).fontWeight(.heavy)
        }.accessibilityElement(children:.combine)
    }

    private func stand(_ name: String, _ i: Int) -> some View {
        let r = day.results[i]
        return VStack(alignment:.leading,spacing:2) {
            HStack(alignment:.firstTextBaseline) {
                Text(name)
                Spacer(minLength:12)
                Text(dollars(g.stands[i].cash))
            }.font(face(17,.heavy))
            HStack(alignment:.firstTextBaseline) {
                Text(r.plan.cups == 0 ? "Closed" : r.plan.drinkNames + " at " + r.posted)
                Spacer(minLength:12)
                if r.plan.cups > 0 { Text("\(r.sold) of \(r.quote.available) sold") }
            }.font(face(14,.semibold))
            if let pick = r.pick {
                Text("Picked " + (store.catalog.perks[pick]?.name ?? pick)).font(face(14,.semibold))
            }
            if let gear = g.board.gear.first(where: { $0.key == r.plan.equipment }) {
                Text("Bought " + gear.name + " · " + dollars(gear.price)).font(face(14,.semibold))
            }
        }
        .padding(.vertical,6).padding(.horizontal,10)
        .background(i == 0 ? Color.mintWash : .clear,in:RoundedRectangle(cornerRadius:10))
        .padding(.horizontal,-10)
        .accessibilityElement(children:.combine)
    }
}

private struct Line: Shape {
    func path(in rect: CGRect) -> Path {
        Path { $0.move(to:CGPoint(x:rect.minX,y:rect.midY)); $0.addLine(to:CGPoint(x:rect.maxX,y:rect.midY)) }
    }
}

/// Register paper with a serrated tear along the bottom edge.
private struct TornPaper: Shape {
    func path(in rect: CGRect) -> Path {
        let teeth = max(1,Int(rect.width/14))
        let width = rect.width / CGFloat(teeth)
        var path = Path()
        path.move(to:CGPoint(x:rect.minX,y:rect.minY))
        path.addLine(to:CGPoint(x:rect.maxX,y:rect.minY))
        path.addLine(to:CGPoint(x:rect.maxX,y:rect.maxY-8))
        for n in 0..<teeth {
            let right = rect.maxX - CGFloat(n) * width
            path.addLine(to:CGPoint(x:right-width/2,y:rect.maxY))
            path.addLine(to:CGPoint(x:right-width,y:rect.maxY-8))
        }
        path.closeSubpath()
        return path
    }
}
