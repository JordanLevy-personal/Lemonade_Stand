import SwiftUI

/// Choices in progress. The service keeps them, so turning the phone doesn't
/// lose the price somebody was setting.
struct NoonDraft {
    var price: Double?
    var flavor: String?
    var cups = 0
}

/// The one time a day you can make more. Holding is always a single tap, and
/// nothing here hints at what anybody would have paid.
struct PhoneNoon: View {
    @ObservedObject var store: Store
    let noon: NoonView
    /// Markets from builds 10 and 11 take a new price or extra cups, not both.
    let either: Bool
    @Binding var draft: NoonDraft
    @Environment(\.phoneLandscape) private var wide

    private var price: Double { draft.price ?? noon.price }
    private var flavor: String {
        draft.flavor ?? noon.more.first { !$0.costs.isEmpty }?.flavor ?? noon.more.first?.flavor ?? "classic"
    }
    private var costs: [Double] { noon.more.first { $0.flavor == flavor }?.costs ?? [] }
    private var batch: Int { min(draft.cups,costs.count) }
    private var broke: Bool { noon.more.allSatisfy(\.costs.isEmpty) }
    private var plans: [String] {
        [abs(price - noon.price) > 0.001 ? "Charge " + dollars(price) : nil,
         batch > 0 ? "Make \(batch) for " + dollars(costs[batch-1]) : nil].compactMap { $0 }
    }

    var body: some View {
        VStack(spacing:wide ? 5 : 10) {
            // Large text can outgrow a small phone. The street keeps its
            // place and the sheet scrolls instead.
            ViewThatFits(in:.vertical) {
                sheet
                ScrollView { sheet }
            }
            if wide { Spacer(minLength:0) }
            actions
        }
    }

    private var sheet: some View {
        VStack(alignment:.leading,spacing:wide ? 4 : 8) {
            // Turned sideways, the count and the news move up beside the menu.
            if !wide {
                Text(people(noon.waiting) + " still to come").font(face(17,.heavy))
                if !noon.news.isEmpty { Label(noon.news,systemImage:"bus.fill").font(face(15,.heavy)) }
            }
            table
            if !noon.passed.isEmpty {
                VStack(alignment:.leading,spacing:wide ? 0 : 2) {
                    ForEach(noon.passed,id:\.self) { Text($0).fixedSize(horizontal:false,vertical:true) }
                }.font(face(wide ? 13 : 14,.semibold)).padding(.horizontal,10).padding(.vertical,wide ? 3 : 7)
                    .frame(maxWidth:.infinity,alignment:.leading)
                    .background(Color.lemon.opacity(0.3),in:RoundedRectangle(cornerRadius:10))
            }
            if wide {
                HStack(alignment:.top,spacing:6) { stocking; pricing }.fixedSize(horizontal:false,vertical:true)
            } else {
                stocking
                pricing
            }
        }.padding(.horizontal,wide ? 9 : 14).padding(.vertical,wide ? 6 : 12)
            .frame(maxWidth:.infinity,alignment:.leading)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:16))
            .foregroundStyle(Color.darkPine)
    }

    private var table: some View {
        Grid(alignment:.leading,horizontalSpacing:wide ? 8 : 14,verticalSpacing:wide ? 1 : 5) {
            GridRow {
                Text("Stand").fixedSize()
                Text("Price").fixedSize().gridColumnAlignment(.trailing)
                Text("Sold").fixedSize().gridColumnAlignment(.trailing)
                Text("Left").frame(maxWidth:.infinity,alignment:.leading)
            }.font(face(13,.bold)).foregroundStyle(Color.pine).accessibilityHidden(true)
            ForEach(noon.stands,id:\.name) { stand in
                Divider().gridCellUnsizedAxes(.horizontal)
                GridRow {
                    Text(stand.name).font(face(15,.heavy)).frame(maxWidth:86,alignment:.leading).fixedSize()
                    Text(stand.cups == 0 ? "Closed" : dollars(stand.price)).fixedSize()
                    Text(stand.cups == 0 ? "" : "\(stand.sold)").fixedSize()
                    let side = wide ? AnyLayout(HStackLayout(spacing:9)) : AnyLayout(VStackLayout(alignment:.leading,spacing:1))
                    side {
                        ForEach(stand.drinks,id:\.flavor) { drink in
                            HStack(spacing:5) {
                                Circle().fill(drinkColor(drink.flavor)).frame(width:9,height:9)
                                Text(drink.left == 0 ? drink.flavor.capitalized + " gone" : "\(drink.left) " + drink.flavor.capitalized)
                                    .foregroundStyle(drink.left == 0 ? Color.berry : .darkPine)
                            }
                        }
                    }.frame(maxWidth:.infinity,alignment:.leading)
                }
                .accessibilityElement(children:.ignore)
                .accessibilityLabel(stand.name + (stand.cups == 0 ? ", closed" : ", \(dollars(stand.price)), \(stand.sold) sold, " +
                    stand.drinks.map { "\($0.left) \($0.flavor) left" }.joined(separator:", ")))
            }
        }.font(face(14,.semibold)).lineLimit(1).minimumScaleFactor(0.75)
    }

    private var stocking: some View {
        control("Make more",broke ? "You don’t have the cash to make more." : wide ? nil : "Your pantry first. Shopping now costs 25% extra.") {
            PhoneStepper(label:"extra cups",value:"\(batch)",down:batch > 0,up:batch < costs.count,width:wide ? 38 : 64) {
                draft.cups = max(0,min(costs.count,batch + $0))
                if either && draft.cups > 0 { draft.price = nil }
            }
        } extra: {
            if noon.more.count > 1 {
                HStack(spacing:6) {
                    ForEach(noon.more,id:\.flavor) { drink in
                        Button { draft.flavor = drink.flavor } label: {
                            Text(drink.flavor.capitalized).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth:.infinity)
                        }.buttonStyle(Press(active:flavor == drink.flavor,compact:true)).disabled(drink.costs.isEmpty)
                            .accessibilityAddTraits(flavor == drink.flavor ? .isSelected : [])
                    }
                }
            }
        }
    }

    private var pricing: some View {
        let hint = noon.ceiling.map { "Happy hour already discounted your sugar, so stay at \(dollars($0)) or less." } ??
            (either ? "Change the price or make more, not both." : wide ? nil : "You can change it again all afternoon.")
        return control("Price",hint) {
            PhoneStepper(label:"afternoon price",value:dollars(price),down:price > 0.001,
                         up:price < (noon.ceiling ?? .infinity) - 0.001,width:wide ? 52 : 64) {
                draft.price = stepped(price,$0,ceiling:noon.ceiling)
                if either { draft.cups = 0 }
            }
        } extra: { EmptyView() }
    }

    private func control<Buttons: View, Extra: View>(_ title: String, _ hint: String?, @ViewBuilder buttons: () -> Buttons,
                                                     @ViewBuilder extra: () -> Extra) -> some View {
        let name = Text(title).font(face(wide ? 14 : 17,.heavy)).lineLimit(1).minimumScaleFactor(0.75)
        return VStack(alignment:.leading,spacing:wide ? 2 : 4) {
            if wide {
                name
                buttons().frame(maxWidth:.infinity)
            } else {
                HStack(spacing:4) { name; Spacer(minLength:0); buttons() }
            }
            extra()
            if let hint { Text(hint).font(face(wide ? 12 : 13,.semibold)).fixedSize(horizontal:false,vertical:true) }
        }.padding(.horizontal,wide ? 6 : 12).padding(.vertical,wide ? 4 : 8)
            .frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.topLeading)
            .background(Color.seaWash,in:RoundedRectangle(cornerRadius:12))
            .fixedSize(horizontal:false,vertical:!wide)
    }

    private var actions: some View {
        HStack(spacing:8) {
            VStack(alignment:.leading,spacing:0) {
                Text("Cash").font(face(13,.semibold)).foregroundStyle(.white)
                Text(dollars(noon.cash)).font(face(18,.heavy)).foregroundStyle(Color.lemon)
            }.lineLimit(1).fixedSize().accessibilityElement(children:.combine)
            Button { store.answer(price:noon.price) } label: {
                Text("Hold at " + dollars(noon.price)).multilineTextAlignment(.center)
                    .lineLimit(plans.isEmpty ? 1 : 2).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
            }.buttonStyle(Press(primary:plans.isEmpty,compact:true)).frame(maxWidth:plans.isEmpty ? .infinity : 84)
            if !plans.isEmpty {
                Button { store.answer(price:price,flavor:flavor,cups:batch) } label: {
                    Text(plans.joined(separator:"\n")).font(face(plans.count > 1 ? 15 : 18,.heavy)).multilineTextAlignment(.center)
                        .lineLimit(plans.count).minimumScaleFactor(0.7).frame(maxWidth:.infinity)
                        .accessibilityLabel(plans.joined(separator:" and "))
                }.buttonStyle(Press(primary:true,compact:true))
            }
        }
    }
}
