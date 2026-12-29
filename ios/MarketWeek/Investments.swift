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
                            let refund = g.plan.equipment == "cooler" && g.plan.chill == true ? g.board.power : 0
                            let budget = g.available + (g.board.gear.first { $0.key == g.plan.equipment }?.price ?? 0) + refund
                            let lastNight = item.key == "cooler" && g.market.tomorrow == nil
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
        if g.plan.edition == 3, (g.plan.extra?.ice ?? 0) > 0, g.plan.chill != true {
            Text("Extra ice will melt. Switch on refrigeration or clear extras.")
                .font(face(14,.heavy)).foregroundStyle(Color.berry)
        }
    }
}
