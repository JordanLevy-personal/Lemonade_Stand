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
                                Text((store.online?.room.map { "Room " + $0.code } ?? "Market #\(String(game.config.seed))") + " · Day \(game.market.day)")
                                    .font(face(18, .heavy))
                                Spacer()
                                Button(store.online == nil ? "Back to setup" : "Step away") { store.returnHome(); dismiss() }.buttonStyle(Press())
                            }
                            Text(store.online != nil ? "Your seat is saved. The others wait for you to come back." : game.open != nil ? "Your stand is open. You can come back to this moment." : store.playing ? "Leaving ends the animation. Your receipt is saved." : "Your progress is saved on this phone.")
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
        .presentationDetents([.large])
    }

    private func shopping(_ game: Game) -> some View {
        let rowLayout = wide ? AnyLayout(HStackLayout(spacing: 20)) : AnyLayout(VStackLayout(spacing: 6))
        return VStack(alignment: .leading, spacing: wide ? 8 : 16) {
            Text("We buy what’s missing for your batch. Extras cost full price. Low and high mark the outer thirds of the market range. Changes are since yesterday.").font(face(15, .medium))
            if !game.board.risk.isEmpty { Text(game.board.risk) }
            if game.market.day == game.config.days { Text("Last day. Unused stock has no cash value.") }
            ColdStorage(store:store,g:game)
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
                            .disabled(game.plan.modern && (game.market.tomorrow == nil || game.plan.cups == 0 ||
                                (key == \.ice && !game.plan.keepsIce)))
                            .accessibilityLabel("More extra " + name.lowercased())
                    }.buttonStyle(Press()).buttonRepeatBehavior(.enabled)
                }
                if key == \.ice, game.plan.modern, game.market.tomorrow != nil, !game.plan.keepsIce {
                    Text(game.board.levers == nil ? "Ice melts tonight. Refrigerate to keep extra ice." : "Ice melts tonight. A freezer keeps extra ice.").font(face(14,.medium))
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
                    Text("\(row.sold)/\(row.cups) \(row.flavor) at \(row.posted)")
                    Spacer()
                    Text(dollars(row.cash)).bold()
                }
                HStack {
                    Text("Cash " + delta(row.change)).foregroundStyle(earningsColor(row.change))
                    Spacer()
                    Text("Pantry " + dollars(row.balance.pantry))
                }
                if let event = row.event { Text(event).font(face(13)) }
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
    @Environment(\.verticalSizeClass) private var size
    var body: some View {
        HStack {
            Label("Now playing",systemImage:"music.note")
            Spacer()
            Text(audio.track.rawValue).font(face(17,.heavy))
        }
        Button { audio.choose(nil) } label: {
            HStack {
                Image(systemName:audio.favorite == nil ? "checkmark.circle.fill" : "circle")
                VStack(alignment:.leading,spacing:3) {
                    Text("Automatic").font(face(17,.heavy))
                    Text("Follow the weather and daily event.").font(face(14,.medium))
                }
                Spacer()
            }.frame(minHeight:44)
        }.buttonStyle(Choice(selected:audio.favorite == nil))
            .accessibilityAddTraits(audio.favorite == nil ? .isSelected : [])
        Text("Pick a favorite to keep it playing across days.").font(face(14,.medium))
        LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:9),count:size == .compact ? 3 : 2),spacing:9) {
            ForEach(Track.allCases, id: \.self) { song in
                let selected = audio.favorite == song
                Button { audio.choose(song) } label: {
                    HStack(spacing:8) {
                        Image(systemName:selected ? "pin.fill" : "music.note")
                        VStack(alignment:.leading,spacing:1) {
                            Text(song.rawValue).font(face(16,.heavy)).lineLimit(1).minimumScaleFactor(0.8)
                            Text(song.source).font(face(12,.medium))
                        }
                        Spacer(minLength:0)
                    }.frame(height:36)
                }.buttonStyle(Choice(selected:selected))
                    .accessibilityAddTraits(selected ? .isSelected : [])
            }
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
