import SwiftUI

/// A call in progress. The service keeps it, so turning the phone doesn't
/// lose the price somebody was setting.
struct NoonDraft {
    enum Mode { case price, more }
    var mode: Mode?
    var price: Double
    var flavor: String
    var cups = 1
    init(_ noon: NoonView?) {
        price = noon?.price ?? 0
        flavor = noon?.more.first { !$0.costs.isEmpty }?.flavor ?? noon?.more.first?.flavor ?? "classic"
    }
}

/// The one call of the day. Holding is always a single tap, and nothing here
/// hints at what anybody would have paid.
struct PhoneNoon: View {
    @ObservedObject var store: Store
    let noon: NoonView
    @Binding var draft: NoonDraft
    @Environment(\.phoneLandscape) private var wide

    private var mode: NoonDraft.Mode? { draft.mode }
    private var price: Double { draft.price }
    private var flavor: String { draft.flavor }
    private var costs: [Double] { noon.more.first { $0.flavor == flavor }?.costs ?? [] }
    private var batch: Int { min(draft.cups,costs.count) }
    private var cheapest: Double? { noon.more.compactMap(\.costs.first).min() }

    var body: some View {
        VStack(spacing:wide ? 5 : 10) {
            if wide {
                ScrollViewReader { page in
                    ScrollView { sheet }.scrollBounceBehavior(.basedOnSize)
                        .onChange(of:mode) { _,open in
                            if open != nil { withAnimation { page.scrollTo("controls",anchor:.bottom) } }
                        }
                        .onAppear { if mode != nil { page.scrollTo("controls",anchor:.bottom) } }
                }
            } else {
                // Large text can outgrow a small phone. The street keeps its
                // place and the sheet scrolls instead.
                ViewThatFits(in:.vertical) {
                    sheet
                    ScrollView { sheet }
                }
            }
            actions
        }
    }

    private var sheet: some View {
        VStack(alignment:.leading,spacing:wide ? 5 : 9) {
            Text("\(noon.waiting) people still to come").font(face(wide ? 15 : 17,.heavy))
            table
            if !noon.passed.isEmpty {
                VStack(alignment:.leading,spacing:2) {
                    ForEach(noon.passed,id:\.self) { Text($0).fixedSize(horizontal:false,vertical:true) }
                }.font(face(14,.semibold)).padding(.horizontal,10).padding(.vertical,wide ? 4 : 7)
                    .frame(maxWidth:.infinity,alignment:.leading)
                    .background(Color.lemon.opacity(0.3),in:RoundedRectangle(cornerRadius:10))
            }
            HStack(spacing:8) {
                choice("Change price","Now " + dollars(noon.price),.price)
                choice("Make more",cheapest.map { "From " + dollars($0) } ?? "Not enough cash",.more).disabled(cheapest == nil)
            }
            switch mode {
            case .price: pricing.id("controls")
            case .more: stocking.id("controls")
            case nil: EmptyView()
            }
        }.padding(.horizontal,wide ? 10 : 14).padding(.vertical,wide ? 7 : 12)
            .frame(maxWidth:.infinity,alignment:.leading)
            .background(Color.cream,in:RoundedRectangle(cornerRadius:16))
            .foregroundStyle(Color.darkPine)
    }

    private var table: some View {
        Grid(alignment:.leading,horizontalSpacing:wide ? 8 : 14,verticalSpacing:wide ? 3 : 5) {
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
                    VStack(alignment:.leading,spacing:1) {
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

    private func choice(_ title: String, _ detail: String, _ next: NoonDraft.Mode) -> some View {
        Button { withAnimation(.easeOut(duration:0.15)) { draft.mode = mode == next ? nil : next } } label: {
            VStack(spacing:0) {
                Text(title).font(face(15,.heavy))
                Text(detail).font(face(13,.semibold))
            }.lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
        }.buttonStyle(Press(active:mode == next,compact:true)).accessibilityAddTraits(mode == next ? .isSelected : [])
    }

    private var pricing: some View {
        VStack(alignment:.leading,spacing:4) {
            stepper(wide ? "Until 6 PM" : "Price until 6 PM",dollars(price),down:price > 0.001,up:noon.ceiling.map { price < $0 - 0.001 } ?? true) { step in
                draft.price = max(0,((price * 20).rounded() + Double(step)) / 20)
                if let ceiling = noon.ceiling { draft.price = min(ceiling,price) }
            }
            if let ceiling = noon.ceiling {
                Text("Happy hour already discounted your sugar, so stay at \(dollars(ceiling)) or less.")
                    .font(face(13,.medium)).fixedSize(horizontal:false,vertical:true)
            }
        }
    }

    private var stocking: some View {
        VStack(alignment:.leading,spacing:6) {
            if noon.more.count > 1 {
                HStack(spacing:6) {
                    ForEach(noon.more,id:\.flavor) { drink in
                        Button { draft.flavor = drink.flavor } label: {
                            Text(drink.flavor.capitalized).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth:.infinity)
                        }.buttonStyle(Press(active:flavor == drink.flavor,compact:true)).disabled(drink.costs.isEmpty)
                            .accessibilityAddTraits(flavor == drink.flavor ? .isSelected : [])
                    }
                }
            }
            stepper("Extra cups","\(batch)",down:batch > 1,up:batch < costs.count) { draft.cups = max(1,min(costs.count,batch + $0)) }
            Text("Your pantry goes in first. Anything you buy now costs 25% more than this morning.")
                .font(face(13,.medium)).fixedSize(horizontal:false,vertical:true)
        }
    }

    private func stepper(_ title: String, _ value: String, down: Bool, up: Bool, _ change: @escaping (Int) -> Void) -> some View {
        HStack(spacing:8) {
            Text(title).font(face(15,.heavy)).lineLimit(1).minimumScaleFactor(0.75)
            Spacer(minLength:0)
            Button { change(-1) } label: { Image(systemName:"minus").frame(width:18) }
                .disabled(!down).accessibilityLabel("Decrease " + title.lowercased())
            Text(value).font(face(20,.heavy)).frame(minWidth:58).accessibilityLabel(title + ", " + value)
            Button { change(1) } label: { Image(systemName:"plus").frame(width:18) }
                .disabled(!up).accessibilityLabel("Increase " + title.lowercased())
        }.buttonStyle(Press()).buttonRepeatBehavior(.enabled)
    }

    private var actions: some View {
        HStack(spacing:8) {
            VStack(alignment:.leading,spacing:0) {
                Text("Cash").font(face(13,.semibold)).foregroundStyle(.white)
                Text(dollars(noon.cash)).font(face(18,.heavy)).foregroundStyle(Color.lemon)
            }.lineLimit(1).fixedSize().accessibilityElement(children:.combine)
            Button { store.call(["kind":"hold"]) } label: {
                if mode == nil {
                    Text("Hold at " + dollars(noon.price)).lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
                } else { Text("Hold").fixedSize().frame(minWidth:44) }
            }.buttonStyle(Press(primary:mode == nil)).accessibilityLabel("Hold at " + dollars(noon.price))
            if mode == .price {
                Button { store.call(["kind":"price","price":price]) } label: {
                    Text("Charge " + dollars(price)).lineLimit(1).minimumScaleFactor(0.75).frame(maxWidth:.infinity)
                }.buttonStyle(Press(primary:true)).disabled(abs(price - noon.price) < 0.001)
            }
            if mode == .more {
                Button { store.call(["kind":"more","flavor":flavor,"cups":batch]) } label: {
                    Text("Make \(batch) · " + dollars(batch > 0 ? costs[batch-1] : 0)).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth:.infinity)
                }.buttonStyle(Press(primary:true)).disabled(batch == 0)
            }
        }
    }
}
