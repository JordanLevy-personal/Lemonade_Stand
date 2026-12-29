import SwiftUI

struct PhoneWelcome: View {
    @ObservedObject var store: Store
    @Environment(\.phoneLandscape) private var wide
    @State private var confirm = false
    @State private var enteringNumber = false
    @State private var number = ""
    private let rivals = [("bargain", "Pip", "Low prices", 0),
                          ("premium", "Bea", "Fine fruit", 2),
                          ("seasonal", "Sol", "Local tastes", 5)]

    var body: some View {
        GeometryReader { geo in
            if wide {
                HStack(spacing: 0) {
                    VStack(spacing: 0) {
                        title.clipped()
                        VStack(spacing: 7) { marketOptions }
                            .padding(.horizontal, 14).padding(.vertical, 10)
                    }
                    .frame(width: geo.size.width * 0.47)
                    .background(Color.cream)
                    Divider()
                    VStack(spacing: 0) {
                        ScrollView {
                            VStack(alignment: .leading, spacing: 7) {
                                upgrades
                                opponents
                            }
                            .padding(.horizontal, 14).padding(.vertical, 8)
                        }
                        .scrollBounceBehavior(.basedOnSize)
                        actionBar
                    }.background(Color.cream)
                }
            } else {
                ScrollView {
                    VStack(spacing: 0) {
                        title.frame(height: max(174, min(265, geo.size.height - 492)))
                        VStack(alignment: .leading, spacing: 12) {
                            marketOptions
                            upgrades
                            opponents
                        }
                        .padding(.horizontal, 16).padding(.vertical, 15)
                        .frame(maxWidth: .infinity)
                    }
                }
                .scrollBounceBehavior(.basedOnSize)
                .background(Color.cream)
                .safeAreaInset(edge: .bottom, spacing: 0) { actionBar }
            }
        }
        .buttonStyle(.plain)
        .alert("Choose a market", isPresented: $enteringNumber) {
            TextField("Market number", text: $number).keyboardType(.numberPad)
            Button("Cancel", role: .cancel) {}
            Button("Use market") {
                if let seed = Int(number) { store.setup.seed = seed }
            }.disabled(!(1...4294967295).contains(Int(number) ?? 0))
        } message: { Text("Use the same number, length and rivals to replay a market. Pick a number from 1 to 4294967295.") }
        .confirmationDialog("Replace your unfinished run?", isPresented: $confirm, titleVisibility: .visible) {
            Button("Replace run", role: .destructive) { store.start() }
            Button("Keep playing", role: .cancel) {}
        } message: { Text("You won’t be able to resume this run. Played days stay in local history.") }
    }

    @ViewBuilder private var marketOptions: some View {
        HStack {
            Text("Your run").font(face(wide ? 18 : 22, .heavy)).lineLimit(1).minimumScaleFactor(0.8)
            Spacer()
            Button {
                number = String(store.setup.seed)
                enteringNumber = true
            } label: {
                Label("Market #\(String(store.setup.seed))", systemImage: "pencil")
                    .font(face(15)).frame(height: 44)
            }.accessibilityLabel("Edit market number").accessibilityValue(String(store.setup.seed))
            Button {
                store.setup.seed = Int.random(in: 1...999999)
                store.audio.effect("select")
            } label: {
                Image(systemName: "shuffle").frame(width: 44, height: 44)
            }.background(Color.mintWash, in: RoundedRectangle(cornerRadius: 12))
                .accessibilityLabel("Shuffle market")
        }
        selection([7, 14, 30], selected: $store.setup.days) { "\($0) days" }
    }

    @ViewBuilder private var upgrades: some View {
        Text("Upgrades").font(face(18, .heavy)).padding(.top, 2)
        selection(["classic", "draft", "invest"], selected: $store.setup.variant) {
            $0 == "classic" ? "None" : store.catalog.variants[$0]!.name
        }
        Text(store.catalog.variants[store.setup.variant]!.description)
            .font(face(14, .medium)).padding(.top, -4)
    }

    @ViewBuilder private var opponents: some View {
        HStack(alignment: .firstTextBaseline) {
            Text("Rivals").font(face(18, .heavy))
            Spacer()
            Text(store.setup.rivals.isEmpty ? "Solo practice" : "Tap to add or remove")
                .font(face(13, .medium))
        }
        HStack(spacing: 9) {
            ForEach(rivals.indices, id: \.self) { index in rival(index) }
        }
        Text(store.setup.rivals.isEmpty ? "Finish with your best cash total." : "Most cash wins. Reputation breaks a tie.")
            .font(face(13, .semibold)).frame(maxWidth: .infinity)
    }

    private var title: some View {
        GeometryReader { geo in
            ZStack {
                ParkView(game: nil).accessibilityHidden(true)
                VStack(spacing: -10) {
                    Text("Market")
                    Text("Week")
                }
                .font(face(min(geo.size.width * 0.127, geo.size.height * 0.233), .black))
                .tracking(-2).foregroundStyle(Color.lemon)
                .shadow(color: .darkPine, radius: 0, x: 2, y: 3)
                .shadow(color: .darkPine, radius: 0, x: -2, y: 1)
                .shadow(color: .darkPine, radius: 0, x: 0, y: -2)
                .shadow(color: .cream, radius: 0, x: 0, y: 3)
                .rotationEffect(.degrees(-6))
                .position(x: geo.size.width * 0.286, y: geo.size.height * 0.285)
                .accessibilityElement(children: .combine)
                .accessibilityAddTraits(.isHeader)
            }
        }
    }

    private func selection<T: Hashable>(_ values: [T], selected: Binding<T>, name: @escaping (T) -> String) -> some View {
        HStack(spacing: 7) {
            ForEach(values, id: \.self) { value in
                let active = selected.wrappedValue == value
                Button {
                    selected.wrappedValue = value
                    store.audio.effect("select")
                } label: {
                    Text(name(value)).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth: .infinity)
                }.buttonStyle(Press(active: active))
                    .accessibilityAddTraits(active ? .isSelected : [])
            }
        }
    }

    private func rival(_ index: Int) -> some View {
        let (key, name, specialty, id) = rivals[index]
        let selected = store.setup.rivals.contains(key)
        return Button {
            store.setup.rivals = rivals.map { $0.0 }.filter {
                $0 == key ? !selected : store.setup.rivals.contains($0)
            }
            store.audio.effect("pop")
        } label: {
            VStack(spacing: 2) {
                Canvas { context, size in
                    context.translateBy(x: size.width / 2, y: size.height - 1)
                    let scale: CGFloat = wide ? 0.32 : 0.44
                    context.scaleBy(x: scale, y: scale)
                    drawWalker(&context, id: id, stride: 0, walking: 0, mood: "happy", drink: nil, sip: 0)
                }.frame(height: wide ? 42 : 58)
                Text(name).font(face(17, .heavy))
                Text(specialty).font(face(12, .medium)).lineLimit(1).minimumScaleFactor(0.84)
            }
            .frame(maxWidth: .infinity).padding(.vertical, 6)
            .background(selected ? Color.mintWash : .white, in: RoundedRectangle(cornerRadius: 14))
            .overlay {
                RoundedRectangle(cornerRadius: 14)
                    .strokeBorder(selected ? Color.pine : Color(rgb: 0xeadbb8), lineWidth: 2)
            }
            .overlay(alignment: .topTrailing) {
                Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    .font(face(16)).padding(8)
            }
            .contentShape(Rectangle())
        }
        .accessibilityLabel("\(name), \(specialty)")
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private var actionBar: some View {
        HStack(spacing: 12) {
            if let last = store.game {
                Button(last.completed ? "Last receipt" : "Resume") { store.home = false }
                    .buttonStyle(Press())
            }
            Button {
                if store.game?.completed == false { confirm = true }
                else { store.start() }
            } label: {
                Label(store.game?.completed == true && store.game?.config.matches(store.setup) == true ? "Replay market" : "Start run",
                      systemImage: "play.fill").frame(maxWidth: .infinity)
            }.buttonStyle(Press(primary: true))
        }.phoneCheckout(wide: wide)
    }
}
