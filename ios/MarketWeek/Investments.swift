import SwiftUI

func earningsColor(_ value: Double) -> Color {
    value < -0.004 ? Color(rgb:0xb02b43) : value > 0.004 ? Color(rgb:0x007443) : .darkPine
}

struct Investments: View {
    @ObservedObject var store: Store
    let g: Game
    @Environment(\.phoneLandscape) private var wide
    @State private var scouting: Int?
    @State private var expanded = true

    var body: some View {
        VStack(alignment:.leading,spacing:10) {
            if g.config.variant != "classic" {
                DisclosureGroup(isExpanded:$expanded) {
                    VStack(alignment:.leading,spacing:12) {
                        Text("Choose one today. Keep it all run. Change your mind until the day opens.")
                            .font(face(14,.medium))
                        ForEach(g.board.gear,id:\.key) { item in
                            let selected = g.plan.equipment == item.key
                            // Dropping an appliance also drops its power tonight.
                            let refund = g.plan.equipment == "cooler" && g.plan.chill == true ? g.board.power :
                                g.board.levers?.cold.first { $0.key == g.plan.equipment && g.plan.running.contains($0.key) }?.power ?? 0
                            let budget = g.available + (g.board.gear.first { $0.key == g.plan.equipment }?.price ?? 0) + refund
                            let lastNight = ["cooler","fridge","chest","jars"].contains(item.key) && g.market.tomorrow == nil
                            VStack(alignment:.leading,spacing:4) {
                                HStack {
                                    Text(item.name).font(face(17,.heavy))
                                    Spacer()
                                    Button(item.owned ? "Owned" : selected ? "Remove" : lastNight ? "Last day" : "Buy " + dollars(item.price)) {
                                        store.edit { $0.equip(selected ? nil : item.key) }
                                    }.buttonStyle(Press(active:selected))
                                        .disabled(item.owned || (!selected && (budget < item.price || lastNight)))
                                        .accessibilityLabel((selected ? "Remove " : item.owned ? "Owned " : "Buy ") + item.name)
                                        .accessibilityValue(lastNight && !item.owned ? "Last day" : dollars(item.price))
                                }
                                Text(item.description).font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
                            }
                        }
                    }.padding(.top,6)
                } label: {
                    Label("Equipment shop",systemImage:"wrench.and.screwdriver.fill").font(face(18,.heavy))
                        .frame(minHeight:40)
                }
                if let item = g.board.gear.first(where: { $0.key == g.plan.equipment }) {
                    Text(item.name + " · " + dollars(item.price) + " in order")
                }
                ColdStorage(store:store,g:g)
            }
            if g.stands.count > 1 {
                if g.board.intel.isEmpty {
                    Text("Scout a stand · " + dollars(g.board.scoutPrice)).font(face(17,.heavy))
                    Text(g.board.scouting.hint + (store.online == nil ? " One report per day." : ""))
                        .font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
                    HStack {
                        ForEach(1..<g.stands.count,id:\.self) { i in
                            Button(g.stands[i].name) { scouting = i }
                                .buttonStyle(Press()).disabled(!g.board.scouting.open || g.available < g.board.scoutPrice || store.online?.connected == false)
                        }
                    }
                } else {
                    Label(g.board.intel,systemImage:"binoculars.fill")
                }
            }
        }.phonePaper(wide:wide)
        .alert("Scout this stand?",isPresented:Binding(get:{ scouting != nil },set:{ if !$0 { scouting = nil } }),presenting:scouting) { seat in
            Button("Scout " + g.stands[seat].name) { store.scout(seat) }
            Button("Cancel",role:.cancel) {}
        } message: { _ in
            Text(dollars(g.board.scoutPrice) + " will be reserved to see " + g.board.scouting.subject + ". You can’t undo it after seeing the result.")
        }
    }
}

struct ColdStorage: View {
    @ObservedObject var store: Store
    let g: Game
    var body: some View {
        if g.board.cooler, g.market.tomorrow != nil {
            let on = g.plan.chill == true
            Toggle("Refrigerate tonight · " + dollars(g.board.power),isOn:Binding(
                get:{ on },set:{ value in store.edit { $0.chill = value } }
            )).tint(.pine).font(face(16,.heavy)).disabled(!on && g.available < g.board.power)
            Text(g.board.protection)
                .font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
        }
        if let units = g.board.levers?.cold, !units.isEmpty {
            Text("Tonight").font(face(17,.heavy))
            // They keep different things, so each has its own switch. In
            // markets from builds 10 and 11 only one of them could run.
            if g.plan.edition == 5 {
                ForEach(units,id:\.key) { unit in
                    let on = g.plan.running.contains(unit.key)
                    Toggle(isOn:Binding(get:{ on },set:{ value in store.edit { $0.plug(unit.key,value) } })) {
                        VStack(alignment:.leading,spacing:2) {
                            Text(unit.name + " on · " + dollars(unit.power)).font(face(16,.heavy))
                            Text(unit.detail).font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
                        }
                    }.tint(.pine).disabled(!on && g.available < unit.power)
                }
            } else {
                let running = units.first { $0.key == g.plan.cold }?.power ?? 0
                ViewThatFits(in:.horizontal) {
                    HStack(spacing:6) { choices(units,running) }
                    VStack(spacing:6) { choices(units,running) }
                }
                ForEach(units,id:\.key) { unit in
                    (Text(unit.name + " ").fontWeight(.heavy) + Text(unit.detail)).font(face(14,.medium))
                        .fixedSize(horizontal:false,vertical:true)
                }
            }
        }
        if g.plan.modern, (g.plan.extra?.ice ?? 0) > 0, !g.plan.keepsIce {
            Text(g.board.levers == nil ? "Extra ice will melt. Switch on refrigeration or clear extras." : "Extra ice will melt. Only a freezer keeps it.")
                .font(face(14,.heavy)).foregroundStyle(Color.berry)
        }
        if let ants = g.board.levers?.sugar, ants.contains("chance") {
            Text(ants).font(face(14,.heavy)).foregroundStyle(Color.berry).fixedSize(horizontal:false,vertical:true)
        }
    }

    @ViewBuilder private func choices(_ units: [Board.Levers.Storage], _ running: Double) -> some View {
        option("Off",nil,true)
        ForEach(units,id:\.key) { unit in
            option(unit.name + " " + dollars(unit.power),unit.key,g.available + running >= unit.power)
        }
    }
    private func option(_ title: String, _ key: String?, _ affordable: Bool) -> some View {
        let on = g.plan.cold == key
        return Button { store.edit { $0.cold = key } } label: {
            Text(title).fixedSize().frame(maxWidth:.infinity)
        }.buttonStyle(Press(active:on,compact:true)).disabled(!on && !affordable)
            .accessibilityLabel("Overnight storage, " + title).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Paid today, for tomorrow's crowd.
struct Flyers: View {
    @ObservedObject var store: Store
    let g: Game
    var body: some View {
        if let flyer = g.board.levers?.flyer {
            Divider()
            Text("Flyers for tomorrow · " + dollars(flyer.price)).font(face(17,.heavy))
            HStack(spacing:6) {
                option("None",nil,true)
                ForEach(["classic","strawberry","mint"],id:\.self) { option($0.capitalized,$0,g.plan.flyer != nil || g.available >= flyer.price) }
            }
            Text("Brings extra people who prefer the drink you print. They try you first. If you’ve sold out, they leave an unhappy rating.")
                .font(face(14,.medium)).fixedSize(horizontal:false,vertical:true)
            LazyVGrid(columns:[GridItem(.flexible(),alignment:.leading),GridItem(.flexible(),alignment:.leading)],spacing:4) {
                ForEach(flyer.ranges,id:\.weather) { range in
                    HStack(spacing:4) {
                        Image(systemName:weatherSymbol(range.weather)).foregroundStyle(Color.pine).frame(width:20)
                        Text("\(weatherName(range.weather)) \(range.odds)%")
                        Spacer(minLength:2)
                        Text("\(range.low) to \(range.high)").font(face(14,.heavy))
                    }.lineLimit(1).minimumScaleFactor(0.75).accessibilityElement(children:.combine)
                }
            }.font(face(14,.medium))
        }
    }
    private func option(_ title: String, _ key: String?, _ affordable: Bool) -> some View {
        let on = g.plan.flyer == key
        return Button { store.edit { $0.flyer = key } } label: {
            Text(title).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth:.infinity)
        }.buttonStyle(Press(active:on,compact:true)).disabled(!on && !affordable)
            .accessibilityLabel(key == nil ? "No flyers" : "Print " + title + " flyers").accessibilityAddTraits(on ? .isSelected : [])
    }
}
