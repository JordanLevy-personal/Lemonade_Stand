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
                            if !Task.isCancelled { store.audio.start() }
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
                       kind == AVAudioSession.InterruptionType.ended.rawValue && phase == .active {
                        store.audio.start()
                    }
                }
        }
    }
}

enum PhoneSheet: String, Identifiable {
    case music = "Sound"
    case ledger = "Daily ledger"
    case scores = "Compare runs"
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
    var body: some View {
        VStack(spacing: 0) {
            topBar
            if store.home || store.game == nil {
                PhoneWelcome(store: store)
            } else if let g = store.game {
                if let day = g.closed {
                    if store.playing {
                        PhoneService(store: store, g: g, day: day)
                    } else {
                        PhoneReceipt(store: store, g: g, day: day) { sheet = .scores }
                    }
                } else {
                    PhoneCounter(store: store, g: g) { sheet = .shop }
                }
            }
        }
        .environment(\.phoneLandscape, verticalSize == .compact)
        .font(face(15, .semibold)).monospacedDigit()
        .foregroundStyle(Color.darkPine).tint(Color.pine)
        .background(Color.darkPine.ignoresSafeArea())
        .environment(\.colorScheme, .light)
        .preferredColorScheme(.dark)
        .sheet(item: $sheet) { item in
            PhonePanel(store: store, item: item).preferredColorScheme(.light)
        }
        .alert("Market Week", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) {
            Button("OK") { store.error = nil }
        } message: { Text(store.error ?? "") }
    }

    private var topBar: some View {
        HStack(spacing: 1) {
            if store.home {
                Label("Lemonade Stand", systemImage: "sun.max.fill")
                    .font(face(18, .heavy)).foregroundStyle(Color.lemon)
                    .padding(.leading, 8)
                Spacer()
                if !(store.snapshot?.records.isEmpty ?? true) {
                    Button { sheet = .scores } label: {
                        Image(systemName: "trophy.fill").frame(width: 44, height: 44)
                    }.accessibilityLabel("Compare runs")
                }
            } else if let g = store.game {
                Button { store.returnHome() } label: {
                    HStack(spacing: 5) {
                        Image(systemName: "chevron.left")
                        Text("Market #\(String(g.config.seed))")
                    }.font(face(16, .heavy)).frame(height: 44).padding(.horizontal, 6)
                }.accessibilityHint("Return to setup. Your run is saved.")
                Spacer(minLength: 4)
                if !g.ledger.isEmpty && !store.playing {
                    Button { sheet = .ledger } label: {
                        Image(systemName: "book.closed.fill").frame(width: 44, height: 44)
                    }.accessibilityLabel("Daily ledger")
                }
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
