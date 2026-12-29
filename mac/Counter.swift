import SwiftUI

private let ingredients: [(String,WritableKeyPath<Ingredients,Double>)] = [
    ("Lemons",\.lemons),("Sugar",\.sugar),("Ice",\.ice)
]
private let perkSymbols = [
    "press":"drop.fill","freezer":"snowflake","tour":"bicycle","special":"star.fill",
    "value":"tag.fill","reserve":"seal.fill","loyalty":"heart.fill","local":"house.fill"
]

struct Counter: View {
    @ObservedObject var store: Store
    let g: Game
    let shop: () -> Void
    @State private var reconsider = false
    var choosing: Bool { !g.offers.isEmpty && (!g.decided || reconsider) }
    var body: some View {
        VStack(spacing:0) {
            VStack(alignment:.leading,spacing:12) {
                if choosing {
                    offers
                } else if !g.perks.isEmpty || !g.offers.isEmpty {
                    HStack(spacing:14) {
                        ForEach(g.perks,id:\.self) { key in
                            let info = store.catalog.perks[key]!
                            Label(info.name,systemImage:perkSymbols[key]!)
                                .foregroundStyle(g.bill.active.contains(key) ? Color.pine : .secondary)
                                .help(info.description)
                        }
                        if g.offers.count > 0 && g.pick == nil { Text("Passed") }
                        Spacer()
                        if g.saved > 0 { Text("Saving " + dollars(g.saved)).font(face(15,.heavy)) }
                        if !g.offers.isEmpty { Button("Change pick") { reconsider = true }.buttonStyle(Press()) }
                    }.font(face(13,.bold)).minimumScaleFactor(0.8)
                }
                HStack {
                    Text("Today’s lemonade").font(face(19,.heavy))
                    Spacer()
                    Text(g.board.limitReason.isEmpty ? "Fans pay more for their favorite. Flavoring expires at close." : g.board.limitReason)
                        .font(face(13,.medium))
                }
                HStack(spacing:12) {
                    ForEach(["classic","strawberry","mint"],id:\.self) { f in
                        let chosen = f == g.plan.flavor
                        Button {
                            store.edit { $0.lead(with:f) }
                            store.audio.effect("select")
                        } label:{
                            HStack(spacing:10) {
                                Image(systemName:"takeoutbag.and.cup.and.straw.fill")
                                    .foregroundStyle(f == "strawberry" ? Color.berry : f == "mint" ? Color.pine : Color(rgb:0xe99b06))
                                Text(f.capitalized).font(face(16,.heavy))
                                Text("\(g.market.demand[f]!)%")
                                Spacer()
                                Text(f == "classic" ? "Base" : "+" + dollars(g.costs[f]!))
                                if chosen { Image(systemName:"checkmark.circle.fill") }
                            }.lineLimit(1).minimumScaleFactor(0.85)
                        }.buttonStyle(Choice(selected:chosen))
                    }
                }.frame(height:43)
                HStack(spacing:24) {
                    VStack(spacing:5) {
                        HStack {
                            Text("Mix per cup").font(face(19,.heavy))
                            Spacer()
                            if let past = g.board.recipes.first { Button("Repeat day \(past.day)") { store.edit { $0.recipe = past.recipe } }.buttonStyle(Press()) }
                        }
                        ForEach(ingredients.indices,id:\.self) { i in
                            let (name,key) = ingredients[i]
                            HStack {
                                Text(name).frame(width:66,alignment:.leading)
                                Slider(value:Binding(get:{g.plan.recipe[keyPath:key]},set:{ n in
                                    store.edit { $0.recipe[keyPath:key] = (n*10).rounded()/10 }
                                }), in:(i == 2 ? 0 : 0.1)...5, step:i == 2 ? 1 : 0.1)
                                .accessibilityLabel(name)
                                Text(amount(g.plan.recipe[keyPath:key])).frame(width:36,alignment:.trailing)
                            }.frame(height:23)
                        }
                        Text(g.hint).font(face(13,.medium)).frame(maxWidth:.infinity,alignment:.leading)
                    }
                    Divider()
                    VStack(spacing:6) {
                        HStack {
                            Text("Set up shop").font(face(19,.heavy))
                            Spacer()
                            Button("Shopping list") { shop() }.buttonStyle(Press())
                        }
                        HStack {
                            Text("Cups to stock")
                            Spacer()
                            Text(g.board.limit).font(face(13,.medium)).lineLimit(1).minimumScaleFactor(0.8).help(g.board.limitReason)
                            Adjuster(value:String(g.plan.cups),label:"cups") { n in
                                store.edit { $0.resize(to:max(0,$0.cups + n)) }
                            }.fixedSize()
                        }
                        HStack {
                            Text("Price per cup")
                            Spacer()
                            Adjuster(value:dollars(g.plan.price),label:"price") { n in
                                store.edit { $0.price = max(0,($0.price * 100 + Double(5*n)).rounded()/100) }
                            }
                        }
                        HStack {
                            Text("Cost " + dollars(g.bill.unitCost))
                            Spacer()
                            Text(g.board.breakEven.map { "Recover at \($0) sales" } ?? "Free cups")
                            Spacer()
                            Text(g.plan.cups > 0 ? delta(g.plan.price - g.bill.unitCost) + " per cup" : "Closed")
                                .foregroundStyle(g.plan.price < g.bill.unitCost ? Color.berry : Color.pine)
                        }.font(face(14,.heavy))
                    }
                }.frame(height:155)
            }.counterPaper()
            HStack(spacing:20) {
                Text("Spend " + dollars(g.bill.spend + (g.pick == nil ? 0 : g.fee)))
                Text("Cash left " + dollars(g.left)).foregroundStyle(Color.lemon)
                Spacer()
                if !g.bill.affordable {
                    Text("Over budget")
                    Button("Fit budget") { store.send("fit") }.buttonStyle(Press())
                } else if g.plan.cups == 0 {
                    Text("No sales today. Any upgrade still costs cash.").font(face(13))
                } else if g.market.day == g.config.days {
                    Text("Final day. Unsold stock has no cash value.").font(face(13))
                }
                Button(choosing ? "Pick or pass" : (g.plan.cups > 0 ? "Open stand" : "Stay closed")) { store.open() }
                    .buttonStyle(Press(primary:true)).disabled(!g.canOpen || choosing)
            }.foregroundStyle(.white).font(face(17,.heavy)).padding(.horizontal,24).frame(height:70)
        }
    }

    var offers: some View {
        VStack(spacing:7) {
            HStack {
                Text("Upgrade your stand").font(face(19,.heavy))
                Text(g.fee > 0 ? dollars(g.fee) + " per pick" : "Free pick")
                Text("·  Lasts the whole run").foregroundStyle(.secondary)
                Spacer()
                Button("Pass") { store.choose(nil); reconsider=false }.buttonStyle(Press())
            }
            HStack(spacing:12) {
                ForEach(g.offers,id:\.self) { key in
                    let perk = store.catalog.perks[key]!
                    Button {
                        store.choose(key)
                        reconsider = false
                    } label: {
                        VStack(alignment:.leading,spacing:4) {
                            Label(perk.name,systemImage:perkSymbols[key]!).font(face(16,.heavy))
                            Text(perk.description).font(face(13,.semibold)).lineLimit(2).minimumScaleFactor(0.85)
                        }
                    }.buttonStyle(Choice(selected:g.pick == key)).disabled(g.stands[0].cash < g.fee)
                }
            }.frame(height:77)
        }
    }
}

struct Adjuster: View {
    let value: String
    let label: String
    let commit: (Int) -> Void
    var body: some View {
        HStack(spacing:3) {
            Button("−") { commit(-1) }.accessibilityLabel("Decrease " + label)
            Text(value).font(face(17,.heavy)).frame(minWidth:76)
            Button("+") { commit(1) }.accessibilityLabel("Increase " + label)
        }.buttonStyle(Press()).buttonRepeatBehavior(.enabled)
    }
}

struct Receipt: View {
    @ObservedObject var store: Store
    let g: Game
    let day: Closed
    var me: Report { day.results[0] }
    var summary: String {
        if g.completed {
            if g.stands.count == 1 { return "Market complete" }
            if g.tie { return "Tie for first" }
            return g.names[0] == "You" ? "You won the market!" : g.names[0] + " won the market"
        }
        if me.plan.cups == 0 { return "Closed for the day" }
        if me.soldOut > 0 { return "Sold out · \(me.soldOut) more wanted a cup" }
        if me.tooPricey > g.market.visitors/3 { return "Try a closer mix or a lower price" }
        if me.lostToRival > me.sold { return "Compare your price with the other stands" }
        return "Closing time"
    }
    var body: some View {
        VStack(spacing:0) {
            VStack(alignment:.leading,spacing:12) {
                HStack {
                    Text(summary).font(face(23,.heavy))
                    Spacer()
                    Text(delta(g.stands[0].cash-me.opening) + " today").font(face(21,.heavy))
                }
                HStack(spacing:25) {
                    VStack(spacing:6) {
                        row("Sales",dollars(me.revenue))
                        row("Supplies",dollars(-g.bill.spend))
                        row("Upgrade",g.pick == nil ? "—" : dollars(-g.fee))
                        row("Saved on supplies",dollars(g.saved))
                    }
                    Divider()
                    VStack(spacing:6) {
                        row("Sold","\(me.sold) of \(me.plan.cups)")
                        row("Too pricey for the mix",String(me.tooPricey))
                        row("Chose another stand",String(me.lostToRival))
                        row("Missed after sellout",String(me.soldOut))
                    }
                    Divider()
                    VStack(spacing:6) {
                        row("Satisfaction",me.sold > 0 ? "\(Int(round(me.satisfaction * 100)))%" : "—")
                        row("Returning buyers",String(me.returning))
                        row("Reputation",String(format:"%+.0f",g.stands[0].reputation - me.repBefore))
                        row("Flavor fans served",String(day.visits.filter{$0.preferred == ($0.served ?? me.plan.flavor) && $0.winner == 0}.count))
                    }
                }.frame(height:96)
                Divider()
                if !day.news.isEmpty { Text(day.news).font(face(14,.heavy)) }
                if let night = me.overnight {
                    Text("Overnight · \(amount(night.lost.lemons)) lemons spoiled · \(amount(night.lost.ice)) ice melted · Sugar keeps")
                        .font(face(13,.medium))
                }
                ForEach(g.names,id:\.self) { name in
                    let i = g.stands.firstIndex(where:{$0.name == name})!
                    let r = day.results[i]
                    HStack {
                        Text(name).font(face(16,.heavy)).frame(width:65,alignment:.leading)
                        Text(r.plan.cups == 0 ? "Closed" : r.plan.drinkNames + " at " + dollars(r.plan.price))
                            .lineLimit(1).minimumScaleFactor(0.8).frame(width:228,alignment:.leading)
                        Text("\(r.sold) / \(r.plan.cups) sold")
                        Spacer()
                        if let perk = r.pick { Text("Picked " + store.catalog.perks[perk]!.name) }
                        Text(dollars(g.stands[i].cash)).font(face(17,.heavy)).frame(width:105,alignment:.trailing)
                    }
                }
                if !g.perks.isEmpty {
                    Text(g.perks.map { "\(store.catalog.perks[$0]!.name) × \(me.effects[$0] ?? 0)" }.joined(separator:"    ·    "))
                        .font(face(13)).foregroundStyle(Color.pine).help("Cups that received each benefit")
                }
            }.counterPaper()
            HStack {
                Text((g.completed ? "Final cash   " : "Cash tomorrow   ") + dollars(g.stands[0].cash)).font(face(19,.heavy)).foregroundStyle(.white)
                Spacer()
                Button(g.completed ? "Compare runs" : "Next day") { store.next() }.buttonStyle(Press(primary:true))
            }.padding(.horizontal,24).frame(height:74)
        }
    }
    func row(_ label: String, _ value: String) -> some View {
        HStack { Text(label); Spacer(); Text(value).bold() }
    }
}

struct DetailPanel: View {
    @ObservedObject var store: Store
    let kind: String
    let dismiss: () -> Void
    var body: some View {
        VStack(alignment:.leading,spacing:18) {
            Text(kind).font(face(24,.heavy))
            if kind == "Supplies", let g = store.game {
                Text("We buy whatever is missing. Extras cost full price.")
                if let forecast = g.market.tomorrow, g.plan.edition == 3 {
                    Text("Tomorrow · \(forecast.odds[forecast.likely] ?? 0)% \(forecast.likely) · \(forecast.visitors) visitors if correct.")
                    Text(g.board.risk)
                }
                if !g.board.news.isEmpty { Text(g.board.news).font(face(14,.heavy)) }
                ForEach(ingredients.indices,id:\.self) { i in
                    let (label,key) = ingredients[i]
                    HStack {
                        Text(label).frame(width:60,alignment:.leading)
                        Text(dollars(g.market.prices[keyPath:key]) + " each").frame(width:95)
                        Text(amount(g.stands[0].inventory[keyPath:key]) + " owned").frame(width:110)
                        Text("Buy " + amount(g.bill.purchases[keyPath:key])).frame(width:95)
                        Spacer()
                        Text("Extra")
                        Adjuster(value:amount((g.plan.extra ?? .empty)[keyPath:key]),label:label) { n in
                            store.edit {
                                var extra = $0.extra ?? .empty
                                extra[keyPath:key] = max(0,extra[keyPath:key] + Double(n))
                                $0.extra = extra
                            }
                        }.disabled(g.plan.edition == 3 && (g.market.tomorrow == nil || g.plan.cups == 0 ||
                            (i == 2 && g.plan.chill != true)) && (g.plan.extra ?? .empty)[keyPath:key] == 0)
                    }
                }
                Text("Flavoring " + dollars(g.bill.flavorCost) + " included   ·   Total supplies " + dollars(g.bill.spend) + "   ·   Left " + dollars(g.left))
                Button("Clear extras") { store.edit { $0.extra = .empty } }.buttonStyle(Press())
            } else if kind == "Ledger", let g = store.game {
                ScrollView {
                    ForEach(g.ledger,id:\.day) { r in
                        HStack {
                            Text("Day \(r.day)  \(r.weather)").frame(width:135,alignment:.leading)
                            Text(r.flavor.capitalized).frame(width:100,alignment:.leading)
                            Text(dollars(r.price))
                            Text("\(r.sold)/\(r.cups) sold").frame(width:108)
                            Spacer()
                            Text(delta(r.change)).frame(width:93)
                            Text(dollars(r.cash)).bold()
                        }.padding(.vertical,5)
                    }
                }.frame(height:285)
                Button("Export run data…") { store.exportLedger() }.buttonStyle(Press())
            } else {
                let scores = (store.snapshot?.records ?? []).filter { $0.config.matches(store.setup) }
                Text("Market #\(store.setup.seed)   ·   \(store.setup.days) days   ·   Same rivals and visitors")
                if scores.isEmpty { Text("No finished runs with these settings yet.") }
                ScrollView {
                    ForEach(scores.indices,id:\.self) { i in
                        let s = scores[i]
                        HStack {
                            Text(store.catalog.variants[s.config.variant]!.name).frame(width:110,alignment:.leading)
                            Text("\(s.sales) sold")
                            Spacer()
                            Text(s.picks.map{store.catalog.perks[$0]?.name ?? $0}.joined(separator:", ")).font(face(12))
                            Text(dollars(s.cash)).bold().frame(width:83)
                            if let m = s.margin { Text("Lead " + delta(m)).frame(width:124) }
                        }.padding(.bottom,6)
                    }
                }.frame(height:230)
            }
            HStack { Spacer(); Button("Done",action:dismiss).buttonStyle(Press(primary:true)).keyboardShortcut(.defaultAction) }
        }.font(face(14)).monospacedDigit().foregroundStyle(Color.pine).padding(26).frame(width:720).background(Color.cream)
    }
}
