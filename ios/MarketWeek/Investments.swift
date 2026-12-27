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
                        Text("Choose one today. Keep it all run. Change your mind until you open.")
                            .font(face(14,.medium))
                        ForEach(g.board.gear,id:\.key) { item in
                            let selected = g.plan.equipment == item.key
                            let budget = g.available + (g.board.gear.first { $0.key == g.plan.equipment }?.price ?? 0)
                            VStack(alignment:.leading,spacing:4) {
                                HStack {
                                    Text(item.name).font(face(17,.heavy))
                                    Spacer()
                                    Button(item.owned ? "Owned" : selected ? "Remove" : "Buy " + dollars(item.price)) {
                                        store.edit { $0.equipment = selected ? nil : item.key }
                                    }.buttonStyle(Press(active:selected))
                                        .disabled(item.owned || (!selected && budget < item.price))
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
            }
            if g.stands.count > 1 {
                if g.board.intel.isEmpty {
                    Text("Scout a stand · " + dollars(g.board.scoutPrice)).font(face(17,.heavy))
                    Text("Learn today’s flavor and yesterday’s recipe. One report per day.")
                        .font(face(14,.medium))
                    HStack {
                        ForEach(1..<g.stands.count,id:\.self) { i in
                            Button(g.stands[i].name) { scouting = i }
                                .buttonStyle(Press()).disabled(g.available < g.board.scoutPrice)
                        }
                    }
                } else {
                    Label(g.board.intel,systemImage:"binoculars.fill")
                    Text("Mix order · lemons / sugar / ice").font(face(13,.medium))
                }
            }
        }.phonePaper(wide:wide)
        .alert("Scout this stand?",isPresented:Binding(get:{ scouting != nil },set:{ if !$0 { scouting = nil } }),presenting:scouting) { seat in
            Button("Scout " + g.stands[seat].name) { store.edit { $0.scout = seat } }
            Button("Cancel",role:.cancel) {}
        } message: { _ in
            Text(dollars(g.board.scoutPrice) + " will be reserved for this report. You can’t undo it after seeing the result.")
        }
    }
}
