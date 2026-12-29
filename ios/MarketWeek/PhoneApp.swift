import AVFoundation
import SwiftUI

// Changing the device's audio route can block. Serialize those changes away
// from the UI, including when the player quickly locks and unlocks the phone.
private actor PhoneAudioSession {
    static let shared = PhoneAudioSession()
    private let session = AVAudioSession.sharedInstance()

    func activate() throws {
        // Respect Silent mode and allow other music to keep playing.
        if session.category != .ambient { try session.setCategory(.ambient) }
        try session.setActive(true)
    }

    func deactivate() {
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }
}

@main
struct MarketWeekPhone: App {
    @StateObject private var store = Store(folder: URL.applicationSupportDirectory)
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            PhoneRoot(store: store)
                .task(id: phase) {
                    if phase == .active {
                        do {
                            try await PhoneAudioSession.shared.activate()
                            if !Task.isCancelled && !store.classic { store.audio.start() }
                        } catch {
                            if !Task.isCancelled { store.audio.issue = error.localizedDescription }
                        }
                    } else if phase == .background {
                        store.audio.suspend()
                        await PhoneAudioSession.shared.deactivate()
                    }
                }
                .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { note in
                    if let kind = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                       kind == AVAudioSession.InterruptionType.ended.rawValue && phase == .active && !store.classic {
                        store.audio.start()
                    }
                }
        }
    }
}

enum PhoneSheet: String, Identifiable {
    case menu = "Market menu"
    case music = "Sound"
    case ledger = "Daily ledger"
    case scores = "Compare runs"
    case investments = "Gear & scouting"
    case shop = "Shopping list"
    var id: String { rawValue }
}

private struct PhoneLandscapeKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    var phoneLandscape: Bool {
        get { self[PhoneLandscapeKey.self] }
        set { self[PhoneLandscapeKey.self] = newValue }
    }
}

struct PhoneRoot: View {
    @Environment(\.verticalSizeClass) private var verticalSize
    @ObservedObject var store: Store
    @State private var sheet: PhoneSheet?
    @State private var finalReceipt = false
    var body: some View {
        VStack(spacing: 0) {
            if store.home || store.game == nil {
                topBar
                PhoneWelcome(store: store)
            } else if let g = store.game {
                if let day = g.closed {
                    if store.playing {
                        PhoneService(store: store, g: g, day: day, covered: sheet != nil) { sheet = .menu }
                    } else if g.completed && !finalReceipt {
                        PhoneFinale(store: store, receipt: { finalReceipt = true }, show: { sheet = $0 })
                    } else {
                        PhoneReceipt(store: store, g: g, day: day, menu: { sheet = .menu }) { finalReceipt = false }
                    }
                } else {
                    PhoneCounter(store: store, g: g, menu: { sheet = .menu }) { sheet = .shop }
                }
            }
        }
        .environment(\.phoneLandscape, verticalSize == .compact)
        .font(face(15, .semibold)).monospacedDigit()
        .foregroundStyle(Color.darkPine).tint(Color.pine)
        .background(Color.darkPine.ignoresSafeArea())
        .environment(\.colorScheme, .light)
        .preferredColorScheme(.dark)
        .onChange(of: store.home) { _, home in
            if home { finalReceipt = false }
        }
        .fullScreenCover(isPresented:$store.classic,onDismiss:{ store.audio.start() }) { Classic() }
        .sheet(item: $sheet) { item in
            PhonePanel(store: store, item: item).preferredColorScheme(.light)
        }
        .alert("Market Week", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) {
            Button("OK") { store.error = nil }
        } message: { Text(store.error ?? "") }
    }

    private var topBar: some View {
        HStack(spacing: 1) {
            Button {
                store.audio.suspend()
                store.classic = true
            } label: {
                Label("Classic · Online", systemImage:"person.2.fill")
                    .font(face(16,.heavy)).foregroundStyle(Color.lemon)
                    .frame(minHeight:44).padding(.leading,8)
            }.accessibilityHint("Original web game with single player and multiplayer rooms")
            Spacer()
            if !(store.snapshot?.records.isEmpty ?? true) {
                Button { sheet = .scores } label: {
                    Image(systemName: "trophy.fill").frame(width: 44, height: 44)
                }.accessibilityLabel("Compare runs")
            }
            SoundButtons(audio: store.audio, show: { sheet = .music })
        }
        .padding(.horizontal, 9).frame(height: 46)
        .foregroundStyle(.white).buttonStyle(.plain)
        .background(Color.darkPine)
    }
}

private struct SoundButtons: View {
    @ObservedObject var audio: SoundDesk
    let show: () -> Void
    var body: some View {
        Button(action: show) {
            Image(systemName: audio.issue == nil ? "music.note.list" : "exclamationmark.triangle.fill")
                .frame(width: 44, height: 44)
        }.accessibilityLabel("Sound and music").accessibilityValue(audio.track.rawValue)
        Button { audio.muted.toggle() } label: {
            Image(systemName: audio.muted ? "speaker.slash.fill" : "speaker.wave.2.fill")
                .frame(width: 44, height: 44)
        }.accessibilityLabel(audio.muted ? "Unmute" : "Mute sound")
    }
}

struct MarketMenuButton: View {
    let show: () -> Void
    var body: some View {
        Button(action: show) {
            Image(systemName: "line.3.horizontal")
                .font(face(18, .heavy)).frame(width: 44, height: 44)
                .foregroundStyle(Color.cream)
                .background(Color.darkPine, in: Circle())
        }.buttonStyle(.plain).accessibilityLabel("Market menu")
    }
}
