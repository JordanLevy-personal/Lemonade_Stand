import SwiftUI

struct PhonePanel: View {
    @ObservedObject var store: Store
    let item: PhoneSheet
    @Environment(\.dismiss) private var dismiss
    @Environment(\.verticalSizeClass) private var verticalSize
    @State private var exportURL: URL?
    @State private var exportError: String?
    private var wide: Bool { verticalSize == .compact }
    private let stock: [(String, WritableKeyPath<Ingredients, Double>)] = [
        ("Lemons", \.lemons), ("Sugar", \.sugar), ("Ice", \.ice)
    ]

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(item.rawValue).font(face(24, .heavy))
                Spacer()
                Button("Done") { dismiss() }.buttonStyle(Press())
            }.padding(.horizontal, 18).padding(.vertical, wide ? 7 : 14)
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    switch item {
                    case .menu:
                        if let game = store.game {
                            HStack {
                                Text("Market #\(String(game.config.seed)) · Day \(game.market.day)").font(face(18, .heavy))
                                Spacer()
                                Button("Back to setup") { store.returnHome(); dismiss() }.buttonStyle(Press())
                            }
                            Text(store.playing ? "Leaving ends the animation. Your receipt is saved." : "Your progress is saved on this phone.")
                            if !store.playing && !game.ledger.isEmpty {
                                DisclosureGroup("Daily ledger") { ledger(game).padding(.top, 8) }
                            }
                            Divider()
                        }
                        SoundPanel(audio: store.audio)
                    case .music:
                        SoundPanel(audio: store.audio)
                    case .investments:
                        if let game = store.game {
                            HStack {
                                Text("Cash after order")
                                Spacer()
                                Text(dollars(game.left)).foregroundStyle(game.left < 0 ? Color.berry : .pine)
                            }.font(face(19,.heavy))
                            Investments(store: store, g: game)
                        }
                    case .shop:
                        if let game = store.game { shopping(game) }
                    case .ledger:
                        if let game = store.game { ledger(game) }
                    case .scores:
                        RunHistory(store: store)
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 18).padding(.bottom, 24)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .font(face(15, .semibold)).monospacedDigit()
        .background(Color.cream).tint(Color.pine)
        .foregroundStyle(Color.darkPine)
        .presentationDragIndicator(.visible)
        .presentationDetents(item == .music && !wide ? [.height(428), .large] : [.large])
    }

    private func shopping(_ game: Game) -> some View {
        let rowLayout = wide ? AnyLayout(HStackLayout(spacing: 20)) : AnyLayout(VStackLayout(spacing: 6))
        return VStack(alignment: .leading, spacing: wide ? 8 : 16) {
            Text("We buy what’s missing for your batch. Stock up at today’s full price. Base ingredients carry over until the final day. Low and high mark the outer thirds of the market range. Changes are since yesterday.").font(face(15, .medium))
            ForEach(stock.indices, id: \.self) { i in
                let (name, key) = stock[i]
                let extra = (game.plan.extra ?? .empty)[keyPath: key]
                rowLayout {
                    let labels = wide ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2)) : AnyLayout(HStackLayout())
                    labels {
                        Text(name).font(face(19, .heavy))
                        if !wide { Spacer() }
                        Text(dollars(game.market.prices[keyPath: key]) + " each")
                    }.frame(minWidth: wide ? 110 : nil, alignment: .leading)
                    labels {
                        Text(amount(game.stands[0].inventory[keyPath: key]) + " in stock")
                        if !wide { Spacer() }
                        Text("Buying " + amount(game.bill.purchases[keyPath: key]))
                    }.font(face(14, .medium)).frame(minWidth: wide ? 110 : nil, alignment: .leading)
                    HStack {
                        if wide { Spacer() }
                        Text("Extra")
                        if !wide { Spacer() }
                        Button { add(key, -1) } label: { Image(systemName: "minus").frame(width: 20) }
                            .disabled(extra == 0).accessibilityLabel("Fewer extra " + name.lowercased())
                        Text(amount(extra)).font(face(18, .heavy)).frame(minWidth: 44)
                        Button { add(key, 1) } label: { Image(systemName: "plus").frame(width: 20) }
                            .accessibilityLabel("More extra " + name.lowercased())
                    }.buttonStyle(Press()).buttonRepeatBehavior(.enabled)
                }
                Divider()
            }
            LabeledContent("Flavoring included", value: dollars(game.bill.flavorCost))
            LabeledContent("Total supplies", value: dollars(game.bill.spend))
            LabeledContent(game.left < 0 ? "Over budget" : "Cash left", value: dollars(abs(game.left)))
                .font(face(20, .heavy)).foregroundStyle(game.left < 0 ? Color.berry : .pine)
            Button("Clear extras") { store.edit { $0.extra = .empty } }.buttonStyle(Press())
        }
    }

    private func add(_ key: WritableKeyPath<Ingredients, Double>, _ n: Double) {
        store.edit {
            var extras = $0.extra ?? .empty
            extras[keyPath: key] = max(0, extras[keyPath: key] + n)
            $0.extra = extras
        }
    }

    private func ledger(_ game: Game) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            if let url = exportURL {
                ShareLink(item: url) { Label("Export run data", systemImage: "square.and.arrow.up") }
                    .buttonStyle(Press())
            }
            if let error = exportError { Text(error).foregroundStyle(Color.berry) }
            ForEach(game.ledger.reversed(), id: \.day) { row in
                Divider()
                HStack {
                    Text("Day \(row.day) · \(row.weather)").font(face(18, .heavy))
                    Spacer()
                    Text("Profit " + delta(row.balance.profit)).foregroundStyle(earningsColor(row.balance.profit))
                }
                HStack {
                    Text("\(row.sold)/\(row.cups) \(row.flavor) at \(dollars(row.price))")
                    Spacer()
                    Text(dollars(row.cash)).bold()
                }
                HStack {
                    Text("Cash " + delta(row.change)).foregroundStyle(earningsColor(row.change))
                    Spacer()
                    Text("Pantry " + dollars(row.balance.pantry))
                }
                if let pick = row.pick, let perk = store.catalog.perks[pick] {
                    Label(perk.name, systemImage: "star.fill").font(face(13))
                }
            }
        }.onAppear {
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent("Market-\(game.config.seed)-\(game.config.variant).json")
            do {
                try store.writeLedger(to: url)
                exportURL = url
            } catch { exportError = error.localizedDescription }
        }
    }

}

private struct SoundPanel: View {
    @ObservedObject var audio: SoundDesk
    var body: some View {
        ForEach(Track.allCases, id: \.self) { song in
            let selected = audio.track == song
            Button { audio.choose(song) } label: {
                HStack {
                    Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                    Text(song.rawValue).font(face(17, .heavy))
                    Spacer()
                    Text(song.source).font(face(14, .medium))
                }.frame(height: 34)
            }.buttonStyle(Choice(selected: selected))
                .accessibilityAddTraits(selected ? .isSelected : [])
        }
        HStack {
            Text("Music").frame(width: 68, alignment: .leading).accessibilityHidden(true)
            Slider(value: $audio.music, in: 0...0.72).accessibilityLabel("Music")
        }
        HStack {
            Text("Effects").frame(width: 68, alignment: .leading).accessibilityHidden(true)
            Slider(value: $audio.effects, in: 0...1, onEditingChanged: { editing in
                if !editing { audio.effect("coin") }
            }).accessibilityLabel("Effects")
        }
        Toggle("Mute all sound", isOn: $audio.muted)
        Text("The game follows your iPhone’s Silent mode.").font(face(14, .medium))
        if let issue = audio.issue { Text(issue).foregroundStyle(Color.berry) }
    }
}
