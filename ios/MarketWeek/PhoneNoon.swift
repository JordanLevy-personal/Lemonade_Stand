import SwiftUI

/// The batch being chosen. The service keeps it, so turning the phone doesn't
/// lose it.
struct NoonDraft {
    var flavor: String?
    var cups = 0
}

/// The one time a day you can make more. Nothing here hints at what anybody
/// would have paid.
struct PhoneNoon<Pricing: View>: View {
    @ObservedObject var store: Store
    let noon: NoonView
    @Binding var draft: NoonDraft
    /// The same price control as on the street, given whether there is
    /// anything to sell.
    let pricing: (Bool) -> Pricing
    @Environment(\.phoneLandscape) private var wide

    private var batch: NoonView.Batch? {
        noon.more.first { $0.flavor == draft.flavor } ?? noon.more.first { !$0.costs.isEmpty } ?? noon.more.first
    }
    private var costs: [Double] { batch?.costs ?? [] }
    private var cups: Int { min(draft.cups,costs.count) }

    var body: some View {
        VStack(spacing:wide ? 5 : 10) {
            // Large text can outgrow a small phone. The street keeps its
            // place and the sheet scrolls instead.
            ViewThatFits(in:.vertical) {
                sheet
                ScrollView { sheet }
            }.frame(maxHeight:wide ? .infinity : nil,alignment:.top)
            actions
        }
    }

    private var sheet: some View {
        VStack(alignment:.leading,spacing:wide ? 5 : 8) {
            // Turned sideways, the news moves up beside the menu.
            if !wide, !noon.news.isEmpty { Label(noon.news,systemImage:"bus.fill").font(face(15,.heavy)) }
            VStack(alignment:.leading,spacing:wide ? 0 : 2) {
                Text("This morning").font(face(wide ? 14 : 15,.heavy))
                ForEach(noon.passed,id:\.self) { Text($0).fixedSize(horizontal:false,vertical:true) }
            }.font(face(wide ? 13 : 14,.semibold)).padding(.horizontal,wide ? 8 : 12).padding(.vertical,wide ? 4 : 8)
                .frame(maxWidth:.infinity,alignment:.leading)
                .background(Color.lemon.opacity(0.3),in:RoundedRectangle(cornerRadius:12))
            pricing(cups > 0 || noon.more.contains { $0.left > 0 })
            stocking
        }.padding(wide ? 6 : 10)
            .frame(maxWidth:.infinity,alignment:.leading)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:16))
            .foregroundStyle(Color.darkPine)
    }

    private var stocking: some View {
        PhoneControl(name:"Make more") {
            PhoneStepper(label:"extra cups",value:"\(cups)",down:cups > 0,up:cups < costs.count,width:wide ? 56 : 64) {
                draft.cups = max(0,min(costs.count,cups + $0))
            }
        } extra: {
            if noon.more.count > 1 {
                HStack(spacing:6) {
                    ForEach(noon.more,id:\.flavor) { drink in
                        let on = drink.flavor == batch?.flavor
                        Button { draft.flavor = drink.flavor } label: {
                            Text(drink.flavor.capitalized).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth:.infinity)
                        }.buttonStyle(Press(active:on,compact:true)).disabled(drink.costs.isEmpty)
                            .accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            }
            Text(hint).fixedSize(horizontal:false,vertical:true)
        }
    }
    private var hint: String {
        if noon.more.allSatisfy(\.costs.isEmpty) { return "You don’t have the cash to make more." }
        let left = batch?.left ?? 0
        return (left > 0 ? counted(left,"cup") + " left. " : "Sold out. ") + "Supplies cost 25% extra now."
    }

    private var actions: some View {
        HStack(spacing:14) {
            VStack(alignment:.leading,spacing:0) {
                Text("Cash").font(face(13,.semibold)).foregroundStyle(.white)
                Text(dollars(noon.cash)).font(face(18,.heavy)).foregroundStyle(Color.lemon)
            }.lineLimit(1).fixedSize().accessibilityElement(children:.combine)
            Button { store.carryOn(making:cups,of:batch?.flavor ?? "") } label: {
                Text(cups > 0 ? "Make \(cups) for " + dollars(costs[cups-1]) : "Carry on")
                    .lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
            }.buttonStyle(Press(primary:true))
        }
    }
}
