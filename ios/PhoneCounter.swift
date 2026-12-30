import SwiftUI

private let mixParts: [(name: String, key: WritableKeyPath<Ingredients,Double>, low: Double, step: Double)] = [
    ("Lemons",\.lemons,0.1,0.1),("Sugar",\.sugar,0.1,0.1),("Ice",\.ice,0,1)
]
private let upgradeSymbols = [
    "press":"drop.fill","freezer":"snowflake","tour":"bicycle","special":"star.fill",
    "value":"tag.fill","reserve":"seal.fill","loyalty":"heart.fill","local":"house.fill"
]

struct PhoneCounter: View {
    @ObservedObject var store: Store
    let g: Game
    let menu: () -> Void
    let shop: () -> Void
    @Environment(\.phoneLandscape) private var wide
    @State private var reconsider = false
    @State private var investments = false
    @State private var explained: String?

    private var choosing: Bool { !g.offers.isEmpty && (!g.decided || reconsider) }
    private var spend: Double { g.board.cost + g.bill.spend + (g.pick == nil ? 0 : g.fee) }

    var body: some View {
        ScrollViewReader { page in
            Group {
                if wide {
                    HStack(alignment:.top,spacing:0) {
                        ScrollView {
                            market.padding(.vertical,10).id("morning")
                        }
                        ScrollView {
                            VStack(spacing:10) {
                                setup
                                mix
                            }.padding(.vertical,10)
                        }
                    }
                } else {
                    ScrollView {
                        VStack(spacing:12) {
                            ParkView(game:g).frame(height:124).clipped().accessibilityHidden(true)
                            market
                            mix
                            setup
                        }.padding(.bottom,16)
                    }.phoneClock()
                }
            }
            .safeAreaInset(edge:.bottom,spacing:0) {
                checkout { withAnimation { page.scrollTo("upgrade",anchor:.top) } }
            }
            .onChange(of:choosing) { _, picking in
                if wide {
                    withAnimation { page.scrollTo(picking ? "upgrade" : "morning",anchor:.top) }
                }
            }
        }
        .font(face(15,.semibold)).monospacedDigit()
        .foregroundStyle(Color.darkPine).tint(Color.pine)
        .frame(maxWidth:.infinity,maxHeight:.infinity)
        .background(Color.pine)
        .sheet(isPresented:$investments) {
            PhonePanel(store:store,item:.investments).preferredColorScheme(.light)
        }
    }

    private var market: some View {
        VStack(spacing:wide ? 10 : 12) {
            forecast
            if let news = g.bulletin {
                PhoneNews(news:news).foregroundStyle(.white)
                    .background(Color.darkPine,in:RoundedRectangle(cornerRadius:16))
                    .padding(.horizontal,wide ? 7 : 12)
            }
            if g.plan.modern {
                VStack(alignment:.leading,spacing:5) {
                    if let tomorrow = g.market.tomorrow {
                        MarketOutlook(report:tomorrow,loss:g.board.spoilage,usual:(g.config.rules ?? 0) >= 6)
                    } else if g.stands.count > 1 && store.online == nil {
                        Text("Last day. Rivals may try a small premium batch or a volume sale.")
                    }
                    if !g.board.news.isEmpty {
                        Label(g.board.news,systemImage:"megaphone.fill").fixedSize(horizontal:false,vertical:true)
                    }
                    if let guests = g.board.levers?.guests, !guests.isEmpty {
                        Label(guests,systemImage:"doc.text.fill").foregroundStyle(Color.lemon).fixedSize(horizontal:false,vertical:true)
                    }
                    if !g.board.intel.isEmpty {
                        Label(g.board.intel,systemImage:"binoculars.fill").fixedSize(horizontal:false,vertical:true)
                    }
                }.foregroundStyle(.white).font(face(14,.bold)).frame(maxWidth:.infinity,alignment:.leading)
                    .padding(.horizontal,wide ? 16 : 24)
            }
            if choosing {
                offers.id("upgrade")
            }
            if wide { flavors }
            if !choosing && (!g.perks.isEmpty || !g.offers.isEmpty) {
                owned
            }
            if !wide { flavors }

        }
    }

    private var forecast: some View {
        HStack(spacing:8) {
            MarketMenuButton(show:menu)
            details
        }.padding(.horizontal,wide ? 14 : 20)
    }

    private var details: some View {
        VStack(alignment:.leading,spacing:4) {
            HStack(alignment:.firstTextBaseline) {
                Text("Day \(g.market.day) of \(g.config.days)").font(face(24,.heavy))
                Spacer()
                Text(dollars(g.stands[0].cash)).font(face(24,.heavy)).accessibilityLabel("Cash " + dollars(g.stands[0].cash))
            }.foregroundStyle(Color.lemon)
            Text(g.board.reputation).font(face(14,.heavy)).foregroundStyle(Color.mintWash)
            if g.bulletin == nil && !g.market.headline.isEmpty { Text(g.market.headline).font(face(17,.heavy)) }
            HStack {
                Label("\(g.weathertype) · " + (g.bulletin == nil ? "\(g.market.visitors) visitors" : "usually \(g.market.visitors)"),systemImage:weatherSymbol(g.market.weather))
                    .symbolRenderingMode(.multicolor)
                Spacer()
                if g.config.variant != "classic" || g.stands.count > 1 {
                    Button(g.config.variant == "classic" ? "Scout" : "Gear & scouting") { investments = true }
                        .buttonStyle(Press(compact:true))
                }
            }
            if !g.plan.modern && !g.board.intel.isEmpty { Text(g.board.intel).lineLimit(3) }
            if let item = g.board.gear.first(where: { $0.key == g.plan.equipment }) {
                Text(item.name + " · " + dollars(item.price) + " in order")
            }
        }
        .foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
    }

    private var offers: some View {
        VStack(alignment:.leading,spacing:10) {
            HStack {
                VStack(alignment:.leading,spacing:2) {
                    Text("Pick an upgrade").font(face(20,.heavy))
                    Text((g.fee > 0 ? dollars(g.fee) : "Free") + ", lasts the whole run").font(face(14,.semibold))
                }
                Spacer()
                Button("Pass") { settle(nil) }.buttonStyle(Press()).accessibilityLabel("Pass on upgrades today")
            }
            ForEach(g.offers,id:\.self) { key in
                if let perk = store.catalog.perks[key] {
                    Button { settle(key) } label: {
                        HStack(spacing:12) {
                            Image(systemName:upgradeSymbols[key] ?? "star.fill").font(face(20)).frame(width:28)
                            VStack(alignment:.leading,spacing:3) {
                                Text(perk.name).font(face(17,.heavy))
                                ForEach(g.board.combos.filter { ($0.a == key && g.perks.contains($0.b) && g.pick != $0.b) || ($0.b == key && g.perks.contains($0.a) && g.pick != $0.a) },id:\.name) { combo in
                                    Text(combo.name + " · " + combo.detail).font(face(13,.heavy))
                                }
                                Text(perk.description).font(face(14,.semibold)).fixedSize(horizontal:false,vertical:true)
                            }.multilineTextAlignment(.leading)
                            Spacer(minLength:0)
                            if g.pick == key { Image(systemName:"checkmark.circle.fill") }
                        }
                    }
                    .buttonStyle(Choice(selected:g.pick == key))
                    .fixedSize(horizontal:false,vertical:true)
                    .disabled(g.stands[0].cash - g.board.cost < g.fee || g.plan.equipment == key)
                    .accessibilityAddTraits(g.pick == key ? .isSelected : [])
                }
            }
            if g.stands[0].cash - g.board.cost < g.fee {
                Text("Not enough cash for a pick today. Pass to keep going.").foregroundStyle(Color.berry)
            }
        }.phonePaper(wide:wide)
    }

    private func settle(_ key: String?) {
        store.choose(key)
        reconsider = false
        explained = nil
    }

    private var changePick: some View {
        Button("Change pick") { reconsider = true }.buttonStyle(Press())
            .accessibilityHint("Choose a different upgrade or pass")
    }

    private var owned: some View {
        VStack(alignment:.leading,spacing:8) {
            if !wide {
                HStack {
                    Text("Your upgrades").font(face(18,.heavy))
                    Spacer()
                    if !g.offers.isEmpty { changePick }
                }
            }
            if !g.perks.isEmpty {
                ScrollView(.horizontal,showsIndicators:false) {
                    HStack(spacing:8) {
                        if wide { Text("Upgrades").font(face(16,.heavy)) }
                        ForEach(g.perks,id:\.self) { key in
                            let used = g.bill.active.contains(key)
                            Button { explained = explained == key ? nil : key } label: {
                                HStack(spacing:6) {
                                    Image(systemName:upgradeSymbols[key] ?? "star.fill")
                                    Text(store.catalog.perks[key]?.name ?? key)
                                    if used { Image(systemName:"checkmark") }
                                }
                            }
                            .buttonStyle(Press(active:explained == key))
                            .accessibilityValue(used ? "Working with this batch" : "Not working with this batch")
                            .accessibilityHint("Shows what it does")
                        }
                    }.padding(.bottom,4)
                }
            }
            if let explained, let perk = store.catalog.perks[explained], g.perks.contains(explained) {
                Text(perk.description).fixedSize(horizontal:false,vertical:true)
            }
            if !g.offers.isEmpty && g.pick == nil { Text("You passed on today’s pick.") }
            ForEach(g.board.combos.filter { g.perks.contains($0.a) && g.perks.contains($0.b) },id:\.name) { combo in
                Text((combo.active ? "Ready · " : "Idle · ") + combo.name).font(face(15,.heavy))
                Text(combo.detail)
            }
            if g.saved > 0 { Text("Saving " + dollars(g.saved) + " on supplies").font(face(15,.heavy)) }
        }.phonePaper(wide:wide)
    }

    private var flavors: some View {
        VStack(alignment:.leading,spacing:wide ? 6 : 10) {
            HStack {
                Text(g.plan.second == nil ? "Today’s lemonade" : "Lead pitcher").font(face(20,.heavy)).lineLimit(1).minimumScaleFactor(0.75)
                if wide && !choosing && !g.offers.isEmpty {
                    Spacer(minLength:0)
                    changePick.fixedSize()
                }
            }
            HStack(spacing:wide ? 6 : 8) {
                ForEach(["classic","strawberry","mint"],id:\.self) { f in
                    let chosen = f == g.plan.flavor
                    let cost = g.costs[f] ?? 0
                    Button {
                        store.edit { $0.lead(with:f) }
                        store.audio.effect("select")
                    } label: {
                        VStack(alignment:.leading,spacing:wide ? 2 : 4) {
                            HStack {
                                pitcherArt(f).resizable().scaledToFit().frame(height:30)
                                Spacer(minLength:0)
                                if chosen { Image(systemName:"checkmark.circle.fill") }
                            }
                            Text(f.capitalized).font(face(wide ? 15 : 16,.heavy)).minimumScaleFactor(wide ? 0.65 : 0.75)
                            Text("\(g.market.demand[f] ?? 0)% fans")
                            Text(f == "classic" ? "Base" : "+" + dollars(cost))
                            if let wear = g.board.wear[f], wear > 0 {
                                Text("Fatigue −\(wear)¢").font(face(13,.heavy)).foregroundStyle(Color.berry)
                            }
                        }.font(face(14,.semibold)).lineLimit(1).minimumScaleFactor(0.75)
                    }
                    .buttonStyle(Choice(selected:chosen))
                    .accessibilityLabel("\(f.capitalized), \(g.market.demand[f] ?? 0) percent fans, " + (f == "classic" ? "base cost" : dollars(cost) + " extra per cup"))
                    .accessibilityValue(g.board.wear[f,default:0] > 0 ? "Fatigue, minus \(g.board.wear[f,default:0]) cents" : "")
                    .accessibilityAddTraits(chosen ? [.isButton,.isSelected] : .isButton)
                }
            }.fixedSize(horizontal:false,vertical:true)
            Text(flavorTip).font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
            if g.board.pitcher { SplitPitcher(store:store,g:g) }
        }.phonePaper(wide:wide)
    }

    private var flavorTip: String {
        if g.plan.modern && g.market.day > 1 {
            return g.bill.active.contains("special") ? "House special protects yesterday’s lead flavor." :
                "After two days of the same drink, budgets fall. Rest it for a day to reset."
        }
        return "Fans pay more for their favorite. Flavoring expires at close."
    }

    private var mix: some View {
        VStack(alignment:.leading,spacing:8) {
            HStack {
                Text("Mix per cup").font(face(20,.heavy))
                Spacer()
                if !g.board.recipes.isEmpty {
                    Menu("Past mixes") {
                        ForEach(g.board.recipes,id:\.day) { old in
                            Button(old.label) { store.edit { $0.recipe = old.recipe } }
                        }
                    }.buttonStyle(Press())
                }
            }
            // The usual advice is for the usual crowd.
            if g.bulletin == nil { Text(g.hint).fixedSize(horizontal:false,vertical:true) }
            if !g.board.taste.isEmpty || !g.board.recipes.isEmpty {
                Text("Lemons / sugar / ice" + (g.bulletin == nil ? " · " + g.weathertype.lowercased() + " days" : ""))
                if !g.board.taste.isEmpty { Text(g.board.taste).font(face(14,.heavy)) }
                if let last = g.board.recipes.first { Text(last.label).font(face(14,.medium)) }
            } else {
                Text("After today, reuse a mix that worked in this weather.").font(face(14,.medium))
            }
            ForEach(mixParts.indices,id:\.self) { i in
                let part = mixParts[i]
                let value = g.plan.recipe[keyPath:part.key]
                HStack(spacing:8) {
                    VStack(alignment:.leading,spacing:0) {
                        Text(part.name).font(face(14,.semibold))
                        Text(amount(value)).font(face(20,.heavy))
                    }.frame(width:58,alignment:.leading).accessibilityHidden(true)
                    nudge("minus","Less " + part.name.lowercased(),value <= part.low) { pour(part.key,by:-part.step,low:part.low) }
                    Slider(value:Binding(get:{ value },set:{ n in
                        store.edit { $0.recipe[keyPath:part.key] = tenth(n) }
                    }),in:part.low...5,step:part.step)
                    .accessibilityLabel(part.name + " per cup").accessibilityValue(amount(value))
                    nudge("plus","More " + part.name.lowercased(),value >= 5) { pour(part.key,by:part.step,low:part.low) }
                }.frame(minHeight:50)
            }
        }.phonePaper(wide:wide)
    }

    private func tenth(_ n: Double) -> Double { (n * 10).rounded() / 10 }

    private func pour(_ key: WritableKeyPath<Ingredients,Double>, by step: Double, low: Double) {
        store.edit { $0.recipe[keyPath:key] = min(5,max(low,tenth($0.recipe[keyPath:key] + step))) }
    }

    private func nudge(_ symbol: String, _ label: String, _ stopped: Bool, _ act: @escaping () -> Void) -> some View {
        Button(action:act) { Image(systemName:symbol).frame(width:20) }
            .buttonStyle(Press()).buttonRepeatBehavior(.enabled)
            .disabled(stopped).accessibilityLabel(label)
    }

    private var setup: some View {
        VStack(alignment:.leading,spacing:wide ? 6 : 12) {
            HStack {
                Text("Set up shop").font(face(20,.heavy))
                Spacer()
                Button("Stock up",action:shop).buttonStyle(Press())
            }
            Button(action:shop) {
                HStack(spacing:4) {
                    ForEach(g.board.supplies,id:\.key) { supply in
                        VStack(spacing:2) {
                            Text(supply.key.capitalized).font(face(13,.bold))
                            Text(dollars(supply.price)).font(face(19,.heavy))
                            Text(supply.band + supply.trend).font(face(12,.bold))
                                .lineLimit(1).minimumScaleFactor(0.76)
                        }.frame(maxWidth:.infinity).padding(.vertical,5)
                        .background(supply.band == "Low" ? Color.mintWash : Color.white,in:RoundedRectangle(cornerRadius:10))
                    }
                }
            }.buttonStyle(.plain)
            VStack(alignment:.leading,spacing:2) {
                Text("\(g.stands.count) stand\(g.stands.count == 1 ? "" : "s") sharing " + (g.bulletin == nil ? "\(g.market.visitors) visitors" : "the crowd, usually \(g.market.visitors)")).font(face(14,.semibold))
                Text(g.board.limit).font(face(14,.heavy))
                if !g.board.limitReason.isEmpty {
                    Text(g.board.limitReason).font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
                }
            }
            adjuster("Cups to stock",String(g.plan.cups),steps:[("−10",-10),("−1",-1),("+1",1),("+10",10)],unit:"cups",empty:g.plan.cups == 0) { n in
                store.edit { $0.resize(to:max(0,$0.cups + n)) }
            }
            adjuster("Price per cup",dollars(g.plan.price),steps:[("−25¢",-25),("−5¢",-5),("+5¢",5),("+25¢",25)],unit:"cents",empty:g.plan.price <= 0) { n in
                store.edit { $0.price = max(0,($0.price * 100 + Double(n)).rounded() / 100) }
            }
            if !wide { Text(unitCost).font(face(14,.semibold)) }
            if g.plan.modern {
                DisclosureGroup(g.board.reputation) {
                    Text("At 50 reputation, aim above 75% satisfaction to grow. More ratings carry more weight. Higher scores take better ratings to keep.")
                        .font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
                }.font(face(14,.heavy))
            }
            HStack(alignment:.firstTextBaseline,spacing:6) {
                if let n = g.board.breakEven {
                    Text(n == 0 ? "No spend to recover" : "Recover spend at \(n) \(n == 1 ? "sale" : "sales")")
                        .foregroundStyle(n > g.plan.cups ? Color.berry : Color.pine)
                } else { Text("Free cups won’t cover spend").foregroundStyle(Color.berry) }
                Spacer(minLength:0)
                Text(margin).foregroundStyle(earningsColor(g.plan.price - g.bill.unitCost))
                    .accessibilityLabel("Margin " + margin)
            }.font(face(15,.heavy)).lineLimit(1).minimumScaleFactor(0.76)
            if let batches = g.bill.batches, batches.count > 1 {
                ForEach(batches,id:\.flavor) { b in
                    LabeledContent("\(b.cups) \(b.flavor)",value:delta(g.plan.price - b.unitCost) + " per cup")
                        .font(face(14,.bold)).foregroundStyle(earningsColor(g.plan.price - b.unitCost))
                }
            }
            if !g.board.risk.isEmpty { Text(g.board.risk).font(face(14,.medium)) }
            ColdStorage(store:store,g:g)
            Flyers(store:store,g:g)
        }.phonePaper(wide:wide)
    }

    private var unitCost: String { "Costs " + dollars(g.bill.unitCost) + " a cup" }
    private var margin: String {
        g.plan.cups > 0 ? delta(g.plan.price - g.bill.unitCost) + (g.plan.second == nil ? " per cup" : " avg / cup") : "Closed"
    }

    @ViewBuilder private func adjuster(_ label: String, _ value: String, steps: [(String,Int)], unit: String, empty: Bool, _ commit: @escaping (Int) -> Void) -> some View {
        let buttons = HStack(spacing:wide ? 5 : 8) {
            ForEach(steps,id:\.1) { step in
                Button { commit(step.1) } label: {
                    Text(step.0).font(face(wide ? 14 : 16,.heavy)).lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
                }
                .disabled(step.1 < 0 && empty)
                .accessibilityLabel((step.1 < 0 ? "Decrease" : "Increase") + " by \(abs(step.1)) " +
                    (abs(step.1) == 1 ? String(unit.dropLast()) : unit))
                .accessibilityValue(value)
            }
        }.buttonStyle(Press(compact: wide)).buttonRepeatBehavior(.enabled)
        let stacked = VStack(spacing:wide ? 2 : 6) {
            HStack(alignment:.firstTextBaseline) {
                Text(label).font(face(16))
                Spacer()
                Text(value).font(face(wide ? 21 : 24,.heavy))
            }.accessibilityElement(children:.combine)
            buttons
        }
        if wide {
            ViewThatFits(in:.horizontal) {
                HStack(spacing:8) {
                    VStack(alignment:.leading,spacing:0) {
                        Text(label).font(face(14,.semibold))
                        Text(value).font(face(20,.heavy))
                    }.lineLimit(1).minimumScaleFactor(0.8).frame(width:84,alignment:.leading)
                        .accessibilityElement(children:.combine)
                    buttons.frame(minWidth:236)
                }
                stacked
            }
        } else { stacked }
    }

    private var notice: String? {
        if !g.bill.affordable && g.plan.cups == 0 { return "The extras cost more than you have. Clear some in the shopping list." }
        if !g.bill.affordable { return "This batch costs more than you have." }
        if g.plan.cups == 0 { return "No sales today. Gear, scouting and power still cost cash." }
        if g.plan.price < g.bill.unitCost { return "This price is below today’s cost per cup." }
        if g.market.day == g.config.days { return "Final day. Unsold stock has no cash value." }
        if g.bulletin == nil && g.plan.cups > g.market.visitors && (g.board.levers?.guests ?? "").isEmpty { return "More cups than visitors. Leftovers may spoil." }
        return nil
    }

    private func checkout(_ showOffers: @escaping () -> Void) -> some View {
        VStack(alignment:.leading,spacing:8) {
            if let notice, !wide {
                Text(notice).font(face(14,.semibold)).foregroundStyle(.white).fixedSize(horizontal:false,vertical:true)
            }
            HStack(spacing:12) {
                VStack(alignment:.leading,spacing:1) {
                    Text("Spend " + dollars(spend)).foregroundStyle(.white)
                    Text(g.left < 0 ? "Over by " + dollars(-g.left) : dollars(g.left) + " left")
                        .font(face(19,.heavy)).foregroundStyle(Color.lemon)
                }.lineLimit(1).minimumScaleFactor(0.75)
                Spacer(minLength:0)
                if wide {
                    VStack(alignment:.leading,spacing:1) {
                        Text(unitCost).foregroundStyle(.white)
                        Text(margin).font(face(19,.heavy)).foregroundStyle(g.plan.price < g.bill.unitCost ? Color(rgb:0xffa7ad) : Color(rgb:0x85efaa))
                    }.lineLimit(1).minimumScaleFactor(0.75)
                    Spacer(minLength:0)
                    if let notice {
                        Text(notice).font(face(14,.semibold)).foregroundStyle(.white)
                            .frame(maxWidth:230,alignment:.leading)
                            .fixedSize(horizontal:false,vertical:true)
                    }
                }
                Group {
                    if choosing {
                        PhoneAction(title:"Pick or pass",act:showOffers)
                    } else if !g.bill.affordable {
                        if g.plan.cups == 0 { PhoneAction(title:"Shopping list",act:shop) }
                        else { PhoneAction(title:"Fit budget") { store.send("fit"); store.audio.effect("select") } }
                    } else {
                        PhoneAction(title:store.online != nil ? "Lock in order" : g.plan.cups > 0 ? "Open stand" : "Stay closed") { store.open() }
                            .disabled(!g.canOpen || store.online?.connected == false)
                    }
                }
            }
        }.phoneCheckout(wide:wide)
    }
}

/// The anchored button that moves the day along.
struct PhoneAction: View {
    let title: String
    let act: () -> Void
    var body: some View {
        Button(action:act) { Text(title).lineLimit(1).frame(minWidth:128) }
            .buttonStyle(Press(primary:true)).fixedSize()
    }
}

extension View {
    func phonePaper(wide: Bool = false) -> some View {
        padding(wide ? 10 : 14).frame(maxWidth:.infinity,alignment:.leading)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:18))
            .padding(.horizontal,wide ? 7 : 12)
    }
    /// Keep the clock and battery readable while a page scrolls beneath them.
    func phoneClock() -> some View {
        overlay(alignment:.top) { Color.pine.ignoresSafeArea(edges:.top).frame(height:0).allowsHitTesting(false) }
    }
    func phoneCheckout(wide: Bool = false) -> some View {
        padding(.horizontal,wide ? 14 : 18).padding(.top,wide ? 6 : 10).padding(.bottom,wide ? 9 : 12)
            .frame(maxWidth:.infinity,alignment:.leading)
            .background(Color.darkPine)
    }
}
